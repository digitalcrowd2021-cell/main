
-- ============ CHART OF ACCOUNTS ============
CREATE TABLE public.account_heads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('asset','liability','equity','income','expense')),
  parent_id uuid REFERENCES public.account_heads(id),
  is_cash boolean NOT NULL DEFAULT false,
  is_bank boolean NOT NULL DEFAULT false,
  is_system boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, code)
);
GRANT SELECT, INSERT, UPDATE ON public.account_heads TO authenticated;
GRANT ALL ON public.account_heads TO service_role;
ALTER TABLE public.account_heads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "accounts_view" ON public.account_heads FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'accounting','view'));
CREATE POLICY "accounts_create" ON public.account_heads FOR INSERT TO authenticated WITH CHECK (public.has_permission(auth.uid(),'accounting','create'));
CREATE POLICY "accounts_edit" ON public.account_heads FOR UPDATE TO authenticated USING (public.has_permission(auth.uid(),'accounting','edit'));
CREATE TRIGGER trg_account_heads_updated BEFORE UPDATE ON public.account_heads FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ JOURNAL ============
CREATE TABLE public.journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  voucher_number text NOT NULL,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  narration text,
  module text NOT NULL DEFAULT 'manual',
  reference_id text,
  amount numeric(18,2) NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, voucher_number)
);
CREATE TABLE public.journal_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.account_heads(id),
  member_id uuid REFERENCES public.members(id),
  debit numeric(18,2) NOT NULL DEFAULT 0,
  credit numeric(18,2) NOT NULL DEFAULT 0,
  narration text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_journal_lines_entry ON public.journal_lines(entry_id);
CREATE INDEX idx_journal_entries_date ON public.journal_entries(entry_date);
GRANT SELECT ON public.journal_entries TO authenticated;
GRANT SELECT ON public.journal_lines TO authenticated;
GRANT ALL ON public.journal_entries TO service_role;
GRANT ALL ON public.journal_lines TO service_role;
ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "journal_view" ON public.journal_entries FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'accounting','view'));
CREATE POLICY "journal_lines_view" ON public.journal_lines FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'accounting','view'));

-- ============ SHARE CAPITAL ============
ALTER TABLE public.share_accounts ADD COLUMN IF NOT EXISTS opened_date date NOT NULL DEFAULT CURRENT_DATE;

CREATE TABLE public.share_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  share_account_id uuid NOT NULL REFERENCES public.share_accounts(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id),
  txn_number text NOT NULL,
  receipt_number text,
  txn_type text NOT NULL CHECK (txn_type IN ('purchase','transfer_in','transfer_out','refund','cancellation')),
  shares_count integer NOT NULL,
  share_value numeric(18,2) NOT NULL,
  amount numeric(18,2) NOT NULL,
  balance_shares integer NOT NULL DEFAULT 0,
  payment_mode text NOT NULL DEFAULT 'cash' CHECK (payment_mode IN ('cash','bank','adjustment')),
  counterparty_member_id uuid REFERENCES public.members(id),
  txn_date date NOT NULL DEFAULT CURRENT_DATE,
  remarks text,
  journal_entry_id uuid REFERENCES public.journal_entries(id),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_share_txn_member ON public.share_transactions(member_id, txn_date);
GRANT SELECT ON public.share_transactions TO authenticated;
GRANT ALL ON public.share_transactions TO service_role;
ALTER TABLE public.share_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "share_txn_view" ON public.share_transactions FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'share_capital','view'));

CREATE TABLE public.share_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id),
  share_account_id uuid NOT NULL REFERENCES public.share_accounts(id) ON DELETE CASCADE,
  certificate_number text NOT NULL,
  shares_from integer NOT NULL,
  shares_to integer NOT NULL,
  shares_count integer NOT NULL,
  face_value numeric(18,2) NOT NULL,
  total_value numeric(18,2) NOT NULL,
  issued_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','transferred','cancelled')),
  transaction_id uuid REFERENCES public.share_transactions(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, certificate_number)
);
GRANT SELECT ON public.share_certificates TO authenticated;
GRANT ALL ON public.share_certificates TO service_role;
ALTER TABLE public.share_certificates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "share_cert_view" ON public.share_certificates FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'share_capital','view'));

