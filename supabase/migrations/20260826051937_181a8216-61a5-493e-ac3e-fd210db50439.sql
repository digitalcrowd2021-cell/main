-- ============ helpers ============
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- ============ society ============
CREATE TABLE public.societies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  registration_number text UNIQUE,
  registration_date date,
  address text, city text, district text, state text, pincode text,
  contact_number text, email text, pan text, gstin text, logo_url text,
  financial_year_start date, financial_year_end date,
  working_days text[] NOT NULL DEFAULT ARRAY['Mon','Tue','Wed','Thu','Fri','Sat'],
  holidays jsonb NOT NULL DEFAULT '[]'::jsonb,
  interest_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  code text NOT NULL, name text NOT NULL,
  address text, city text, contact_number text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, code)
);

-- ============ people / rbac ============
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  society_id uuid REFERENCES public.societies(id) ON DELETE SET NULL,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  full_name text NOT NULL DEFAULT '',
  email text,
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  failed_login_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.roles (
  code text PRIMARY KEY,
  name text NOT NULL,
  description text,
  is_system boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module text NOT NULL,
  action text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (module, action)
);

CREATE TABLE public.role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role_code text NOT NULL REFERENCES public.roles(code) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (role_code, permission_id)
);

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role_code text NOT NULL REFERENCES public.roles(code) ON DELETE CASCADE,
  society_id uuid REFERENCES public.societies(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role_code)
);
CREATE INDEX idx_user_roles_user ON public.user_roles(user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role_code = _role);
$$;

CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _module text, _action text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = _user_id AND ur.role_code = 'super_admin')
      OR EXISTS (
        SELECT 1 FROM public.user_roles ur
        JOIN public.role_permissions rp ON rp.role_code = ur.role_code
        JOIN public.permissions p ON p.id = rp.permission_id
        WHERE ur.user_id = _user_id AND p.module = _module AND p.action = _action
      );
$$;

-- ============ members ============
CREATE TABLE public.members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  member_number text NOT NULL,
  full_name text NOT NULL,
  guardian_name text,
  date_of_birth date,
  gender text NOT NULL DEFAULT 'male',
  mobile text NOT NULL,
  email text,
  address text, city text, district text, state text, pincode text,
  occupation text,
  status text NOT NULL DEFAULT 'active',
  joined_date date NOT NULL DEFAULT CURRENT_DATE,
  photo_url text,
  remarks text,
  created_by uuid,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, member_number),
  CONSTRAINT members_status_check CHECK (status IN ('active','inactive','suspended','closed','deceased')),
  CONSTRAINT members_gender_check CHECK (gender IN ('male','female','other'))
);
CREATE INDEX idx_members_society ON public.members(society_id);
CREATE INDEX idx_members_name ON public.members(lower(full_name));
CREATE INDEX idx_members_mobile ON public.members(mobile);

CREATE TABLE public.member_kyc (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL UNIQUE REFERENCES public.members(id) ON DELETE CASCADE,
  aadhaar_number text, pan_number text, voter_id text,
  other_id_type text, other_id_number text,
  identity_proof_url text, address_proof_url text,
  kyc_status text NOT NULL DEFAULT 'pending',
  verified_by uuid, verified_at timestamptz, remarks text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT kyc_status_check CHECK (kyc_status IN ('pending','submitted','verified','rejected'))
);

CREATE TABLE public.member_nominees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  relationship text NOT NULL,
  date_of_birth date,
  address text,
  mobile text,
  share_percent numeric(5,2) NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nominee_share_check CHECK (share_percent > 0 AND share_percent <= 100)
);
CREATE INDEX idx_nominees_member ON public.member_nominees(member_id);

CREATE TABLE public.member_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  doc_type text NOT NULL,
  file_path text NOT NULL,
  file_name text,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_documents_member ON public.member_documents(member_id);

-- ============ numbering / settings / audit ============
CREATE TABLE public.numbering_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  series_key text NOT NULL,
  label text NOT NULL,
  prefix text NOT NULL DEFAULT '',
  next_number bigint NOT NULL DEFAULT 1,
  padding integer NOT NULL DEFAULT 6,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, series_key)
);

