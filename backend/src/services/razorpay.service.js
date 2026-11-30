import Razorpay from 'razorpay';
import crypto from 'crypto';
import { config } from '../config';

let razorpayInstance = null;

if (config.razorpay.isConfigured) {
  razorpayInstance = new Razorpay({
    key_id: config.razorpay.keyId,
    key_secret: config.razorpay.keySecret,
  });
  console.log('[Razorpay Service]: Successfully initialized with Key ID:', config.razorpay.keyId);
} else {
  console.log('[Razorpay Service]: Razorpay credentials not detected. Operating in simulated test/mock mode.');
}

export const razorpayService = {
  isConfigured: () => config.razorpay.isConfigured,
  getKeyId: () => config.razorpay.keyId || 'rzp_test_mock_key',

  /**
   * Create an order for Razorpay Checkout
   * @param {object} params - { amount (in rupees), currency, receipt, notes }
   */
  async createOrder({ amount, currency = 'INR', receipt, notes = {} }) {
    const amountInPaise = Math.round(Number(amount) * 100);

    if (!amountInPaise || amountInPaise <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }

    if (!config.razorpay.isConfigured || !razorpayInstance) {
      const mockOrderId = `order_mock_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
      console.log('[Razorpay Mock Order]: Created simulated order:', mockOrderId, 'for amount:', amount, currency);
      return {
        success: true,
        orderId: mockOrderId,
        amount: amountInPaise,
        currency,
        receipt: receipt || `rcpt_${Date.now()}`,
        keyId: 'rzp_test_mock_key',
        isMock: true,
      };
    }

    try {
      const orderOptions = {
        amount: amountInPaise,
        currency: currency.toUpperCase(),
        receipt: receipt || `rcpt_${Date.now()}`,
        notes: {
          platform: 'Business Hub SaaS',
          ...notes,
        },
      };

      const order = await razorpayInstance.orders.create(orderOptions);

      return {
        success: true,
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        receipt: order.receipt,
        keyId: config.razorpay.keyId,
        isMock: false,
      };
    } catch (error) {
      console.error('[Razorpay Order Error]:', error.message);
      throw new Error(`Failed to create Razorpay order: ${error.message}`);
    }
  },

  /**
   * Verify Razorpay Payment Signature
   * @param {object} params - { razorpayOrderId, razorpayPaymentId, razorpaySignature }
   */
  verifyPaymentSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
    if (!razorpayOrderId || !razorpayPaymentId) {
      return { success: false, message: 'Missing order ID or payment ID.' };
    }

    // If mock mode
    if (!config.razorpay.isConfigured || !razorpayInstance) {
      const isMockOrder = String(razorpayOrderId).startsWith('order_mock_');
      return {
        success: true,
        isVerified: true,
        isMock: true,
        message: isMockOrder ? 'Simulated mock payment verified.' : 'Payment signature accepted in development mode.',
      };
    }

    if (!razorpaySignature) {
      return { success: false, message: 'Missing payment signature for verification.' };
    }

    try {
      const body = `${razorpayOrderId}|${razorpayPaymentId}`;
      const expectedSignature = crypto
        .createHmac('sha256', config.razorpay.keySecret)
        .update(body.toString())
        .digest('hex');

      const isMatch = expectedSignature === razorpaySignature;

      return {
        success: isMatch,
        isVerified: isMatch,
        message: isMatch ? 'Signature verified successfully.' : 'Invalid payment signature.',
      };
    } catch (error) {
      console.error('[Razorpay Verify Error]:', error.message);
      return { success: false, isVerified: false, message: error.message };
    }
  },

  /**
   * Fetch payment details from Razorpay
   */
  async fetchPayment(paymentId) {
    if (!config.razorpay.isConfigured || !razorpayInstance) {
      return { id: paymentId, status: 'captured', isMock: true };
    }
    return razorpayInstance.payments.fetch(paymentId);
  },

  /**
   * Fetch order details from Razorpay
   */
  async fetchOrder(orderId) {
    if (!config.razorpay.isConfigured || !razorpayInstance) {
      return { id: orderId, status: 'paid', isMock: true };
    }
    return razorpayInstance.orders.fetch(orderId);
  },
};