-- ============ SAVINGS ============
CREATE TABLE public.savings_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  savings_account_id uuid NOT NULL REFERENCES public.savings_accounts(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id),
  txn_number text NOT NULL,
  receipt_number text NOT NULL,
  txn_type text NOT NULL CHECK (txn_type IN ('deposit','withdrawal','transfer_in','transfer_out','interest','charge')),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  balance_after numeric(18,2) NOT NULL,
  payment_mode text NOT NULL DEFAULT 'cash' CHECK (payment_mode IN ('cash','bank','transfer','adjustment')),
  counterparty_account_id uuid REFERENCES public.savings_accounts(id),
  txn_date date NOT NULL DEFAULT CURRENT_DATE,
  narration text,
  journal_entry_id uuid REFERENCES public.journal_entries(id),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_savings_txn_account ON public.savings_transactions(savings_account_id, txn_date);
GRANT SELECT ON public.savings_transactions TO authenticated;
GRANT ALL ON public.savings_transactions TO service_role;
ALTER TABLE public.savings_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "savings_txn_view" ON public.savings_transactions FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'savings','view'));

-- ============ LOANS ============
CREATE TABLE public.loan_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id),
  product_id uuid NOT NULL REFERENCES public.loan_products(id),
  application_number text NOT NULL,
  requested_amount numeric(18,2) NOT NULL CHECK (requested_amount > 0),
  approved_amount numeric(18,2),
  tenure_months integer NOT NULL CHECK (tenure_months > 0),
  interest_rate numeric(6,2) NOT NULL,
  interest_method text NOT NULL DEFAULT 'flat' CHECK (interest_method IN ('flat','reducing')),
  purpose text,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft','submitted','under_review','approved','rejected','disbursed','closed')),
  applied_date date NOT NULL DEFAULT CURRENT_DATE,
  first_due_date date,
  decided_by uuid,
  decided_at timestamptz,
  decision_remarks text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, application_number)
);
GRANT SELECT, INSERT, UPDATE ON public.loan_applications TO authenticated;
GRANT ALL ON public.loan_applications TO service_role;
ALTER TABLE public.loan_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "loans_view" ON public.loan_applications FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'loans','view'));
CREATE POLICY "loans_create" ON public.loan_applications FOR INSERT TO authenticated WITH CHECK (public.has_permission(auth.uid(),'loans','create'));
CREATE POLICY "loans_edit" ON public.loan_applications FOR UPDATE TO authenticated USING (public.has_permission(auth.uid(),'loans','edit'));
CREATE TRIGGER trg_loan_applications_updated BEFORE UPDATE ON public.loan_applications FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.loan_guarantors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  member_id uuid REFERENCES public.members(id),
  full_name text NOT NULL,
  relationship text,
  mobile text,
  address text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.loan_guarantors TO authenticated;
GRANT ALL ON public.loan_guarantors TO service_role;
ALTER TABLE public.loan_guarantors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "guarantors_view" ON public.loan_guarantors FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'loans','view'));
CREATE POLICY "guarantors_write" ON public.loan_guarantors FOR ALL TO authenticated USING (public.has_permission(auth.uid(),'loans','edit')) WITH CHECK (public.has_permission(auth.uid(),'loans','edit'));

CREATE TABLE public.loan_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  doc_type text NOT NULL,
  party text NOT NULL DEFAULT 'borrower' CHECK (party IN ('borrower','guarantor')),
  reference text,
  file_path text,
  file_name text,
  is_received boolean NOT NULL DEFAULT false,
  remarks text,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.loan_documents TO authenticated;
GRANT ALL ON public.loan_documents TO service_role;
ALTER TABLE public.loan_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "loan_docs_view" ON public.loan_documents FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'loans','view'));
CREATE POLICY "loan_docs_write" ON public.loan_documents FOR ALL TO authenticated USING (public.has_permission(auth.uid(),'loans','edit')) WITH CHECK (public.has_permission(auth.uid(),'loans','edit'));