CREATE TABLE public.system_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid REFERENCES public.societies(id) ON DELETE CASCADE,
  setting_key text NOT NULL,
  setting_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, setting_key)
);

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  user_name text,
  action text NOT NULL,
  module text NOT NULL,
  record_id text,
  description text,
  old_value jsonb,
  new_value jsonb,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_created ON public.audit_logs(created_at DESC);
CREATE INDEX idx_audit_module ON public.audit_logs(module);

-- ============ phase-2 placeholders ============
CREATE TABLE public.share_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  account_number text NOT NULL UNIQUE,
  shares_count integer NOT NULL DEFAULT 0,
  share_value numeric(18,2) NOT NULL DEFAULT 0,
  total_amount numeric(18,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.savings_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  account_number text NOT NULL UNIQUE,
  balance numeric(18,2) NOT NULL DEFAULT 0,
  interest_rate numeric(6,3) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active',
  opened_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.loan_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  code text NOT NULL, name text NOT NULL,
  interest_method text NOT NULL DEFAULT 'reducing',
  interest_rate numeric(6,3) NOT NULL DEFAULT 0,
  max_amount numeric(18,2), max_tenure_months integer,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society_id, code)
);

-- ============ updated_at triggers ============
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['societies','branches','profiles','members','member_kyc','member_nominees','numbering_series','system_settings','share_accounts','savings_accounts','loan_products']
  LOOP
    EXECUTE format('CREATE TRIGGER trg_%s_updated BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()', t, t);
  END LOOP;
END $$;

-- ============ grants ============
GRANT SELECT, INSERT, UPDATE, DELETE ON public.societies, public.branches, public.profiles, public.roles,
  public.permissions, public.role_permissions, public.user_roles, public.members, public.member_kyc,
  public.member_nominees, public.member_documents, public.numbering_series, public.system_settings,
  public.audit_logs, public.share_accounts, public.savings_accounts, public.loan_products TO authenticated;
GRANT ALL ON public.societies, public.branches, public.profiles, public.roles, public.permissions,
  public.role_permissions, public.user_roles, public.members, public.member_kyc, public.member_nominees,
  public.member_documents, public.numbering_series, public.system_settings, public.audit_logs,
  public.share_accounts, public.savings_accounts, public.loan_products TO service_role;

-- ============ RLS ============
ALTER TABLE public.societies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_kyc ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_nominees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.numbering_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY society_read ON public.societies FOR SELECT TO authenticated USING (true);
CREATE POLICY society_write ON public.societies FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'society','manage')) WITH CHECK (public.has_permission(auth.uid(),'society','manage'));

CREATE POLICY branches_read ON public.branches FOR SELECT TO authenticated USING (true);
CREATE POLICY branches_write ON public.branches FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'society','manage')) WITH CHECK (public.has_permission(auth.uid(),'society','manage'));

CREATE POLICY profiles_read ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_permission(auth.uid(),'users','view'));
CREATE POLICY profiles_update_self ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY profiles_admin ON public.profiles FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'users','manage')) WITH CHECK (public.has_permission(auth.uid(),'users','manage'));

CREATE POLICY roles_read ON public.roles FOR SELECT TO authenticated USING (true);
CREATE POLICY roles_write ON public.roles FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'roles','manage')) WITH CHECK (public.has_permission(auth.uid(),'roles','manage'));

CREATE POLICY permissions_read ON public.permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY permissions_write ON public.permissions FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'permissions','manage')) WITH CHECK (public.has_permission(auth.uid(),'permissions','manage'));

CREATE POLICY role_permissions_read ON public.role_permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY role_permissions_write ON public.role_permissions FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'permissions','manage')) WITH CHECK (public.has_permission(auth.uid(),'permissions','manage'));

CREATE POLICY user_roles_read ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_permission(auth.uid(),'users','view'));
CREATE POLICY user_roles_write ON public.user_roles FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'users','manage')) WITH CHECK (public.has_permission(auth.uid(),'users','manage'));

CREATE POLICY members_read ON public.members FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'members','view'));
CREATE POLICY members_insert ON public.members FOR INSERT TO authenticated WITH CHECK (public.has_permission(auth.uid(),'members','create'));
CREATE POLICY members_update ON public.members FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(),'members','edit')) WITH CHECK (public.has_permission(auth.uid(),'members','edit'));
CREATE POLICY members_delete ON public.members FOR DELETE TO authenticated USING (public.has_permission(auth.uid(),'members','delete'));

