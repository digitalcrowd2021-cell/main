# Database inventory and integrity

The configured local MariaDB connection was opened in a read-only transaction. SHOW metadata was captured separately from a consistent read of aggregate checks. No credentials, member values, identifiers or SQL row exports appear here. Deployment identity and version parity with the public site remain NOT VERIFIED.

## Structure

- 64 base tables, each with a primary key. 112 declared foreign key column relationships were checked by read-only anti-joins. 0 unmatched non-null references. These checks do not detect missing business counterparts such as the unmatched savings and share accounts.
- One society and eight stored roles. 202 permission rows. Nine permissions lack explicit mapping. The Super Admin override is separate. No triggers were returned. DB grants, external audit storage and binary logging were not attested.
- Zero repeated groups in the sampled society-scoped member, voucher, correction and four transaction-family receipt numbers. The combined non-null receipt check across shares, savings, deposits and loan repayments found zero repeats. Other natural keys, missing receipts and sequence gaps require separate review.
- The initial MySQL schema contains 32 parsed table names. Local additions relative to that baseline include app_version_config, app_version_history, backup_verification_logs, compliance_documents, configuration_versions, correction_history, expenses, fd_interest_rates, financial_period_locks, fund_transfer_settings, fund_transfers, loan_disbursements, loan_schedule_revisions, member_beneficiaries, member_consents, member_device_tokens, member_id_cards, member_mpin, member_password_resets, member_qr_codes, member_transfer_limits, membership_fees, mpin_transfer_authorizations, notification_settings, notification_templates, refresh_tokens, savings_withdrawal_verifications, scheduled_reminders, transaction_notifications, transfer_disputes, transfer_security_logs, wallet_bank_transfers. Baseline names absent locally are none. These are drift candidates. Runtime migrations and the legacy PostgreSQL migration tree have different scopes.
- Thirteen migrate service files were indexed. Presence of a table does not establish that every ALTER and data migration ran. Fresh schema-only boot hit two role seed dependencies. Review audit_logs.action length and members.joined_date with UC-07 and UC-19.
- Each entry below states actual structure and candidate use. Unique indexes are marked U. A leading-index candidate is an ID-like column without a leading key. It may be polymorphic or intentionally unindexed. No production EXPLAIN workloads were run. A column without a literal reference can be read by SELECT * or generated code.

### account_heads

Stores account heads. 32 rows. Related source groups include Accounting, Corrections, Fees, Loans, MySQL, Operations, Platform, Reports, Savings, Tests, Transfers. In initial schema. Migration references include migrate-ca-upgrade, migrate-expenses, migrate-membership-fees, migrate-wallet-transfers.

- Columns (? means nullable) — id char(36), society_id char(36), code varchar(30), name varchar(190), account_type varchar(30), parent_id char(36)?, is_cash tinyint(1), is_bank tinyint(1), is_system tinyint(1), is_active tinyint(1), created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_account_heads_society_code(society_id, code), ix_account_heads_parent(parent_id)
- Foreign keys — parent_id → account_heads.id, society_id → societies.id
- Review leading indexes — none flagged. No runtime token — parent_id.

### app_version_config

Stores app version config. 1 rows. Related source groups include Version. Outside initial schema. Migration references include migrate-app-version.

- Columns (? means nullable) — id char(36), society_id char(36), platform varchar(20), latest_version_name varchar(40), latest_version_code int(11), min_supported_version_code int(11), update_mode varchar(20), update_title varchar(190), update_message text, release_notes text?, play_store_url varchar(500), reminder_interval_hours int(11), activation_date date?, is_enabled tinyint(1), updated_by char(36)?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_app_ver_society_platform(society_id, platform)
- Foreign keys — none declared
- Review leading indexes — none flagged. No runtime token — none flagged.

### app_version_history

Stores app version history. 0 rows. Related source groups include Version. Outside initial schema. Migration references include migrate-app-version.

- Columns (? means nullable) — id char(36), society_id char(36), config_id char(36), previous_config longtext?, new_config longtext, reason text?, changed_by char(36)?, changed_by_name varchar(190)?, created_at datetime(6)
- Keys — U PRIMARY(id), ix_app_ver_hist_cfg(society_id, config_id, created_at)
- Foreign keys — none declared
- Review leading indexes — config_id. No runtime token — none flagged.

### audit_logs

Stores audit logs. 234 rows. Related source groups include Accounting, Backup, Cards, Compliance, Corrections, Dashboard, Member portal, MySQL, Savings, Tests. In initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), user_id char(36)?, user_name varchar(190)?, action varchar(40), module varchar(60), record_id varchar(120)?, description text?, old_value longtext?, new_value longtext?, ip_address varchar(60)?, created_at datetime(6)
- Keys — U PRIMARY(id), ix_audit_created(created_at), ix_audit_module(module), ix_audit_action(action), ix_audit_user(user_id)
- Foreign keys — none declared
- Review leading indexes — record_id. No runtime token — none flagged.

### backup_verification_logs

Stores backup verification logs. 0 rows. Related source groups include Backup, Platform. Outside initial schema. Migration references include migrate-production-modules.

- Columns (? means nullable) — id char(36), filename varchar(190), sha256_checksum varchar(128), size_bytes bigint(20), encrypted_copy_path varchar(255)?, is_verified tinyint(1), pitr_binlog_enabled tinyint(1), binlog_file varchar(120)?, binlog_pos bigint(20)?, reconciliation_passed tinyint(1)?, reconciliation_summary longtext?, verified_by char(36)?, created_at datetime(6)
- Keys — U PRIMARY(id), ix_bvl_filename(filename, created_at)
- Foreign keys — none declared
- Review leading indexes — none flagged. No runtime token — encrypted_copy_path, pitr_binlog_enabled, binlog_file, binlog_pos.

### branches

Stores branches. 1 rows. Related source groups include Cards, MySQL, Society. In initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), society_id char(36), code varchar(40), name varchar(190), address text?, city varchar(120)?, contact_number varchar(30)?, is_active tinyint(1), created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_branches_society_code(society_id, code)
- Foreign keys — society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### collection_batches

Stores collection batches. 0 rows. Related source groups include Collections, Corrections, MySQL. In initial schema. Migration references include migrate-expenses.

- Columns (? means nullable) — id char(36), society_id char(36), batch_number varchar(40), collection_date date, collector_id char(36)?, status varchar(20), cash_total decimal(18,2), bank_total decimal(18,2), transfer_total decimal(18,2), total_amount decimal(18,2), remarks text?, created_by char(36)?, created_at datetime(6), updated_at datetime(6), expected_cash decimal(18,2), expected_bank decimal(18,2), expected_transfer decimal(18,2), expected_total decimal(18,2), counted_cash decimal(18,2), counted_bank decimal(18,2), counted_transfer decimal(18,2), counted_total decimal(18,2), difference decimal(18,2), reconciled_by char(36)?, reconciled_at datetime(6)?, closed_at datetime(6)?
- Keys — U PRIMARY(id), U uq_collection_batch_number(society_id, batch_number), ix_collection_batch_date(collection_date), ix_collection_batch_collector(collector_id), fk_collection_batch_reconcile(reconciled_by)
- Foreign keys — collector_id → users.id, reconciled_by → users.id, society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### compliance_documents

