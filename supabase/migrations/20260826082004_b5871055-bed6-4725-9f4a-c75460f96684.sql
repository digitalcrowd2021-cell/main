-- Phase 3: Deposits, collections, loan repayments, overdue reporting foundation

-- Permission rows for new modules/actions used by the UI and RLS policies.
INSERT INTO public.permissions (module, action)
SELECT module, action
FROM (VALUES
  ('deposits','view'), ('deposits','create'), ('deposits','edit'), ('deposits','approve'), ('deposits','export'),
  ('collections','view'), ('collections','create'), ('collections','edit'), ('collections','approve'), ('collections','export'),
  ('reports','view'), ('reports','export')
) AS v(module, action)
WHERE NOT EXISTS (
  SELECT 1 FROM public.permissions p WHERE p.module = v.module AND p.action = v.action
);

-- Accounting heads for deposit liabilities, loan receivable, and loan/deposit interest.
INSERT INTO public.account_heads (society_id, code, name, account_type, is_cash, is_bank, is_system, is_active)
SELECT s.id, v.code, v.name, v.account_type, false, false, true, true
FROM public.societies s
CROSS JOIN (VALUES
  ('1200','Loan Receivable','asset'),
  ('2100','Daily Deposit Liability','liability'),
  ('2200','Fixed Deposit Liability','liability'),
  ('2300','Recurring Deposit Liability','liability'),
  ('4000','Loan Interest Income','income'),
  ('5100','Deposit Interest Expense','expense')
) AS v(code, name, account_type)
WHERE NOT EXISTS (
  SELECT 1 FROM public.account_heads a WHERE a.society_id = s.id AND a.code = v.code
);

-- Numbering series for the new modules.
INSERT INTO public.numbering_series (society_id, series_key, label, prefix, next_number, padding)
SELECT s.id, v.series_key, v.label, v.prefix, 1, 6
FROM public.societies s
CROSS JOIN (VALUES
  ('daily_deposit','Daily Deposit Accounts','DD-'),
  ('fixed_deposit','Fixed Deposit Accounts','FD-'),
  ('recurring_deposit','Recurring Deposit Accounts','RD-'),
  ('deposit_txn','Deposit Transactions','DTX-'),
  ('collection_batch','Collection Batches','COL-'),
  ('loan_repayment','Loan Repayments','LRC-')
) AS v(series_key, label, prefix)
WHERE NOT EXISTS (
  SELECT 1 FROM public.numbering_series n WHERE n.society_id = s.id AND n.series_key = v.series_key
);

CREATE TABLE public.deposit_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id),
  product_type text NOT NULL CHECK (product_type IN ('daily','fixed','recurring')),
  code text NOT NULL,
  name text NOT NULL,
  interest_rate numeric(6,2) NOT NULL DEFAULT 0,
  min_amount numeric(18,2) NOT NULL DEFAULT 0,
  max_amount numeric(18,2),
  min_tenure_months integer,
  max_tenure_months integer,
  installment_frequency text NOT NULL DEFAULT 'monthly' CHECK (installment_frequency IN ('daily','weekly','monthly','onetime')),
  premature_penalty_rate numeric(6,2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, code)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.deposit_products TO authenticated;
GRANT ALL ON public.deposit_products TO service_role;
ALTER TABLE public.deposit_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view deposit products" ON public.deposit_products
  FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'deposits','view'));
CREATE POLICY "Staff can create deposit products" ON public.deposit_products
  FOR INSERT TO authenticated WITH CHECK (public.has_permission(auth.uid(),'deposits','create'));
CREATE POLICY "Staff can update deposit products" ON public.deposit_products
  FOR UPDATE TO authenticated USING (public.has_permission(auth.uid(),'deposits','edit')) WITH CHECK (public.has_permission(auth.uid(),'deposits','edit'));
