REVOKE EXECUTE ON FUNCTION public.post_journal(uuid, date, text, text, text, jsonb) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.reverse_journal(uuid, date, text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.next_series_number(uuid, text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cash_or_bank_code(text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.create_member(jsonb) FROM anon;
REVOKE EXECUTE ON FUNCTION public.open_savings_account(jsonb) FROM anon;
REVOKE EXECUTE ON FUNCTION public.post_savings_transaction(jsonb) FROM anon;
REVOKE EXECUTE ON FUNCTION public.record_share_transaction(jsonb) FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_loan_application(jsonb) FROM anon;
REVOKE EXECUTE ON FUNCTION public.decide_loan_application(jsonb) FROM anon;
REVOKE EXECUTE ON FUNCTION public.reverse_savings_transaction(jsonb) FROM anon;
REVOKE EXECUTE ON FUNCTION public.reverse_share_transaction(jsonb) FROM anon;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.has_permission(uuid, text, text) FROM anon;