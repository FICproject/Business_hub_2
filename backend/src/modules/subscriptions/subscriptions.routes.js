import { Router } from 'express';
import {
  getSubscriptionPricing,
  getMySubscription,
  initiateSubscription,
  verifySubscriptionPayment,
  handleRazorpayWebhook,
  cancelAutoRenewal,
  initiateReactivation,
  verifyReactivation,
  getAdminSubscriptionsOverview,
  updateAdminPricingConfig,
  triggerAdminLifecycleCheck,
} from './subscriptions.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth.middleware';

const router = Router();

// Public Pricing & Billing Terms Disclosure
router.get('/pricing', getSubscriptionPricing);

// Razorpay Verified Webhook (Raw Body HMAC Verification)
router.post('/webhook', handleRazorpayWebhook);

// User Subscription Lifecycle & Mandate Management (Shared across all user roles)
router.get('/me', authenticateToken, getMySubscription);
router.post('/initiate', authenticateToken, initiateSubscription);
router.post('/verify', authenticateToken, verifySubscriptionPayment);
router.post('/cancel', authenticateToken, cancelAutoRenewal);
router.post('/reactivate', authenticateToken, initiateReactivation);
router.post('/reactivate/verify', authenticateToken, verifyReactivation);

// Admin Subscription Configuration & Monitoring
router.get('/admin/overview', authenticateToken, requireRoles('admin'), getAdminSubscriptionsOverview);
router.put('/admin/pricing', authenticateToken, requireRoles('admin'), updateAdminPricingConfig);
router.post('/admin/run-lifecycle-check', authenticateToken, requireRoles('admin'), triggerAdminLifecycleCheck);

export default router;
