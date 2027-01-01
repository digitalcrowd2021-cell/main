-- ============================================================================
-- OPTIONAL LOCAL CLEANUP (DESKTOP-HKMJFS4 ONLY — DO NOT RUN WITHOUT APPROVAL)
-- Removes exact duplicate ix_sen_society_created (pre-existing ix_staff_emi_notif_soc_dt
-- already covers (society_id, created_at)).
-- ============================================================================

USE `cooperative_society`;
ALTER TABLE `staff_emi_notifications` DROP INDEX `ix_sen_society_created`, ALGORITHM=INPLACE, LOCK=NONE;
