-- ============================================================================
-- Co-operative Society Management System — reference / configuration data
-- Run AFTER 01-schema.sql on the `cooperative_society` database.
-- ============================================================================
SET NAMES utf8mb4;
USE `cooperative_society`;
SET FOREIGN_KEY_CHECKS = 0;

-- society ------------------------------------------------------------------
INSERT INTO `societies` (`id`, `name`, `registration_number`, `registration_date`, `address`, `city`, `district`, `state`, `pincode`, `contact_number`, `email`, `pan`, `gstin`, `logo_url`, `financial_year_start`, `financial_year_end`, `working_days`, `holidays`, `interest_config`, `is_active`, `created_at`, `updated_at`) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Sri Sai Mutually Aided Thrift & Credit Co-operative Society Ltd.', 'MACS/2016/AP/0472', '2016-06-14', '2-14/7, Gandhi Road, Beside Union Bank', 'Vijayawada', 'NTR', 'Andhra Pradesh', '520002', '+91 866 245 7788', 'contact@srisaimacs-demo.in', 'AABCS1429J', '37AABCS1429J1ZP', NULL, '2026-04-01', '2027-03-31', '["Mon","Tue","Wed","Thu","Fri","Sat"]', '[]', '{"fd_rate":8.5,"rd_rate":7.5,"loan_rate":14,"penalty_rate":2,"savings_rate":4}', 1, '2026-08-26 05:19:37.262873', '2026-08-26 08:59:06.064127');

-- branches -----------------------------------------------------------------
INSERT INTO `branches` (`id`, `society_id`, `code`, `name`, `address`, `city`, `contact_number`, `is_active`, `created_at`, `updated_at`) VALUES
  ('7c840f5c-78ed-4569-8b7d-768d447166bf', '11111111-1111-1111-1111-111111111111', 'HO', 'Head Office', NULL, 'Vijayawada', '+91 866 245 7788', 1, '2026-08-26 05:19:37.262873', '2026-08-26 05:19:37.262873'),
  ('72855fcc-266b-4a05-8df8-8926612a2e5a', '11111111-1111-1111-1111-111111111111', 'BR1', 'Governorpet Branch', NULL, 'Vijayawada', '+91 866 245 7789', 1, '2026-08-26 05:19:37.262873', '2026-08-26 05:19:37.262873');

-- roles --------------------------------------------------------------------
INSERT INTO `roles` (`code`, `name`, `description`, `is_system`, `sort_order`, `created_at`) VALUES
  ('super_admin', 'Super Admin', 'Full unrestricted system access', 1, 1, '2026-08-26 05:19:37.262873'),
  ('society_admin', 'Society Admin', 'Society configuration and management', 1, 2, '2026-08-26 05:19:37.262873'),
  ('manager', 'Manager', 'Operational and financial management', 1, 3, '2026-08-26 05:19:37.262873'),
  ('accountant', 'Accountant', 'Accounting, cash book, ledgers and reports', 1, 4, '2026-08-26 05:19:37.262873'),
  ('loan_officer', 'Loan Officer', 'Loan applications, approvals and collections', 1, 5, '2026-08-26 05:19:37.262873'),
  ('cashier', 'Cashier', 'Deposits, withdrawals, receipts and cash operations', 1, 6, '2026-08-26 05:19:37.262873'),
  ('staff', 'Staff', 'Limited access to assigned modules', 1, 7, '2026-08-26 05:19:37.262873');

