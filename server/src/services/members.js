import { badRequest, notFound } from '../lib/http.js';
import { hashPassword } from '../lib/auth.js';
import { newId, orNull, today } from '../lib/util.js';
import { defaultSocietyId, nextSeriesNumber, writeAudit } from './core.js';
import { dispatchMemberEventNotification } from './notifications.js';
import { createPendingMembershipFee } from './membership-fees.js';
import { saveMemberPhoto, saveMemberSignature, deleteMemberPhoto, deleteMemberSignature } from '../lib/member-photos.js';

export async function validateIntroducer(tx, societyId, memberId, introducerId) {
  if (!introducerId) return null;
  const row = await tx.queryOne(
    'SELECT id FROM members WHERE id = ? AND society_id = ? AND deleted_at IS NULL FOR UPDATE',
    [introducerId, societyId],
  );
  if (!row) throw badRequest('Select an existing introducer from this society');
  if (row.id === memberId) throw badRequest('A member cannot introduce themselves');
  return row.id;
}

/** create_member(): member + KYC + nominees in one transaction. */
export async function createMember(tx, actor, payload, ip) {
  const kycInput = payload.kyc ?? {};
  const aadhaar = String(kycInput.aadhaar_number ?? '').replace(/\s+/g, '');
  if (!/^\d{12}$/.test(aadhaar)) throw badRequest('Aadhaar number is mandatory and must be 12 digits');

  const duplicateAadhaar = await tx.queryOne('SELECT member_id FROM member_kyc WHERE aadhaar_number = ? LIMIT 1', [aadhaar]);
  if (duplicateAadhaar) throw badRequest('This Aadhaar number is already registered to another member');

  const duplicateMobile = await tx.queryOne('SELECT id FROM members WHERE mobile = ? LIMIT 1', [payload.mobile]);
  if (duplicateMobile) throw badRequest('This mobile number is already registered — it is the member login ID');

  const societyId = payload.society_id || (await defaultSocietyId(tx));
  const memberNumber = await nextSeriesNumber(tx, societyId, 'member');
  const memberId = newId();
  const introducer = await validateIntroducer(tx, societyId, memberId, payload.introducer_id);

  await tx.execute(
    `INSERT INTO members (id, society_id, branch_id, member_number, full_name, guardian_name, date_of_birth, gender,
        mobile, email, address, city, district, state, pincode, occupation, status, joined_date, remarks, created_by,
        password_hash, must_change_password, introducer_id)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      memberId,
      societyId,
      orNull(payload.branch_id),
      memberNumber,
      payload.full_name,
      orNull(payload.guardian_name),
      orNull(payload.date_of_birth),
      payload.gender || 'male',
      payload.mobile,
      orNull(payload.email),
      orNull(payload.address),
      orNull(payload.city),
      orNull(payload.district),
      orNull(payload.state),
      orNull(payload.pincode),
      orNull(payload.occupation),
      payload.status || 'active',
      payload.joined_date || today(),
      orNull(payload.remarks),
      actor.id,
      payload.password ? await hashPassword(payload.password) : null,
      payload.password ? 0 : 1,
      introducer,
    ],
  );

  const kyc = { ...kycInput, aadhaar_number: aadhaar };
  await tx.execute(
    `INSERT INTO member_kyc (id, member_id, aadhaar_number, pan_number, voter_id, other_id_type, other_id_number, kyc_status, remarks)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      newId(),
      memberId,
      orNull(kyc.aadhaar_number),
      orNull(kyc.pan_number),
      orNull(kyc.voter_id),
      orNull(kyc.other_id_type),
      orNull(kyc.other_id_number),
      kyc.kyc_status || 'pending',
      orNull(kyc.remarks),
    ],
  );

  const nominees = Array.isArray(payload.nominees) ? payload.nominees : [];
  let total = 0;
  for (const nominee of nominees) {
    total += Number(nominee.share_percent ?? 0);
    await tx.execute(
      `INSERT INTO member_nominees (id, member_id, full_name, relationship, date_of_birth, address, mobile, share_percent)
       VALUES (?,?,?,?,?,?,?,?)`,
      [
        newId(),
        memberId,
        nominee.full_name,
        nominee.relationship,
        orNull(nominee.date_of_birth),
        orNull(nominee.address),
        orNull(nominee.mobile),
        Number(nominee.share_percent ?? 100),
      ],
    );
  }
  if (total > 0 && Math.round(total * 100) !== 10000) {
    throw badRequest(`Nominee share percentages must total 100 (got ${total})`);
  }

  const { photo_data_url, signature_data_url, password, ...auditFields } = payload;
  const member = { id: memberId, member_number: memberNumber };
  if (photo_data_url) await changeMedia(tx, actor, member, 'photo', photo_data_url, '', ip);
  if (signature_data_url) await changeMedia(tx, actor, member, 'signature', signature_data_url, '', ip);

  const membershipFee = await createPendingMembershipFee(
    tx,
    actor,
    { societyId, memberId },
    ip,
  );

  await writeAudit(tx, actor, {
    action: 'create',
    module: 'members',
    recordId: memberId,
    description: `Registered member ${memberNumber}`,
    newValue: auditFields,
    ip,
  });

  tx.onCommit(() => {
    void dispatchMemberEventNotification({
      memberId,
      eventType: 'membership_approved',
      title: 'Membership Approved',
      message: `Welcome to Unity Credit! Your membership (${memberNumber}) is now active.`,
      idempotencyBase: `mem_app:${memberId}`,
      deepLink: '/member/profile',
    });
  });

  return { id: memberId, member_number: memberNumber, membership_fee: membershipFee };
}

export async function getMemberOrFail(tx, memberId) {
  const member = await tx.queryOne('SELECT * FROM members WHERE id = ?', [memberId]);
  if (!member) throw notFound('Member not found');
  return member;
}

export async function changeMedia(tx, actor, member, kind, data, reason, ip) {
  if (reason && /data:|base64,|https?:|(?:members|signatures)[/]/i.test(reason)) {
    throw badRequest('Use a plain-text reason without links or image data');
  }
  const signature = kind === 'signature';
  const field = signature ? 'signature' : 'photo';
  const previous = member[field + '_url'];
  if (previous && (!reason || reason.trim().length < 3)) throw badRequest('Provide a reason for this change');
  if (!previous && !data) throw badRequest('No image to remove');
  const save = signature ? saveMemberSignature : saveMemberPhoto;
  const remove = signature ? deleteMemberSignature : deleteMemberPhoto;
  const stored = data ? await save(member.id, data) : null;
  if (stored) tx.onRollback(() => remove(stored));
  if (previous) tx.onCommit(() => remove(previous));
  const firstUpload = signature && stored
    ? 'signature_uploaded_at = COALESCE(signature_uploaded_at, NOW(6)), signature_uploaded_by = COALESCE(signature_uploaded_by, ?),'
    : '';
  await tx.execute(
    `UPDATE members SET ${firstUpload} ${field}_url = ?, ${field}_version = ${field}_version + 1,
       ${field}_updated_at = NOW(6), ${field}_updated_by = ? WHERE id = ?`,
    [...(firstUpload ? [actor.id] : []), stored, actor.id, member.id],
  );
  // The first upload_photo audit event retains the original uploader and date.
  const action = (!stored ? 'remove_' : previous ? 'replace_' : 'upload_') + field;
  await writeAudit(tx, actor, {
    action, module: 'members', recordId: member.id, ip,
    description: action + ' for ' + member.member_number + (reason ? ' - ' + reason : ''),
    newValue: { version: Number(member[field + '_version'] || 0) + 1 },
  });
  return stored;
}
