export async function correctionLinks(db) {
  const [rows] = await db.query(`
    WITH links AS (
      SELECT c.society_id, c.module, c.action_type,
        m.id IS NULL AS missing_member,
        CASE
          WHEN c.action_type='share_allocation_adjust' THEN sa.id IS NULL
          WHEN c.action_type IN ('deposit_principal_adjust','deposit_terms_adjust','deposit_txn_adjust')
            THEN da.id IS NULL
          WHEN c.action_type='txn_edit' AND c.module='deposit_txn' THEN dt.id IS NULL
          WHEN c.action_type='txn_edit' AND c.module='savings_txn' THEN st.id IS NULL
        END AS missing_target,
        c.adjustment_journal_id IS NOT NULL AND j.id IS NULL AS broken_journal,
        c.difference_amount<>0 AND c.adjustment_journal_id IS NULL AS unlinked_change,
        (SELECT COUNT(*) FROM journal_entries e
          WHERE e.society_id=c.society_id AND e.reference_id=c.correction_number
            AND e.is_reversal=0) AS reference_matches
      FROM correction_history c
      LEFT JOIN members m ON m.society_id=c.society_id AND m.id=c.member_id
      LEFT JOIN share_accounts sa ON sa.id=c.record_id AND sa.member_id=m.id
      LEFT JOIN deposit_accounts da ON da.id=c.record_id AND da.society_id=c.society_id AND da.member_id=m.id
      LEFT JOIN savings_transactions st ON st.id=c.record_id AND st.society_id=c.society_id AND st.member_id=m.id
      LEFT JOIN deposit_transactions dt ON dt.id=c.record_id AND dt.society_id=c.society_id AND dt.member_id=m.id
      LEFT JOIN journal_entries j ON j.id=c.adjustment_journal_id AND j.society_id=c.society_id
      WHERE c.status='applied'
    )
    SELECT module, action_type, COUNT(*) AS checked, SUM(missing_member) AS missing_members,
      SUM(missing_target) AS missing_targets, SUM(broken_journal) AS broken_journals,
      SUM(unlinked_change) AS unlinked_changes,
      SUM((broken_journal OR unlinked_change) AND reference_matches=0) AS no_reference_match,
      SUM(reference_matches>1) AS ambiguous_references,
      SUM(missing_member OR missing_target OR broken_journal OR unlinked_change
        OR reference_matches>1) AS review_count
    FROM links WHERE missing_target IS NOT NULL
    GROUP BY society_id,module,action_type ORDER BY society_id,module,action_type`);
  return rows;
}