CREATE POLICY "Super admins can delete deposit products" ON public.deposit_products
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER trg_deposit_products_updated BEFORE UPDATE ON public.deposit_products
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.deposit_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id),
  member_id uuid NOT NULL REFERENCES public.members(id),
  product_id uuid NOT NULL REFERENCES public.deposit_products(id),
  account_number text NOT NULL,
  deposit_type text NOT NULL CHECK (deposit_type IN ('daily','fixed','recurring')),
  principal_amount numeric(18,2) NOT NULL DEFAULT 0,
  installment_amount numeric(18,2),
  balance numeric(18,2) NOT NULL DEFAULT 0,
  interest_rate numeric(6,2) NOT NULL DEFAULT 0,
  tenure_months integer,
  opened_date date NOT NULL DEFAULT CURRENT_DATE,
  maturity_date date,
  maturity_amount numeric(18,2),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','matured','closed','cancelled','defaulted')),
  closed_date date,
  nominee_name text,
  remarks text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, account_number)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.deposit_accounts TO authenticated;
GRANT ALL ON public.deposit_accounts TO service_role;
ALTER TABLE public.deposit_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view deposit accounts" ON public.deposit_accounts
  FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'deposits','view'));
CREATE POLICY "Staff can create deposit accounts" ON public.deposit_accounts
  FOR INSERT TO authenticated WITH CHECK (public.has_permission(auth.uid(),'deposits','create'));
CREATE POLICY "Staff can update deposit accounts" ON public.deposit_accounts
  FOR UPDATE TO authenticated USING (public.has_permission(auth.uid(),'deposits','edit') OR public.has_permission(auth.uid(),'deposits','approve')) WITH CHECK (public.has_permission(auth.uid(),'deposits','edit') OR public.has_permission(auth.uid(),'deposits','approve'));
CREATE POLICY "Super admins can delete deposit accounts" ON public.deposit_accounts
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER trg_deposit_accounts_updated BEFORE UPDATE ON public.deposit_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.deposit_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id),
  deposit_account_id uuid NOT NULL REFERENCES public.deposit_accounts(id),
  member_id uuid NOT NULL REFERENCES public.members(id),
  txn_number text NOT NULL,
  receipt_number text NOT NULL,
  txn_type text NOT NULL CHECK (txn_type IN ('opening','collection','installment','deposit','interest','maturity','closure','refund','penalty','reversal_debit','reversal_credit')),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  balance_after numeric(18,2) NOT NULL,
  payment_mode text NOT NULL DEFAULT 'cash' CHECK (payment_mode IN ('cash','bank','transfer','adjustment')),
  collector_id uuid REFERENCES public.profiles(id),
  collection_date date,
  txn_date date NOT NULL DEFAULT CURRENT_DATE,
  narration text,
  journal_entry_id uuid REFERENCES public.journal_entries(id),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  is_reversed boolean NOT NULL DEFAULT false,
  reversal_of uuid REFERENCES public.deposit_transactions(id),
  reversed_by uuid,
  reversed_at timestamptz,
  reversal_reason text,
  UNIQUE (society_id, txn_number),
  UNIQUE (society_id, receipt_number)
);
GRANT SELECT ON public.deposit_transactions TO authenticated;
GRANT ALL ON public.deposit_transactions TO service_role;
ALTER TABLE public.deposit_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view deposit transactions" ON public.deposit_transactions
  FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'deposits','view') OR public.has_permission(auth.uid(),'collections','view'));

CREATE TABLE public.collection_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id),
  batch_number text NOT NULL,
  collection_date date NOT NULL DEFAULT CURRENT_DATE,
  collector_id uuid REFERENCES public.profiles(id),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','posted','reconciled','cancelled')),
  cash_total numeric(18,2) NOT NULL DEFAULT 0,
  bank_total numeric(18,2) NOT NULL DEFAULT 0,
  transfer_total numeric(18,2) NOT NULL DEFAULT 0,
  total_amount numeric(18,2) NOT NULL DEFAULT 0,
  remarks text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, batch_number)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.collection_batches TO authenticated;
GRANT ALL ON public.collection_batches TO service_role;
ALTER TABLE public.collection_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view collection batches" ON public.collection_batches
  FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'collections','view'));
CREATE POLICY "Staff can create collection batches" ON public.collection_batches
  FOR INSERT TO authenticated WITH CHECK (public.has_permission(auth.uid(),'collections','create'));
