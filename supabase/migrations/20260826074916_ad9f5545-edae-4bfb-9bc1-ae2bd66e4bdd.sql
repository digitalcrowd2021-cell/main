REVOKE EXECUTE ON FUNCTION public.reverse_journal(uuid, date, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.reverse_savings_transaction(jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.reverse_share_transaction(jsonb) FROM PUBLIC;