
CREATE OR REPLACE FUNCTION public.cash_or_bank_code(_mode text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT CASE WHEN _mode = 'bank' THEN '1010' ELSE '1000' END $$;

REVOKE EXECUTE ON FUNCTION public.post_journal(uuid, date, text, text, text, jsonb) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.cash_or_bank_code(text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.record_share_transaction(jsonb) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.open_savings_account(jsonb) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.post_savings_transaction(jsonb) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.create_loan_application(jsonb) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.decide_loan_application(jsonb) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.create_member(jsonb) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.next_series_number(uuid, text) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.has_permission(uuid, text, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated, public;

GRANT EXECUTE ON FUNCTION public.record_share_transaction(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_savings_account(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.post_savings_transaction(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_loan_application(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decide_loan_application(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_member(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_permission(uuid, text, text) TO authenticated;