CREATE POLICY "Staff can update collection batches" ON public.collection_batches
  FOR UPDATE TO authenticated USING (public.has_permission(auth.uid(),'collections','edit') OR public.has_permission(auth.uid(),'collections','approve')) WITH CHECK (public.has_permission(auth.uid(),'collections','edit') OR public.has_permission(auth.uid(),'collections','approve'));
CREATE POLICY "Super admins can delete collection batches" ON public.collection_batches
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER trg_collection_batches_updated BEFORE UPDATE ON public.collection_batches
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.loan_repayments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id),
  application_id uuid NOT NULL REFERENCES public.loan_applications(id),
  member_id uuid NOT NULL REFERENCES public.members(id),
  schedule_id uuid REFERENCES public.loan_schedules(id),
  receipt_number text NOT NULL,
  txn_number text NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  principal_component numeric(18,2) NOT NULL DEFAULT 0,
  interest_component numeric(18,2) NOT NULL DEFAULT 0,
  penalty_component numeric(18,2) NOT NULL DEFAULT 0,
  payment_mode text NOT NULL DEFAULT 'cash' CHECK (payment_mode IN ('cash','bank','transfer','adjustment')),
  txn_date date NOT NULL DEFAULT CURRENT_DATE,
  narration text,
  journal_entry_id uuid REFERENCES public.journal_entries(id),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  is_reversed boolean NOT NULL DEFAULT false,
  reversal_of uuid REFERENCES public.loan_repayments(id),
  reversed_by uuid,
  reversed_at timestamptz,
  reversal_reason text,
  UNIQUE (society_id, txn_number),
  UNIQUE (society_id, receipt_number)
);
GRANT SELECT ON public.loan_repayments TO authenticated;
GRANT ALL ON public.loan_repayments TO service_role;
ALTER TABLE public.loan_repayments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view loan repayments" ON public.loan_repayments
  FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'loans','view') OR public.has_permission(auth.uid(),'collections','view'));

-- Demo deposit products for each society.
INSERT INTO public.deposit_products (society_id, product_type, code, name, interest_rate, min_amount, max_amount, min_tenure_months, max_tenure_months, installment_frequency, premature_penalty_rate)
SELECT s.id, v.product_type, v.code, v.name, v.interest_rate, v.min_amount, v.max_amount, v.min_tenure_months, v.max_tenure_months, v.installment_frequency, v.premature_penalty_rate
FROM public.societies s
CROSS JOIN (VALUES
  ('daily','DD001','Daily Deposit - Standard', 5.00::numeric, 10.00::numeric, NULL::numeric, 1, 60, 'daily', 0.00::numeric),
  ('fixed','FD001','Fixed Deposit - 12 Months', 7.50::numeric, 1000.00::numeric, NULL::numeric, 6, 120, 'onetime', 1.00::numeric),
  ('recurring','RD001','Recurring Deposit - Monthly', 6.50::numeric, 100.00::numeric, NULL::numeric, 6, 120, 'monthly', 1.00::numeric)
) AS v(product_type, code, name, interest_rate, min_amount, max_amount, min_tenure_months, max_tenure_months, installment_frequency, premature_penalty_rate)
WHERE NOT EXISTS (
  SELECT 1 FROM public.deposit_products dp WHERE dp.society_id = s.id AND dp.code = v.code
);