Stores compliance documents. 10 rows. Related source groups include Compliance, Platform. Outside initial schema. Migration references include migrate-production-modules.

- Columns (? means nullable) — id char(36), society_id char(36), doc_key varchar(80), title varchar(190), category varchar(60), version varchar(30), summary text?, document_path varchar(255)?, status varchar(30), submitted_by char(36)?, submitted_at datetime(6)?, reviewed_by char(36)?, reviewed_at datetime(6)?, approved_by_name varchar(190)?, approval_reference varchar(120)?, expires_at date?, review_notes text?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_compliance_doc_key(society_id, doc_key), ix_compliance_status(status)
- Foreign keys — society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### configuration_versions

Stores configuration versions. 0 rows. Related source groups include Corrections, Operations. Outside initial schema. Migration references include migrate-correction-centre.

- Columns (? means nullable) — id char(36), society_id char(36), module varchar(40), entity_id char(36), entity_code varchar(60)?, version_number int(11), effective_date date, previous_config longtext?, new_config longtext, reason text, changed_by char(36), created_at datetime(6)
- Keys — U PRIMARY(id), ix_cfg_ver_entity(society_id, module, entity_id, version_number)
- Foreign keys — none declared
- Review leading indexes — entity_id. No runtime token — none flagged.

### correction_history

Stores correction history. 9 rows. Related source groups include Corrections, Operations. Outside initial schema. Migration references include migrate-correction-centre.

- Columns (? means nullable) — id char(36), society_id char(36), correction_number varchar(40), idempotency_key varchar(120)?, module varchar(40), action_type varchar(60), record_id char(36), record_ref varchar(120)?, member_id char(36)?, account_number varchar(60)?, original_values longtext?, corrected_values longtext?, difference_amount decimal(18,2), financial_impact longtext?, reason text, supporting_document longtext?, original_journal_id char(36)?, adjustment_journal_id char(36)?, super_admin_id char(36), super_admin_name varchar(190)?, ip_address varchar(64)?, status varchar(20), created_at datetime(6)
- Keys — U PRIMARY(id), U uq_correction_number(society_id, correction_number), U uq_correction_idempotency(idempotency_key), ix_correction_module(society_id, module, created_at), ix_correction_record(record_id), ix_correction_member(member_id), ix_correction_admin(super_admin_id)
- Foreign keys — none declared
- Review leading indexes — original_journal_id, adjustment_journal_id. No runtime token — none flagged.

### deposit_accounts

Stores deposit accounts. 3 rows. Related source groups include Collections, Corrections, Deposits, Loans, Member portal, Membership, MySQL, Notifications, Operations, Reports, Tests. In initial schema. Migration references include migrate-expenses.

- Columns (? means nullable) — id char(36), society_id char(36), member_id char(36), product_id char(36), account_number varchar(40), deposit_type varchar(20), principal_amount decimal(18,2), installment_amount decimal(18,2)?, balance decimal(18,2), interest_rate decimal(6,2), tenure_months int(11)?, opened_date date, maturity_date date?, maturity_amount decimal(18,2)?, status varchar(20), closed_date date?, nominee_name varchar(190)?, remarks text?, created_by char(36)?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_deposit_accounts_number(society_id, account_number), ix_deposit_accounts_member(member_id), ix_deposit_accounts_product(product_id), ix_deposit_accounts_type_status(deposit_type, status), ix_deposit_accounts_maturity(maturity_date)
- Foreign keys — member_id → members.id, product_id → deposit_products.id, society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### deposit_products

Stores deposit products. 3 rows. Related source groups include Corrections, Deposits, Member portal, MySQL, Notifications, Operations, Reports, Tests. In initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), society_id char(36), product_type varchar(20), code varchar(40), name varchar(190), interest_rate decimal(6,2), min_amount decimal(18,2), max_amount decimal(18,2)?, min_tenure_months int(11)?, max_tenure_months int(11)?, installment_frequency varchar(20), premature_penalty_rate decimal(6,2), is_active tinyint(1), created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_deposit_products_code(society_id, code)
- Foreign keys — society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### deposit_transactions

Stores deposit transactions. 6 rows. Related source groups include Collections, Corrections, Deposits, Member portal, MySQL, Notifications, Operations, Reports, Savings. In initial schema. Migration references include migrate-correction-centre, migrate-expenses.

- Columns (? means nullable) — id char(36), society_id char(36), deposit_account_id char(36), member_id char(36), txn_number varchar(40), receipt_number varchar(40), txn_type varchar(30), amount decimal(18,2), balance_after decimal(18,2), payment_mode varchar(20), collector_id char(36)?, collection_date date?, txn_date date, narration text?, journal_entry_id char(36)?, created_by char(36)?, created_at datetime(6), is_reversed tinyint(1), reversal_of char(36)?, reversed_by char(36)?, reversed_at datetime(6)?, reversal_reason text?, is_revised tinyint(1), revision_count int(11), last_correction_ref varchar(40)?, consolidated_into_txn_id char(36)?
- Keys — U PRIMARY(id), U uq_deposit_txn_number(society_id, txn_number), U uq_deposit_txn_receipt(society_id, receipt_number), ix_deposit_txn_account(deposit_account_id), ix_deposit_txn_member(member_id), ix_deposit_txn_date(txn_date), ix_deposit_txn_collection(collection_date), ix_deposit_txn_collector(collector_id), ix_deposit_txn_reversal(reversal_of), ix_deposit_txn_journal(journal_entry_id)
- Foreign keys — deposit_account_id → deposit_accounts.id, collector_id → users.id, journal_entry_id → journal_entries.id, member_id → members.id, reversal_of → deposit_transactions.id, society_id → societies.id
- Review leading indexes — consolidated_into_txn_id. No runtime token — none flagged.

### expenses

Stores expenses. 2 rows. Related source groups include Accounting, Corrections, MySQL, Savings. Outside initial schema. Migration references include migrate-ca-upgrade, migrate-correction-centre, migrate-expenses.

- Columns (? means nullable) — id char(36), society_id char(36), voucher_number varchar(50), expense_date date, account_id char(36), amount decimal(18,2), payment_mode varchar(20), paid_to varchar(255)?, reference_no varchar(100)?, remarks text?, journal_entry_id char(36)?, is_reversed tinyint(1), reversal_of char(36)?, reversed_by char(36)?, reversed_at datetime(6)?, reversal_reason text?, created_by char(36)?, created_at datetime(6), updated_at datetime(6), is_revised tinyint(1), revision_count int(11), last_correction_ref varchar(40)?, consolidated_into_txn_id char(36)?
- Keys — U PRIMARY(id), U uq_expenses_voucher(voucher_number), ix_expenses_society(society_id), ix_expenses_date(expense_date), ix_expenses_account(account_id), ix_expenses_journal(journal_entry_id), ix_expenses_is_reversed(is_reversed), fk_expenses_created_by(created_by)
- Foreign keys — account_id → account_heads.id, created_by → users.id, journal_entry_id → journal_entries.id, society_id → societies.id
- Review leading indexes — consolidated_into_txn_id. No runtime token — none flagged.