-- permissions --------------------------------------------------------------
INSERT INTO `permissions` (`id`, `module`, `action`, `created_at`) VALUES
  ('01ab844a-68eb-407f-97d0-3485bfc6c3d1', 'accounting', 'approve', '2026-08-26 05:19:37.262873'),
  ('b8da60cd-f9dc-4161-9270-0e58c8fb6b3c', 'accounting', 'create', '2026-08-26 05:19:37.262873'),
  ('ebaf2d3d-1578-4c98-a981-a33771d5325a', 'accounting', 'delete', '2026-08-26 05:19:37.262873'),
  ('d4fafac0-9bf5-49a5-a3cc-6dad7e42bc2a', 'accounting', 'edit', '2026-08-26 05:19:37.262873'),
  ('e95b20f0-3431-453d-a380-fa619107377d', 'accounting', 'export', '2026-08-26 05:19:37.262873'),
  ('22ca34fe-d979-41dc-a22c-a0cca05852d8', 'accounting', 'manage', '2026-08-26 05:19:37.262873'),
  ('314f119a-ad3e-46aa-bdd5-59589160ba50', 'accounting', 'print', '2026-08-26 05:19:37.262873'),
  ('8f811277-6b4e-4660-a292-5a5c867e9e70', 'accounting', 'reject', '2026-08-26 05:19:37.262873'),
  ('ee62edf0-c59c-4ed6-a82c-1939cdef551c', 'accounting', 'view', '2026-08-26 05:19:37.262873'),
  ('ce06e7dc-920a-499a-b15e-969c20583e31', 'audit', 'approve', '2026-08-26 05:19:37.262873'),
  ('4d1e9ae8-a428-45a9-8bad-dab7080f535d', 'audit', 'create', '2026-08-26 05:19:37.262873'),
  ('986abaea-6eb6-4fcc-a417-a5b997013c33', 'audit', 'delete', '2026-08-26 05:19:37.262873'),
  ('3d4a1653-7f6e-450f-b029-ab4454f1ef68', 'audit', 'edit', '2026-08-26 05:19:37.262873'),
  ('acb870dd-361b-4abe-98fe-b1c852d06084', 'audit', 'export', '2026-08-26 05:19:37.262873'),
  ('5a938368-43b1-4af1-8663-d142ed3090bc', 'audit', 'manage', '2026-08-26 05:19:37.262873'),
  ('a88806d3-65c2-4dd4-9084-7823a7f90fca', 'audit', 'print', '2026-08-26 05:19:37.262873'),
  ('2117afbe-ea98-4281-9171-32cfec234eea', 'audit', 'reject', '2026-08-26 05:19:37.262873'),
  ('3495b4cd-62b2-44b6-910a-6c4e4afcbb27', 'audit', 'view', '2026-08-26 05:19:37.262873'),
  ('68680eab-afda-4633-a464-d762235ad356', 'backup', 'approve', '2026-08-26 05:19:37.262873'),
  ('0f15db56-df7c-4db1-9d33-61840aea5bba', 'backup', 'create', '2026-08-26 05:19:37.262873'),
  ('fee72a66-1e87-434f-86a4-060ebfd2cbe6', 'backup', 'delete', '2026-08-26 05:19:37.262873'),
  ('6fe89fd1-6e33-4c83-9816-be2e4f34d695', 'backup', 'edit', '2026-08-26 05:19:37.262873'),
  ('c88250a3-ccec-4e88-943b-3702be19bddc', 'backup', 'export', '2026-08-26 05:19:37.262873'),
  ('7473c7b1-d2d5-4516-959f-3fc152e328f6', 'backup', 'manage', '2026-08-26 05:19:37.262873'),
  ('b4675316-e369-4b64-91d0-d6b577138d32', 'backup', 'print', '2026-08-26 05:19:37.262873'),
  ('4ac4fc11-8724-4686-a8b7-0b70dfb81abd', 'backup', 'reject', '2026-08-26 05:19:37.262873'),
  ('8e8eee99-fdae-42fe-a55f-516f490b3e0c', 'backup', 'view', '2026-08-26 05:19:37.262873'),
  ('c68d9c7b-8321-4a22-92a8-95730507b7e5', 'collections', 'approve', '2026-08-26 05:19:37.262873'),
  ('7b27ef10-20a5-45d6-9e69-ef2b3df41027', 'collections', 'create', '2026-08-26 05:19:37.262873'),
  ('c39fb2a8-258d-420d-bcb0-b26ae10cf819', 'collections', 'delete', '2026-08-26 05:19:37.262873'),
  ('aac8cd6a-b450-4f23-a2f0-0bfd21d2fee6', 'collections', 'edit', '2026-08-26 05:19:37.262873'),
  ('1fef4626-8603-45d1-a3dd-606f05024cfe', 'collections', 'export', '2026-08-26 05:19:37.262873'),
  ('767e36e4-03e3-4616-aedb-465cc06efdeb', 'collections', 'manage', '2026-08-26 05:19:37.262873'),
  ('9bb6cab5-7e42-4f13-9e8b-2f686a565d84', 'collections', 'print', '2026-08-26 05:19:37.262873'),
  ('8ba7137d-80da-4533-a53e-639f666a68b0', 'collections', 'reject', '2026-08-26 05:19:37.262873'),
  ('c3a6b0d1-d2b5-4412-a281-358c2deca7af', 'collections', 'view', '2026-08-26 05:19:37.262873'),
  ('660d4def-e982-468d-8bbb-02549d5c3b69', 'dashboard', 'approve', '2026-08-26 05:19:37.262873'),
  ('0ab1cd73-feca-4ce1-b29f-4336f8346668', 'dashboard', 'create', '2026-08-26 05:19:37.262873'),
  ('b94db2b2-aae6-4413-99cc-608d61cf331b', 'dashboard', 'delete', '2026-08-26 05:19:37.262873'),
  ('b973a948-1d7a-43af-9858-597805074f3a', 'dashboard', 'edit', '2026-08-26 05:19:37.262873'),
  ('0c6eed18-ba1d-4cf5-9adf-efa15433ca2c', 'dashboard', 'export', '2026-08-26 05:19:37.262873'),
  ('93d641c0-e4cc-43e8-b45d-989ad1f9bd64', 'dashboard', 'manage', '2026-08-26 05:19:37.262873'),
  ('1e12eb15-65dd-44fc-a317-54843565577a', 'dashboard', 'print', '2026-08-26 05:19:37.262873'),
  ('713fc57e-6614-4fae-b53e-e70291c27b7a', 'dashboard', 'reject', '2026-08-26 05:19:37.262873'),
  ('b8b6f321-1c2d-47d2-b7e8-a95dfea20158', 'dashboard', 'view', '2026-08-26 05:19:37.262873'),
  ('a0c2dd5c-f75d-45f4-bec0-e682973a38db', 'deposits', 'approve', '2026-08-26 05:19:37.262873'),
  ('840f3aee-de90-4536-8c59-fdd930987536', 'deposits', 'create', '2026-08-26 05:19:37.262873'),
  ('40001dbc-16ac-433c-b4d9-57a39eda7d66', 'deposits', 'delete', '2026-08-26 05:19:37.262873'),
  ('db0cf432-7cba-41d3-9f5a-546f1eb996d8', 'deposits', 'edit', '2026-08-26 05:19:37.262873'),
  ('3dfd0c54-084a-4438-8eec-76cf14d8caf9', 'deposits', 'export', '2026-08-26 05:19:37.262873'),
  ('5d74e39d-3dd8-46fc-a4c4-58cbde4fa31c', 'deposits', 'manage', '2026-08-26 05:19:37.262873'),
  ('4842de59-1fe3-4229-8a25-362464c9e636', 'deposits', 'print', '2026-08-26 05:19:37.262873'),
  ('49ba95f5-66f1-4ef0-9096-34841f2c808d', 'deposits', 'reject', '2026-08-26 05:19:37.262873'),
  ('57c76405-50f1-4004-998e-a0861f25ded6', 'deposits', 'view', '2026-08-26 05:19:37.262873'),
  ('b04ff72a-82cb-444d-89bc-52650f842e88', 'kyc', 'approve', '2026-08-26 05:19:37.262873'),
  ('bcc73519-a98e-4701-81ed-aa5b6db67d1e', 'kyc', 'create', '2026-08-26 05:19:37.262873'),
  ('eedd10a7-5f4a-45a9-906a-301d0fc85aae', 'kyc', 'delete', '2026-08-26 05:19:37.262873'),
  ('0dbecbd2-5993-4733-8167-f0fc664c6270', 'kyc', 'edit', '2026-08-26 05:19:37.262873'),
  ('76a67e79-a812-46c3-8daa-1bf1cf587c80', 'kyc', 'export', '2026-08-26 05:19:37.262873'),
  ('25d4e32e-86bc-442f-a472-d84cf0d06069', 'kyc', 'manage', '2026-08-26 05:19:37.262873'),
  ('502b841d-e126-4fcc-8238-9cb2686872de', 'kyc', 'print', '2026-08-26 05:19:37.262873'),
  ('5dab83b1-ccda-4dac-8eef-f80b613c4cc3', 'kyc', 'reject', '2026-08-26 05:19:37.262873'),
  ('2f89568b-0d4c-4981-8959-3d3ef34021ba', 'kyc', 'view', '2026-08-26 05:19:37.262873'),
  ('b3b58b74-6703-488b-9701-ff558555e08f', 'loans', 'approve', '2026-08-26 05:19:37.262873'),
  ('f8bc6198-2d76-496e-9153-fc90e2d85cd2', 'loans', 'create', '2026-08-26 05:19:37.262873'),
  ('53790226-73dc-4c83-9465-e29e31587506', 'loans', 'delete', '2026-08-26 05:19:37.262873'),
  ('80937b57-0214-44d9-915b-5a8d9bb3ed65', 'loans', 'edit', '2026-08-26 05:19:37.262873'),
  ('78fa81c8-8f67-4099-bd68-c0b6616dffd4', 'loans', 'export', '2026-08-26 05:19:37.262873'),
  ('e905b604-15e3-4035-b847-0e2c80374433', 'loans', 'manage', '2026-08-26 05:19:37.262873'),
  ('f47c0d6f-68ea-4d24-b129-0ac269f002c8', 'loans', 'print', '2026-08-26 05:19:37.262873'),
  ('7c84f92e-cfa1-476d-9139-ded7d37f514d', 'loans', 'reject', '2026-08-26 05:19:37.262873'),
  ('b3c1d425-ebf2-473c-afb0-6f8714716d1d', 'loans', 'view', '2026-08-26 05:19:37.262873'),
  ('98cf0341-d170-418a-94a2-11388d702f96', 'members', 'approve', '2026-08-26 05:19:37.262873'),
  ('13f2d1c4-41db-4663-8e5f-23db9226db7a', 'members', 'create', '2026-08-26 05:19:37.262873'),
  ('77db1609-c8cd-4eec-a26e-5f1c0cc488b3', 'members', 'delete', '2026-08-26 05:19:37.262873'),
  ('af5020d1-c660-4337-928f-544478d71fd0', 'members', 'edit', '2026-08-26 05:19:37.262873'),
  ('0e880c3a-b7f8-4014-8788-72aec2ce828e', 'members', 'export', '2026-08-26 05:19:37.262873'),
  ('088ee251-c3e9-4e88-8921-090772e9265a', 'members', 'manage', '2026-08-26 05:19:37.262873'),
  ('e058c1f9-35c7-4be8-a229-73e6f7210718', 'members', 'print', '2026-08-26 05:19:37.262873'),
  ('472bef7c-2b54-438f-8b7a-253d1a6dab88', 'members', 'reject', '2026-08-26 05:19:37.262873'),
  ('53e55b31-963c-492d-8db8-1c1070cb36a9', 'members', 'view', '2026-08-26 05:19:37.262873'),
  ('a459ec6f-d146-4a49-a39b-3b384e07a88e', 'nominees', 'approve', '2026-08-26 05:19:37.262873'),
  ('2cab6c4f-b3a1-43f7-92e0-ba3c1b7ba791', 'nominees', 'create', '2026-08-26 05:19:37.262873'),
  ('9fd782e7-4e34-4914-9911-b7817957dddc', 'nominees', 'delete', '2026-08-26 05:19:37.262873'),
  ('362ad0e8-9b46-4580-95d0-eed7eec2cd5f', 'nominees', 'edit', '2026-08-26 05:19:37.262873'),
  ('a1d3a10a-08fb-4718-943f-aa651a2407d2', 'nominees', 'export', '2026-08-26 05:19:37.262873'),
  ('0a1124a5-50c5-45c6-8ca1-0acb04187c04', 'nominees', 'manage', '2026-08-26 05:19:37.262873'),
  ('ec8d4c69-c5ac-4ddd-b099-42a027956c48', 'nominees', 'print', '2026-08-26 05:19:37.262873'),
  ('9f1eeeda-d5c3-4865-85f8-a775ca442a74', 'nominees', 'reject', '2026-08-26 05:19:37.262873'),
  ('f708a3c9-5e45-42e8-a864-468210048e5a', 'nominees', 'view', '2026-08-26 05:19:37.262873'),
  ('392e3b94-93b9-4492-9856-f111498e542e', 'permissions', 'approve', '2026-08-26 05:19:37.262873'),
  ('e06905e8-df53-499f-b104-1292ae7f2d4a', 'permissions', 'create', '2026-08-26 05:19:37.262873'),
  ('3bee3ed4-d5c2-42e6-b1d9-f35b2704e446', 'permissions', 'delete', '2026-08-26 05:19:37.262873'),
  ('7dca197b-be2f-425f-b989-61c63c83b102', 'permissions', 'edit', '2026-08-26 05:19:37.262873'),
  ('c1424b6f-e6cc-4a6d-975f-0ad8c5b8dd05', 'permissions', 'export', '2026-08-26 05:19:37.262873'),
  ('6134d6c4-fc44-4e58-9472-0bf30b52d744', 'permissions', 'manage', '2026-08-26 05:19:37.262873'),
  ('17078624-7300-4bf6-b648-1df9d78f3a3e', 'permissions', 'print', '2026-08-26 05:19:37.262873'),
  ('f895c329-a269-45ea-9df4-4a07eb55e4d1', 'permissions', 'reject', '2026-08-26 05:19:37.262873'),
  ('6bcf57bf-c755-491a-a420-151ef18e55d7', 'permissions', 'view', '2026-08-26 05:19:37.262873'),
  ('dd0d81e3-438b-406e-9609-44fd7dad67b6', 'reports', 'approve', '2026-08-26 05:19:37.262873'),
  ('1fba2cf9-a155-40cb-96fa-3ed454b48f57', 'reports', 'create', '2026-08-26 05:19:37.262873'),
  ('01130785-96e7-453e-b21a-d30ba8bbb1d7', 'reports', 'delete', '2026-08-26 05:19:37.262873'),
  ('7155a50f-7112-4b4b-9f6a-4a093c08d9fd', 'reports', 'edit', '2026-08-26 05:19:37.262873'),
  ('478e50da-d958-4145-960e-e16a8dcdf8d2', 'reports', 'export', '2026-08-26 05:19:37.262873'),
  ('6c25a34d-d4df-4665-8135-c58cf3034464', 'reports', 'manage', '2026-08-26 05:19:37.262873'),
  ('2ef7af2a-cec4-44a2-8ede-0ddd927e7922', 'reports', 'print', '2026-08-26 05:19:37.262873'),
  ('3262cfb3-8797-4876-aa58-67d209604664', 'reports', 'reject', '2026-08-26 05:19:37.262873'),
  ('87f67e8d-4d16-4f31-953c-93de50650c30', 'reports', 'view', '2026-08-26 05:19:37.262873'),
  ('175250f1-7949-4938-857a-ffb93aeef420', 'roles', 'approve', '2026-08-26 05:19:37.262873'),
  ('7da16b7e-d5e0-40c0-9e4e-3ac205056735', 'roles', 'create', '2026-08-26 05:19:37.262873'),
  ('c21e61f3-1a8f-404e-b410-499a0651408b', 'roles', 'delete', '2026-08-26 05:19:37.262873'),
  ('89681be8-ff24-431c-83cb-32ccd1556985', 'roles', 'edit', '2026-08-26 05:19:37.262873'),
  ('722f2dbc-0940-4c66-baa9-5b9b820b803c', 'roles', 'export', '2026-08-26 05:19:37.262873'),
  ('3f0160ec-0cb0-471d-9383-86ac80aa3748', 'roles', 'manage', '2026-08-26 05:19:37.262873'),
  ('6629b91e-e327-4c69-8179-f3ce6bddfe01', 'roles', 'print', '2026-08-26 05:19:37.262873'),
  ('403c7447-e3be-4768-8df2-c387842bfb21', 'roles', 'reject', '2026-08-26 05:19:37.262873'),
  ('d6a2bacc-f965-4203-bf3d-137a127c047a', 'roles', 'view', '2026-08-26 05:19:37.262873'),
  ('4dfcf8a2-bf09-4eaa-a511-6029fa08083b', 'savings', 'approve', '2026-08-26 05:19:37.262873'),
  ('3397f1b4-9e5b-4610-a133-7cab3385b18a', 'savings', 'create', '2026-08-26 05:19:37.262873'),
  ('029e009c-ddf3-4d33-8d9b-e9aa32d2eaf8', 'savings', 'delete', '2026-08-26 05:19:37.262873'),
  ('5a8b129a-9a4b-4dc3-a408-94b06d1544a8', 'savings', 'edit', '2026-08-26 05:19:37.262873'),
  ('80f4adee-c30d-466d-8831-c89a963858e7', 'savings', 'export', '2026-08-26 05:19:37.262873'),
  ('4083d126-bba2-420e-9fe5-41894922b3b4', 'savings', 'manage', '2026-08-26 05:19:37.262873'),
  ('6e9d801d-ca79-4835-a628-97ccd19d1398', 'savings', 'print', '2026-08-26 05:19:37.262873'),
  ('ebcef85a-8b3c-4aec-8c94-4b22ade67d68', 'savings', 'reject', '2026-08-26 05:19:37.262873'),
  ('45f18315-e319-47ee-b95f-a3d7101e6198', 'savings', 'view', '2026-08-26 05:19:37.262873'),
  ('54fe97de-ff19-4c9c-8641-fab4212b9afc', 'settings', 'approve', '2026-08-26 05:19:37.262873'),
  ('6c1b9258-a72d-41c6-912e-94cd672bdcb0', 'settings', 'create', '2026-08-26 05:19:37.262873'),
  ('9ceae188-8a0f-40fc-8232-9f0dc22aa28e', 'settings', 'delete', '2026-08-26 05:19:37.262873'),
  ('aea58bf1-7b13-49ef-940a-b6c7a4d2fa58', 'settings', 'edit', '2026-08-26 05:19:37.262873'),
  ('3c2e76b1-1782-4814-ae7b-43ca6ac77192', 'settings', 'export', '2026-08-26 05:19:37.262873'),
  ('aaf46829-17db-43af-b1b3-f1509b25ada6', 'settings', 'manage', '2026-08-26 05:19:37.262873'),
  ('6d1eb1eb-2e79-4143-b9ae-a0254a45d684', 'settings', 'print', '2026-08-26 05:19:37.262873'),
  ('2c6a4c50-20af-423b-a8d7-d3d7c8ffe334', 'settings', 'reject', '2026-08-26 05:19:37.262873'),
  ('822af14e-62b9-4c94-8004-c111979cb4c1', 'settings', 'view', '2026-08-26 05:19:37.262873'),
  ('7cc189fb-f8c8-43fd-9e50-ab352027ec1e', 'share_capital', 'approve', '2026-08-26 05:19:37.262873'),
  ('cb355585-a925-4b09-a3cf-4f522ace953f', 'share_capital', 'create', '2026-08-26 05:19:37.262873'),
  ('09629827-9ee6-44c4-9915-dc69ee9a5261', 'share_capital', 'delete', '2026-08-26 05:19:37.262873'),
  ('b6adfbcc-9335-43bb-a480-e22165b8f8a7', 'share_capital', 'edit', '2026-08-26 05:19:37.262873'),
  ('58c29054-9b31-44ae-bd59-70b030bf3e2d', 'share_capital', 'export', '2026-08-26 05:19:37.262873'),
  ('6ff9cae8-8509-4b0d-ab97-44882d9f8e98', 'share_capital', 'manage', '2026-08-26 05:19:37.262873'),
  ('818bbb56-87f9-4091-8ce8-a92c0b925d82', 'share_capital', 'print', '2026-08-26 05:19:37.262873'),
  ('8b0e93d4-d73f-4129-a43d-d27fd98b3c14', 'share_capital', 'reject', '2026-08-26 05:19:37.262873'),
  ('d10d084f-7f36-4ed1-8398-0707af2e0658', 'share_capital', 'view', '2026-08-26 05:19:37.262873'),
  ('91ffefd3-8db9-4857-8c6c-5420ce8f5792', 'society', 'approve', '2026-08-26 05:19:37.262873'),
  ('900e5c4a-e749-4511-a4c7-92065d69cc7d', 'society', 'create', '2026-08-26 05:19:37.262873'),
  ('c08bdf56-9c13-4416-af29-245096a8248e', 'society', 'delete', '2026-08-26 05:19:37.262873'),
  ('1afe1a89-71d3-4a18-8278-8b2b754ece3b', 'society', 'edit', '2026-08-26 05:19:37.262873'),
  ('5b889d51-dbc4-41ad-867b-78f1b828ffaf', 'society', 'export', '2026-08-26 05:19:37.262873'),
  ('f52f6733-62da-473b-9816-1e7b256051ff', 'society', 'manage', '2026-08-26 05:19:37.262873'),
  ('fc5d2c8c-6b35-4b16-b3dc-a16cfeb54b66', 'society', 'print', '2026-08-26 05:19:37.262873'),
  ('7dffcda2-767a-43f1-9ae2-b81ec25e4be0', 'society', 'reject', '2026-08-26 05:19:37.262873'),
  ('f15b7ef4-3429-41e3-b0fc-032982cbec08', 'society', 'view', '2026-08-26 05:19:37.262873'),
  ('f2131c5c-bac9-4e11-85f5-18d6072f3cb3', 'users', 'approve', '2026-08-26 05:19:37.262873'),
  ('d10b0a73-7d53-4f72-97c3-c02253fe999f', 'users', 'create', '2026-08-26 05:19:37.262873'),
  ('8d1e449f-7b59-4f33-96fb-4a2f0e8bca78', 'users', 'delete', '2026-08-26 05:19:37.262873'),
  ('d89e91a5-2e68-4cb9-9f63-c4b07a112bd6', 'users', 'edit', '2026-08-26 05:19:37.262873'),
  ('8347ee50-7239-43b0-82af-2d3e824c4136', 'users', 'export', '2026-08-26 05:19:37.262873'),
  ('d0bf0903-d485-4ffa-aa57-7b1aa0253535', 'users', 'manage', '2026-08-26 05:19:37.262873'),
  ('b1a5efb9-b9b3-4648-88f7-dc9948e6b54d', 'users', 'print', '2026-08-26 05:19:37.262873'),
  ('467da8dc-3ca1-4185-9fcc-5fe3cf41ba7d', 'users', 'reject', '2026-08-26 05:19:37.262873'),
  ('233152af-f062-47c6-b311-b1f4cb918352', 'users', 'view', '2026-08-26 05:19:37.262873');

