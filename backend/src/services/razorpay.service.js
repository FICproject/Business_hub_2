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

  /**
   * Create a Razorpay Recurring Billing Plan (e.g., INR 99 every 1 month)
   */
  async createPlan({
    name = 'Business Hub Monthly Membership',
    amount = 99,
    currency = 'INR',
    interval = 1,
    period = 'monthly',
    description = 'Automatic monthly recurring membership after introductory 12-month period.',
  }) {
    const amountInPaise = Math.round(Number(amount) * 100);
    if (!amountInPaise || amountInPaise <= 0) {
      throw new Error('Plan recurring amount must be greater than zero.');
    }

    if (!config.razorpay.isConfigured || !razorpayInstance) {
      const mockPlanId = `plan_mock_${amountInPaise}_${period}_${interval}_${Date.now()}`;
      return {
        id: mockPlanId,
        entity: 'plan',
        interval: Number(interval),
        period,
        item: {
          name,
          amount: amountInPaise,
          currency: currency.toUpperCase(),
          description,
        },
        isMock: true,
      };
    }

    try {
      const plan = await razorpayInstance.plans.create({
        period,
        interval: Number(interval),
        item: {
          name,
          amount: amountInPaise,
          currency: currency.toUpperCase(),
          description,
        },
        notes: {
          platform: 'Business Hub SaaS',
        },
      });
      return { ...plan, isMock: false };
    } catch (error) {
      const errMsg = error?.error?.description || error?.message || 'Unknown Razorpay Plan Error';
      throw new Error(`Failed to create Razorpay plan: ${errMsg}`);
    }
  },

  /**
   * Create a Razorpay Subscription with optional upfront addon & future start_at timestamp
   * Supports: INR 99 upfront (first 12 months) + delayed recurring billing starting at month 12
   */
  async createSubscription({
    planId,
    totalCount = 120,
    startAtUnix,
    expireByUnix,
    introAmount = 0,
    introLabel = 'Business Hub Introductory Membership (12 Months)',
    notes = {},
    customerNotify = 1,
  }) {
    if (!planId) {
      throw new Error('Razorpay planId is required to create a subscription.');
    }

    if (!config.razorpay.isConfigured || !razorpayInstance) {
      const mockSubId = `sub_mock_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
      return {
        id: mockSubId,
        entity: 'subscription',
        plan_id: planId,
        status: 'created',
        total_count: totalCount,
        start_at: startAtUnix || Math.floor(Date.now() / 1000),
        charge_at: startAtUnix || Math.floor(Date.now() / 1000),
        short_url: `https://rzp.io/i/${mockSubId}`,
        keyId: 'rzp_test_mock_key',
        isMock: true,
      };
    }

    try {
      const payload = {
        plan_id: planId,
        total_count: Number(totalCount),
        quantity: 1,
        customer_notify: customerNotify ? 1 : 0,
        notes: {
          platform: 'Business Hub SaaS',
          ...notes,
        },
      };

      if (startAtUnix) {
        payload.start_at = Number(startAtUnix);
      }
      if (expireByUnix) {
        payload.expire_by = Number(expireByUnix);
      }
      if (introAmount && Number(introAmount) > 0) {
        payload.addons = [
          {
            item: {
              name: introLabel,
              amount: Math.round(Number(introAmount) * 100),
              currency: 'INR',
            },
          },
        ];
      }

      const subscription = await razorpayInstance.subscriptions.create(payload);
      return {
        ...subscription,
        keyId: config.razorpay.keyId,
        isMock: false,
      };
    } catch (error) {
      const errMsg = error?.error?.description || error?.message || 'Unknown Razorpay Subscription Error';
      throw new Error(`Failed to create Razorpay subscription: ${errMsg}`);
    }
  },

  /**
   * Verify Razorpay Subscription Checkout Signature:
   * HMAC-SHA256(razorpay_payment_id + '|' + razorpay_subscription_id, keySecret)
   */
  verifySubscriptionSignature({ razorpaySubscriptionId, razorpayPaymentId, razorpaySignature }) {
    if (!razorpaySubscriptionId || !razorpayPaymentId) {
      return { success: false, isVerified: false, message: 'Missing subscription ID or payment ID.' };
    }

    const isMockSub = String(razorpaySubscriptionId).startsWith('sub_mock_');
    if (!razorpayService.isConfigured() || !razorpayInstance) {
      return {
        success: true,
        isVerified: true,
        isMock: true,
        message: 'Simulated mock subscription mandate signature verified.',
      };
    }
    if (isMockSub && !razorpaySignature) {
      return {
        success: true,
        isVerified: true,
        isMock: true,
        message: 'Simulated mock subscription mandate signature verified.',
      };
    }

    if (!razorpaySignature) {
      return { success: false, isVerified: false, message: 'Missing subscription signature for verification.' };
    }

    try {
      const payload = `${razorpayPaymentId}|${razorpaySubscriptionId}`;
      const expectedSignature = crypto
        .createHmac('sha256', config.razorpay.keySecret)
        .update(payload)
        .digest('hex');

      const expectedBuf = Buffer.from(expectedSignature, 'utf8');
      const incomingBuf = Buffer.from(String(razorpaySignature), 'utf8');
      const isMatch =
        expectedBuf.length === incomingBuf.length && crypto.timingSafeEqual(expectedBuf, incomingBuf);

      return {
        success: isMatch,
        isVerified: isMatch,
        isMock: false,
        message: isMatch
          ? 'Subscription payment and mandate signature verified.'
          : 'Invalid subscription signature.',
      };
    } catch (error) {
      return { success: false, isVerified: false, message: error.message };
    }
  },

  /**
   * Verify Razorpay Webhook Signature against RAW request body
   */
  verifyWebhookSignature({ rawBody, signature, webhookSecretOverride }) {
    const secret = webhookSecretOverride || config.razorpay.webhookSecret;

    if (!secret) {
      // Allow simulated webhooks ONLY when Razorpay is not configured (local test/dev)
      if (!config.razorpay.isConfigured) {
        return {
          isVerified: true,
          isMock: true,
          message: 'Accepted webhook in unconfigured development mode.',
        };
      }
      return {
        isVerified: false,
        message: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server.',
      };
    }

    if (!signature || !rawBody) {
      return { isVerified: false, message: 'Missing X-Razorpay-Signature header or request body.' };
    }

    try {
      const expected = crypto.createHmac('sha256', secret).update(String(rawBody)).digest('hex');
      const expectedBuf = Buffer.from(expected, 'utf8');
      const sigBuf = Buffer.from(String(signature), 'utf8');
      const isMatch = expectedBuf.length === sigBuf.length && crypto.timingSafeEqual(expectedBuf, sigBuf);
      return {
        isVerified: isMatch,
        isMock: false,
        message: isMatch ? 'Webhook signature verified.' : 'Invalid Razorpay webhook signature.',
      };
    } catch (error) {
      return { isVerified: false, message: error.message };
    }
  },

  /**
   * Fetch a Razorpay Subscription directly
   */
  async fetchSubscription(subscriptionId) {
    if (!config.razorpay.isConfigured || !razorpayInstance || String(subscriptionId).startsWith('sub_mock_')) {
      return { id: subscriptionId, status: 'authenticated', isMock: true };
    }
    return razorpayInstance.subscriptions.fetch(subscriptionId);
  },

  /**
   * Cancel a Razorpay Subscription safely
   * NOTE: Razorpay returns 400 if cancel_at_cycle_end=true on an 'authenticated'/'created' subscription
   * whose recurring cycle hasn't started yet; for those, cancelAtCycleEnd must be false (stops month-12 recurring charge).
   */
  async cancelSubscription(subscriptionId, cancelAtCycleEnd = true) {
    if (!subscriptionId) {
      throw new Error('Subscription ID is required for cancellation.');
    }
    if (!config.razorpay.isConfigured || !razorpayInstance || String(subscriptionId).startsWith('sub_mock_')) {
      return {
        id: subscriptionId,
        status: 'cancelled',
        cancel_at_cycle_end: Boolean(cancelAtCycleEnd),
        isMock: true,
      };
    }
    try {
      return await razorpayInstance.subscriptions.cancel(subscriptionId, Boolean(cancelAtCycleEnd));
    } catch (error) {
      const errMsg = error?.error?.description || error?.message || 'Razorpay cancellation failed';
      throw new Error(errMsg);
    }
  },
};