### fd_interest_rates

Stores fd interest rates. 0 rows. Related source groups include Deposits, Platform. Outside initial schema. Migration references include migrate-ca-upgrade.

- Columns (? means nullable) — id char(36), society_id char(36), product_id char(36)?, min_tenure_months int(11), max_tenure_months int(11), member_category varchar(40), interest_rate decimal(6,2), effective_from date, effective_to date?, is_active tinyint(1), created_by char(36)?, updated_by char(36)?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), ix_fd_rates_society(society_id, is_active, effective_from)
- Foreign keys — society_id → societies.id
- Review leading indexes — product_id. No runtime token — none flagged.

### financial_period_locks

Stores financial period locks. 0 rows. Related source groups include Accounting, Corrections, Platform, Reports. Outside initial schema. Migration references include migrate-ca-upgrade.

- Columns (? means nullable) — id char(36), society_id char(36), lock_until_date date, reason text?, is_active tinyint(1), locked_by char(36)?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), ix_fin_locks_society(society_id, is_active)
- Foreign keys — none declared
- Review leading indexes — none flagged. No runtime token — none flagged.

### fund_transfer_settings

Stores fund transfer settings. 1 rows. Related source groups include Notifications, Tests, Transfers. Outside initial schema. Migration references include migrate-fund-transfers, migrate-notifications-qr.

- Columns (? means nullable) — id char(36), society_id char(36), is_enabled tinyint(1), min_amount decimal(19,2), max_amount decimal(19,2), daily_limit decimal(19,2), monthly_limit decimal(19,2), daily_txn_limit int(11), monthly_txn_limit int(11), charge_type varchar(20), charge_value decimal(19,2), require_mpin tinyint(1), beneficiary_cooling_minutes int(11), high_risk_threshold decimal(19,2), min_balance_lock_enabled tinyint(1), min_balance_lock_amount decimal(19,2), updated_by char(36)?, created_at datetime(6), updated_at datetime(6), qr_transfer_enabled tinyint(1), qr_generation_enabled tinyint(1), qr_gallery_scan_enabled tinyint(1)
- Keys — U PRIMARY(id), U uq_ft_settings_society(society_id)
- Foreign keys — society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### fund_transfers

Stores fund transfers. 0 rows. Related source groups include Backup, Corrections, Notifications, Tests, Transfers. Outside initial schema. Migration references include migrate-fund-transfers, migrate-notifications-qr.

- Columns (? means nullable) — id char(36), society_id char(36), reference_number varchar(50), idempotency_key varchar(120), sender_member_id char(36), sender_account_id char(36), receiver_member_id char(36), receiver_account_id char(36), amount decimal(19,2), fee_amount decimal(19,2), total_debit decimal(19,2), status varchar(20), description text?, failure_reason text?, authorization_id char(36)?, sender_txn_id char(36)?, receiver_txn_id char(36)?, journal_entry_id char(36)?, reversal_journal_id char(36)?, reversed_by char(36)?, reversed_at datetime(6)?, reversal_reason text?, reviewed_by char(36)?, reviewed_at datetime(6)?, review_notes text?, ip_address varchar(60)?, created_at datetime(6), updated_at datetime(6), transfer_source varchar(20), qr_token_id char(36)?
- Keys — U PRIMARY(id), U uq_ft_reference(society_id, reference_number), U uq_ft_idempotency(sender_member_id, idempotency_key), ix_ft_sender(sender_member_id, created_at), ix_ft_receiver(receiver_member_id, created_at), ix_ft_status(status), ix_ft_created(created_at), fk_ft_sender_acct(sender_account_id), fk_ft_receiver_acct(receiver_account_id), fk_ft_journal(journal_entry_id), fk_ft_rev_journal(reversal_journal_id)
- Foreign keys — journal_entry_id → journal_entries.id, receiver_account_id → savings_accounts.id, receiver_member_id → members.id, reversal_journal_id → journal_entries.id, sender_account_id → savings_accounts.id, sender_member_id → members.id, society_id → societies.id
- Review leading indexes — authorization_id, sender_txn_id, receiver_txn_id, qr_token_id. No runtime token — none flagged.

### journal_entries

Stores journal entries. 47 rows. Related source groups include Accounting, Corrections, Fees, Loans, MySQL, Operations, Reports, Savings, Transfers. In initial schema. Migration references include migrate-expenses, migrate-fund-transfers, migrate-loan-disbursements, migrate-membership-fees.

- Columns (? means nullable) — id char(36), society_id char(36), voucher_number varchar(40), entry_date date, narration text?, module varchar(40), reference_id varchar(120)?, amount decimal(18,2), created_by char(36)?, created_at datetime(6), is_reversal tinyint(1), reversal_of char(36)?
- Keys — U PRIMARY(id), U uq_journal_entries_voucher(society_id, voucher_number), ix_journal_entries_date(entry_date), ix_journal_entries_module(module), ix_journal_entries_reversal(reversal_of)
- Foreign keys — reversal_of → journal_entries.id, society_id → societies.id
- Review leading indexes — reference_id. No runtime token — none flagged.

### journal_lines

Stores journal lines. 94 rows. Related source groups include Accounting, Backup, Corrections, Fees, Loans, MySQL, Operations, Reports, Savings, Tests, Transfers. In initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), entry_id char(36), account_id char(36), member_id char(36)?, debit decimal(18,2), credit decimal(18,2), narration text?, created_at datetime(6)
- Keys — U PRIMARY(id), ix_journal_lines_entry(entry_id), ix_journal_lines_account(account_id), ix_journal_lines_member(member_id)
- Foreign keys — account_id → account_heads.id, entry_id → journal_entries.id, member_id → members.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### loan_applications

Stores loan applications. 0 rows. Related source groups include Collections, Corrections, Dashboard, Loans, Member portal, Membership, MySQL, Notifications, Reports, Tests. In initial schema. Migration references include migrate-ca-upgrade, migrate-expenses, migrate-loan-disbursements.

- Columns (? means nullable) — id char(36), society_id char(36), member_id char(36), product_id char(36), application_number varchar(40), requested_amount decimal(18,2), approved_amount decimal(18,2)?, tenure_months int(11), interest_rate decimal(6,2), interest_method varchar(20), purpose text?, status varchar(20), applied_date date, first_due_date date?, decided_by char(36)?, decided_at datetime(6)?, decision_remarks text?, created_by char(36)?, created_at datetime(6), updated_at datetime(6), disbursed_amount decimal(18,2)?, remaining_disbursement_amount decimal(18,2)?, disbursed_date date?, disbursement_mode varchar(20)?, disbursement_journal_id char(36)?, disbursed_by char(36)?, disbursed_at datetime(6)?, disbursement_remarks text?, repayment_frequency varchar(20), interest_period varchar(20), repayment_weekday tinyint(4)?, repayment_day_of_month tinyint(4)?, processing_fee_amount decimal(18,2), late_penalty_rate decimal(6,2), terms_confirmed_at datetime(6)?, terms_confirmed_by char(36)?, day_count_convention varchar(20), interest_collection_policy varchar(40), tenure_days int(11), maturity_date date?
- Keys — U PRIMARY(id), U uq_loan_app_number(society_id, application_number), ix_loan_app_member(member_id), ix_loan_app_product(product_id), ix_loan_app_status(status)
- Foreign keys — member_id → members.id, product_id → loan_products.id, society_id → societies.id
- Review leading indexes — disbursement_journal_id. No runtime token — none flagged.