CREATE TABLE public.loan_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  installment_no integer NOT NULL,
  due_date date NOT NULL,
  principal numeric(18,2) NOT NULL,
  interest numeric(18,2) NOT NULL,
  total_due numeric(18,2) NOT NULL,
  outstanding numeric(18,2) NOT NULL,
  paid_amount numeric(18,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','partial','paid','overdue')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (application_id, installment_no)
);
GRANT SELECT ON public.loan_schedules TO authenticated;
GRANT ALL ON public.loan_schedules TO service_role;
ALTER TABLE public.loan_schedules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "loan_sched_view" ON public.loan_schedules FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'loans','view'));

-- ============ NUMBERING SERIES ============
INSERT INTO public.numbering_series (society_id, series_key, label, prefix, next_number, padding)
SELECT '11111111-1111-1111-1111-111111111111', k.key, k.label, k.prefix, 1, 6
FROM (VALUES
  ('share','Share Account','SHR/'),
  ('share_txn','Share Transaction','STX/'),
  ('certificate','Share Certificate','CERT/'),
  ('savings_txn','Savings Transaction','STR/'),
  ('journal','Journal Voucher','JV/'),
  ('loan_app','Loan Application','LA/')
) AS k(key,label,prefix)
WHERE NOT EXISTS (SELECT 1 FROM public.numbering_series ns WHERE ns.society_id='11111111-1111-1111-1111-111111111111' AND ns.series_key=k.key);

-- ============ CHART OF ACCOUNTS SEED ============
INSERT INTO public.account_heads (society_id, code, name, account_type, is_cash, is_bank, is_system) VALUES
('11111111-1111-1111-1111-111111111111','1000','Cash in Hand','asset',true,false,true),
('11111111-1111-1111-1111-111111111111','1010','Bank Account','asset',false,true,true),
('11111111-1111-1111-1111-111111111111','1200','Loans to Members','asset',false,false,true),
('11111111-1111-1111-1111-111111111111','1300','Interest Receivable','asset',false,false,true),
('11111111-1111-1111-1111-111111111111','2000','Member Savings Deposits','liability',false,false,true),
('11111111-1111-1111-1111-111111111111','2100','Fixed Deposits','liability',false,false,true),
('11111111-1111-1111-1111-111111111111','2200','Recurring Deposits','liability',false,false,true),
('11111111-1111-1111-1111-111111111111','3000','Share Capital','equity',false,false,true),
('11111111-1111-1111-1111-111111111111','3100','Reserve Fund','equity',false,false,true),
('11111111-1111-1111-1111-111111111111','4000','Interest Income on Loans','income',false,false,true),
('11111111-1111-1111-1111-111111111111','4100','Fees and Charges','income',false,false,true),
('11111111-1111-1111-1111-111111111111','5000','Interest Expense on Deposits','expense',false,false,true),
('11111111-1111-1111-1111-111111111111','5100','Operating Expenses','expense',false,false,true);

