import { Router } from 'express';
import { getDashboardMetrics, getAuditLogs, getPlatformSettings, updatePlatformSettings, getAdminTeachers, updateTeacherTeachingApproval, updateUserRoleApproval } from './admin.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth.middleware';
const router = Router();
router.use(authenticateToken, requireRoles('admin'));
router.get('/metrics', getDashboardMetrics);
router.get('/audit-logs', getAuditLogs);
router.get('/settings', getPlatformSettings);
router.put('/settings', updatePlatformSettings);
router.get('/teachers', getAdminTeachers);
router.patch('/teachers/:id/teaching-approval', updateTeacherTeachingApproval);
router.patch('/users/:id/role-approval', updateUserRoleApproval);
import {
  adminGetReferrals,
  adminGetReferralsSummary,
  adminGetReferralSettings,
  adminUpdateReferralSettings,
  adminGetWallets,
  adminGetTransactions,
  adminAdjustPoints,
} from '../referrals/referrals.controller';

router.get('/referrals', adminGetReferrals);
router.get('/referrals/summary', adminGetReferralsSummary);
router.get('/referrals/settings', adminGetReferralSettings);
router.put('/referrals/settings', adminUpdateReferralSettings);
router.get('/rewards/wallets', adminGetWallets);
router.get('/rewards/transactions', adminGetTransactions);
router.post('/rewards/adjust-points', adminAdjustPoints);

export default router;