### loan_disbursements

Stores loan disbursements. 0 rows. Related source groups include Corrections, Dashboard, Loans, Member portal, Reports. Outside initial schema. Migration references include migrate-ca-upgrade, migrate-loan-disbursements.

- Columns (? means nullable) — id char(36), society_id char(36), application_id char(36), member_id char(36), disbursement_number varchar(50), amount decimal(18,2), payment_mode varchar(20), txn_date date, status varchar(20), idempotency_key varchar(120)?, reference_no varchar(100)?, failure_reason text?, journal_entry_id char(36)?, remarks text?, disbursed_by char(36)?, created_at datetime(6), updated_at datetime(6), gross_amount decimal(18,2), upfront_interest_enabled tinyint(1), upfront_interest_amount decimal(18,2), net_disbursement_amount decimal(18,2), interest_period_days int(11)?, interest_destination_code varchar(20), upfront_interest_ref varchar(60)?
- Keys — U PRIMARY(id), U uq_loan_disb_number(society_id, disbursement_number), U uq_loan_disb_idempotency(idempotency_key), ix_loan_disb_app(application_id), ix_loan_disb_member(member_id), ix_loan_disb_status(status), ix_loan_disb_date(txn_date), fk_loan_disb_journal(journal_entry_id)
- Foreign keys — application_id → loan_applications.id, journal_entry_id → journal_entries.id, member_id → members.id, society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### loan_documents

Stores loan documents. 0 rows. Related source groups include Loans, MySQL. In initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), application_id char(36), doc_type varchar(60), party varchar(20), reference varchar(190)?, file_path text?, file_name varchar(255)?, is_received tinyint(1), remarks text?, uploaded_by char(36)?, created_at datetime(6)
- Keys — U PRIMARY(id), ix_loan_document_app(application_id)
- Foreign keys — application_id → loan_applications.id
- Review leading indexes — none flagged. No runtime token — file_path, file_name.

### loan_guarantors

Stores loan guarantors. 0 rows. Related source groups include Loans, MySQL. In initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), application_id char(36), member_id char(36)?, full_name varchar(190), relationship varchar(60)?, mobile varchar(20)?, address text?, created_at datetime(6)
- Keys — U PRIMARY(id), ix_loan_guarantor_app(application_id), ix_loan_guarantor_member(member_id)
- Foreign keys — application_id → loan_applications.id, member_id → members.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### loan_products

Stores loan products. 3 rows. Related source groups include Corrections, Loans, Member portal, MySQL, Notifications, Reports, Tests. In initial schema. Migration references include migrate-ca-upgrade.

- Columns (? means nullable) — id char(36), society_id char(36), code varchar(40), name varchar(190), interest_method varchar(20), interest_rate decimal(6,3), max_amount decimal(18,2)?, max_tenure_months int(11)?, is_active tinyint(1), created_at datetime(6), updated_at datetime(6), repayment_frequency varchar(20), interest_period varchar(20), processing_fee_rate decimal(6,2), late_penalty_rate decimal(6,2), interest_collection_policy varchar(40), tenure_months int(11)?, tenure_days int(11), max_tenure_days int(11)?
- Keys — U PRIMARY(id), U uq_loan_products_code(society_id, code)
- Foreign keys — society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### loan_repayments

Stores loan repayments. 0 rows. Related source groups include Collections, Corrections, Loans, Member portal, MySQL, Reports, Savings. In initial schema. Migration references include migrate-ca-upgrade, migrate-correction-centre, migrate-expenses.

- Columns (? means nullable) — id char(36), society_id char(36), application_id char(36), member_id char(36), schedule_id char(36)?, receipt_number varchar(40), txn_number varchar(40), amount decimal(18,2), principal_component decimal(18,2), interest_component decimal(18,2), penalty_component decimal(18,2), payment_mode varchar(20), txn_date date, narration text?, journal_entry_id char(36)?, created_by char(36)?, created_at datetime(6), is_reversed tinyint(1), reversal_of char(36)?, reversed_by char(36)?, reversed_at datetime(6)?, reversal_reason text?, idempotency_key varchar(120)?, reference_no varchar(120)?, is_revised tinyint(1), revision_count int(11), last_correction_ref varchar(40)?, consolidated_into_txn_id char(36)?
- Keys — U PRIMARY(id), U uq_loan_repay_txn(society_id, txn_number), U uq_loan_repay_receipt(society_id, receipt_number), ix_loan_repay_app(application_id), ix_loan_repay_member(member_id), ix_loan_repay_date(txn_date), ix_loan_repay_schedule(schedule_id), ix_loan_repay_reversal(reversal_of), ix_loan_repay_journal(journal_entry_id)
- Foreign keys — application_id → loan_applications.id, journal_entry_id → journal_entries.id, member_id → members.id, reversal_of → loan_repayments.id, schedule_id → loan_schedules.id, society_id → societies.id
- Review leading indexes — consolidated_into_txn_id. No runtime token — none flagged.

### loan_schedule_revisions

Stores loan schedule revisions. 0 rows. Related source groups include Loans, Platform. Outside initial schema. Migration references include migrate-ca-upgrade.

- Columns (? means nullable) — id char(36), application_id char(36), revision_no int(11), reason varchar(190), previous_terms_json longtext?, previous_schedule_json longtext, created_by char(36)?, created_at datetime(6)
- Keys — U PRIMARY(id), ix_sched_rev_app(application_id)
- Foreign keys — none declared
- Review leading indexes — none flagged. No runtime token — none flagged.

### loan_schedules

Stores loan schedules. 0 rows. Related source groups include Corrections, Loans, Member portal, MySQL, Notifications, Reports, Tests. In initial schema. Migration references include migrate-ca-upgrade.

- Columns (? means nullable) — id char(36), application_id char(36), installment_no int(11), due_date date, principal decimal(18,2), interest decimal(18,2), total_due decimal(18,2), outstanding decimal(18,2), paid_amount decimal(18,2), status varchar(20), created_at datetime(6), opening_principal decimal(18,2), actual_days int(11)
- Keys — U PRIMARY(id), U uq_loan_schedule_installment(application_id, installment_no), ix_loan_schedule_due(due_date), ix_loan_schedule_status(status)
- Foreign keys — application_id → loan_applications.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### member_beneficiaries

Stores member beneficiaries. 0 rows. Related source groups include Transfers. Outside initial schema. Migration references include migrate-fund-transfers.