-- ============ CORE POSTING FUNCTION ============
CREATE OR REPLACE FUNCTION public.post_journal(
  _society_id uuid, _entry_date date, _narration text, _module text, _reference_id text, _lines jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _entry uuid; _voucher text; _line jsonb; _dr numeric(18,2) := 0; _cr numeric(18,2) := 0;
BEGIN
  FOR _line IN SELECT * FROM jsonb_array_elements(_lines) LOOP
    _dr := _dr + COALESCE((_line->>'debit')::numeric, 0);
    _cr := _cr + COALESCE((_line->>'credit')::numeric, 0);
  END LOOP;
  IF round(_dr,2) <> round(_cr,2) THEN
    RAISE EXCEPTION 'Journal not balanced: debit % vs credit %', _dr, _cr;
  END IF;

  _voucher := public.next_series_number(_society_id, 'journal');
  INSERT INTO public.journal_entries (society_id, voucher_number, entry_date, narration, module, reference_id, amount, created_by)
  VALUES (_society_id, _voucher, COALESCE(_entry_date, CURRENT_DATE), _narration, COALESCE(_module,'manual'), _reference_id, _dr, auth.uid())
  RETURNING id INTO _entry;

  FOR _line IN SELECT * FROM jsonb_array_elements(_lines) LOOP
    INSERT INTO public.journal_lines (entry_id, account_id, member_id, debit, credit, narration)
    VALUES (_entry,
      (SELECT id FROM public.account_heads WHERE society_id = _society_id AND code = _line->>'code'),
      NULLIF(_line->>'member_id','')::uuid,
      COALESCE((_line->>'debit')::numeric,0), COALESCE((_line->>'credit')::numeric,0), _line->>'narration');
  END LOOP;
  RETURN _entry;
END $$;

CREATE OR REPLACE FUNCTION public.cash_or_bank_code(_mode text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT CASE WHEN _mode = 'bank' THEN '1010' ELSE '1000' END $$;

-- ============ SHARE CAPITAL FUNCTIONS ============
CREATE OR REPLACE FUNCTION public.record_share_transaction(_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _society uuid := '11111111-1111-1111-1111-111111111111';
  _type text := _payload->>'txn_type';
  _member uuid := (_payload->>'member_id')::uuid;
  _to_member uuid := NULLIF(_payload->>'counterparty_member_id','')::uuid;
  _count integer := COALESCE((_payload->>'shares_count')::int, 0);
  _value numeric(18,2) := COALESCE((_payload->>'share_value')::numeric, 100);
  _mode text := COALESCE(_payload->>'payment_mode','cash');
  _date date := COALESCE(NULLIF(_payload->>'txn_date','')::date, CURRENT_DATE);
  _amount numeric(18,2);
  _acct public.share_accounts; _dest public.share_accounts;
  _txn uuid; _je uuid; _txn_no text; _cert text; _from int;
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_uid,'share_capital','create') THEN
    RAISE EXCEPTION 'Not authorised to record share transactions';
  END IF;
  IF _count <= 0 THEN RAISE EXCEPTION 'Share count must be greater than zero'; END IF;
  SELECT s.society_id INTO _society FROM public.members s WHERE s.id = _member;
  _amount := _count * _value;

  SELECT * INTO _acct FROM public.share_accounts WHERE member_id = _member LIMIT 1;
  IF NOT FOUND THEN
    INSERT INTO public.share_accounts (member_id, account_number, shares_count, share_value, total_amount, status, opened_date)
    VALUES (_member, public.next_series_number(_society,'share'), 0, _value, 0, 'active', _date)
    RETURNING * INTO _acct;
  END IF;

  _txn_no := public.next_series_number(_society,'share_txn');

  IF _type = 'purchase' THEN
    _je := public.post_journal(_society, _date, 'Share capital received', 'share_capital', _txn_no,
      jsonb_build_array(
        jsonb_build_object('code', public.cash_or_bank_code(_mode), 'debit', _amount, 'credit', 0),
        jsonb_build_object('code','3000','credit', _amount, 'debit', 0, 'member_id', _member::text)));
    UPDATE public.share_accounts SET shares_count = shares_count + _count,
      total_amount = (shares_count + _count) * _value, share_value = _value WHERE id = _acct.id
      RETURNING * INTO _acct;
    _from := _acct.shares_count - _count + 1;
    _cert := public.next_series_number(_society,'certificate');

  ELSIF _type IN ('refund','cancellation') THEN
    IF _acct.shares_count < _count THEN RAISE EXCEPTION 'Member holds only % shares', _acct.shares_count; END IF;
    _je := public.post_journal(_society, _date, 'Share refund / cancellation', 'share_capital', _txn_no,
      jsonb_build_array(
        jsonb_build_object('code','3000','debit', _amount, 'credit', 0, 'member_id', _member::text),
        jsonb_build_object('code', public.cash_or_bank_code(_mode), 'credit', _amount, 'debit', 0)));
    UPDATE public.share_accounts SET shares_count = shares_count - _count,
      total_amount = (shares_count - _count) * _value WHERE id = _acct.id RETURNING * INTO _acct;
    UPDATE public.share_certificates SET status = 'cancelled'
      WHERE share_account_id = _acct.id AND status = 'active' AND shares_from > _acct.shares_count;

  ELSIF _type = 'transfer_out' THEN
    IF _to_member IS NULL THEN RAISE EXCEPTION 'Select the member receiving the shares'; END IF;
    IF _acct.shares_count < _count THEN RAISE EXCEPTION 'Member holds only % shares', _acct.shares_count; END IF;
    SELECT * INTO _dest FROM public.share_accounts WHERE member_id = _to_member LIMIT 1;
    IF NOT FOUND THEN
      INSERT INTO public.share_accounts (member_id, account_number, shares_count, share_value, total_amount, status, opened_date)
      VALUES (_to_member, public.next_series_number(_society,'share'), 0, _value, 0, 'active', _date)
      RETURNING * INTO _dest;
    END IF;
    UPDATE public.share_accounts SET shares_count = shares_count - _count,
      total_amount = (shares_count - _count) * _value WHERE id = _acct.id RETURNING * INTO _acct;
    UPDATE public.share_accounts SET shares_count = shares_count + _count,
      total_amount = (shares_count + _count) * _value WHERE id = _dest.id RETURNING * INTO _dest;
    UPDATE public.share_certificates SET status = 'transferred'
      WHERE share_account_id = _acct.id AND status = 'active' AND shares_from > _acct.shares_count;

    INSERT INTO public.share_transactions (society_id, share_account_id, member_id, txn_number, txn_type,
      shares_count, share_value, amount, balance_shares, payment_mode, counterparty_member_id, txn_date, remarks, created_by)
    VALUES (_society, _dest.id, _to_member, public.next_series_number(_society,'share_txn'), 'transfer_in',
      _count, _value, _amount, _dest.shares_count, 'adjustment', _member, _date, _payload->>'remarks', _uid);

    _cert := public.next_series_number(_society,'certificate');
    INSERT INTO public.share_certificates (society_id, member_id, share_account_id, certificate_number,
      shares_from, shares_to, shares_count, face_value, total_value, issued_date)
    VALUES (_society, _to_member, _dest.id, _cert, _dest.shares_count - _count + 1, _dest.shares_count, _count, _value, _amount, _date);
    _cert := NULL;
  ELSE
    RAISE EXCEPTION 'Unsupported share transaction type %', _type;
  END IF;

  INSERT INTO public.share_transactions (society_id, share_account_id, member_id, txn_number, receipt_number, txn_type,
    shares_count, share_value, amount, balance_shares, payment_mode, counterparty_member_id, txn_date, remarks, journal_entry_id, created_by)
  VALUES (_society, _acct.id, _member, _txn_no,
    CASE WHEN _type = 'purchase' THEN public.next_series_number(_society,'receipt') ELSE NULL END,
    _type, _count, _value, _amount, _acct.shares_count, _mode, _to_member, _date, _payload->>'remarks', _je, _uid)
  RETURNING id INTO _txn;

  IF _cert IS NOT NULL THEN
    INSERT INTO public.share_certificates (society_id, member_id, share_account_id, certificate_number,
      shares_from, shares_to, shares_count, face_value, total_value, issued_date, transaction_id)
    VALUES (_society, _member, _acct.id, _cert, _from, _acct.shares_count, _count, _value, _amount, _date, _txn);
  END IF;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, record_id, description, new_value)
  VALUES (_uid, (SELECT full_name FROM public.profiles WHERE id=_uid), _type, 'share_capital', _txn::text,
    'Share ' || _type || ' of ' || _count || ' shares', _payload);

  RETURN jsonb_build_object('id', _txn, 'txn_number', _txn_no, 'certificate_number', _cert, 'balance_shares', _acct.shares_count);
END $$;

-- ============ SAVINGS FUNCTIONS ============
CREATE OR REPLACE FUNCTION public.open_savings_account(_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid(); _society uuid; _member uuid := (_payload->>'member_id')::uuid;
  _acct uuid; _number text;
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_uid,'savings','create') THEN
    RAISE EXCEPTION 'Not authorised to open savings accounts';
  END IF;
  SELECT society_id INTO _society FROM public.members WHERE id = _member;
  IF _society IS NULL THEN RAISE EXCEPTION 'Member not found'; END IF;
  _number := public.next_series_number(_society,'savings');

  INSERT INTO public.savings_accounts (member_id, account_number, balance, interest_rate, status, opened_date)
  VALUES (_member, _number, 0, COALESCE((_payload->>'interest_rate')::numeric, 4),
    'active', COALESCE(NULLIF(_payload->>'opened_date','')::date, CURRENT_DATE))
  RETURNING id INTO _acct;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, record_id, description, new_value)
  VALUES (_uid, (SELECT full_name FROM public.profiles WHERE id=_uid), 'create', 'savings', _acct::text,
    'Opened savings account ' || _number, _payload);

  IF COALESCE((_payload->>'opening_amount')::numeric, 0) > 0 THEN
    PERFORM public.post_savings_transaction(jsonb_build_object(
      'savings_account_id', _acct::text, 'txn_type','deposit',
      'amount', _payload->>'opening_amount', 'payment_mode', COALESCE(_payload->>'payment_mode','cash'),
      'narration','Opening deposit'));
  END IF;

  RETURN jsonb_build_object('id', _acct, 'account_number', _number);
