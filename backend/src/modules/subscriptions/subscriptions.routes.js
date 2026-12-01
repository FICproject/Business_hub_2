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
  initiateUpdatedPricingConsent,
  verifyUpdatedPricingConsent,
  getAdminSubscriptionsOverview,
  updateAdminPricingConfig,
  triggerAdminLifecycleCheck,
  getAdminStudentSubscriptionSettings,
  updateGlobalStudentSubscriptionPolicy,
  setIndividualStudentSubscriptionOverride,
  revokeIndividualStudentOverride,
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
router.post('/consent-price-update', authenticateToken, initiateUpdatedPricingConsent);
router.post('/consent-price-update/verify', authenticateToken, verifyUpdatedPricingConsent);

// Admin Subscription Configuration & Monitoring
router.get('/admin/overview', authenticateToken, requireRoles('admin'), getAdminSubscriptionsOverview);
router.put('/admin/pricing', authenticateToken, requireRoles('admin'), updateAdminPricingConfig);
router.post('/admin/run-lifecycle-check', authenticateToken, requireRoles('admin'), triggerAdminLifecycleCheck);

// Admin Student Subscription Access Control (Free / Paid / Individual Overrides)
router.get('/admin/student-policy', authenticateToken, requireRoles('admin'), getAdminStudentSubscriptionSettings);
router.put('/admin/student-policy/global', authenticateToken, requireRoles('admin'), updateGlobalStudentSubscriptionPolicy);
router.post('/admin/student-policy/override', authenticateToken, requireRoles('admin'), setIndividualStudentSubscriptionOverride);
router.delete('/admin/student-policy/override/:userId', authenticateToken, requireRoles('admin'), revokeIndividualStudentOverride);

export default router;