- Columns (? means nullable) — id char(36), member_id char(36), beneficiary_member_id char(36), beneficiary_account_id char(36), nickname varchar(100)?, cooling_until datetime(6)?, is_active tinyint(1), created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_member_beneficiary(member_id, beneficiary_account_id), ix_ben_member(member_id), fk_ben_target_member(beneficiary_member_id), fk_ben_target_account(beneficiary_account_id)
- Foreign keys — member_id → members.id, beneficiary_account_id → savings_accounts.id, beneficiary_member_id → members.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### member_consents

Stores member consents. 0 rows. Related source groups include Compliance, Platform, Transfers. Outside initial schema. Migration references include migrate-production-modules.

- Columns (? means nullable) — id char(36), member_id char(36), consent_type varchar(60), version varchar(30), accepted_at datetime(6), ip_address varchar(60)?, user_agent varchar(255)?
- Keys — U PRIMARY(id), U uq_member_consent(member_id, consent_type, version)
- Foreign keys — member_id → members.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### member_device_tokens

Stores member device tokens. 0 rows. Related source groups include Member portal, Notifications, Tests. Outside initial schema. Migration references include migrate-notifications-qr.

- Columns (? means nullable) — id char(36), member_id char(36), fcm_token varchar(512), platform varchar(24), device_name varchar(120)?, app_version varchar(40)?, is_active tinyint(1), last_seen_at datetime(6), disabled_at datetime(6)?, created_at datetime(6), updated_at datetime(6), session_family_id char(36)?
- Keys — U PRIMARY(id), U uq_device_fcm_token(fcm_token), ix_device_member_active(member_id, is_active), ix_device_session(session_family_id)
- Foreign keys — member_id → members.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### member_documents

Stores member documents. 0 rows. Related source groups include Membership, MySQL. In initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), member_id char(36), doc_type varchar(60), file_path text, file_name varchar(255)?, uploaded_by char(36)?, created_at datetime(6)
- Keys — U PRIMARY(id), ix_member_documents_member(member_id)
- Foreign keys — member_id → members.id
- Review leading indexes — none flagged. No runtime token — file_path, file_name.

### member_id_cards

Stores member id cards. 5 rows. Related source groups include Cards, Membership, Transfers. Outside initial schema. Migration references include migrate-id-cards.

- Columns (? means nullable) — id char(36), society_id char(36), member_id char(36), card_number varchar(50), qr_token varchar(128), status enum('active','revoked'), card_version int(11), generated_by char(36)?, generated_at datetime(6), updated_by char(36)?, updated_at datetime(6), revoked_by char(36)?, revoked_at datetime(6)?, revoked_reason varchar(500)?, active_member_lock varchar(36)?
- Keys — U PRIMARY(id), U uq_id_cards_qr_token(qr_token), U uq_id_cards_active_member(active_member_lock), idx_id_cards_member(member_id), idx_id_cards_society(society_id), idx_id_cards_card_number(card_number)
- Foreign keys — member_id → members.id
- Review leading indexes — none flagged. No runtime token — active_member_lock.

### member_kyc

Stores member kyc. 16 rows. Related source groups include Cards, Corrections, Dashboard, Member portal, Membership, MySQL, Tests. In initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), member_id char(36), aadhaar_number varchar(20), pan_number varchar(20)?, voter_id varchar(40)?, other_id_type varchar(60)?, other_id_number varchar(60)?, identity_proof_url text?, address_proof_url text?, kyc_status varchar(20), verified_by char(36)?, verified_at datetime(6)?, remarks text?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_member_kyc_member(member_id), U uq_member_kyc_aadhaar(aadhaar_number), ix_member_kyc_status(kyc_status)
- Foreign keys — member_id → members.id
- Review leading indexes — voter_id. No runtime token — identity_proof_url, address_proof_url.

### member_mpin

Stores member mpin. 0 rows. Related source groups include Tests, Transfers. Outside initial schema. Migration references include migrate-fund-transfers.

- Columns (? means nullable) — id char(36), member_id char(36), mpin_hash varchar(255), failed_attempts int(11), locked_until datetime(6)?, is_transfer_suspended tinyint(1), suspension_reason text?, last_verified_at datetime(6)?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_member_mpin_member(member_id)
- Foreign keys — member_id → members.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### member_nominees

Stores member nominees. 4 rows. Related source groups include Cards, Corrections, Member portal, Membership, MySQL. In initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), member_id char(36), full_name varchar(190), relationship varchar(60), date_of_birth date?, address text?, mobile varchar(20)?, share_percent decimal(5,2), created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), ix_member_nominees_member(member_id)
- Foreign keys — member_id → members.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### member_password_resets

Stores member password resets. 0 rows. Related source groups include Member portal, Membership, MySQL. Outside initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), member_id char(36), status varchar(20), note text?, handled_by char(36)?, handled_at datetime(6)?, created_at datetime(6)
- Keys — U PRIMARY(id), ix_mpr_member(member_id), ix_mpr_status(status)
- Foreign keys — member_id → members.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### member_qr_codes

Stores member qr codes. 1 rows. Related source groups include Notifications, Transfers. Outside initial schema. Migration references include migrate-notifications-qr.

- Columns (? means nullable) — id char(36), society_id char(36), member_id char(36), savings_account_id char(36), qr_token varchar(96), is_active tinyint(1), revoked_at datetime(6)?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_member_qr_token(qr_token), ix_member_qr_account(savings_account_id, is_active), ix_member_qr_member(member_id, is_active)
- Foreign keys — savings_account_id → savings_accounts.id, member_id → members.id
- Review leading indexes — society_id. No runtime token — none flagged.

### member_transfer_limits

Stores member transfer limits. 0 rows. Related source groups include Transfers. Outside initial schema. Migration references include migrate-fund-transfers.

- Columns (? means nullable) — id char(36), member_id char(36), daily_limit decimal(19,2)?, monthly_limit decimal(19,2)?, daily_txn_limit int(11)?, monthly_txn_limit int(11)?, is_suspended tinyint(1), suspension_reason text?, updated_by char(36)?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_member_limits_member(member_id)
- Foreign keys — member_id → members.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### members

Stores members. 16 rows. Related source groups include Cards, Collections, Compliance, Corrections, Dashboard, Deposits, Fees, Loans, Member portal, Membership, MySQL, Notifications, Operations, Platform, Reports, Savings, Shares, Tests, Transfers. In initial schema. Migration references include migrate-ca-upgrade, migrate-expenses, migrate-fund-transfers, migrate-id-cards, migrate-introducer, migrate-loan-disbursements, migrate-membership-fees, migrate-notifications-qr, migrate-production-modules, migrate-savings-verification.

