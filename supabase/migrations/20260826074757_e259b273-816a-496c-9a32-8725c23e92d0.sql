ALTER TABLE public.savings_transactions
  ADD COLUMN IF NOT EXISTS is_reversed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reversal_of uuid REFERENCES public.savings_transactions(id),
  ADD COLUMN IF NOT EXISTS reversed_by uuid,
  ADD COLUMN IF NOT EXISTS reversed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reversal_reason text;

ALTER TABLE public.share_transactions
  ADD COLUMN IF NOT EXISTS is_reversed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reversal_of uuid REFERENCES public.share_transactions(id),
  ADD COLUMN IF NOT EXISTS reversed_by uuid,
  ADD COLUMN IF NOT EXISTS reversed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reversal_reason text;

ALTER TABLE public.journal_entries
  ADD COLUMN IF NOT EXISTS is_reversal boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reversal_of uuid REFERENCES public.journal_entries(id);

CREATE OR REPLACE FUNCTION public.reverse_journal(_entry_id uuid, _entry_date date, _narration text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _src public.journal_entries; _new uuid; _voucher text; _l public.journal_lines;
BEGIN
  SELECT * INTO _src FROM public.journal_entries WHERE id = _entry_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  _voucher := public.next_series_number(_src.society_id, 'journal');
  INSERT INTO public.journal_entries (society_id, voucher_number, entry_date, narration, module,
    reference_id, amount, created_by, is_reversal, reversal_of)
  VALUES (_src.society_id, _voucher, COALESCE(_entry_date, CURRENT_DATE),
    COALESCE(_narration, 'Reversal of ' || _src.voucher_number), _src.module, _src.reference_id,
    _src.amount, auth.uid(), true, _src.id)
  RETURNING id INTO _new;

  FOR _l IN SELECT * FROM public.journal_lines WHERE entry_id = _src.id LOOP
    INSERT INTO public.journal_lines (entry_id, account_id, member_id, debit, credit, narration)
    VALUES (_new, _l.account_id, _l.member_id, _l.credit, _l.debit,
      COALESCE(_narration, 'Reversal of ' || _src.voucher_number));
  END LOOP;

  RETURN _new;
END $$;

CREATE OR REPLACE FUNCTION public.reverse_savings_transaction(_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _src public.savings_transactions;
  _acct public.savings_accounts;
  _society uuid;
  _reason text := NULLIF(_payload->>'reason','');
  _date date := COALESCE(NULLIF(_payload->>'txn_date','')::date, CURRENT_DATE);
  _new numeric(18,2); _je uuid; _txn uuid; _txn_no text; _receipt text; _type text;
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_uid,'savings','approve') THEN
    RAISE EXCEPTION 'Not authorised to reverse savings transactions';
  END IF;
  IF _reason IS NULL THEN RAISE EXCEPTION 'A reason is required for every reversal'; END IF;

  SELECT * INTO _src FROM public.savings_transactions
    WHERE id = (_payload->>'transaction_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found'; END IF;
  IF _src.is_reversed THEN RAISE EXCEPTION 'Transaction % is already reversed', _src.txn_number; END IF;
  IF _src.reversal_of IS NOT NULL THEN RAISE EXCEPTION 'A reversal entry cannot itself be reversed'; END IF;

  SELECT * INTO _acct FROM public.savings_accounts WHERE id = _src.savings_account_id FOR UPDATE;
  _society := _src.society_id;

  IF _src.txn_type IN ('deposit','interest','transfer_in') THEN
    IF _acct.balance < _src.amount THEN
      RAISE EXCEPTION 'Cannot reverse: balance (%) is lower than the amount to withdraw', _acct.balance;
    END IF;
    _new := _acct.balance - _src.amount;
    _type := 'reversal_debit';
  ELSE
    _new := _acct.balance + _src.amount;
    _type := 'reversal_credit';
  END IF;

  UPDATE public.savings_accounts SET balance = _new WHERE id = _acct.id;

  _txn_no := public.next_series_number(_society,'savings_txn');
  _receipt := public.next_series_number(_society,'receipt');

  IF _src.journal_entry_id IS NOT NULL THEN
    _je := public.reverse_journal(_src.journal_entry_id, _date,
      'Reversal of ' || _src.txn_number || ' — ' || _reason);
  END IF;

  INSERT INTO public.savings_transactions (society_id, savings_account_id, member_id, txn_number, receipt_number,
    txn_type, amount, balance_after, payment_mode, txn_date, narration, journal_entry_id, created_by,
    reversal_of, reversal_reason)
  VALUES (_society, _acct.id, _src.member_id, _txn_no, _receipt, _type, _src.amount, _new,
    _src.payment_mode, _date, 'Reversal of ' || _src.txn_number || ' — ' || _reason, _je, _uid,
    _src.id, _reason)
  RETURNING id INTO _txn;

  UPDATE public.savings_transactions
    SET is_reversed = true, reversed_by = _uid, reversed_at = now(), reversal_reason = _reason
    WHERE id = _src.id;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, record_id, description, old_value, new_value)
  VALUES (_uid, (SELECT full_name FROM public.profiles WHERE id=_uid), 'reverse', 'savings', _src.id::text,
    'Reversed savings transaction ' || _src.txn_number,
    to_jsonb(_src), jsonb_build_object('reversal_txn', _txn_no, 'receipt_number', _receipt,
      'reason', _reason, 'txn_date', _date, 'balance_after', _new));

  RETURN jsonb_build_object('id', _txn, 'txn_number', _txn_no, 'receipt_number', _receipt, 'balance', _new);
END $$;

CREATE OR REPLACE FUNCTION public.reverse_share_transaction(_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _src public.share_transactions;
  _acct public.share_accounts;
  _reason text := NULLIF(_payload->>'reason','');
  _date date := COALESCE(NULLIF(_payload->>'txn_date','')::date, CURRENT_DATE);
  _je uuid; _txn uuid; _txn_no text; _balance int; _type text;
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_uid,'share_capital','approve') THEN
    RAISE EXCEPTION 'Not authorised to reverse share transactions';
  END IF;
  IF _reason IS NULL THEN RAISE EXCEPTION 'A reason is required for every reversal'; END IF;

  SELECT * INTO _src FROM public.share_transactions
    WHERE id = (_payload->>'transaction_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found'; END IF;
  IF _src.is_reversed THEN RAISE EXCEPTION 'Transaction % is already reversed', _src.txn_number; END IF;
  IF _src.reversal_of IS NOT NULL THEN RAISE EXCEPTION 'A reversal entry cannot itself be reversed'; END IF;

  SELECT * INTO _acct FROM public.share_accounts WHERE id = _src.share_account_id FOR UPDATE;

  IF _src.txn_type IN ('purchase','transfer_in') THEN
    IF _acct.shares_count < _src.shares_count THEN
      RAISE EXCEPTION 'Cannot reverse: member holds only % shares', _acct.shares_count;
    END IF;
    _balance := _acct.shares_count - _src.shares_count;
    _type := 'reversal_out';
  ELSE
    _balance := _acct.shares_count + _src.shares_count;
    _type := 'reversal_in';
  END IF;

  UPDATE public.share_accounts
    SET shares_count = _balance, total_amount = _balance * _acct.share_value
    WHERE id = _acct.id;

  UPDATE public.share_certificates SET status = 'cancelled'
    WHERE transaction_id = _src.id AND status = 'active';

  _txn_no := public.next_series_number(_src.society_id,'share_txn');

  IF _src.journal_entry_id IS NOT NULL THEN
    _je := public.reverse_journal(_src.journal_entry_id, _date,
      'Reversal of ' || _src.txn_number || ' — ' || _reason);
  END IF;

  INSERT INTO public.share_transactions (society_id, share_account_id, member_id, txn_number, receipt_number,
    txn_type, shares_count, share_value, amount, balance_shares, payment_mode, txn_date, remarks,
    journal_entry_id, created_by, reversal_of, reversal_reason)
  VALUES (_src.society_id, _acct.id, _src.member_id, _txn_no,
    public.next_series_number(_src.society_id,'receipt'), _type, _src.shares_count, _src.share_value,
    _src.amount, _balance, _src.payment_mode, _date,
    'Reversal of ' || _src.txn_number || ' — ' || _reason, _je, _uid, _src.id, _reason)
  RETURNING id INTO _txn;

  UPDATE public.share_transactions
    SET is_reversed = true, reversed_by = _uid, reversed_at = now(), reversal_reason = _reason
    WHERE id = _src.id;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, record_id, description, old_value, new_value)
  VALUES (_uid, (SELECT full_name FROM public.profiles WHERE id=_uid), 'reverse', 'share_capital', _src.id::text,
    'Reversed share transaction ' || _src.txn_number,
    to_jsonb(_src), jsonb_build_object('reversal_txn', _txn_no, 'reason', _reason,
      'txn_date', _date, 'balance_shares', _balance));

  RETURN jsonb_build_object('id', _txn, 'txn_number', _txn_no, 'balance_shares', _balance);
END $$;