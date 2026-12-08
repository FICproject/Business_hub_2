import { Router } from 'express';
import {
  getAdminDeliveriesOverview,
  getAdminPendingDeliveries,
  getAdminDeliveryHistory,
  assignOrReassignDelivery,
  updateDeliveryByAdminOrHub,
  verifyAdminDeliveryCompletion,
  getHubAssignedDeliveries,
  getBusinessmanDeliveries,
  updateBusinessmanDelivery,
  getCustomerOrdersAndDeliveries,
  getCustomerOrderDeliveryById,
  rejectCustomerDeliveryChange,
  confirmCustomerDeliveryReceipt,
  initiateAdvancePayment,
  verifyAdvancePayment,
  initiateFinalPayment,
  verifyFinalPayment,
  processBusinessSettlement,
  getAdminSettlementLedger,
  getMemberSettlementSummary,
  initiateDeliveryChargePayment,
  verifyDeliveryChargePayment,
} from './deliveries.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth.middleware';

const router = Router();

// Admin Delivery Management Routes
router.get('/admin/overview', authenticateToken, requireRoles('admin'), getAdminDeliveriesOverview);
router.get('/admin/pending', authenticateToken, requireRoles('admin'), getAdminPendingDeliveries);
router.get('/admin/orders/:id/history', authenticateToken, requireRoles('admin'), getAdminDeliveryHistory);
router.post('/admin/orders/:id/assign', authenticateToken, requireRoles('admin'), assignOrReassignDelivery);
router.put('/admin/orders/:id/status', authenticateToken, requireRoles('admin'), updateDeliveryByAdminOrHub);
router.post('/admin/orders/:id/verify', authenticateToken, requireRoles('admin'), verifyAdminDeliveryCompletion);

// Business Hub Delivery Personnel Routes
router.get('/hub/assigned', authenticateToken, getHubAssignedDeliveries);
router.put('/hub/orders/:id/status', authenticateToken, updateDeliveryByAdminOrHub);

// Businessman Delivery Routes
router.get('/business/orders', authenticateToken, getBusinessmanDeliveries);
router.put('/business/orders/:id/courier', authenticateToken, updateBusinessmanDelivery);
router.put('/business/orders/:id/status', authenticateToken, updateBusinessmanDelivery);
router.post('/business/orders/:id/proof', authenticateToken, updateBusinessmanDelivery);
router.post('/business/orders/:id/report-failure', authenticateToken, updateBusinessmanDelivery);

// Customer Orders & Deliveries Routes
router.get('/customer/orders', authenticateToken, getCustomerOrdersAndDeliveries);
router.get('/customer/orders/:id', authenticateToken, getCustomerOrderDeliveryById);
router.put('/customer/orders/:id/assign', authenticateToken, rejectCustomerDeliveryChange);
router.post('/customer/orders/:id/confirm-receipt', authenticateToken, confirmCustomerDeliveryReceipt);
router.post('/customer/orders/:id/initiate-advance', authenticateToken, initiateAdvancePayment);
router.post('/customer/orders/:id/verify-advance', authenticateToken, verifyAdvancePayment);
router.post('/customer/orders/:id/initiate-final-payment', authenticateToken, initiateFinalPayment);
router.post('/customer/orders/:id/verify-final-payment', authenticateToken, verifyFinalPayment);
router.post('/admin/orders/:id/settle', authenticateToken, requireRoles('admin'), processBusinessSettlement);
router.get('/admin/settlements/ledger', authenticateToken, requireRoles('admin'), getAdminSettlementLedger);
router.get('/business/settlements', authenticateToken, getMemberSettlementSummary);
router.post('/customer/orders/:id/pay-delivery-charge', authenticateToken, initiateDeliveryChargePayment);
router.post('/customer/orders/:id/verify-delivery-charge', authenticateToken, verifyDeliveryChargePayment);

export default router;
