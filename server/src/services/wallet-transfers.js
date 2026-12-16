import fs from 'node:fs/promises';
import path from 'node:path';
import { query, queryOne } from '../db.js';
import { badRequest, forbidden, notFound } from '../lib/http.js';
import { money, newId, orNull, today } from '../lib/util.js';
import { nextSeriesNumber, postJournal, reverseJournal, writeAudit } from './core.js';

const CONTRA_DOCS_DIR = path.resolve(process.cwd(), 'uploads/contra-docs');
const ALLOWED_MIME = new Map([
  ['application/pdf', 'pdf'],
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
]);

async function saveSupportingDocument(transferId, dataUrl, fileName) {
  if (!dataUrl) return { document_path: null, document_name: null };
  const match = String(dataUrl).match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw badRequest('Invalid supporting document format. Only PDF, PNG, or JPEG files are allowed.');
  }
  const mime = match[1].toLowerCase();
  const ext = ALLOWED_MIME.get(mime);
  if (!ext) {
    throw badRequest('Unsupported supporting document type. Only PDF, PNG, and JPEG are allowed.');
  }
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 2 * 1024 * 1024) {
    throw badRequest('Supporting document exceeds maximum allowed size of 2 MB.');
  }
  await fs.mkdir(CONTRA_DOCS_DIR, { recursive: true });
  const storedName = `${transferId}.${ext}`;
  await fs.writeFile(path.join(CONTRA_DOCS_DIR, storedName), buf, { mode: 0o600 });
  const safeName = String(fileName || `supporting-doc.${ext}`).replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 180);
  return { document_path: `contra-docs/${storedName}`, document_name: safeName };
}

export async function listCashAndBankAccounts(dbOrTx, societyId) {
  const runner = dbOrTx?.query ? dbOrTx.query : query;
  const rows = await runner(
    `SELECT ah.id, ah.code, ah.name, ah.account_type, ah.is_active,
            COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN (jl.debit - jl.credit) ELSE 0 END), 0) AS balance
       FROM account_heads ah
       LEFT JOIN journal_lines jl ON jl.account_id = ah.id
       LEFT JOIN journal_entries je ON je.id = jl.entry_id
             AND je.is_reversal = 0
             AND je.module <> 'fund_transfer'
             AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)
      WHERE ah.society_id = ?
        AND (ah.code = '1000' OR ah.code = '1010' OR (ah.account_type = 'asset' AND LOWER(ah.name) LIKE '%bank%' AND ah.code <> '1000'))
      GROUP BY ah.id, ah.code, ah.name, ah.account_type, ah.is_active
      ORDER BY ah.code ASC`,
    [societyId],
  );

  const cashAccount = rows.find((r) => r.code === '1000') || null;
  const bankAccounts = rows.filter((r) => r.code !== '1000');
  return {
    cash_account: cashAccount
      ? {
          id: cashAccount.id,
          code: cashAccount.code,
          name: cashAccount.name,
          is_active: Boolean(cashAccount.is_active),
          balance: money(cashAccount.balance),
        }
      : null,
    bank_accounts: bankAccounts.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      is_active: Boolean(b.is_active),
      balance: money(b.balance),
    })),
  };
}

export async function getAccountLedgerBalance(tx, societyId, accountId) {
  const row = await tx.queryOne(
    `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) AS balance
       FROM journal_lines jl
       JOIN journal_entries je ON je.id = jl.entry_id
      WHERE jl.account_id = ?
        AND je.society_id = ?
        AND je.is_reversal = 0
        AND je.module <> 'fund_transfer'
        AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)`,
    [accountId, societyId],
  );
  return money(row?.balance ?? 0);
}

function isBankHead(head) {
  if (!head) return false;
  if (head.code === '1000') return false;
  return head.code === '1010' || (head.account_type === 'asset' && String(head.name || '').toLowerCase().includes('bank'));
}

