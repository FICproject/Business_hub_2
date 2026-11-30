import { v4 as uuidv4 } from 'uuid';
import { dbStore } from '../../services/storage';
import { razorpayService } from '../../services/razorpay.service';
import { logAudit } from '../../middleware/audit.middleware';

/**
 * 1. GET PAYMENT GATEWAY CONFIG (Public Key ID)
 */
export const getPaymentConfig = async (req, res) => {
  return res.json({
    success: true,
    keyId: razorpayService.getKeyId(),
    isConfigured: razorpayService.isConfigured(),
    currency: 'INR',
  });
};

/**
 * 2. CREATE RAZORPAY ORDER
 */
export const createPaymentOrder = async (req, res) => {
  try {
    const { amount, currency = 'INR', purpose = 'marketplace_order', metadata = {} } = req.body;

    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Valid payment amount is required.' });
    }

    const receipt = `rcpt_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`;
    const orderData = await razorpayService.createOrder({
      amount: Number(amount),
      currency,
      receipt,
      notes: {
        userId: req.user?._id || 'guest',
        userEmail: req.user?.email || '',
        purpose,
        ...metadata,
      },
    });

    return res.json({
      success: true,
      message: 'Razorpay order created successfully.',
      ...orderData,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 3. VERIFY RAZORPAY PAYMENT SIGNATURE & CONFIRM TRANSACTION
 */
export const verifyPayment = async (req, res) => {
  try {
    const {
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      orderId, // Business Hub internal order ID if applicable
      purpose = 'marketplace_order',
      amount,
      metadata = {},
    } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId) {
      return res.status(400).json({
        success: false,
        message: 'razorpayOrderId and razorpayPaymentId are required for verification.',
      });
    }

    const verification = razorpayService.verifyPaymentSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!verification.isVerified) {
      return res.status(400).json({
        success: false,
        message: 'Payment verification failed. Invalid cryptographic signature.',
      });
    }

    const now = new Date().toISOString();
    const paymentRecord = {
      _id: uuidv4(),
      userId: req.user?._id || 'guest',
      userEmail: req.user?.email || '',
      userName: req.user?.fullName || '',
      internalOrderId: orderId || null,
      razorpayOrderId,
      razorpayPaymentId,
      amount: Number(amount) || 0,
      currency: 'INR',
      status: 'paid',
      purpose,
      isMock: Boolean(verification.isMock),
      metadata,
      createdAt: now,
      updatedAt: now,
    };

    if (!dbStore.collection.payments) {
      dbStore.collection.payments = [];
    }
    dbStore.collection.payments.push(paymentRecord);

    // If linked to a Marketplace Order, update the order status
    if (orderId && dbStore.collection.orders) {
      const order = dbStore.collection.orders.find((o) => o._id === orderId);
      if (order) {
        order.paymentStatus = 'paid';
        order.razorpayPaymentId = razorpayPaymentId;
        order.updatedAt = now;
      }
    }

    dbStore.save();

    if (req.user) {
      logAudit(
        req.user._id,
        req.user.fullName,
        req.user.roles?.[0] || 'user',
        'PAYMENT_COMPLETED',
        'Payment',
        paymentRecord._id,
        `Completed payment of INR ${amount} via Razorpay (Payment ID: ${razorpayPaymentId})`
      );
    }

    return res.json({
      success: true,
      message: 'Payment verified and transaction recorded successfully!',
      payment: paymentRecord,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 4. GET USER PAYMENT HISTORY
 */
export const getMyPayments = async (req, res) => {
  try {
    const payments = (dbStore.collection.payments || []).filter((p) => p.userId === req.user._id);
    return res.json({ success: true, count: payments.length, data: payments });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 5. ADMIN ALL PAYMENTS
 */
export const getAllPaymentsAdmin = async (req, res) => {
  try {
    const payments = dbStore.collection.payments || [];
    return res.json({ success: true, count: payments.length, data: payments });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