-- role permissions ---------------------------------------------------------
INSERT INTO `role_permissions` (`id`, `role_code`, `permission_id`)
SELECT UUID(), t.role_code, p.id FROM (
  SELECT 'accountant' AS role_code, 'accounting' AS module, 'create' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'accounting' AS module, 'edit' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'accounting' AS module, 'export' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'accounting' AS module, 'print' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'accounting' AS module, 'view' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'dashboard' AS module, 'create' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'dashboard' AS module, 'edit' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'dashboard' AS module, 'export' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'dashboard' AS module, 'print' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'dashboard' AS module, 'view' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'deposits' AS module, 'create' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'deposits' AS module, 'edit' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'deposits' AS module, 'export' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'deposits' AS module, 'print' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'deposits' AS module, 'view' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'loans' AS module, 'create' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'loans' AS module, 'edit' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'loans' AS module, 'export' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'loans' AS module, 'print' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'loans' AS module, 'view' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'members' AS module, 'create' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'members' AS module, 'edit' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'members' AS module, 'export' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'members' AS module, 'print' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'members' AS module, 'view' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'reports' AS module, 'create' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'reports' AS module, 'edit' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'reports' AS module, 'export' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'reports' AS module, 'print' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'reports' AS module, 'view' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'savings' AS module, 'create' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'savings' AS module, 'edit' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'savings' AS module, 'export' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'savings' AS module, 'print' AS action UNION ALL
  SELECT 'accountant' AS role_code, 'savings' AS module, 'view' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'collections' AS module, 'create' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'collections' AS module, 'print' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'collections' AS module, 'view' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'dashboard' AS module, 'create' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'dashboard' AS module, 'print' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'dashboard' AS module, 'view' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'deposits' AS module, 'create' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'deposits' AS module, 'print' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'deposits' AS module, 'view' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'members' AS module, 'create' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'members' AS module, 'print' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'members' AS module, 'view' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'savings' AS module, 'create' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'savings' AS module, 'print' AS action UNION ALL
  SELECT 'cashier' AS role_code, 'savings' AS module, 'view' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'collections' AS module, 'approve' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'collections' AS module, 'create' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'collections' AS module, 'edit' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'collections' AS module, 'export' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'collections' AS module, 'print' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'collections' AS module, 'reject' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'collections' AS module, 'view' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'dashboard' AS module, 'approve' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'dashboard' AS module, 'create' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'dashboard' AS module, 'edit' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'dashboard' AS module, 'export' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'dashboard' AS module, 'print' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'dashboard' AS module, 'reject' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'dashboard' AS module, 'view' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'kyc' AS module, 'approve' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'kyc' AS module, 'create' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'kyc' AS module, 'edit' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'kyc' AS module, 'export' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'kyc' AS module, 'print' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'kyc' AS module, 'reject' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'kyc' AS module, 'view' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'loans' AS module, 'approve' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'loans' AS module, 'create' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'loans' AS module, 'edit' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'loans' AS module, 'export' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'loans' AS module, 'print' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'loans' AS module, 'reject' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'loans' AS module, 'view' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'members' AS module, 'approve' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'members' AS module, 'create' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'members' AS module, 'edit' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'members' AS module, 'export' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'members' AS module, 'print' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'members' AS module, 'reject' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'members' AS module, 'view' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'reports' AS module, 'approve' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'reports' AS module, 'create' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'reports' AS module, 'edit' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'reports' AS module, 'export' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'reports' AS module, 'print' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'reports' AS module, 'reject' AS action UNION ALL
  SELECT 'loan_officer' AS role_code, 'reports' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'accounting' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'accounting' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'accounting' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'accounting' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'accounting' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'accounting' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'accounting' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'audit' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'audit' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'audit' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'audit' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'audit' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'audit' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'audit' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'collections' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'collections' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'collections' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'collections' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'collections' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'collections' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'collections' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'dashboard' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'dashboard' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'dashboard' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'dashboard' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'dashboard' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'dashboard' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'dashboard' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'deposits' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'deposits' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'deposits' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'deposits' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'deposits' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'deposits' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'deposits' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'kyc' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'kyc' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'kyc' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'kyc' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'kyc' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'kyc' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'kyc' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'loans' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'loans' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'loans' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'loans' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'loans' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'loans' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'loans' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'members' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'members' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'members' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'members' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'members' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'members' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'members' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'nominees' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'nominees' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'nominees' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'nominees' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'nominees' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'nominees' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'nominees' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'reports' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'reports' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'reports' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'reports' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'reports' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'reports' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'reports' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'savings' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'savings' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'savings' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'savings' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'savings' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'savings' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'savings' AS module, 'view' AS action UNION ALL
  SELECT 'manager' AS role_code, 'share_capital' AS module, 'approve' AS action UNION ALL
  SELECT 'manager' AS role_code, 'share_capital' AS module, 'create' AS action UNION ALL
  SELECT 'manager' AS role_code, 'share_capital' AS module, 'edit' AS action UNION ALL
  SELECT 'manager' AS role_code, 'share_capital' AS module, 'export' AS action UNION ALL
  SELECT 'manager' AS role_code, 'share_capital' AS module, 'print' AS action UNION ALL
  SELECT 'manager' AS role_code, 'share_capital' AS module, 'reject' AS action UNION ALL
  SELECT 'manager' AS role_code, 'share_capital' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'accounting' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'accounting' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'accounting' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'accounting' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'accounting' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'accounting' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'accounting' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'accounting' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'accounting' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'audit' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'audit' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'audit' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'audit' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'audit' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'audit' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'audit' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'audit' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'audit' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'backup' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'backup' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'backup' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'backup' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'backup' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'backup' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'backup' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'collections' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'collections' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'collections' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'collections' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'collections' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'collections' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'collections' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'collections' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'collections' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'dashboard' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'dashboard' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'dashboard' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'dashboard' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'dashboard' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'dashboard' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'dashboard' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'dashboard' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'dashboard' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'deposits' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'deposits' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'deposits' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'deposits' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'deposits' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'deposits' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'deposits' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'deposits' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'deposits' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'kyc' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'kyc' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'kyc' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'kyc' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'kyc' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'kyc' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'kyc' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'kyc' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'kyc' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'loans' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'loans' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'loans' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'loans' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'loans' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'loans' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'loans' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'loans' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'loans' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'members' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'members' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'members' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'members' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'members' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'members' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'members' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'members' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'members' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'nominees' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'nominees' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'nominees' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'nominees' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'nominees' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'nominees' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'nominees' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'nominees' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'nominees' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'permissions' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'permissions' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'permissions' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'permissions' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'permissions' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'permissions' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'permissions' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'permissions' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'permissions' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'reports' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'reports' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'reports' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'reports' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'reports' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'reports' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'reports' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'reports' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'reports' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'roles' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'roles' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'roles' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'roles' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'roles' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'roles' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'roles' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'roles' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'roles' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'savings' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'savings' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'savings' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'savings' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'savings' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'savings' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'savings' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'savings' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'savings' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'settings' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'settings' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'settings' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'settings' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'settings' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'settings' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'settings' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'settings' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'settings' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'share_capital' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'share_capital' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'share_capital' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'share_capital' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'share_capital' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'share_capital' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'share_capital' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'share_capital' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'share_capital' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'society' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'society' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'society' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'society' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'society' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'society' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'society' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'society' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'society' AS module, 'view' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'users' AS module, 'approve' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'users' AS module, 'create' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'users' AS module, 'delete' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'users' AS module, 'edit' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'users' AS module, 'export' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'users' AS module, 'manage' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'users' AS module, 'print' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'users' AS module, 'reject' AS action UNION ALL
  SELECT 'society_admin' AS role_code, 'users' AS module, 'view' AS action UNION ALL
  SELECT 'staff' AS role_code, 'dashboard' AS module, 'view' AS action UNION ALL
  SELECT 'staff' AS role_code, 'members' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'accounting' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'accounting' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'accounting' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'accounting' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'accounting' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'accounting' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'accounting' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'accounting' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'accounting' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'audit' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'audit' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'audit' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'audit' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'audit' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'audit' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'audit' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'audit' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'audit' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'backup' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'backup' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'backup' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'backup' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'backup' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'backup' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'backup' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'backup' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'backup' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'collections' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'collections' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'collections' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'collections' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'collections' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'collections' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'collections' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'collections' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'collections' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'dashboard' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'dashboard' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'dashboard' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'dashboard' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'dashboard' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'dashboard' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'dashboard' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'dashboard' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'dashboard' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'deposits' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'deposits' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'deposits' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'deposits' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'deposits' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'deposits' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'deposits' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'deposits' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'deposits' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'kyc' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'kyc' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'kyc' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'kyc' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'kyc' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'kyc' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'kyc' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'kyc' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'kyc' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'loans' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'loans' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'loans' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'loans' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'loans' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'loans' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'loans' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'loans' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'loans' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'members' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'members' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'members' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'members' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'members' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'members' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'members' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'members' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'members' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'nominees' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'nominees' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'nominees' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'nominees' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'nominees' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'nominees' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'nominees' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'nominees' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'nominees' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'permissions' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'permissions' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'permissions' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'permissions' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'permissions' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'permissions' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'permissions' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'permissions' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'permissions' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'reports' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'reports' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'reports' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'reports' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'reports' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'reports' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'reports' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'reports' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'reports' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'roles' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'roles' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'roles' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'roles' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'roles' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'roles' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'roles' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'roles' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'roles' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'savings' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'savings' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'savings' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'savings' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'savings' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'savings' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'savings' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'savings' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'savings' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'settings' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'settings' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'settings' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'settings' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'settings' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'settings' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'settings' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'settings' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'settings' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'share_capital' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'share_capital' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'share_capital' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'share_capital' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'share_capital' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'share_capital' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'share_capital' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'share_capital' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'share_capital' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'society' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'society' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'society' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'society' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'society' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'society' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'society' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'society' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'society' AS module, 'view' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'users' AS module, 'approve' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'users' AS module, 'create' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'users' AS module, 'delete' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'users' AS module, 'edit' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'users' AS module, 'export' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'users' AS module, 'manage' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'users' AS module, 'print' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'users' AS module, 'reject' AS action UNION ALL
  SELECT 'super_admin' AS role_code, 'users' AS module, 'view' AS action
) t JOIN `permissions` p ON p.module = t.module AND p.action = t.action;