export async function createWalletBankTransfer(tx, actor, payload, ip = null) {
  const societyId = actor.society_id;
  const amount = money(payload.amount);
  if (!(amount > 0)) {
    throw badRequest('Transfer amount must be greater than zero.');
  }

  if (payload.idempotency_key) {
    const existing = await tx.queryOne(
      'SELECT * FROM wallet_bank_transfers WHERE society_id = ? AND idempotency_key = ? LIMIT 1',
      [societyId, payload.idempotency_key],
    );
    if (existing) return existing;
  }

  if (payload.source_account_id === payload.destination_account_id) {
    throw badRequest('Source and destination accounts must be different.');
  }

  // Deterministic lock order to avoid deadlocks under concurrent transfers
  const lockIds = [payload.source_account_id, payload.destination_account_id].sort();
  const lockedHeads = await tx.query(
    'SELECT id, society_id, code, name, account_type, is_active FROM account_heads WHERE id IN (?, ?) FOR UPDATE',
    lockIds,
  );
  const headMap = new Map(lockedHeads.map((h) => [h.id, h]));
  const source = headMap.get(payload.source_account_id);
  const dest = headMap.get(payload.destination_account_id);

  if (!source || source.society_id !== societyId) throw badRequest('Invalid source account selected.');
  if (!dest || dest.society_id !== societyId) throw badRequest('Invalid destination account selected.');
  if (!source.is_active) throw badRequest(`Source account (${source.name}) is inactive.`);
  if (!dest.is_active) throw badRequest(`Destination account (${dest.name}) is inactive.`);

  if (payload.transfer_type === 'wallet_to_bank') {
    if (source.code !== '1000') throw badRequest('Wallet to Bank transfers must originate from Cash in Hand (1000).');
    if (!isBankHead(dest)) throw badRequest('Destination must be an active Bank account.');
  } else if (payload.transfer_type === 'bank_to_wallet') {
    if (!isBankHead(source)) throw badRequest('Bank to Wallet transfers must originate from an active Bank account.');
    if (dest.code !== '1000') throw badRequest('Bank to Wallet transfers must deposit into Cash in Hand (1000).');
  } else {
    throw badRequest('Invalid transfer type.');
  }

  const sourceBefore = await getAccountLedgerBalance(tx, societyId, source.id);
  const destBefore = await getAccountLedgerBalance(tx, societyId, dest.id);

  if (amount > sourceBefore) {
    throw badRequest(
      `Insufficient balance in ${source.name}. Available: ₹${sourceBefore.toFixed(2)}, Requested: ₹${amount.toFixed(2)}`,
    );
  }

  const sourceAfter = money(sourceBefore - amount);
  const destAfter = money(destBefore + amount);
  if (sourceAfter < 0 || destAfter < 0) {
    throw badRequest('Transfer would result in a negative Cash or Bank balance.');
  }

  const transferId = newId();
  const transferNumber = await nextSeriesNumber(tx, societyId, 'cash_bank_transfer');
  const contraVoucherNumber = await nextSeriesNumber(tx, societyId, 'contra_voucher');
  const txDate = payload.transaction_date || today();

  const { document_path, document_name } = await saveSupportingDocument(
    transferId,
    payload.document_data_url,
    payload.document_name,
  );

  const directionLabel = payload.transfer_type === 'wallet_to_bank' ? 'Wallet to Bank' : 'Bank to Wallet';
  const refPart = payload.bank_reference ? ` (Ref: ${payload.bank_reference})` : '';
  const entryNarration =
    payload.narration?.trim() ||
    `Contra (${contraVoucherNumber}): ${directionLabel} — ${source.name} to ${dest.name}${refPart}`;

  const journalEntryId = await postJournal(tx, actor.id, {
    societyId,
    entryDate: txDate,
    narration: entryNarration,
    module: 'contra_transfer',
    referenceId: transferId,
    lines: [
      {
        code: dest.code,
        debit: amount,
        credit: 0,
        narration: `${contraVoucherNumber} · ${directionLabel} (${source.name} → ${dest.name})`,
      },
      {
        code: source.code,
        debit: 0,
        credit: amount,
        narration: `${contraVoucherNumber} · ${directionLabel} (${source.name} → ${dest.name})`,
      },
    ],
  });

  await tx.execute(
    `INSERT INTO wallet_bank_transfers (
       id, society_id, transfer_number, contra_voucher_number, transfer_type,
       source_account_id, destination_account_id, amount, transaction_date,
       bank_reference, narration, document_path, document_name,
       journal_entry_id, status, idempotency_key,
       source_balance_before, source_balance_after,
       destination_balance_before, destination_balance_after,
       created_by, approved_by
     ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'posted',?,?,?,?,?,?,?)`,
    [
      transferId,
      societyId,
      transferNumber,
      contraVoucherNumber,
      payload.transfer_type,
      source.id,
      dest.id,
      amount,
      txDate,
      orNull(payload.bank_reference),
      orNull(payload.narration),
      document_path,
      document_name,
      journalEntryId,
      orNull(payload.idempotency_key),
      sourceBefore,
      sourceAfter,
      destBefore,
      destAfter,
      actor.id,
      actor.id,
    ],
  );

  await writeAudit(tx, actor, {
    action: 'wallet_bank_transfer',
    module: 'accounting',
    recordId: transferId,
    description: `${contraVoucherNumber} (${transferNumber}): ${directionLabel} ₹${amount.toFixed(2)} from ${source.name} to ${dest.name}`,
    oldValue: {
      source_account: source.name,
      source_balance_before: sourceBefore,
      destination_account: dest.name,
      destination_balance_before: destBefore,
    },
    newValue: {
      transfer_number: transferNumber,
      contra_voucher_number: contraVoucherNumber,
      amount,
      transaction_date: txDate,
      journal_entry_id: journalEntryId,
      source_balance_after: sourceAfter,
      destination_balance_after: destAfter,
    },
    ip,
  });

  return getWalletBankTransferById(societyId, transferId, tx);
}

