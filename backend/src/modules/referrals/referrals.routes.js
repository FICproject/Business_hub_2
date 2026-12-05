import { Router } from 'express';
import { authenticateToken } from '../../middleware/auth.middleware';
import {
  getMyReferralCode,
  getMyReferralSummary,
  getMyReferralHistory,
} from './referrals.controller';

const router = Router();
router.use(authenticateToken);

router.get('/my-code', getMyReferralCode);
router.get('/my-summary', getMyReferralSummary);
router.get('/my-history', getMyReferralHistory);

export default router;