- Columns (? means nullable) — id char(36), society_id char(36), branch_id char(36)?, member_number varchar(40), full_name varchar(190), guardian_name varchar(190)?, date_of_birth date?, gender varchar(20), mobile varchar(20), email varchar(190)?, address text?, city varchar(120)?, district varchar(120)?, state varchar(120)?, pincode varchar(12)?, occupation varchar(120)?, status varchar(20), joined_date date, photo_url text?, password_hash varchar(255)?, must_change_password tinyint(1), portal_failed_attempts int(11), portal_locked_until datetime(6)?, last_portal_login_at datetime(6)?, remarks text?, created_by char(36)?, deleted_at datetime(6)?, created_at datetime(6), updated_at datetime(6), photo_version int(11), photo_updated_at datetime(6)?, photo_updated_by char(36)?, signature_url varchar(255)?, signature_version int(11), signature_uploaded_at datetime(6)?, signature_uploaded_by char(36)?, signature_updated_at datetime(6)?, signature_updated_by char(36)?, introducer_id char(36)?
- Keys — U PRIMARY(id), U uq_members_society_number(society_id, member_number), U uq_members_mobile(mobile), ix_members_status(status), ix_members_full_name(full_name), ix_members_mobile(mobile), ix_members_branch(branch_id), idx_members_introducer(introducer_id)
- Foreign keys — branch_id → branches.id, introducer_id → members.id, society_id → societies.id
- Review leading indexes — none flagged. No runtime token — photo_updated_at, photo_updated_by, signature_updated_at, signature_updated_by.

### membership_fees

Stores membership fees. 1 rows. Related source groups include Corrections, Fees, Membership. Outside initial schema. Migration references include migrate-correction-centre, migrate-membership-fees.

- Columns (? means nullable) — id char(36), society_id char(36), member_id char(36), fee_amount decimal(18,2), payment_mode varchar(20), payment_status varchar(20), active_member_id char(36)?, receipt_number varchar(50)?, payment_reference varchar(120)?, idempotency_key varchar(120)?, collected_by char(36)?, collected_at datetime(6)?, collection_date date?, journal_entry_id char(36)?, reversal_journal_id char(36)?, reversed_by char(36)?, reversed_at datetime(6)?, reversal_reason text?, cancelled_by char(36)?, cancelled_at datetime(6)?, cancellation_reason text?, remarks text?, created_by char(36)?, created_at datetime(6), updated_at datetime(6), is_revised tinyint(1), revision_count int(11), last_correction_ref varchar(40)?, consolidated_into_txn_id char(36)?
- Keys — U PRIMARY(id), U uq_membership_fees_active_member(active_member_id), U uq_membership_fees_receipt(society_id, receipt_number), U uq_membership_fees_reference(society_id, payment_reference), U uq_membership_fees_idempotency(idempotency_key), ix_membership_fees_society(society_id), ix_membership_fees_member(member_id), ix_membership_fees_status(payment_status), ix_membership_fees_date(collection_date), ix_membership_fees_collected_by(collected_by), ix_membership_fees_journal(journal_entry_id), fk_mf_rev_journal(reversal_journal_id), fk_mf_created_by(created_by)
- Foreign keys — collected_by → users.id, created_by → users.id, journal_entry_id → journal_entries.id, member_id → members.id, reversal_journal_id → journal_entries.id, society_id → societies.id
- Review leading indexes — consolidated_into_txn_id. No runtime token — active_member_id.

### mpin_transfer_authorizations

Stores mpin transfer authorizations. 0 rows. Related source groups include Transfers. Outside initial schema. Migration references include migrate-fund-transfers.

- Columns (? means nullable) — id char(36), token_hash varchar(128), sender_member_id char(36), sender_account_id char(36), receiver_member_id char(36), receiver_account_id char(36), amount decimal(19,2), expires_at datetime(6), used_at datetime(6)?, created_at datetime(6)
- Keys — U PRIMARY(id), U uq_mpin_auth_token(token_hash), ix_mpin_auth_sender(sender_member_id)
- Foreign keys — sender_member_id → members.id
- Review leading indexes — sender_account_id, receiver_member_id, receiver_account_id. No runtime token — none flagged.

### notification_settings

Stores notification settings. 1 rows. Related source groups include Notifications. Outside initial schema. Migration references include migrate-notifications-qr.

- Columns (? means nullable) — id char(36), society_id char(36), push_enabled tinyint(1), emi_reminders_enabled tinyint(1), fd_reminders_enabled tinyint(1), rd_reminders_enabled tinyint(1), reminder_time_ist varchar(5), emi_days_before varchar(32), emi_overdue_days varchar(32), fd_days_before varchar(32), rd_days_before varchar(32), disabled_events_json text?, updated_by char(36)?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_notif_settings_society(society_id)
- Foreign keys — society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### notification_templates

Stores notification templates. 27 rows. Related source groups include Notifications. Outside initial schema. Migration references include migrate-notifications-qr.

- Columns (? means nullable) — id char(36), event_key varchar(64), category varchar(32), channel_id varchar(48), title_tpl varchar(190), body_tpl text, is_enabled tinyint(1), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_notif_tpl_event(event_key)
- Foreign keys — none declared
- Review leading indexes — channel_id. No runtime token — none flagged.

### numbering_series

Stores numbering series. 23 rows. Related source groups include Accounting, Corrections, Loans, MySQL, Operations, Society, Transfers. In initial schema. Migration references include migrate-correction-centre, migrate-expenses, migrate-fund-transfers, migrate-loan-disbursements, migrate-wallet-transfers.

- Columns (? means nullable) — id char(36), society_id char(36), series_key varchar(60), label varchar(150), prefix varchar(30), next_number bigint(20), padding int(11), created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_numbering_series(society_id, series_key)
- Foreign keys — society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### permissions

Stores permissions. 202 rows. Related source groups include Access, Accounting, Corrections, Fees, MySQL, Operations, Platform, Transfers. In initial schema. Migration references include migrate-ca-upgrade, migrate-correction-centre, migrate-expenses, migrate-fund-transfers, migrate-membership-fees, migrate-production-modules.

- Columns (? means nullable) — id char(36), module varchar(60), action varchar(40), created_at datetime(6)
- Keys — U PRIMARY(id), U uq_permissions_module_action(module, action)
- Foreign keys — none declared
- Review leading indexes — none flagged. No runtime token — none flagged.

### refresh_tokens

Stores refresh tokens. 11 rows. Related source groups include Member portal, Notifications, Platform, Tests. Outside initial schema. Migration references include migrate-production-modules.

- Columns (? means nullable) — id char(36), token_hash varchar(128), family_id char(36), subject_type varchar(20), subject_id char(36), expires_at datetime(6), revoked_at datetime(6)?, replaced_by_hash varchar(128)?, ip_address varchar(60)?, user_agent varchar(255)?, created_at datetime(6), device_public_key varchar(256)?, session_started_at datetime(6)?, last_activity_at datetime(6)?
- Keys — U PRIMARY(id), U uq_rt_token_hash(token_hash), ix_rt_subject(subject_type, subject_id), ix_rt_family(family_id)
- Foreign keys — none declared
- Review leading indexes — subject_id. No runtime token — none flagged.

### role_permissions

Stores role permissions. 612 rows. Related source groups include Access, Accounting, Fees, MySQL, Operations, Platform, Transfers. In initial schema. Migration references include migrate-ca-upgrade, migrate-expenses, migrate-fund-transfers, migrate-membership-fees, migrate-production-modules.