CREATE POLICY kyc_read ON public.member_kyc FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'kyc','view'));
CREATE POLICY kyc_write ON public.member_kyc FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'kyc','edit')) WITH CHECK (public.has_permission(auth.uid(),'kyc','edit'));

CREATE POLICY nominees_read ON public.member_nominees FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'nominees','view'));
CREATE POLICY nominees_write ON public.member_nominees FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'nominees','edit')) WITH CHECK (public.has_permission(auth.uid(),'nominees','edit'));

CREATE POLICY documents_read ON public.member_documents FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'members','view'));
CREATE POLICY documents_write ON public.member_documents FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'members','edit')) WITH CHECK (public.has_permission(auth.uid(),'members','edit'));

CREATE POLICY numbering_read ON public.numbering_series FOR SELECT TO authenticated USING (true);
CREATE POLICY numbering_write ON public.numbering_series FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'society','manage')) WITH CHECK (public.has_permission(auth.uid(),'society','manage'));

CREATE POLICY settings_read ON public.system_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY settings_write ON public.system_settings FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'settings','manage')) WITH CHECK (public.has_permission(auth.uid(),'settings','manage'));

CREATE POLICY audit_read ON public.audit_logs FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'audit','view'));
CREATE POLICY audit_insert ON public.audit_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY share_read ON public.share_accounts FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'share_capital','view'));
CREATE POLICY share_write ON public.share_accounts FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'share_capital','manage')) WITH CHECK (public.has_permission(auth.uid(),'share_capital','manage'));
CREATE POLICY savings_read ON public.savings_accounts FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'savings','view'));
CREATE POLICY savings_write ON public.savings_accounts FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'savings','manage')) WITH CHECK (public.has_permission(auth.uid(),'savings','manage'));
CREATE POLICY loanproducts_read ON public.loan_products FOR SELECT TO authenticated USING (public.has_permission(auth.uid(),'loans','view'));
CREATE POLICY loanproducts_write ON public.loan_products FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(),'loans','manage')) WITH CHECK (public.has_permission(auth.uid(),'loans','manage'));

