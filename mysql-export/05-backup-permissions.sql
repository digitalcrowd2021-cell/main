-- =============================================================================
--  Co-operative Society MS — upgrade 05
--  Backup Module Permissions
--
--  Adds 'backup' module permissions: view and manage,
--  and grants them to super_admin and society_admin.
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

-- --------------------------------------------------------- new permissions ---
INSERT INTO `permissions` (`id`, `module`, `action`, `created_at`)
SELECT UUID(), 'backup', 'view', NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `permissions` WHERE `module` = 'backup' AND `action` = 'view');

INSERT INTO `permissions` (`id`, `module`, `action`, `created_at`)
SELECT UUID(), 'backup', 'manage', NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `permissions` WHERE `module` = 'backup' AND `action` = 'manage');

-- ----------------------------------------------------- grant to admin roles ---
INSERT INTO `role_permissions` (`id`, `role_code`, `permission_id`)
SELECT UUID(), r.role_code, p.id
  FROM `permissions` p
 CROSS JOIN (
   SELECT 'super_admin' AS role_code UNION ALL
   SELECT 'society_admin' AS role_code
 ) r
 WHERE p.module = 'backup'
   AND NOT EXISTS (
     SELECT 1 FROM `role_permissions` rp WHERE rp.role_code = r.role_code AND rp.permission_id = p.id
   );