- Columns (? means nullable) — id char(36), role_code varchar(60), permission_id char(36), created_at datetime(6)
- Keys — U PRIMARY(id), U uq_role_permissions(role_code, permission_id), ix_role_permissions_permission(permission_id)
- Foreign keys — permission_id → permissions.id, role_code → roles.code
- Review leading indexes — none flagged. No runtime token — none flagged.

### roles

Stores roles. 8 rows. Related source groups include Access, Fees, MySQL, Platform, Transfers. In initial schema. Migration references include migrate-ca-upgrade, migrate-fund-transfers, migrate-membership-fees, migrate-production-modules.

- Columns (? means nullable) — code varchar(60), name varchar(120), description text?, is_system tinyint(1), sort_order int(11), created_at datetime(6)
- Keys — U PRIMARY(code)
- Foreign keys — none declared
- Review leading indexes — none flagged. No runtime token — none flagged.

### savings_accounts

Stores savings accounts. 5 rows. Related source groups include Backup, Corrections, Loans, Member portal, Membership, MySQL, Notifications, Operations, Reports, Savings, Tests, Transfers. In initial schema. Migration references include migrate-expenses, migrate-fund-transfers, migrate-notifications-qr.

- Columns (? means nullable) — id char(36), member_id char(36), account_number varchar(40), balance decimal(18,2), interest_rate decimal(6,3), status varchar(20), opened_date date, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_savings_accounts_number(account_number), ix_savings_accounts_member(member_id)
- Foreign keys — member_id → members.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### savings_transactions

Stores savings transactions. 5 rows. Related source groups include Collections, Corrections, Member portal, MySQL, Operations, Reports, Savings, Tests, Transfers. In initial schema. Migration references include migrate-correction-centre, migrate-expenses, migrate-savings-verification.

- Columns (? means nullable) — id char(36), society_id char(36), savings_account_id char(36), member_id char(36), txn_number varchar(40), receipt_number varchar(40), txn_type varchar(30), amount decimal(18,2), balance_after decimal(18,2), payment_mode varchar(20), counterparty_account_id char(36)?, txn_date date, narration text?, journal_entry_id char(36)?, created_by char(36)?, created_at datetime(6), is_reversed tinyint(1), reversal_of char(36)?, reversed_by char(36)?, reversed_at datetime(6)?, reversal_reason text?, idempotency_key varchar(120)?, is_revised tinyint(1), revision_count int(11), last_correction_ref varchar(40)?, consolidated_into_txn_id char(36)?
- Keys — U PRIMARY(id), U uq_savings_txn_number(society_id, txn_number), U uq_savings_txn_idempotency(idempotency_key), ix_savings_txn_account(savings_account_id), ix_savings_txn_member(member_id), ix_savings_txn_date(txn_date), ix_savings_txn_reversal(reversal_of), ix_savings_txn_journal(journal_entry_id), ix_savings_txn_cparty(counterparty_account_id)
- Foreign keys — savings_account_id → savings_accounts.id, counterparty_account_id → savings_accounts.id, journal_entry_id → journal_entries.id, member_id → members.id, reversal_of → savings_transactions.id, society_id → societies.id
- Review leading indexes — consolidated_into_txn_id. No runtime token — none flagged.

### savings_withdrawal_verifications

Stores savings withdrawal verifications. 0 rows. Related source groups include Savings. Outside initial schema. Migration references include migrate-savings-verification.

- Columns (? means nullable) — id char(36), society_id char(36), savings_transaction_id char(36), member_id char(36), savings_account_id char(36), photo_verified tinyint(1), signature_verified tinyint(1), verified_by char(36), verified_at datetime(6), photo_version int(11), signature_version int(11), override_used tinyint(1), override_reason varchar(500)?, override_approved_by char(36)?, created_at datetime(6)
- Keys — U PRIMARY(id), idx_swv_txn(savings_transaction_id), idx_swv_member(member_id), idx_swv_account(savings_account_id)
- Foreign keys — none declared
- Review leading indexes — society_id. No runtime token — override_used, override_approved_by.

### scheduled_reminders

Stores scheduled reminders. 0 rows. Related source groups include Notifications. Outside initial schema. Migration references include migrate-notifications-qr.

- Columns (? means nullable) — id char(36), reminder_key varchar(180), member_id char(36), entity_type varchar(40), entity_id char(36), event_type varchar(64), due_date date, reminder_offset int(11), sent_at datetime(6)
- Keys — U PRIMARY(id), U uq_sched_reminder_key(reminder_key), ix_sched_member(member_id)
- Foreign keys — member_id → members.id
- Review leading indexes — entity_id. No runtime token — none flagged.

### share_accounts

Stores share accounts. 6 rows. Related source groups include Corrections, Membership, MySQL, Operations, Shares. In initial schema. Migration references include migrate-expenses.

- Columns (? means nullable) — id char(36), member_id char(36), account_number varchar(40), shares_count int(11), share_value decimal(18,2), total_amount decimal(18,2), status varchar(20), opened_date date, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_share_accounts_number(account_number), ix_share_accounts_member(member_id)
- Foreign keys — member_id → members.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### share_certificates

Stores share certificates. 6 rows. Related source groups include Corrections, Membership, MySQL, Shares. In initial schema. Migration references include migrate-expenses.

- Columns (? means nullable) — id char(36), society_id char(36), member_id char(36), share_account_id char(36), certificate_number varchar(40), shares_from int(11), shares_to int(11), shares_count int(11), face_value decimal(18,2), total_value decimal(18,2), issued_date date, status varchar(20), transaction_id char(36)?, created_at datetime(6)
- Keys — U PRIMARY(id), U uq_share_cert_number(society_id, certificate_number), ix_share_cert_member(member_id), ix_share_cert_account(share_account_id), ix_share_cert_txn(transaction_id)
- Foreign keys — share_account_id → share_accounts.id, member_id → members.id, society_id → societies.id, transaction_id → share_transactions.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### share_transactions

Stores share transactions. 6 rows. Related source groups include Corrections, MySQL, Reports, Savings, Shares. In initial schema. Migration references include migrate-correction-centre, migrate-expenses.

- Columns (? means nullable) — id char(36), society_id char(36), share_account_id char(36), member_id char(36), txn_number varchar(40), receipt_number varchar(40)?, txn_type varchar(30), shares_count int(11), share_value decimal(18,2), amount decimal(18,2), balance_shares int(11), payment_mode varchar(20), counterparty_member_id char(36)?, txn_date date, remarks text?, journal_entry_id char(36)?, created_by char(36)?, created_at datetime(6), is_reversed tinyint(1), reversal_of char(36)?, reversed_by char(36)?, reversed_at datetime(6)?, reversal_reason text?, is_revised tinyint(1), revision_count int(11), last_correction_ref varchar(40)?, consolidated_into_txn_id char(36)?
- Keys — U PRIMARY(id), ix_share_txn_member(member_id), ix_share_txn_date(txn_date), ix_share_txn_account(share_account_id), ix_share_txn_reversal(reversal_of), ix_share_txn_journal(journal_entry_id), ix_share_txn_counterparty(counterparty_member_id), fk_share_txn_society(society_id)
- Foreign keys — share_account_id → share_accounts.id, counterparty_member_id → members.id, journal_entry_id → journal_entries.id, member_id → members.id, reversal_of → share_transactions.id, society_id → societies.id
- Review leading indexes — consolidated_into_txn_id. No runtime token — none flagged.