-- ============ numbering function ============
CREATE OR REPLACE FUNCTION public.next_series_number(_society_id uuid, _series_key text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.numbering_series;
BEGIN
  SELECT * INTO r FROM public.numbering_series
   WHERE society_id = _society_id AND series_key = _series_key FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Numbering series % not configured', _series_key;
  END IF;
  UPDATE public.numbering_series SET next_number = next_number + 1 WHERE id = r.id;
  RETURN r.prefix || lpad(r.next_number::text, r.padding, '0');
END $$;

-- ============ atomic member creation ============
CREATE OR REPLACE FUNCTION public.create_member(_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _society uuid;
  _number text;
  _member_id uuid;
  _nominee jsonb;
  _total numeric := 0;
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_uid,'members','create') THEN
    RAISE EXCEPTION 'Not authorised to create members';
  END IF;
  _society := COALESCE((_payload->>'society_id')::uuid, (SELECT id FROM public.societies ORDER BY created_at LIMIT 1));
  _number := public.next_series_number(_society, 'member');

  INSERT INTO public.members (society_id, member_number, full_name, guardian_name, date_of_birth, gender,
    mobile, email, address, city, district, state, pincode, occupation, status, joined_date, remarks, created_by)
  VALUES (_society, _number, _payload->>'full_name', _payload->>'guardian_name',
    NULLIF(_payload->>'date_of_birth','')::date, COALESCE(_payload->>'gender','male'),
    _payload->>'mobile', NULLIF(_payload->>'email',''), _payload->>'address', _payload->>'city',
    _payload->>'district', _payload->>'state', _payload->>'pincode', _payload->>'occupation',
    COALESCE(_payload->>'status','active'), COALESCE(NULLIF(_payload->>'joined_date','')::date, CURRENT_DATE),
    _payload->>'remarks', _uid)
  RETURNING id INTO _member_id;

  INSERT INTO public.member_kyc (member_id, aadhaar_number, pan_number, voter_id, other_id_type, other_id_number, kyc_status, remarks)
  VALUES (_member_id, NULLIF(_payload#>>'{kyc,aadhaar_number}',''), NULLIF(_payload#>>'{kyc,pan_number}',''),
    NULLIF(_payload#>>'{kyc,voter_id}',''), NULLIF(_payload#>>'{kyc,other_id_type}',''),
    NULLIF(_payload#>>'{kyc,other_id_number}',''), COALESCE(NULLIF(_payload#>>'{kyc,kyc_status}',''),'pending'),
    NULLIF(_payload#>>'{kyc,remarks}',''));

  IF jsonb_typeof(_payload->'nominees') = 'array' THEN
    FOR _nominee IN SELECT * FROM jsonb_array_elements(_payload->'nominees') LOOP
      _total := _total + COALESCE((_nominee->>'share_percent')::numeric, 0);
      INSERT INTO public.member_nominees (member_id, full_name, relationship, date_of_birth, address, mobile, share_percent)
      VALUES (_member_id, _nominee->>'full_name', _nominee->>'relationship',
        NULLIF(_nominee->>'date_of_birth','')::date, _nominee->>'address', _nominee->>'mobile',
        COALESCE((_nominee->>'share_percent')::numeric, 100));
    END LOOP;
    IF _total > 0 AND _total <> 100 THEN
      RAISE EXCEPTION 'Nominee share percentages must total 100 (got %)', _total;
    END IF;
  END IF;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, record_id, description, new_value)
  VALUES (_uid, (SELECT full_name FROM public.profiles WHERE id = _uid), 'create', 'members', _member_id::text,
    'Registered member ' || _number, _payload);

  RETURN jsonb_build_object('id', _member_id, 'member_number', _number);
END $$;

-- ============ new user handling ============
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _society uuid;
BEGIN
  SELECT id INTO _society FROM public.societies ORDER BY created_at LIMIT 1;
  INSERT INTO public.profiles (id, society_id, full_name, email)
  VALUES (NEW.id, _society, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email,'@',1)), NEW.email)
  ON CONFLICT (id) DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role_code = 'super_admin') THEN
    INSERT INTO public.user_roles (user_id, role_code, society_id) VALUES (NEW.id, 'super_admin', _society);
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ seed: roles & permissions ============
INSERT INTO public.roles (code, name, description, is_system, sort_order) VALUES
 ('super_admin','Super Admin','Full unrestricted system access', true, 1),
 ('society_admin','Society Admin','Society configuration and management', true, 2),
 ('manager','Manager','Operational and financial management', true, 3),
 ('accountant','Accountant','Accounting, cash book, ledgers and reports', true, 4),
 ('loan_officer','Loan Officer','Loan applications, approvals and collections', true, 5),
 ('cashier','Cashier','Deposits, withdrawals, receipts and cash operations', true, 6),
 ('staff','Staff','Limited access to assigned modules', true, 7);

INSERT INTO public.permissions (module, action)
SELECT m, a FROM unnest(ARRAY['dashboard','society','members','kyc','nominees','share_capital','savings','deposits','loans','collections','accounting','reports','audit','users','roles','permissions','backup','settings']) m
CROSS JOIN unnest(ARRAY['view','create','edit','delete','approve','reject','print','export','manage']) a;

-- super admin: everything
INSERT INTO public.role_permissions (role_code, permission_id) SELECT 'super_admin', id FROM public.permissions;
-- society admin: everything except backup manage/delete
INSERT INTO public.role_permissions (role_code, permission_id)
SELECT 'society_admin', id FROM public.permissions WHERE NOT (module = 'backup' AND action IN ('delete','manage'));
-- manager
INSERT INTO public.role_permissions (role_code, permission_id)
SELECT 'manager', id FROM public.permissions
WHERE module IN ('dashboard','members','kyc','nominees','share_capital','savings','deposits','loans','collections','accounting','reports','audit')
  AND action IN ('view','create','edit','approve','reject','print','export');
-- accountant
INSERT INTO public.role_permissions (role_code, permission_id)
SELECT 'accountant', id FROM public.permissions
WHERE module IN ('dashboard','members','accounting','reports','savings','deposits','loans')
  AND action IN ('view','create','edit','print','export');
-- loan officer
INSERT INTO public.role_permissions (role_code, permission_id)
SELECT 'loan_officer', id FROM public.permissions
WHERE module IN ('dashboard','members','kyc','loans','collections','reports')
  AND action IN ('view','create','edit','approve','reject','print','export');
-- cashier
INSERT INTO public.role_permissions (role_code, permission_id)
SELECT 'cashier', id FROM public.permissions
WHERE module IN ('dashboard','members','savings','deposits','collections')
  AND action IN ('view','create','print');
-- staff
INSERT INTO public.role_permissions (role_code, permission_id)
SELECT 'staff', id FROM public.permissions
WHERE module IN ('dashboard','members') AND action = 'view';

-- ============ seed: demo society ============
INSERT INTO public.societies (id, name, registration_number, registration_date, address, city, district, state,
  pincode, contact_number, email, pan, gstin, financial_year_start, financial_year_end, interest_config)
VALUES ('11111111-1111-1111-1111-111111111111',
 'Sri Sai Mutually Aided Thrift & Credit Co-operative Society Ltd. [DEMO]',
 'MACS/2016/AP/0472', '2016-06-14', '2-14/7, Gandhi Road, Beside Union Bank', 'Vijayawada', 'NTR', 'Andhra Pradesh',
 '520002', '+91 866 245 7788', 'contact@srisaimacs-demo.in', 'AABCS1429J', '37AABCS1429J1ZP',
 '2026-04-01', '2027-03-31',
 '{"savings_rate":4.0,"fd_rate":8.5,"rd_rate":7.5,"loan_rate":14.0,"penalty_rate":2.0}'::jsonb);

INSERT INTO public.branches (society_id, code, name, city, contact_number) VALUES
 ('11111111-1111-1111-1111-111111111111','HO','Head Office','Vijayawada','+91 866 245 7788'),
 ('11111111-1111-1111-1111-111111111111','BR1','Governorpet Branch','Vijayawada','+91 866 245 7789');

INSERT INTO public.numbering_series (society_id, series_key, label, prefix, next_number, padding) VALUES
 ('11111111-1111-1111-1111-111111111111','member','Member Number','MEM-',16,6),
 ('11111111-1111-1111-1111-111111111111','receipt','Receipt Number','RCP-',1,6),
 ('11111111-1111-1111-1111-111111111111','loan','Loan Account Number','LN-',1,6),
 ('11111111-1111-1111-1111-111111111111','savings','Savings Account Number','SB-',1,6),
 ('11111111-1111-1111-1111-111111111111','deposit','Deposit Account Number','DP-',1,6);

INSERT INTO public.system_settings (society_id, setting_key, setting_value) VALUES
 ('11111111-1111-1111-1111-111111111111','security','{"max_failed_logins":5,"lockout_minutes":15,"allow_backdated_txn":false}'::jsonb),
 ('11111111-1111-1111-1111-111111111111','members','{"allow_multiple_nominees":true,"require_kyc_on_registration":false}'::jsonb);

-- ============ seed: demo members ============
WITH seed(idx, full_name, guardian, dob, gender, mobile, city, status, kyc_status, aadhaar, pan, nominee, relation) AS (
  VALUES
  (1,'Ramesh Kumar Reddy','Venkata Reddy','1982-03-11','male','9848012301','Vijayawada','active','verified','452912340011','ABCPR1234K','Lakshmi Reddy','Wife'),
  (2,'Lakshmi Devi Naidu','Suresh Naidu','1988-07-22','female','9848012302','Vijayawada','active','verified','452912340022','ABCPN2234L','Suresh Naidu','Husband'),
  (3,'Venkateswara Rao','Subba Rao','1975-11-02','male','9848012303','Guntur','active','verified','452912340033','ABCPR3234M','Padma Rao','Wife'),
  (4,'Padmavathi Sharma','Gopal Sharma','1990-01-19','female','9848012304','Vijayawada','active','submitted','452912340044','ABCPS4234N','Gopal Sharma','Husband'),
  (5,'Srinivas Chowdary','Rama Chowdary','1979-05-30','male','9848012305','Eluru','active','verified','452912340055','ABCPC5234P','Anitha Chowdary','Wife'),
  (6,'Anitha Prasad','Krishna Prasad','1993-09-14','female','9848012306','Vijayawada','active','pending',NULL,NULL,'Krishna Prasad','Father'),
  (7,'Mohan Babu Yadav','Ganesh Yadav','1985-12-05','male','9848012307','Machilipatnam','active','verified','452912340077','ABCPY7234R','Sunitha Yadav','Wife'),
  (8,'Sunitha Rani','Mohan Babu Yadav','1989-02-27','female','9848012308','Machilipatnam','active','submitted','452912340088',NULL,'Mohan Babu Yadav','Husband'),
  (9,'Prakash Gupta','Ram Gupta','1971-06-08','male','9848012309','Vijayawada','inactive','verified','452912340099','ABCPG9234T','Meena Gupta','Wife'),
  (10,'Meena Kumari','Prakash Gupta','1977-10-16','female','9848012310','Vijayawada','active','verified','452912340110','ABCPK1034U','Prakash Gupta','Husband'),
  (11,'Naveen Kishore','Satyanarayana','1995-04-03','male','9848012311','Tenali','active','pending',NULL,NULL,'Satyanarayana','Father'),
  (12,'Divya Bharathi','Nagarjuna Rao','1992-08-21','female','9848012312','Guntur','active','submitted','452912340112','ABCPB1234V','Nagarjuna Rao','Father'),
  (13,'Satyanarayana Murthy','Ramaiah','1968-01-09','male','9848012313','Vijayawada','suspended','verified','452912340113','ABCPM1334W','Vijaya Murthy','Wife'),
  (14,'Vijaya Lakshmi','Satyanarayana Murthy','1972-03-25','female','9848012314','Vijayawada','active','verified','452912340114','ABCPL1434X','Satyanarayana Murthy','Husband'),
  (15,'Harish Chandra Varma','Bhaskar Varma','1986-11-30','male','9848012315','Nuzvid','closed','rejected','452912340115',NULL,'Bhaskar Varma','Father')
), ins AS (
  INSERT INTO public.members (society_id, member_number, full_name, guardian_name, date_of_birth, gender, mobile,
    email, address, city, district, state, pincode, occupation, status, joined_date)
  SELECT '11111111-1111-1111-1111-111111111111',
    'MEM-' || lpad(idx::text, 6, '0'), full_name, guardian, dob::date, gender, mobile,
    lower(replace(split_part(full_name,' ',1),'''','')) || idx || '@example.in',
    'H.No ' || (10 + idx) || ', Main Road', city, 'NTR', 'Andhra Pradesh', '5200' || lpad(idx::text,2,'0'),
    (ARRAY['Farmer','Shopkeeper','Teacher','Driver','Tailor','Government Employee'])[1 + (idx % 6)],
    status, (DATE '2024-01-05' + (idx * 17))
  FROM seed
  RETURNING id, member_number
)
INSERT INTO public.member_kyc (member_id, aadhaar_number, pan_number, kyc_status, verified_at)
SELECT ins.id, s.aadhaar, s.pan, s.kyc_status,
  CASE WHEN s.kyc_status = 'verified' THEN now() - interval '30 days' ELSE NULL END
FROM ins JOIN seed s ON s.idx = substring(ins.member_number from 5)::int;

INSERT INTO public.member_nominees (member_id, full_name, relationship, share_percent, mobile)
SELECT m.id,
  (ARRAY['Lakshmi Reddy','Suresh Naidu','Padma Rao','Gopal Sharma','Anitha Chowdary','Krishna Prasad',
         'Sunitha Yadav','Mohan Babu Yadav','Meena Gupta','Prakash Gupta','Satyanarayana','Nagarjuna Rao',
         'Vijaya Murthy','Satyanarayana Murthy','Bhaskar Varma'])[substring(m.member_number from 5)::int],
  (ARRAY['Wife','Husband','Wife','Husband','Wife','Father','Wife','Husband','Wife','Husband','Father','Father','Wife','Husband','Father'])[substring(m.member_number from 5)::int],
  100, '98480' || lpad((90000 + substring(m.member_number from 5)::int)::text, 5, '0')
FROM public.members m
WHERE m.society_id = '11111111-1111-1111-1111-111111111111';

INSERT INTO public.audit_logs (user_name, action, module, record_id, description)
SELECT 'System Seed', 'create', 'members', m.id::text, 'Demo member ' || m.member_number || ' created during setup'
FROM public.members m;