CREATE OR REPLACE FUNCTION public.deposit_liability_code(_type text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE _type WHEN 'fixed' THEN '2200' WHEN 'recurring' THEN '2300' ELSE '2100' END
$$;

CREATE OR REPLACE FUNCTION public.open_deposit_account(_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _member uuid := (_payload->>'member_id')::uuid;
  _product public.deposit_products;
  _society uuid;
  _acct uuid;
  _number text;
  _amount numeric(18,2) := COALESCE(NULLIF(_payload->>'amount','')::numeric, 0);
  _installment numeric(18,2) := NULLIF(_payload->>'installment_amount','')::numeric;
  _tenure int;
  _opened date := COALESCE(NULLIF(_payload->>'opened_date','')::date, CURRENT_DATE);
  _maturity date;
  _maturity_amount numeric(18,2);
  _series text;
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_uid,'deposits','create') THEN
    RAISE EXCEPTION 'Not authorised to open deposit accounts';
  END IF;

  SELECT * INTO _product FROM public.deposit_products WHERE id = (_payload->>'product_id')::uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Deposit product not found'; END IF;
  SELECT society_id INTO _society FROM public.members WHERE id = _member;
  IF _society IS NULL THEN RAISE EXCEPTION 'Member not found'; END IF;
  IF _product.society_id <> _society THEN RAISE EXCEPTION 'Product and member belong to different societies'; END IF;

  _tenure := COALESCE(NULLIF(_payload->>'tenure_months','')::int, _product.min_tenure_months, 12);
  IF _product.min_tenure_months IS NOT NULL AND _tenure < _product.min_tenure_months THEN
    RAISE EXCEPTION 'Tenure is below product minimum of % months', _product.min_tenure_months;
  END IF;
  IF _product.max_tenure_months IS NOT NULL AND _tenure > _product.max_tenure_months THEN
    RAISE EXCEPTION 'Tenure exceeds product maximum of % months', _product.max_tenure_months;
  END IF;

  IF _product.product_type = 'fixed' THEN
    IF _amount < _product.min_amount THEN RAISE EXCEPTION 'Amount is below product minimum of %', _product.min_amount; END IF;
    _maturity := (_opened + (_tenure || ' months')::interval)::date;
    _maturity_amount := round(_amount + (_amount * _product.interest_rate / 100 * _tenure / 12), 2);
    _series := 'fixed_deposit';
  ELSIF _product.product_type = 'recurring' THEN
    _installment := COALESCE(_installment, _amount);
    IF _installment < _product.min_amount THEN RAISE EXCEPTION 'Installment is below product minimum of %', _product.min_amount; END IF;
    _amount := 0;
    _maturity := (_opened + (_tenure || ' months')::interval)::date;
    _maturity_amount := round((_installment * _tenure) + (_installment * _tenure * (_tenure + 1) / 2 * _product.interest_rate / 100 / 12), 2);
    _series := 'recurring_deposit';
  ELSE
    IF _amount > 0 AND _amount < _product.min_amount THEN RAISE EXCEPTION 'Amount is below product minimum of %', _product.min_amount; END IF;
    _maturity := CASE WHEN _tenure > 0 THEN (_opened + (_tenure || ' months')::interval)::date ELSE NULL END;
    _maturity_amount := NULL;
    _series := 'daily_deposit';
  END IF;

  _number := public.next_series_number(_society, _series);

  INSERT INTO public.deposit_accounts (society_id, member_id, product_id, account_number, deposit_type,
    principal_amount, installment_amount, balance, interest_rate, tenure_months, opened_date, maturity_date,
    maturity_amount, nominee_name, remarks, created_by)
  VALUES (_society, _member, _product.id, _number, _product.product_type, _amount, _installment,
    0, _product.interest_rate, _tenure, _opened, _maturity, _maturity_amount,
    NULLIF(_payload->>'nominee_name',''), NULLIF(_payload->>'remarks',''), _uid)
  RETURNING id INTO _acct;

  IF _amount > 0 THEN
    PERFORM public.post_deposit_transaction(jsonb_build_object(
      'deposit_account_id', _acct::text,
      'txn_type', 'opening',
      'amount', _amount,
      'payment_mode', COALESCE(_payload->>'payment_mode','cash'),
      'txn_date', _opened::text,
      'collection_date', _opened::text,
      'narration', 'Opening deposit'
    ));
  END IF;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, record_id, description, new_value)
  VALUES (_uid, (SELECT full_name FROM public.profiles WHERE id = _uid), 'create', 'deposits', _acct::text,
    'Opened deposit account ' || _number, _payload);

  RETURN jsonb_build_object('id', _acct, 'account_number', _number, 'maturity_date', _maturity, 'maturity_amount', _maturity_amount);
END $$;