### societies

Stores societies. 1 rows. Related source groups include Access, Accounting, Backup, Cards, Corrections, Fees, Loans, Member portal, MySQL, Notifications, Operations, Platform, Reports, Savings, Society, Tests, Transfers, Version. In initial schema. Migration references include migrate-app-version, migrate-ca-upgrade, migrate-correction-centre, migrate-expenses, migrate-fund-transfers, migrate-loan-disbursements, migrate-membership-fees, migrate-notifications-qr, migrate-production-modules, migrate-wallet-transfers.

- Columns (? means nullable) — id char(36), name varchar(255), registration_number varchar(100)?, registration_date date?, address text?, city varchar(120)?, district varchar(120)?, state varchar(120)?, pincode varchar(12)?, contact_number varchar(30)?, email varchar(190)?, pan varchar(20)?, gstin varchar(20)?, logo_url text?, financial_year_start date?, financial_year_end date?, working_days longtext, holidays longtext, interest_config longtext, is_active tinyint(1), created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_societies_registration_number(registration_number)
- Foreign keys — none declared
- Review leading indexes — none flagged. No runtime token — none flagged.

### system_settings

Stores system settings. 2 rows. Related source groups include Access, Backup, MySQL. In initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), society_id char(36)?, setting_key varchar(80), setting_value longtext, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_system_settings(society_id, setting_key)
- Foreign keys — society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### transaction_notifications

Stores transaction notifications. 8 rows. Related source groups include Member portal, Notifications, Platform, Tests, Transfers. Outside initial schema. Migration references include migrate-fund-transfers, migrate-notifications-qr, migrate-production-modules.

- Columns (? means nullable) — id char(36), member_id char(36), transfer_id char(36)?, channel varchar(20), event_type varchar(60)?, recipient_address varchar(190)?, idempotency_key varchar(160)?, title varchar(190), message text, status varchar(20), provider_name varchar(60)?, provider_ref varchar(190)?, attempt_count int(11), max_attempts int(11), next_retry_at datetime(6)?, sent_at datetime(6)?, delivered_at datetime(6)?, is_read tinyint(1), read_at datetime(6)?, error_message text?, created_at datetime(6), category varchar(32), deep_link varchar(190)?, channel_id varchar(48)?, in_app_id char(36)?
- Keys — U PRIMARY(id), U uq_tn_idempotency(idempotency_key), ix_tn_member(member_id, is_read, created_at), fk_tn_transfer(transfer_id), ix_tn_queue(status, next_retry_at)
- Foreign keys — member_id → members.id, transfer_id → fund_transfers.id
- Review leading indexes — channel_id, in_app_id. No runtime token — none flagged.

### transfer_disputes

Stores transfer disputes. 0 rows. Related source groups include Transfers. Outside initial schema. Migration references include migrate-fund-transfers.

- Columns (? means nullable) — id char(36), transfer_id char(36), raised_by_member_id char(36), reason text, status varchar(20), resolution_notes text?, first_approved_by char(36)?, first_approved_at datetime(6)?, second_approved_by char(36)?, second_approved_at datetime(6)?, resolved_by char(36)?, resolved_at datetime(6)?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), ix_td_transfer(transfer_id), ix_td_status(status), fk_td_member(raised_by_member_id)
- Foreign keys — raised_by_member_id → members.id, transfer_id → fund_transfers.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### transfer_security_logs

Stores transfer security logs. 0 rows. Related source groups include Transfers. Outside initial schema. Migration references include migrate-fund-transfers.

- Columns (? means nullable) — id char(36), member_id char(36)?, event_type varchar(60), severity varchar(20), description text, metadata longtext?, ip_address varchar(60)?, created_at datetime(6)
- Keys — U PRIMARY(id), ix_tsl_member(member_id, created_at), ix_tsl_severity(severity, created_at)
- Foreign keys — none declared
- Review leading indexes — none flagged. No runtime token — none flagged.

### user_roles

Stores user roles. 8 rows. Related source groups include Access, Corrections, MySQL, Operations, Savings, Tests. In initial schema. Migration references include none detected.

- Columns (? means nullable) — id char(36), user_id char(36), role_code varchar(60), society_id char(36)?, created_at datetime(6)
- Keys — U PRIMARY(id), U uq_user_roles(user_id, role_code), ix_user_roles_role(role_code), fk_user_roles_society(society_id)
- Foreign keys — role_code → roles.code, society_id → societies.id, user_id → users.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### users

Stores users. 2 rows. Related source groups include Access, Accounting, Collections, Corrections, Deposits, Fees, Loans, MySQL, Operations, Platform, Reports, Savings, Tests, Transfers. In initial schema. Migration references include migrate-expenses, migrate-membership-fees.

- Columns (? means nullable) — id char(36), society_id char(36)?, branch_id char(36)?, full_name varchar(190), email varchar(190)?, phone varchar(30)?, password_hash varchar(255), is_active tinyint(1), must_change_password tinyint(1), failed_login_attempts int(11), locked_until datetime(6)?, last_login_at datetime(6)?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_users_email(email), ix_users_society(society_id), fk_users_branch(branch_id)
- Foreign keys — branch_id → branches.id, society_id → societies.id
- Review leading indexes — none flagged. No runtime token — none flagged.

### wallet_bank_transfers

Stores wallet bank transfers. 1 rows. Related source groups include Transfers. Outside initial schema. Migration references include migrate-wallet-transfers.

- Columns (? means nullable) — id char(36), society_id char(36), transfer_number varchar(50), contra_voucher_number varchar(50), transfer_type enum('wallet_to_bank','bank_to_wallet'), source_account_id char(36), destination_account_id char(36), amount decimal(14,2), transaction_date date, bank_reference varchar(120)?, narration varchar(500)?, document_path varchar(255)?, document_name varchar(255)?, journal_entry_id char(36)?, reversal_journal_id char(36)?, status enum('posted','reversed'), idempotency_key varchar(120)?, source_balance_before decimal(14,2), source_balance_after decimal(14,2), destination_balance_before decimal(14,2), destination_balance_after decimal(14,2), created_by char(36)?, approved_by char(36)?, reversed_by char(36)?, reversed_at datetime(6)?, reversal_reason varchar(500)?, created_at datetime(6), updated_at datetime(6)
- Keys — U PRIMARY(id), U uq_wbt_transfer_no(transfer_number), U uq_wbt_contra_no(contra_voucher_number), U uq_wbt_idempotency(idempotency_key), idx_wbt_society_date(society_id, transaction_date), idx_wbt_status(status), idx_wbt_journal(journal_entry_id), fk_wbt_source_acct(source_account_id), fk_wbt_dest_acct(destination_account_id)
- Foreign keys — destination_account_id → account_heads.id, source_account_id → account_heads.id
- Review leading indexes — reversal_journal_id. No runtime token — none flagged.
