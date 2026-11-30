import { Router } from 'express';
import {
  getPaymentConfig,
  createPaymentOrder,
  verifyPayment,
  getMyPayments,
  getAllPaymentsAdmin,
} from './payments.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth.middleware';

const router = Router();

// Public / Client config
router.get('/config', getPaymentConfig);

// Authenticated Payment Flows
router.post('/create-order', authenticateToken, createPaymentOrder);
router.post('/verify', authenticateToken, verifyPayment);
router.get('/my', authenticateToken, getMyPayments);

// Admin Payment Audits
router.get('/admin/all', authenticateToken, requireRoles('admin'), getAllPaymentsAdmin);

export default router;
