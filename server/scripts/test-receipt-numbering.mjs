import assert from 'node:assert/strict';
import { execute, pool } from '../src/db.js';
import { newId } from '../src/lib/util.js';
import { formatSeriesNumber, nextSeriesNumber } from '../src/services/core.js';
import { transaction } from '../src/db.js';

const testSocietyId = newId();

async function setup() {
  await execute(
    `INSERT INTO societies (id, name, state, registration_number, working_days, holidays, interest_config, is_active)
     VALUES (?, 'Test Receipt Society', 'Maharashtra', ?, '[]', '[]', '{}', 1)`,
    [testSocietyId, `RCP-REG-${testSocietyId.slice(0, 6)}`],
  );
  await execute(
    `INSERT INTO numbering_series (id, society_id, series_key, label, prefix, next_number, padding)
     VALUES (?, ?, 'receipt', 'Receipt Number', 'RCP-', 9, 6)`,
    [newId(), testSocietyId],
  );
}

async function cleanup() {
  await execute('DELETE FROM numbering_series WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM societies WHERE id = ?', [testSocietyId]);
}

async function main() {
  const results = [];
  try {
    // 1. Format unit checks
    assert.equal(formatSeriesNumber('RCP-', 9, 6), 'RCP-000009');
    assert.equal(formatSeriesNumber('RCP-', 10, 6), 'RCP-000010');
    assert.equal(formatSeriesNumber('RCP-', 69, 6), 'RCP-000069');
    assert.equal(formatSeriesNumber('RCP-', 70, 6), 'RCP-000070');
    assert.equal(formatSeriesNumber('RCP-', 100, 6), 'RCP-000100');
    results.push('PASS: formatSeriesNumber formats 9, 10, 69, 70, 100 with exact padding=6');

    await setup();

    // 2. Single-digit 9 -> RCP-000009, then 10 -> RCP-000010
    const r9 = await transaction((tx) => nextSeriesNumber(tx, testSocietyId, 'receipt'));
    const r10 = await transaction((tx) => nextSeriesNumber(tx, testSocietyId, 'receipt'));
    assert.equal(r9, 'RCP-000009');
    assert.equal(r10, 'RCP-000010');
    results.push('PASS: Sequential nextSeriesNumber generated RCP-000009 and RCP-000010');

    // 3. Double-digit 70 -> RCP-000070
    await execute(`UPDATE numbering_series SET next_number = 70 WHERE society_id = ? AND series_key = 'receipt'`, [testSocietyId]);
    const r70 = await transaction((tx) => nextSeriesNumber(tx, testSocietyId, 'receipt'));
    assert.equal(r70, 'RCP-000070');
    results.push('PASS: Sequence 70 generated RCP-000070 (6 digits, no extra zero)');

    // 4. Concurrent transactions produce unique sequential receipts
    const concurrent = await Promise.all(
      Array.from({ length: 5 }, () => transaction((tx) => nextSeriesNumber(tx, testSocietyId, 'receipt'))),
    );
    const unique = new Set(concurrent);
    assert.equal(unique.size, 5);
    assert.deepEqual([...concurrent].sort(), ['RCP-000071', 'RCP-000072', 'RCP-000073', 'RCP-000074', 'RCP-000075']);
    results.push('PASS: 5 concurrent transactions generated 5 unique receipts (RCP-000071..RCP-000075)');

    console.log(results.join('\n'));
  } finally {
    await cleanup();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