END $$;

CREATE OR REPLACE FUNCTION public.post_savings_transaction(_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid(); _society uuid;
  _acct public.savings_accounts; _dest public.savings_accounts;
  _type text := _payload->>'txn_type';
  _amount numeric(18,2) := (_payload->>'amount')::numeric;
  _mode text := COALESCE(_payload->>'payment_mode','cash');
  _date date := COALESCE(NULLIF(_payload->>'txn_date','')::date, CURRENT_DATE);
  _je uuid; _txn uuid; _txn_no text; _receipt text; _new numeric(18,2);
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_uid,'savings','create') THEN
    RAISE EXCEPTION 'Not authorised to record savings transactions';
  END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero'; END IF;

  SELECT * INTO _acct FROM public.savings_accounts WHERE id = (_payload->>'savings_account_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Savings account not found'; END IF;
  IF _acct.status <> 'active' THEN RAISE EXCEPTION 'Savings account is not active'; END IF;
  SELECT society_id INTO _society FROM public.members WHERE id = _acct.member_id;

  _txn_no := public.next_series_number(_society,'savings_txn');
  _receipt := public.next_series_number(_society,'receipt');

  IF _type IN ('deposit','interest') THEN
    _new := _acct.balance + _amount;
    _je := public.post_journal(_society, _date, COALESCE(_payload->>'narration','Savings deposit'), 'savings', _txn_no,
      CASE WHEN _type = 'interest' THEN
        jsonb_build_array(
          jsonb_build_object('code','5000','debit',_amount,'credit',0),
          jsonb_build_object('code','2000','credit',_amount,'debit',0,'member_id',_acct.member_id::text))
      ELSE
        jsonb_build_array(
          jsonb_build_object('code', public.cash_or_bank_code(_mode),'debit',_amount,'credit',0),
          jsonb_build_object('code','2000','credit',_amount,'debit',0,'member_id',_acct.member_id::text))
      END);
  ELSIF _type IN ('withdrawal','charge') THEN
    IF _acct.balance < _amount THEN RAISE EXCEPTION 'Insufficient balance (available %)', _acct.balance; END IF;
    _new := _acct.balance - _amount;
    _je := public.post_journal(_society, _date, COALESCE(_payload->>'narration','Savings withdrawal'), 'savings', _txn_no,
      CASE WHEN _type = 'charge' THEN
        jsonb_build_array(
          jsonb_build_object('code','2000','debit',_amount,'credit',0,'member_id',_acct.member_id::text),
          jsonb_build_object('code','4100','credit',_amount,'debit',0))
      ELSE
        jsonb_build_array(
          jsonb_build_object('code','2000','debit',_amount,'credit',0,'member_id',_acct.member_id::text),
          jsonb_build_object('code', public.cash_or_bank_code(_mode),'credit',_amount,'debit',0))
      END);
  ELSIF _type = 'transfer_out' THEN
    SELECT * INTO _dest FROM public.savings_accounts WHERE id = (_payload->>'counterparty_account_id')::uuid FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Destination account not found'; END IF;
    IF _acct.balance < _amount THEN RAISE EXCEPTION 'Insufficient balance (available %)', _acct.balance; END IF;
    _new := _acct.balance - _amount;
    UPDATE public.savings_accounts SET balance = _dest.balance + _amount WHERE id = _dest.id;
    INSERT INTO public.savings_transactions (society_id, savings_account_id, member_id, txn_number, receipt_number,
      txn_type, amount, balance_after, payment_mode, counterparty_account_id, txn_date, narration, created_by)
    VALUES (_society, _dest.id, _dest.member_id, public.next_series_number(_society,'savings_txn'),
      public.next_series_number(_society,'receipt'), 'transfer_in', _amount, _dest.balance + _amount, 'transfer',
      _acct.id, _date, COALESCE(_payload->>'narration','Inward transfer'), _uid);
    _mode := 'transfer';
  ELSE
    RAISE EXCEPTION 'Unsupported savings transaction type %', _type;
  END IF;

  UPDATE public.savings_accounts SET balance = _new WHERE id = _acct.id;

  INSERT INTO public.savings_transactions (society_id, savings_account_id, member_id, txn_number, receipt_number,
    txn_type, amount, balance_after, payment_mode, counterparty_account_id, txn_date, narration, journal_entry_id, created_by)
  VALUES (_society, _acct.id, _acct.member_id, _txn_no, _receipt, _type, _amount, _new, _mode,
    NULLIF(_payload->>'counterparty_account_id','')::uuid, _date, _payload->>'narration', _je, _uid)
  RETURNING id INTO _txn;

  RETURN jsonb_build_object('id', _txn, 'txn_number', _txn_no, 'receipt_number', _receipt, 'balance', _new);
END $$;

-- ============ LOAN FUNCTIONS ============
CREATE OR REPLACE FUNCTION public.create_loan_application(_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid(); _society uuid; _member uuid := (_payload->>'member_id')::uuid;
  _product public.loan_products; _app uuid; _number text; _g jsonb; _d jsonb;
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_uid,'loans','create') THEN
    RAISE EXCEPTION 'Not authorised to create loan applications';
  END IF;
  SELECT society_id INTO _society FROM public.members WHERE id = _member;
  IF _society IS NULL THEN RAISE EXCEPTION 'Member not found'; END IF;
  SELECT * INTO _product FROM public.loan_products WHERE id = (_payload->>'product_id')::uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Loan product not found'; END IF;
  IF _product.max_amount IS NOT NULL AND (_payload->>'requested_amount')::numeric > _product.max_amount THEN
    RAISE EXCEPTION 'Requested amount exceeds product maximum of %', _product.max_amount;
  END IF;

  _number := public.next_series_number(_society,'loan_app');
  INSERT INTO public.loan_applications (society_id, member_id, product_id, application_number, requested_amount,
    tenure_months, interest_rate, interest_method, purpose, status, applied_date, first_due_date, created_by)
  VALUES (_society, _member, _product.id, _number, (_payload->>'requested_amount')::numeric,
    (_payload->>'tenure_months')::int, COALESCE((_payload->>'interest_rate')::numeric, _product.interest_rate),
    _product.interest_method, _payload->>'purpose', COALESCE(_payload->>'status','submitted'),
    COALESCE(NULLIF(_payload->>'applied_date','')::date, CURRENT_DATE),
    NULLIF(_payload->>'first_due_date','')::date, _uid)
  RETURNING id INTO _app;

  IF jsonb_typeof(_payload->'guarantors') = 'array' THEN
    FOR _g IN SELECT * FROM jsonb_array_elements(_payload->'guarantors') LOOP
      INSERT INTO public.loan_guarantors (application_id, member_id, full_name, relationship, mobile, address)
      VALUES (_app, NULLIF(_g->>'member_id','')::uuid, _g->>'full_name', _g->>'relationship', _g->>'mobile', _g->>'address');
    END LOOP;
  END IF;
  IF jsonb_typeof(_payload->'documents') = 'array' THEN
    FOR _d IN SELECT * FROM jsonb_array_elements(_payload->'documents') LOOP
      INSERT INTO public.loan_documents (application_id, doc_type, party, reference, is_received, remarks, uploaded_by)
      VALUES (_app, _d->>'doc_type', COALESCE(_d->>'party','borrower'), _d->>'reference',
        COALESCE((_d->>'is_received')::boolean,false), _d->>'remarks', _uid);
    END LOOP;
  END IF;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, record_id, description, new_value)
  VALUES (_uid, (SELECT full_name FROM public.profiles WHERE id=_uid), 'create', 'loans', _app::text,
    'Loan application ' || _number, _payload);

  RETURN jsonb_build_object('id', _app, 'application_number', _number);