CREATE OR REPLACE FUNCTION public.post_deposit_transaction(_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _acct public.deposit_accounts;
  _type text := _payload->>'txn_type';
  _amount numeric(18,2) := (_payload->>'amount')::numeric;
  _mode text := COALESCE(_payload->>'payment_mode','cash');
  _date date := COALESCE(NULLIF(_payload->>'txn_date','')::date, CURRENT_DATE);
  _collection_date date := COALESCE(NULLIF(_payload->>'collection_date','')::date, _date);
  _new numeric(18,2);
  _txn uuid;
  _txn_no text;
  _receipt text;
  _je uuid;
  _is_credit boolean;
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_uid,'deposits','create') THEN
    RAISE EXCEPTION 'Not authorised to record deposit transactions';
  END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero'; END IF;

  SELECT * INTO _acct FROM public.deposit_accounts WHERE id = (_payload->>'deposit_account_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Deposit account not found'; END IF;
  IF _acct.status <> 'active' AND _type NOT IN ('maturity','closure','refund') THEN
    RAISE EXCEPTION 'Deposit account is not active';
  END IF;

  _is_credit := _type IN ('opening','collection','installment','deposit','interest','reversal_credit');
  IF _is_credit THEN
    _new := _acct.balance + _amount;
  ELSE
    IF _acct.balance < _amount THEN RAISE EXCEPTION 'Insufficient deposit balance (available %)', _acct.balance; END IF;
    _new := _acct.balance - _amount;
  END IF;

  _txn_no := public.next_series_number(_acct.society_id,'deposit_txn');
  _receipt := public.next_series_number(_acct.society_id,'receipt');

  IF _type = 'interest' THEN
    _je := public.post_journal(_acct.society_id, _date, COALESCE(_payload->>'narration','Deposit interest posting'), 'deposits', _txn_no,
      jsonb_build_array(
        jsonb_build_object('code','5100','debit',_amount,'credit',0),
        jsonb_build_object('code',public.deposit_liability_code(_acct.deposit_type),'credit',_amount,'debit',0,'member_id',_acct.member_id::text)));
  ELSIF _is_credit THEN
    _je := public.post_journal(_acct.society_id, _date, COALESCE(_payload->>'narration','Deposit collection'), 'deposits', _txn_no,
      jsonb_build_array(
        jsonb_build_object('code',public.cash_or_bank_code(_mode),'debit',_amount,'credit',0),
        jsonb_build_object('code',public.deposit_liability_code(_acct.deposit_type),'credit',_amount,'debit',0,'member_id',_acct.member_id::text)));
  ELSE
    _je := public.post_journal(_acct.society_id, _date, COALESCE(_payload->>'narration','Deposit payout'), 'deposits', _txn_no,
      jsonb_build_array(
        jsonb_build_object('code',public.deposit_liability_code(_acct.deposit_type),'debit',_amount,'credit',0,'member_id',_acct.member_id::text),
        jsonb_build_object('code',public.cash_or_bank_code(_mode),'credit',_amount,'debit',0)));
  END IF;

  UPDATE public.deposit_accounts
  SET balance = _new,
      status = CASE WHEN _type IN ('maturity','closure','refund') AND _new = 0 THEN 'closed' ELSE status END,
      closed_date = CASE WHEN _type IN ('maturity','closure','refund') AND _new = 0 THEN _date ELSE closed_date END
  WHERE id = _acct.id;

  INSERT INTO public.deposit_transactions (society_id, deposit_account_id, member_id, txn_number, receipt_number,
    txn_type, amount, balance_after, payment_mode, collector_id, collection_date, txn_date, narration, journal_entry_id, created_by)
  VALUES (_acct.society_id, _acct.id, _acct.member_id, _txn_no, _receipt, _type, _amount, _new, _mode,
    NULLIF(_payload->>'collector_id','')::uuid, _collection_date, _date, NULLIF(_payload->>'narration',''), _je, _uid)
  RETURNING id INTO _txn;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, record_id, description, new_value)
  VALUES (_uid, (SELECT full_name FROM public.profiles WHERE id=_uid), _type, 'deposits', _txn::text,
    'Deposit transaction ' || _txn_no || ' / receipt ' || _receipt, _payload);

  RETURN jsonb_build_object('id', _txn, 'txn_number', _txn_no, 'receipt_number', _receipt, 'balance', _new);