export async function reverseWalletBankTransfer(tx, actor, transferId, reason, ip = null) {
  const societyId = actor.society_id;
  const cleanReason = String(reason || '').trim();
  if (cleanReason.length < 3) {
    throw badRequest('Please provide a clear reversal reason (minimum 3 characters).');
  }

  const transfer = await tx.queryOne(
    'SELECT * FROM wallet_bank_transfers WHERE id = ? AND society_id = ? FOR UPDATE',
    [transferId, societyId],
  );
  if (!transfer) throw notFound('Transfer record not found');
  if (transfer.status === 'reversed') {
    throw badRequest('This transfer has already been reversed.');
  }

  const lockIds = [transfer.source_account_id, transfer.destination_account_id].sort();
  await tx.query('SELECT id FROM account_heads WHERE id IN (?, ?) FOR UPDATE', lockIds);

  const amount = money(transfer.amount);
  const destBalance = await getAccountLedgerBalance(tx, societyId, transfer.destination_account_id);
  if (amount > destBalance) {
    throw badRequest(
      `Cannot reverse transfer: destination account balance (₹${destBalance.toFixed(2)}) is lower than ₹${amount.toFixed(2)}.`,
    );
  }

  const reversalJournalId = await reverseJournal(
    tx,
    actor.id,
    transfer.journal_entry_id,
    today(),
    `Reversal of ${transfer.contra_voucher_number} (${transfer.transfer_number}): ${cleanReason}`,
  );

  await tx.execute(
    `UPDATE wallet_bank_transfers
        SET status = 'reversed', reversal_journal_id = ?, reversed_by = ?, reversed_at = NOW(6), reversal_reason = ?
      WHERE id = ?`,
    [reversalJournalId, actor.id, cleanReason, transfer.id],
  );

  await writeAudit(tx, actor, {
    action: 'reverse_wallet_bank_transfer',
    module: 'accounting',
    recordId: transfer.id,
    description: `Reversed ${transfer.contra_voucher_number} (${transfer.transfer_number}) ₹${amount.toFixed(2)}: ${cleanReason}`,
    oldValue: { status: 'posted', journal_entry_id: transfer.journal_entry_id },
    newValue: { status: 'reversed', reversal_journal_id: reversalJournalId, reason: cleanReason },
    ip,
  });

  return getWalletBankTransferById(societyId, transfer.id, tx);
}