-- chart of accounts --------------------------------------------------------
INSERT INTO `account_heads` (`id`, `society_id`, `code`, `name`, `account_type`, `parent_id`, `is_cash`, `is_bank`, `is_system`, `is_active`, `created_at`, `updated_at`) VALUES
  ('6220412c-e4e2-4b35-be92-c5abe529939e', '11111111-1111-1111-1111-111111111111', '1000', 'Cash in Hand', 'asset', NULL, 1, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('4bb47235-37bb-41c4-abfd-cdb522842f14', '11111111-1111-1111-1111-111111111111', '1010', 'Bank Account', 'asset', NULL, 0, 1, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('44f31b6c-9c0d-413a-8415-5f59fb7de6a6', '11111111-1111-1111-1111-111111111111', '1200', 'Loans to Members', 'asset', NULL, 0, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('4ffdc9bc-ef9c-4411-8d01-e71039fea673', '11111111-1111-1111-1111-111111111111', '1300', 'Interest Receivable', 'asset', NULL, 0, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('3d0cfef3-c52a-4b1c-9047-c86cd42ee1ba', '11111111-1111-1111-1111-111111111111', '2000', 'Member Savings Deposits', 'liability', NULL, 0, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('721541e7-1d08-41c1-a84c-750104c5bae2', '11111111-1111-1111-1111-111111111111', '2100', 'Fixed Deposits', 'liability', NULL, 0, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('1b223c8f-c2ec-4422-8a1c-ed4b2fa0e44d', '11111111-1111-1111-1111-111111111111', '2200', 'Recurring Deposits', 'liability', NULL, 0, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('7aa3f1ff-7beb-427f-a142-d72490717561', '11111111-1111-1111-1111-111111111111', '2300', 'Recurring Deposit Liability', 'liability', NULL, 0, 0, 1, 1, '2026-08-26 08:20:04.039458', '2026-08-26 08:20:04.039458'),
  ('91b2f452-1dea-4427-bf88-6224f2a1fdbd', '11111111-1111-1111-1111-111111111111', '3000', 'Share Capital', 'equity', NULL, 0, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('3ade411f-5cb7-4ae8-b77a-2b972a4f60b9', '11111111-1111-1111-1111-111111111111', '3100', 'Reserve Fund', 'equity', NULL, 0, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('2f40280b-dec1-4a95-89f6-aa2375d8df79', '11111111-1111-1111-1111-111111111111', '4000', 'Interest Income on Loans', 'income', NULL, 0, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('fce38f72-b204-409b-8261-510b9ebe3c7d', '11111111-1111-1111-1111-111111111111', '4100', 'Fees and Charges', 'income', NULL, 0, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('9f3db452-820e-4f52-91aa-0032570d5057', '11111111-1111-1111-1111-111111111111', '5000', 'Interest Expense on Deposits', 'expense', NULL, 0, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('895a0bcb-0f98-4d25-9d51-06174054a16d', '11111111-1111-1111-1111-111111111111', '5100', 'Operating Expenses', 'expense', NULL, 0, 0, 1, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578');

-- numbering series --------------------------------------------------------
INSERT INTO `numbering_series` (`id`, `society_id`, `series_key`, `label`, `prefix`, `next_number`, `padding`, `created_at`, `updated_at`) VALUES
  ('d1c037d4-c159-42fe-a379-760b375c1fb4', '11111111-1111-1111-1111-111111111111', 'certificate', 'Share Certificate', 'CERT/', 1, 6, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('181c841b-4f95-4c83-9248-6eb21df201e0', '11111111-1111-1111-1111-111111111111', 'collection_batch', 'Collection Batches', 'COL-', 1, 6, '2026-08-26 08:20:04.039458', '2026-08-26 08:20:04.039458'),
  ('93bc7727-318b-4a11-8617-a708718704cf', '11111111-1111-1111-1111-111111111111', 'daily_deposit', 'Daily Deposit Accounts', 'DD-', 1, 6, '2026-08-26 08:20:04.039458', '2026-08-26 08:20:04.039458'),
  ('85c274f0-b2bb-468b-9d86-c0e29e498f98', '11111111-1111-1111-1111-111111111111', 'deposit', 'Deposit Account Number', 'DP-', 1, 6, '2026-08-26 05:19:37.262873', '2026-08-26 07:17:12.826025'),
  ('20c21e56-44f8-414d-bc51-5d6bae84aebc', '11111111-1111-1111-1111-111111111111', 'deposit_txn', 'Deposit Transactions', 'DTX-', 1, 6, '2026-08-26 08:20:04.039458', '2026-08-26 08:20:04.039458'),
  ('e446f2d5-e6b3-42b3-930f-5bec9c5218c7', '11111111-1111-1111-1111-111111111111', 'fixed_deposit', 'Fixed Deposit Accounts', 'FD-', 1, 6, '2026-08-26 08:20:04.039458', '2026-08-26 08:20:04.039458'),
  ('fff1f29f-7b85-4a02-8f0e-b3b99e2d28bf', '11111111-1111-1111-1111-111111111111', 'journal', 'Journal Voucher', 'JV/', 1, 6, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('d3efe0b3-4096-4930-a980-9952e5db4e50', '11111111-1111-1111-1111-111111111111', 'loan', 'Loan Account Number', 'LN-', 1, 6, '2026-08-26 05:19:37.262873', '2026-08-26 05:19:37.262873'),
  ('70a7bd3d-8a82-48bf-aa56-d4562b0d12a7', '11111111-1111-1111-1111-111111111111', 'loan_app', 'Loan Application', 'LA/', 1, 6, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('2fbeb804-2476-4939-99bf-e7998d0466a8', '11111111-1111-1111-1111-111111111111', 'loan_repayment', 'Loan Repayments', 'LRC-', 1, 6, '2026-08-26 08:20:04.039458', '2026-08-26 08:20:04.039458'),
  ('4346aaba-8a24-48f9-bac1-9bd56f81cd6f', '11111111-1111-1111-1111-111111111111', 'member', 'Member Number', 'MEM-', 16, 6, '2026-08-26 05:19:37.262873', '2026-08-26 05:19:37.262873'),
  ('9c1aa491-b33d-4c51-909a-5c6e6e108e72', '11111111-1111-1111-1111-111111111111', 'receipt', 'Receipt Number', 'RCP-', 1, 6, '2026-08-26 05:19:37.262873', '2026-08-26 05:19:37.262873'),
  ('739b7cf7-aa30-4e64-baf6-b4339429955a', '11111111-1111-1111-1111-111111111111', 'recurring_deposit', 'Recurring Deposit Accounts', 'RD-', 1, 6, '2026-08-26 08:20:04.039458', '2026-08-26 08:20:04.039458'),
  ('fe170491-cb63-45d2-b632-50d222159cae', '11111111-1111-1111-1111-111111111111', 'savings', 'Savings Account Number', 'SB-', 1, 6, '2026-08-26 05:19:37.262873', '2026-08-26 05:19:37.262873'),
  ('97184f05-eb6f-440d-ba73-91a35566abec', '11111111-1111-1111-1111-111111111111', 'savings_txn', 'Savings Transaction', 'STR/', 1, 6, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('0ffa5bfc-4bdd-4f6c-bd97-122a9ea436e6', '11111111-1111-1111-1111-111111111111', 'share', 'Share Account', 'SHR/', 1, 6, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('103958f2-80a5-4d5a-ad2e-f004874c647b', '11111111-1111-1111-1111-111111111111', 'share_txn', 'Share Transaction', 'STX/', 1, 6, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578');

-- deposit products --------------------------------------------------------
INSERT INTO `deposit_products` (`id`, `society_id`, `product_type`, `code`, `name`, `interest_rate`, `min_amount`, `max_amount`, `min_tenure_months`, `max_tenure_months`, `installment_frequency`, `premature_penalty_rate`, `is_active`, `created_at`, `updated_at`) VALUES
  ('ccdb991d-7a04-4e77-aab6-472097527684', '11111111-1111-1111-1111-111111111111', 'daily', 'DD001', 'Daily Deposit - Standard', 5, 10, NULL, 1, 60, 'daily', 0, 1, '2026-08-26 08:20:04.039458', '2026-08-26 08:20:04.039458'),
  ('cdf22ff4-45b5-44d3-a6df-98710b3b8269', '11111111-1111-1111-1111-111111111111', 'recurring', 'RD001', 'Recurring Deposit - Monthly', 6.5, 100, NULL, 6, 120, 'monthly', 1, 1, '2026-08-26 08:20:04.039458', '2026-08-26 08:20:04.039458'),
  ('df1bb16b-6dd8-499e-977e-079d53a029ef', '11111111-1111-1111-1111-111111111111', 'fixed', 'FD001', 'Fixed Deposit - 12 Months', 7.5, 1000, NULL, 6, 120, 'onetime', 1, 1, '2026-08-26 08:20:04.039458', '2026-08-26 08:20:04.039458');

-- loan products -----------------------------------------------------------
INSERT INTO `loan_products` (`id`, `society_id`, `code`, `name`, `interest_method`, `interest_rate`, `max_amount`, `max_tenure_months`, `is_active`, `created_at`, `updated_at`) VALUES
  ('3b17d472-f00f-4742-867f-341116f9ac29', '11111111-1111-1111-1111-111111111111', 'GL', 'General Loan', 'reducing', 14, 200000, 36, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('77164f95-6590-4d90-9f10-69879e409f78', '11111111-1111-1111-1111-111111111111', 'EL', 'Emergency Loan', 'flat', 12, 50000, 12, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578'),
  ('47733b46-b51d-46b6-ba0a-9d2da280ec2e', '11111111-1111-1111-1111-111111111111', 'BL', 'Business Loan', 'reducing', 16, 500000, 60, 1, '2026-08-26 07:22:43.288578', '2026-08-26 07:22:43.288578');

-- system settings ---------------------------------------------------------
INSERT INTO `system_settings` (`id`, `society_id`, `setting_key`, `setting_value`, `created_at`, `updated_at`) VALUES
  ('5b0b8201-023d-4800-8f0b-1557042dcce2', '11111111-1111-1111-1111-111111111111', 'security', '{"lockout_minutes":15,"max_failed_logins":5,"allow_backdated_txn":false}', '2026-08-26 05:19:37.262873', '2026-08-26 05:19:37.262873'),
  ('b577996b-be9a-4595-bd64-123921a5c61c', '11111111-1111-1111-1111-111111111111', 'members', '{"allow_multiple_nominees":true,"require_kyc_on_registration":false}', '2026-08-26 05:19:37.262873', '2026-08-26 05:19:37.262873');

-- bootstrap administrator --------------------------------------------------
-- Login: admin@society.local   Password: Admin@12345
-- Change the password immediately after the first sign-in.
INSERT INTO `users` (`id`, `society_id`, `full_name`, `email`, `password_hash`, `is_active`, `must_change_password`)
VALUES ('00000000-0000-4000-8000-000000000001',
        (SELECT id FROM `societies` ORDER BY created_at LIMIT 1),
        'System Administrator', 'admin@society.local', '$2a$10$uA3Lq6mYvscuAnq7/TUzTeB/z8MnLi.0bvBjgINXnSK26W6ZEUAIa', 1, 1);

INSERT INTO `user_roles` (`id`, `user_id`, `role_code`, `society_id`)
VALUES ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'super_admin',
        (SELECT id FROM `societies` ORDER BY created_at LIMIT 1));

SET FOREIGN_KEY_CHECKS = 1;
