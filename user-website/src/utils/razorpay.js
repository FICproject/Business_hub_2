import { paymentsApi } from '../services/api';

/**
 * Dynamically load the official Razorpay Checkout SDK script
 */
export const loadRazorpayScript = () => {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      return resolve(true);
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

/**
 * Initiate Razorpay Checkout Payment
 * @param {object} options
 * @param {number} options.amount - Amount in INR (Rupees)
 * @param {string} options.purpose - Transaction purpose (e.g., 'marketplace_order', 'subscription')
 * @param {object} options.metadata - Extra details (e.g. orderId, cartId)
 * @param {object} options.user - { fullName, email, mobile }
 * @param {function} options.onSuccess - Callback on verified payment
 * @param {function} options.onFailure - Callback on payment error
 */
export const startRazorpayPayment = async ({
  amount,
  purpose = 'marketplace_order',
  metadata = {},
  user = {},
  onSuccess,
  onFailure,
}) => {
  try {
    const isLoaded = await loadRazorpayScript();
    if (!isLoaded) {
      throw new Error('Could not load Razorpay SDK. Please check your internet connection.');
    }

    // 1. Create order on backend
    const orderRes = await paymentsApi.createOrder({
      amount: Number(amount),
      currency: 'INR',
      purpose,
      metadata,
    });

    if (!orderRes.data?.success) {
      throw new Error(orderRes.data?.message || 'Failed to create payment order.');
    }

    const orderData = orderRes.data;

    // In mock mode (e.g. keys not yet configured in local environment)
    if (orderData.isMock) {
      console.log('[Razorpay Client]: Executing test mode mock verification.');
      const verifyRes = await paymentsApi.verifyPayment({
        razorpayOrderId: orderData.orderId,
        razorpayPaymentId: `pay_mock_${Date.now()}`,
        razorpaySignature: 'mock_signature_dev',
        amount,
        purpose,
        metadata,
      });

      if (verifyRes.data?.success) {
        if (onSuccess) onSuccess(verifyRes.data);
        return;
      }
    }

    // 2. Open standard Razorpay Checkout Modal
    const options = {
      key: orderData.keyId,
      amount: orderData.amount,
      currency: orderData.currency || 'INR',
      name: 'Business Hub',
      description: purpose.replace(/_/g, ' ').toUpperCase(),
      image: '/favicon.ico',
      order_id: orderData.orderId,
      prefill: {
        name: user?.fullName || '',
        email: user?.email || '',
        contact: user?.mobile || '',
      },
      theme: {
        color: '#0d5c4d',
      },
      handler: async (response) => {
        try {
          const verifyRes = await paymentsApi.verifyPayment({
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
            amount,
            purpose,
            metadata,
          });

          if (verifyRes.data?.success) {
            if (onSuccess) onSuccess(verifyRes.data);
          } else {
            throw new Error(verifyRes.data?.message || 'Payment signature verification failed.');
          }
        } catch (err) {
          if (onFailure) onFailure(err);
        }
      },
      modal: {
        ondismiss: () => {
          if (onFailure) onFailure(new Error('Payment window was closed.'));
        },
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', (response) => {
      if (onFailure) onFailure(new Error(response.error?.description || 'Payment failed.'));
    });
    rzp.open();
  } catch (error) {
    console.error('[Razorpay Checkout Error]:', error);
    if (onFailure) onFailure(error);
  }
};

/**
 * Open Razorpay Recurring Subscription & Mandate Authorization Checkout
 * Uses subscription_id (NOT order_id) so Razorpay collects upfront ₹99 AND registers recurring mandate.
 */
export const startRazorpaySubscriptionCheckout = async ({
  checkout,
  user = {},
  description = 'Business Hub Membership',
  onAuthorize,
  onFailure,
}) => {
  try {
    const isOrderMode = checkout?.mode === 'order';
    if (!checkout?.subscriptionId && !checkout?.orderId) {
      throw new Error('Missing Razorpay subscription or order ID for checkout.');
    }

    // Mock / local test fallback when Razorpay test/live keys are not active
    if (checkout.isMock) {
      await onAuthorize(
        isOrderMode
          ? {
              razorpayOrderId: checkout.orderId,
              razorpayPaymentId: `pay_mock_ord_${Date.now()}`,
              razorpaySignature: `sig_mock_ord_${Date.now()}`,
              paymentMethod: 'upi_mock',
            }
          : {
              razorpaySubscriptionId: checkout.subscriptionId,
              razorpayPaymentId: `pay_mock_sub_${Date.now()}`,
              razorpaySignature: `sig_mock_sub_${Date.now()}`,
              paymentMethod: 'upi_autopay_mock',
              mandateReference: `mandate_${checkout.subscriptionId}`,
            }
      );
      return;
    }

    const isLoaded = await loadRazorpayScript();
    if (!isLoaded) {
      throw new Error('Could not load Razorpay SDK. Please check your internet connection.');
    }

    const options = {
      key: checkout.keyId,
      ...(isOrderMode
        ? {
            order_id: checkout.orderId,
            amount: checkout.amount,
            currency: checkout.currency || 'INR',
          }
        : {
            subscription_id: checkout.subscriptionId,
          }),
      name: 'Business Hub',
      description,
      image: '/favicon.ico',
      prefill: {
        name: user?.fullName || '',
        email: user?.email || '',
        contact: user?.mobile || '',
      },
      theme: {
        color: '#0d5c4d',
      },
      handler: async (response) => {
        try {
          await onAuthorize(
            isOrderMode
              ? {
                  razorpayOrderId: response.razorpay_order_id || checkout.orderId,
                  razorpayPaymentId: response.razorpay_payment_id,
                  razorpaySignature: response.razorpay_signature,
                }
              : {
                  razorpaySubscriptionId: response.razorpay_subscription_id || checkout.subscriptionId,
                  razorpayPaymentId: response.razorpay_payment_id,
                  razorpaySignature: response.razorpay_signature,
                }
          );
        } catch (err) {
          if (onFailure) onFailure(err);
        }
      },
      modal: {
        ondismiss: () => {
          if (onFailure) onFailure(new Error('Subscription authorization window was closed.'));
        },
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', (response) => {
      if (onFailure) onFailure(new Error(response.error?.description || 'Subscription payment failed.'));
    });
    rzp.open();
  } catch (error) {
    console.error('[Razorpay Subscription Checkout Error]:', error);
    if (onFailure) onFailure(error);
  }
};