END $$;

CREATE OR REPLACE FUNCTION public.decide_loan_application(_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _app public.loan_applications;
  _decision text := _payload->>'decision';
  _amount numeric(18,2);
  _rate numeric(6,2); _n int; _i int;
  _principal numeric(18,2); _interest numeric(18,2); _outstanding numeric(18,2);
  _monthly numeric(18,2); _first date; _total_interest numeric(18,2);
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_uid,'loans','approve') THEN
    RAISE EXCEPTION 'Not authorised to approve or reject loans';
  END IF;
  SELECT * INTO _app FROM public.loan_applications WHERE id = (_payload->>'application_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Application not found'; END IF;
  IF _app.status IN ('approved','rejected','disbursed','closed') THEN
    RAISE EXCEPTION 'Application already %', _app.status;
  END IF;

  IF _decision = 'reject' THEN
    UPDATE public.loan_applications SET status='rejected', decided_by=_uid, decided_at=now(),
      decision_remarks=_payload->>'remarks' WHERE id=_app.id;
    RETURN jsonb_build_object('status','rejected');
  ELSIF _decision = 'review' THEN
    UPDATE public.loan_applications SET status='under_review', decision_remarks=_payload->>'remarks' WHERE id=_app.id;
    RETURN jsonb_build_object('status','under_review');
  ELSIF _decision <> 'approve' THEN
    RAISE EXCEPTION 'Unknown decision %', _decision;
  END IF;

  _amount := COALESCE((_payload->>'approved_amount')::numeric, _app.requested_amount);
  _rate := _app.interest_rate;
  _n := _app.tenure_months;
  _first := COALESCE(NULLIF(_payload->>'first_due_date','')::date, _app.first_due_date, (CURRENT_DATE + INTERVAL '1 month')::date);

  UPDATE public.loan_applications SET status='approved', approved_amount=_amount, decided_by=_uid,
    decided_at=now(), decision_remarks=_payload->>'remarks', first_due_date=_first WHERE id=_app.id;

  DELETE FROM public.loan_schedules WHERE application_id = _app.id;
  _outstanding := _amount;
  _principal := round(_amount / _n, 2);

  IF _app.interest_method = 'flat' THEN
    _total_interest := round(_amount * _rate / 100 * _n / 12, 2);
    _interest := round(_total_interest / _n, 2);
  END IF;

  FOR _i IN 1.._n LOOP
    IF _app.interest_method = 'reducing' THEN
      _interest := round(_outstanding * _rate / 100 / 12, 2);
    END IF;
    IF _i = _n THEN _principal := _outstanding; END IF;
    _outstanding := round(_outstanding - _principal, 2);
    _monthly := round(_principal + _interest, 2);
    INSERT INTO public.loan_schedules (application_id, installment_no, due_date, principal, interest, total_due, outstanding)
    VALUES (_app.id, _i, (_first + ((_i - 1) * INTERVAL '1 month'))::date, _principal, _interest, _monthly, _outstanding);
  END LOOP;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, record_id, description, new_value)
  VALUES (_uid, (SELECT full_name FROM public.profiles WHERE id=_uid), 'approve', 'loans', _app.id::text,
    'Approved loan ' || _app.application_number, _payload);

  RETURN jsonb_build_object('status','approved','approved_amount',_amount,'installments',_n);
END $$;

-- ============ DEMO DATA ============
INSERT INTO public.loan_products (society_id, code, name, interest_method, interest_rate, max_amount, max_tenure_months, is_active) VALUES
('11111111-1111-1111-1111-111111111111','GL','General Loan','reducing',14.00,200000,36,true),
('11111111-1111-1111-1111-111111111111','EL','Emergency Loan','flat',12.00,50000,12,true),
('11111111-1111-1111-1111-111111111111','BL','Business Loan','reducing',16.00,500000,60,true);
