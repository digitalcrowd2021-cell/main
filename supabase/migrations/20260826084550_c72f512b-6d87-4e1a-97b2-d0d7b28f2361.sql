ALTER TABLE public.collection_batches
  ADD COLUMN IF NOT EXISTS expected_cash numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS expected_bank numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS expected_transfer numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS expected_total numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS counted_cash numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS counted_bank numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS counted_transfer numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS counted_total numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS difference numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reconciled_by uuid,
  ADD COLUMN IF NOT EXISTS reconciled_at timestamptz,
  ADD COLUMN IF NOT EXISTS closed_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS collection_batches_society_date_key
  ON public.collection_batches (society_id, collection_date);

CREATE OR REPLACE FUNCTION public.collection_expected_totals(_society_id uuid, _date date)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH allrows AS (
    SELECT payment_mode, amount FROM public.savings_transactions
      WHERE society_id = _society_id AND txn_date = _date AND is_reversed = false
        AND txn_type IN ('deposit','transfer_in','interest')
    UNION ALL
    SELECT payment_mode, amount FROM public.deposit_transactions
      WHERE society_id = _society_id AND txn_date = _date AND is_reversed = false
        AND txn_type IN ('opening','collection','installment','deposit')
    UNION ALL
    SELECT payment_mode, amount FROM public.loan_repayments
      WHERE society_id = _society_id AND txn_date = _date AND is_reversed = false
  )
  SELECT jsonb_build_object(
    'cash', COALESCE(SUM(amount) FILTER (WHERE payment_mode = 'cash'), 0),
    'bank', COALESCE(SUM(amount) FILTER (WHERE payment_mode = 'bank'), 0),
    'transfer', COALESCE(SUM(amount) FILTER (WHERE payment_mode = 'transfer'), 0),
    'total', COALESCE(SUM(amount) FILTER (WHERE payment_mode <> 'adjustment'), 0),
    'adjustment', COALESCE(SUM(amount) FILTER (WHERE payment_mode = 'adjustment'), 0),
    'count', COUNT(*)
  ) FROM allrows;
$$;

REVOKE ALL ON FUNCTION public.collection_expected_totals(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.collection_expected_totals(uuid, date) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.save_collection_reconciliation(_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_society uuid;
  v_date date := (_payload->>'collection_date')::date;
  v_action text := COALESCE(_payload->>'action', 'save');
  v_exp jsonb;
  v_cash numeric := COALESCE((_payload->>'counted_cash')::numeric, 0);
  v_bank numeric := COALESCE((_payload->>'counted_bank')::numeric, 0);
  v_transfer numeric := COALESCE((_payload->>'counted_transfer')::numeric, 0);
  v_counted numeric;
  v_diff numeric;
  v_status text;
  v_id uuid;
  v_name text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT society_id, full_name INTO v_society, v_name FROM public.profiles WHERE id = v_user;
  IF v_society IS NULL THEN RAISE EXCEPTION 'No society assigned to your profile'; END IF;

  IF v_action = 'reopen' THEN
    IF NOT public.has_permission(v_user, 'collections', 'approve') THEN
      RAISE EXCEPTION 'You are not allowed to reopen a closed batch';
    END IF;
    UPDATE public.collection_batches
      SET status = 'open', closed_at = NULL, updated_at = now()
      WHERE society_id = v_society AND collection_date = v_date
      RETURNING id INTO v_id;
    INSERT INTO public.audit_logs(user_id, user_name, action, module, record_id, description)
      VALUES (v_user, v_name, 'reopen', 'collections', v_id::text,
        'Reopened collection reconciliation for ' || v_date);
    RETURN jsonb_build_object('id', v_id, 'status', 'open');
  END IF;

  IF NOT public.has_permission(v_user, 'collections', 'create') THEN
    RAISE EXCEPTION 'You are not allowed to reconcile collections';
  END IF;

  v_exp := public.collection_expected_totals(v_society, v_date);
  v_counted := v_cash + v_bank + v_transfer;
  v_diff := v_counted - (v_exp->>'total')::numeric;
  v_status := CASE WHEN v_action = 'close' THEN 'closed' ELSE 'open' END;

  IF v_action = 'close' AND v_diff <> 0 AND COALESCE(btrim(_payload->>'remarks'), '') = '' THEN
    RAISE EXCEPTION 'A remark is required to close a batch with a difference';
  END IF;

  INSERT INTO public.collection_batches AS cb (
    society_id, batch_number, collection_date, collector_id, status,
    cash_total, bank_total, transfer_total, total_amount,
    expected_cash, expected_bank, expected_transfer, expected_total,
    counted_cash, counted_bank, counted_transfer, counted_total,
    difference, remarks, created_by, reconciled_by, reconciled_at,
    closed_at
  ) VALUES (
    v_society, 'CB-' || to_char(v_date, 'YYYYMMDD'), v_date,
    NULLIF(_payload->>'collector_id', '')::uuid, v_status,
    (v_exp->>'cash')::numeric, (v_exp->>'bank')::numeric, (v_exp->>'transfer')::numeric, (v_exp->>'total')::numeric,
    (v_exp->>'cash')::numeric, (v_exp->>'bank')::numeric, (v_exp->>'transfer')::numeric, (v_exp->>'total')::numeric,
    v_cash, v_bank, v_transfer, v_counted,
    v_diff, NULLIF(btrim(_payload->>'remarks'), ''), v_user, v_user, now(),
    CASE WHEN v_status = 'closed' THEN now() ELSE NULL END
  )
  ON CONFLICT (society_id, collection_date) DO UPDATE SET
    collector_id = EXCLUDED.collector_id,
    status = EXCLUDED.status,
    cash_total = EXCLUDED.cash_total,
    bank_total = EXCLUDED.bank_total,
    transfer_total = EXCLUDED.transfer_total,
    total_amount = EXCLUDED.total_amount,
    expected_cash = EXCLUDED.expected_cash,
    expected_bank = EXCLUDED.expected_bank,
    expected_transfer = EXCLUDED.expected_transfer,
    expected_total = EXCLUDED.expected_total,
    counted_cash = EXCLUDED.counted_cash,
    counted_bank = EXCLUDED.counted_bank,
    counted_transfer = EXCLUDED.counted_transfer,
    counted_total = EXCLUDED.counted_total,
    difference = EXCLUDED.difference,
    remarks = EXCLUDED.remarks,
    reconciled_by = EXCLUDED.reconciled_by,
    reconciled_at = now(),
    closed_at = EXCLUDED.closed_at,
    updated_at = now()
  WHERE cb.status <> 'closed'
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'This batch is already closed. Reopen it before making changes.';
  END IF;

  INSERT INTO public.audit_logs(user_id, user_name, action, module, record_id, description, new_value)
    VALUES (v_user, v_name, CASE WHEN v_status = 'closed' THEN 'close' ELSE 'save' END,
      'collections', v_id::text,
      CASE WHEN v_status = 'closed' THEN 'Closed' ELSE 'Saved' END ||
      ' collection reconciliation for ' || v_date || ' (difference ' || v_diff || ')',
      jsonb_build_object('expected', v_exp, 'counted_cash', v_cash, 'counted_bank', v_bank,
        'counted_transfer', v_transfer, 'difference', v_diff));

  RETURN jsonb_build_object('id', v_id, 'status', v_status, 'difference', v_diff);
END;
$$;

REVOKE ALL ON FUNCTION public.save_collection_reconciliation(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_collection_reconciliation(jsonb) TO authenticated, service_role;