export async function getWalletBankTransferById(societyId, id, dbOrTx = null) {
  const runner = dbOrTx?.queryOne ? dbOrTx.queryOne : queryOne;
  const row = await runner(
    `SELECT wbt.*,
            sa.code AS source_code, sa.name AS source_name,
            da.code AS destination_code, da.name AS destination_name,
            je.voucher_number AS journal_voucher_number,
            rje.voucher_number AS reversal_voucher_number,
            u.full_name AS created_by_name,
            ru.full_name AS reversed_by_name,
            s.name AS society_name, s.registration_number AS society_reg_no,
            s.address AS society_address, s.city AS society_city, s.state AS society_state, s.pincode AS society_pincode
       FROM wallet_bank_transfers wbt
       JOIN account_heads sa ON sa.id = wbt.source_account_id
       JOIN account_heads da ON da.id = wbt.destination_account_id
       LEFT JOIN journal_entries je ON je.id = wbt.journal_entry_id
       LEFT JOIN journal_entries rje ON rje.id = wbt.reversal_journal_id
       LEFT JOIN users u ON u.id = wbt.created_by
       LEFT JOIN users ru ON ru.id = wbt.reversed_by
       LEFT JOIN societies s ON s.id = wbt.society_id
      WHERE wbt.id = ? AND wbt.society_id = ?
      LIMIT 1`,
    [id, societyId],
  );
  if (!row) throw notFound('Transfer record not found');
  return row;
}

export async function listWalletBankTransfers(societyId, filters = {}) {
  const page = Math.max(1, Number(filters.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(filters.pageSize || 20)));
  const where = ['wbt.society_id = ?'];
  const params = [societyId];

  if (filters.from) {
    where.push('wbt.transaction_date >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    where.push('wbt.transaction_date <= ?');
    params.push(filters.to);
  }
  if (filters.transfer_type && filters.transfer_type !== 'all') {
    where.push('wbt.transfer_type = ?');
    params.push(filters.transfer_type);
  }
  if (filters.status && filters.status !== 'all') {
    where.push('wbt.status = ?');
    params.push(filters.status);
  }
  if (filters.bank_account_id && filters.bank_account_id !== 'all') {
    where.push('(wbt.source_account_id = ? OR wbt.destination_account_id = ?)');
    params.push(filters.bank_account_id, filters.bank_account_id);
  }
  if (filters.search) {
    const q = `%${String(filters.search).trim()}%`;
    where.push(
      '(wbt.transfer_number LIKE ? OR wbt.contra_voucher_number LIKE ? OR wbt.bank_reference LIKE ? OR wbt.narration LIKE ?)',
    );
    params.push(q, q, q, q);
  }

  const clause = where.join(' AND ');
  const countRow = await queryOne(
    `SELECT COUNT(*) AS total FROM wallet_bank_transfers wbt WHERE ${clause}`,
    params,
  );
  const rows = await query(
    `SELECT wbt.*,
            sa.code AS source_code, sa.name AS source_name,
            da.code AS destination_code, da.name AS destination_name,
            je.voucher_number AS journal_voucher_number,
            u.full_name AS created_by_name
       FROM wallet_bank_transfers wbt
       JOIN account_heads sa ON sa.id = wbt.source_account_id
       JOIN account_heads da ON da.id = wbt.destination_account_id
       LEFT JOIN journal_entries je ON je.id = wbt.journal_entry_id
       LEFT JOIN users u ON u.id = wbt.created_by
      WHERE ${clause}
      ORDER BY wbt.transaction_date DESC, wbt.created_at DESC
      LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  return {
    transfers: rows,
    total: Number(countRow?.total ?? 0),
    page,
    pageSize,
  };
}

export function assertCanCreateTransfer(access) {
  const isAdmin = access.roles.includes('super_admin') || access.roles.includes('admin');
  if (isAdmin || access.permissions.includes('accounting:create')) return;
  throw forbidden('You do not have permission to create Cash & Bank transfers.');
}

export function assertCanReverseTransfer(access) {
  const isAdmin = access.roles.includes('super_admin') || access.roles.includes('admin');
  if (isAdmin || access.permissions.includes('accounting:approve') || access.permissions.includes('accounting:edit')) return;
  throw forbidden('You do not have permission to reverse Cash & Bank transfers.');
}
