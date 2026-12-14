import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { queryOne } from '../db.js';
import { loadAccess } from '../lib/auth.js';
import { forbidden, unauthorized, wrap } from '../lib/http.js';
import { clientIp } from '../lib/util.js';
import { verifyMemberByQrToken } from '../services/id-cards.js';

const router = Router();

const verifyRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many verification requests. Please wait a minute and try again.' },
});

router.get(
  '/member/:token',
  verifyRateLimiter,
  wrap(async (req, res) => {
    const token = String(req.params.token || '').trim();
    const header = req.headers.authorization || '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
    const revealKyc = req.query.reveal_kyc === '1' || req.query.reveal_kyc === 'true';

    let staffUser = null;
    let memberUser = null;
    let canRevealKyc = false;

    if (bearer) {
      let decodedStaff = null;
      let decodedMember = null;
      try {
        decodedStaff = jwt.verify(bearer, config.jwt.secret);
      } catch {
        try {
          decodedMember = jwt.verify(bearer, config.jwt.memberSecret);
        } catch {
          throw unauthorized('Session expired, please sign in again');
        }
      }

      if (decodedStaff?.sub) {
        const [user, access] = await Promise.all([
          queryOne(
            'SELECT id, society_id, branch_id, full_name, email, is_active FROM users WHERE id = ?',
            [decodedStaff.sub],
          ),
          loadAccess(decodedStaff.sub),
        ]);
        if (!user || !user.is_active) throw unauthorized('Account is inactive or unavailable');

        const isSuperAdmin = access.roles.includes('super_admin');
        const hasMemberView = isSuperAdmin || access.permissions.includes('members:view');
        if (!hasMemberView) {
          throw forbidden('Your role does not have permission to view member verification details.');
        }
        canRevealKyc = isSuperAdmin || access.permissions.includes('kyc:manage');
        staffUser = user;
      } else if (decodedMember?.sub && decodedMember?.typ === 'member') {
        const member = await queryOne(
          'SELECT id, society_id, member_number, full_name, status FROM members WHERE id = ? AND deleted_at IS NULL',
          [decodedMember.sub],
        );
        if (!member || member.status !== 'active') {
          throw unauthorized('Member session is inactive or unavailable');
        }
        memberUser = member;
      } else {
        throw unauthorized('Invalid authentication token');
      }
    }

    const result = await verifyMemberByQrToken(token, {
      staffUser,
      memberUser,
      canRevealKyc,
      revealKyc,
      ip: clientIp(req),
    });

    res.json(result);
  }),
);

export default router;