END $$;

CREATE OR REPLACE FUNCTION public.reverse_deposit_transaction(_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _src public.deposit_transactions;
  _acct public.deposit_accounts;
  _reason text := NULLIF(_payload->>'reason','');
  _date date := COALESCE(NULLIF(_payload->>'txn_date','')::date, CURRENT_DATE);
  _new numeric(18,2);
  _type text;
  _txn uuid;
  _txn_no text;
  _receipt text;
  _je uuid;
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_uid,'deposits','approve') THEN
    RAISE EXCEPTION 'Not authorised to reverse deposit transactions';
  END IF;
  IF _reason IS NULL THEN RAISE EXCEPTION 'A reason is required for every reversal'; END IF;

  SELECT * INTO _src FROM public.deposit_transactions WHERE id = (_payload->>'transaction_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found'; END IF;
  IF _src.is_reversed THEN RAISE EXCEPTION 'Transaction % is already reversed', _src.txn_number; END IF;
  IF _src.reversal_of IS NOT NULL THEN RAISE EXCEPTION 'A reversal entry cannot itself be reversed'; END IF;

  SELECT * INTO _acct FROM public.deposit_accounts WHERE id = _src.deposit_account_id FOR UPDATE;
  IF _src.txn_type IN ('opening','collection','installment','deposit','interest','reversal_credit') THEN
    IF _acct.balance < _src.amount THEN RAISE EXCEPTION 'Cannot reverse: balance (%) is lower than amount', _acct.balance; END IF;
    _new := _acct.balance - _src.amount;
    _type := 'reversal_debit';
  ELSE
    _new := _acct.balance + _src.amount;
    _type := 'reversal_credit';
  END IF;

  UPDATE public.deposit_accounts SET balance = _new, status = CASE WHEN status = 'closed' THEN 'active' ELSE status END WHERE id = _acct.id;
  _txn_no := public.next_series_number(_acct.society_id,'deposit_txn');
  _receipt := public.next_series_number(_acct.society_id,'receipt');
  IF _src.journal_entry_id IS NOT NULL THEN
    _je := public.reverse_journal(_src.journal_entry_id, _date, 'Reversal of ' || _src.txn_number || ' — ' || _reason);
  END IF;

  INSERT INTO public.deposit_transactions (society_id, deposit_account_id, member_id, txn_number, receipt_number,
    txn_type, amount, balance_after, payment_mode, collector_id, collection_date, txn_date, narration, journal_entry_id,
    created_by, reversal_of, reversal_reason)
  VALUES (_acct.society_id, _acct.id, _acct.member_id, _txn_no, _receipt, _type, _src.amount, _new, _src.payment_mode,
    _src.collector_id, _date, _date, 'Reversal of ' || _src.txn_number || ' — ' || _reason, _je, _uid, _src.id, _reason)
  RETURNING id INTO _txn;

  UPDATE public.deposit_transactions
  SET is_reversed = true, reversed_by = _uid, reversed_at = now(), reversal_reason = _reason
  WHERE id = _src.id;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, record_id, description, old_value, new_value)
  VALUES (_uid, (SELECT full_name FROM public.profiles WHERE id=_uid), 'reverse', 'deposits', _src.id::text,
    'Reversed deposit transaction ' || _src.txn_number, to_jsonb(_src),
    jsonb_build_object('reversal_txn', _txn_no, 'receipt_number', _receipt, 'reason', _reason, 'balance_after', _new));

  RETURN jsonb_build_object('id', _txn, 'txn_number', _txn_no, 'receipt_number', _receipt, 'balance', _new);
END $$;

