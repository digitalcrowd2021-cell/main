import mysql from 'mysql2/promise';

// Run against the disposable staging schema. The destination is never selected as default.
export async function checkStagedLedger(conn, destination) {
  const issues = [];
  async function check(label, sql, args = []) {
    const [rows] = await conn.query(sql, args);
    if (rows.length) issues.push(label);
  }
  // MySQL does not retroactively validate rows when FOREIGN_KEY_CHECKS is enabled.
  // Use destination metadata so omitted constraints in a dump cannot weaken this check.
  const [keys] = await conn.query(`SELECT TABLE_NAME child, REFERENCED_TABLE_NAME parent,
    CONSTRAINT_NAME fk, COLUMN_NAME src, REFERENCED_COLUMN_NAME dst
    FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA=? AND REFERENCED_TABLE_SCHEMA=?
    ORDER BY TABLE_NAME,CONSTRAINT_NAME,ORDINAL_POSITION`, [destination,destination]);
  const groups = new Map();
  for (const key of keys) {
    const id = JSON.stringify([key.child,key.fk]);
    if (!groups.has(id)) groups.set(id,[]);
    groups.get(id).push(key);
  }
  for (const parts of groups.values()) {
    const {child,parent,fk} = parts[0];
    const present = parts.map(k => 'c.' + mysql.escapeId(k.src,true) + ' IS NOT NULL').join(' AND ');
    const match = parts.map(k => 'c.' + mysql.escapeId(k.src,true) + '=p.' + mysql.escapeId(k.dst,true)).join(' AND ');
    await check('Missing parent for ' + child + '.' + fk,
      `SELECT 1 FROM ?? c WHERE ${present} AND NOT EXISTS (SELECT 1 FROM ?? p WHERE ${match}) LIMIT 1`,
      [child,parent]);
  }
  await check('Society mismatch', `SELECT 1 WHERE (SELECT COUNT(*) FROM societies)<>1
    OR (SELECT COUNT(*) FROM ??.societies)<>1
    OR NOT EXISTS(SELECT 1 FROM societies s JOIN ??.societies d ON s.id=d.id)`, [destination,destination]);
  await check('Empty or unbalanced voucher', `SELECT j.id FROM journal_entries j
    LEFT JOIN journal_lines l ON l.entry_id=j.id GROUP BY j.id
    HAVING COUNT(l.id)<2 OR SUM(l.debit)<>SUM(l.credit) LIMIT 1`);
  await check('Unresolved journal line', `SELECT 1 FROM journal_lines l
    LEFT JOIN journal_entries j ON j.id=l.entry_id
    LEFT JOIN account_heads h ON h.id=l.account_id AND h.society_id=j.society_id
    LEFT JOIN members m ON m.id=l.member_id AND m.society_id=j.society_id
    WHERE j.id IS NULL OR h.id IS NULL OR (l.member_id IS NOT NULL AND m.id IS NULL) LIMIT 1`);
  for (const [family, amount, code] of [['savings','balance','2000'],['share','total_amount','3000']]) {
    await check(family + ' account mismatch', `SELECT member_id FROM (
      SELECT a.member_id, -a.${amount} delta FROM ${family}_accounts a
      UNION ALL SELECT l.member_id,l.credit-l.debit FROM journal_lines l
        JOIN account_heads h ON h.id=l.account_id WHERE h.code=?
      ) movements GROUP BY member_id HAVING SUM(delta)<>0 LIMIT 1`, [code]);
  }
  for (const family of ['savings','share','deposit']) {
    await check(family + ' account without member', `SELECT 1 FROM ${family}_accounts a
      LEFT JOIN members m ON m.id=a.member_id WHERE m.id IS NULL LIMIT 1`);
    await check(family + ' transaction without matching account', `SELECT 1 FROM ${family}_transactions t
      LEFT JOIN ${family}_accounts a ON a.id=t.${family}_account_id AND a.member_id=t.member_id
      LEFT JOIN members m ON m.id=t.member_id AND m.society_id=t.society_id
      LEFT JOIN journal_entries j ON j.id=t.journal_entry_id AND j.society_id=t.society_id
      WHERE a.id IS NULL OR m.id IS NULL OR (t.journal_entry_id IS NOT NULL AND j.id IS NULL) LIMIT 1`);
  }
  return issues;
}

async function manifest(conn, schema) {
  const [rows] = await conn.query(`SELECT t.TABLE_NAME name,t.ENGINE engine,c.COLUMN_NAME col,
    c.COLUMN_TYPE type,c.IS_NULLABLE nullable,c.EXTRA extra
    FROM information_schema.TABLES t JOIN information_schema.COLUMNS c USING(TABLE_SCHEMA,TABLE_NAME)
    WHERE t.TABLE_SCHEMA=? AND t.TABLE_TYPE='BASE TABLE'
    ORDER BY t.TABLE_NAME,c.ORDINAL_POSITION`, [schema]);
  return rows;
}

export async function compatibleTables(conn, staging, destination) {
  const source = await manifest(conn, staging);
  const target = await manifest(conn, destination);
  if (!target.length || target.some(r => r.engine !== 'InnoDB') ||
      JSON.stringify(source) !== JSON.stringify(target)) {
    throw new Error('Restore requires a complete backup with matching InnoDB tables and columns.');
  }
  return [...new Set(target.map(r => r.name))];
}

// No DROP, CREATE or TRUNCATE against the destination. A copy failure rolls back all tables.
export async function restoreStagedRows(conn, staging, destination) {
  const tables = await compatibleTables(conn, staging, destination);
  await conn.query('SET FOREIGN_KEY_CHECKS=0');
  try {
    await conn.beginTransaction();
    for (const table of tables) {
      await conn.query('DELETE FROM ??.??', [destination,table]);
      // A restore must not reactivate old login sessions or push registrations.
      if (['refresh_tokens','member_device_tokens'].includes(table)) continue;
      await conn.query('INSERT INTO ??.?? SELECT * FROM ??.??', [destination,table,staging,table]);
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    await conn.query('SET FOREIGN_KEY_CHECKS=1');
  }
}
