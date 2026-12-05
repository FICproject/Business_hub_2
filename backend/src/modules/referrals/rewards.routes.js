import { Router } from 'express';
import { authenticateToken } from '../../middleware/auth.middleware';
import { getMyWallet, getMyTransactions } from './referrals.controller';

const router = Router();
router.use(authenticateToken);

router.get('/wallet', getMyWallet);
router.get('/transactions', getMyTransactions);

export default router;