CREATE OR REPLACE FUNCTION public.record_loan_repayment(_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _app public.loan_applications;
  _amount numeric(18,2) := (_payload->>'amount')::numeric;
  _mode text := COALESCE(_payload->>'payment_mode','cash');
  _date date := COALESCE(NULLIF(_payload->>'txn_date','')::date, CURRENT_DATE);
  _remaining numeric(18,2);
  _schedule public.loan_schedules;
  _due numeric(18,2);
  _applied numeric(18,2);
  _principal numeric(18,2);
  _interest numeric(18,2);
  _principal_total numeric(18,2) := 0;
  _interest_total numeric(18,2) := 0;
  _txn uuid;
  _txn_no text;
  _receipt text;
  _je uuid;
BEGIN
  IF _uid IS NULL OR NOT (public.has_permission(_uid,'loans','create') OR public.has_permission(_uid,'collections','create')) THEN
    RAISE EXCEPTION 'Not authorised to record loan collections';
  END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero'; END IF;

  SELECT * INTO _app FROM public.loan_applications WHERE id = (_payload->>'application_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Loan application not found'; END IF;
  IF _app.status NOT IN ('approved','disbursed') THEN RAISE EXCEPTION 'Loan is not approved for collections'; END IF;

  _remaining := _amount;
  FOR _schedule IN
    SELECT * FROM public.loan_schedules
    WHERE application_id = _app.id AND status <> 'paid'
    ORDER BY installment_no
    FOR UPDATE
  LOOP
    EXIT WHEN _remaining <= 0;
    _due := _schedule.total_due - _schedule.paid_amount;
    IF _due <= 0 THEN CONTINUE; END IF;
    _applied := LEAST(_remaining, _due);
    _principal := round(_applied * (_schedule.principal / NULLIF(_schedule.total_due,0)), 2);
    _interest := _applied - _principal;
    _principal_total := _principal_total + _principal;
    _interest_total := _interest_total + _interest;
    UPDATE public.loan_schedules
      SET paid_amount = paid_amount + _applied,
          status = CASE WHEN paid_amount + _applied >= total_due THEN 'paid' ELSE 'partial' END
      WHERE id = _schedule.id;
    _remaining := _remaining - _applied;
  END LOOP;

  IF _remaining > 0 THEN
    _principal_total := _principal_total + _remaining;
  END IF;

  _txn_no := public.next_series_number(_app.society_id,'loan_repayment');
  _receipt := public.next_series_number(_app.society_id,'receipt');
  _je := public.post_journal(_app.society_id, _date, COALESCE(_payload->>'narration','Loan repayment collection'), 'loans', _txn_no,
    jsonb_build_array(
      jsonb_build_object('code',public.cash_or_bank_code(_mode),'debit',_amount,'credit',0),
      jsonb_build_object('code','1200','credit',_principal_total,'debit',0,'member_id',_app.member_id::text),
      jsonb_build_object('code','4000','credit',_interest_total,'debit',0,'member_id',_app.member_id::text)));

  INSERT INTO public.loan_repayments (society_id, application_id, member_id, schedule_id, receipt_number, txn_number,
    amount, principal_component, interest_component, payment_mode, txn_date, narration, journal_entry_id, created_by)
  VALUES (_app.society_id, _app.id, _app.member_id,
    NULLIF(_payload->>'schedule_id','')::uuid, _receipt, _txn_no, _amount, _principal_total, _interest_total,
    _mode, _date, NULLIF(_payload->>'narration',''), _je, _uid)
  RETURNING id INTO _txn;

  IF NOT EXISTS (SELECT 1 FROM public.loan_schedules WHERE application_id = _app.id AND status <> 'paid') THEN
    UPDATE public.loan_applications SET status = 'closed' WHERE id = _app.id;
  END IF;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, record_id, description, new_value)
  VALUES (_uid, (SELECT full_name FROM public.profiles WHERE id=_uid), 'create', 'loans', _txn::text,
    'Loan repayment ' || _txn_no || ' / receipt ' || _receipt, _payload);

  RETURN jsonb_build_object('id', _txn, 'txn_number', _txn_no, 'receipt_number', _receipt,
    'principal_component', _principal_total, 'interest_component', _interest_total);
END $$;

REVOKE ALL ON FUNCTION public.deposit_liability_code(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.open_deposit_account(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.post_deposit_transaction(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reverse_deposit_transaction(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_loan_repayment(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_deposit_account(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.post_deposit_transaction(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_deposit_transaction(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_loan_repayment(jsonb) TO authenticated;