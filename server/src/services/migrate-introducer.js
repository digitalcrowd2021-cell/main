import { queryOne, execute } from '../db.js';

// Match the existing key, including on installations with a legacy table collation.
export async function migrateIntroducer() {
  const reference = await queryOne(`SELECT 1 FROM information_schema.key_column_usage
    WHERE table_schema = DATABASE() AND table_name = 'members' AND column_name = 'introducer_id'
      AND referenced_table_name = 'members' AND referenced_column_name = 'id'`);
  if (reference) return;
  const key = await queryOne(`SELECT CHARACTER_SET_NAME AS charset, COLLATION_NAME AS collation_name
    FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'members' AND column_name = 'id'`);
  if (!key || !/^\w+$/.test(key.charset ?? '') || !/^\w+$/.test(key.collation_name ?? '')) {
    throw new Error('Expected a character key on members.id');
  }
  const column = await queryOne(`SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'members' AND column_name = 'introducer_id'`);
  const addColumn = column
    ? ''
    : `ADD COLUMN introducer_id CHAR(36) CHARACTER SET ${key.charset} COLLATE ${key.collation_name} NULL,
     ADD INDEX idx_members_introducer (introducer_id),`;
  await execute(`ALTER TABLE members ${addColumn}
    ADD CONSTRAINT fk_members_introducer FOREIGN KEY (introducer_id) REFERENCES members(id) ON DELETE SET NULL`);
}
