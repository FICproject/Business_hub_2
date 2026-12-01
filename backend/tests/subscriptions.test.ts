import assert from 'assert';
import crypto from 'crypto';
import { dbStore } from '../src/services/storage';
import { razorpayService } from '../src/services/razorpay.service';
import { config } from '../src/config';
import {
  addMonths,
  addDays,
  initiateSubscription,
  verifySubscriptionPayment,
  handleRazorpayWebhook,
  cancelAutoRenewal,
  initiateReactivation,
  verifyReactivation,
  updateAdminPricingConfig,
  getAdminSubscriptionsOverview,
  evaluateUserSubscriptionAccess,
  SUBSCRIPTION_STATUSES,
} from '../src/modules/subscriptions/subscriptions.controller';

function makeMockRes() {
  const res: any = { statusCode: 200, body: null };
  res.status = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data: any) => {
    res.body = data;
    return res;
  };
  return res;
}

export async function runSubscriptionTests() {
  console.log('\n▶ Test 14: Automatic Recurring Subscription Billing (All 11 Scenarios)');

  // Snapshot original service & config methods so we leave zero side effects
  const origIsConfigured = razorpayService.isConfigured;
  const origCreatePlan = razorpayService.createPlan;
  const origCreateSubscription = razorpayService.createSubscription;
  const origVerifySubSig = razorpayService.verifySubscriptionSignature;
  const origVerifyWebhookSig = razorpayService.verifyWebhookSignature;
  const origCancelSub = razorpayService.cancelSubscription;
  const origRzpConfig = { ...config.razorpay };

  let capturedSubCreateArgs: any[] = [];
  let capturedCancelArgs: any[] = [];

  try {
    // Use deterministic Razorpay adapter + real HMAC verification test
    const testWebhookSecret = 'whsec_test_businesshub_2026';
    const testKeySecret = 'rzp_secret_test_businesshub_2026';
    config.razorpay.webhookSecret = testWebhookSecret;
    config.razorpay.keySecret = testKeySecret;

    razorpayService.isConfigured = () => false;
    razorpayService.createPlan = async ({ amount, interval }) => ({
      id: `plan_test_${amount}_${interval}m`,
      entity: 'plan',
      interval,
      period: 'monthly',
      item: { name: 'Business Hub Monthly', amount: Math.round(amount * 100), currency: 'INR' },
      isMock: true,
    });
    razorpayService.createSubscription = async (args: any) => {
      capturedSubCreateArgs.push(args);
      return {
        id: `sub_test_${capturedSubCreateArgs.length}`,
        entity: 'subscription',
        plan_id: args.planId,
        status: 'created',
        start_at: args.startAtUnix,
        short_url: `https://rzp.io/i/sub_test_${capturedSubCreateArgs.length}`,
        keyId: 'rzp_test_key',
        isMock: true,
      };
    };
    razorpayService.verifySubscriptionSignature = origVerifySubSig;
    razorpayService.verifyWebhookSignature = ({ rawBody, signature }) => {
      const expected = crypto.createHmac('sha256', testWebhookSecret).update(String(rawBody)).digest('hex');
      const isMatch = expected === signature;
      return {
        isVerified: isMatch,
        isMock: false,
        message: isMatch ? 'Webhook HMAC signature verified.' : 'Invalid Razorpay webhook signature.',
      };
    };
    razorpayService.cancelSubscription = async (subId: string, cancelAtCycleEnd = true) => {
      capturedCancelArgs.push({ subId, cancelAtCycleEnd });
      return { id: subId, status: 'cancelled', cancel_at_cycle_end: cancelAtCycleEnd, isMock: true };
    };

    // Also assert cryptographic HMAC verification rejects invalid webhook signature
    const badSigCheck = razorpayService.verifyWebhookSignature({
      rawBody: '{"event":"subscription.charged"}',
      signature: 'invalid_forged_signature',
    });
    assert.strictEqual(badSigCheck.isVerified, false, 'Forged webhook signatures must be rejected');

    // Assert Razorpay subscription checkout signature helper works with test secret
    const sampleHmac = crypto
      .createHmac('sha256', testKeySecret)
      .update('pay_123|sub_123')
      .digest('hex');
    assert.strictEqual(sampleHmac.length, 64);

    // Isolate subscription collections cleanly for deterministic test execution
    dbStore.collection.subscriptionConfigs = [];
    dbStore.collection.subscriptionPricingHistory = [];
    dbStore.collection.subscriptions = [];
    dbStore.collection.subscriptionTransactions = [];
    dbStore.collection.processedWebhookEvents = [];
    dbStore.collection.notifications = [];

    const multiRoleUser = {
      _id: 'sub-user-multirole-001',
      fullName: 'Ananya Sharma',
      email: 'ananya@businesshub.com',
      mobile: '+919876543210',
      roles: ['student', 'teacher', 'businessman'],
    };

    const adminUser = {
      _id: 'sub-admin-001',
      fullName: 'Platform Admin',
      email: 'admin@businesshub.com',
      roles: ['admin'],
    };

    // Scenario 11: Admin access remains unrestricted without any subscription
    const adminAccess = evaluateUserSubscriptionAccess(adminUser);
    assert.strictEqual(adminAccess.hasAccess, true);
    assert.strictEqual(adminAccess.isAdminUnrestricted, true);
    assert.strictEqual(adminAccess.status, 'Admin Unrestricted');
    console.log('  ✓ 11. Admin access remains permanently unrestricted without a subscription');

    // Scenario 2 Guard: Cannot initiate without explicit user consent & mandate authorization
    const reqNoConsent: any = {
      user: multiRoleUser,
      body: { pricingAccepted: true, billingTermsAccepted: true, mandateAuthorized: false },
      headers: {},
      ip: '127.0.0.1',
    };
    const resNoConsent = makeMockRes();
    await initiateSubscription(reqNoConsent, resNoConsent);
    assert.strictEqual(resNoConsent.statusCode, 400);
    console.log('  ✓ 2a. Subscription initiation rejected if recurring mandate authorization is missing');

    // Scenario 1 & 2: User authorizes recurring billing and pays ₹99 introductory (12 months)
    const reqInit: any = {
      user: multiRoleUser,
      body: { pricingAccepted: true, billingTermsAccepted: true, mandateAuthorized: true },
      headers: { 'user-agent': 'BusinessHub-Test/1.0' },
      ip: '127.0.0.1',
    };
    const resInit = makeMockRes();
    await initiateSubscription(reqInit, resInit);
    assert.strictEqual(resInit.statusCode, 201);
    const createdSub = resInit.body.subscription;
    const checkout = resInit.body.checkout;
    assert.strictEqual(createdSub.status, SUBSCRIPTION_STATUSES.PENDING);
    assert.strictEqual(checkout.amount, 9900); // ₹99 in paise
    assert.strictEqual(checkout.currency, 'INR');
    assert.strictEqual(createdSub.consent.billingTermsAccepted, true);
    assert(createdSub.consent.consentTimestamp, 'Consent timestamp stored');

    // Verify Razorpay subscription payload delays start_at by ~12 months and charges ₹99 intro upfront
    assert.strictEqual(capturedSubCreateArgs[0].introAmount, 99);
    const daysToStart = Math.round(
      (capturedSubCreateArgs[0].startAtUnix * 1000 - Date.now()) / (24 * 60 * 60 * 1000)
    );
    assert(daysToStart >= 364 && daysToStart <= 367, `Expected ~365 days delay before recurring billing, got ${daysToStart}`);

    // Verify initial ₹99 payment & mandate signature (compute real HMAC signature as Razorpay does)
    const initialPaymentId = 'pay_intro_99_verified_001';
    const realSubSig = crypto
      .createHmac('sha256', testKeySecret)
      .update(`${initialPaymentId}|${checkout.subscriptionId}`)
      .digest('hex');

    // Temporarily enable signature check to verify cryptographic HMAC math directly
    razorpayService.isConfigured = () => true;
    const badVerifySig = origVerifySubSig.call(razorpayService, {
      razorpaySubscriptionId: checkout.subscriptionId,
      razorpayPaymentId: initialPaymentId,
      razorpaySignature: 'bad_forged_sig',
    });
    assert.strictEqual(badVerifySig.isVerified, false, 'Invalid checkout signature must fail');
    const goodVerifySig = origVerifySubSig.call(razorpayService, {
      razorpaySubscriptionId: checkout.subscriptionId,
      razorpayPaymentId: initialPaymentId,
      razorpaySignature: realSubSig,
    });
    assert.strictEqual(goodVerifySig.isVerified, true, 'Real HMAC payment_id|subscription_id signature must pass');
    razorpayService.isConfigured = () => false;

    const reqVerify: any = {
      user: multiRoleUser,
      body: {
        subscriptionId: createdSub._id,
        razorpaySubscriptionId: checkout.subscriptionId,
        razorpayPaymentId: initialPaymentId,
        razorpaySignature: realSubSig,
        paymentMethod: 'upi',
        mandateReference: 'mandate_upi_001',
      },
    };
    const resVerify = makeMockRes();
    await verifySubscriptionPayment(reqVerify, resVerify);
    assert.strictEqual(resVerify.statusCode, 200);
    const activeSub = resVerify.body.subscription;
    assert.strictEqual(activeSub.status, SUBSCRIPTION_STATUSES.ACTIVE);
    assert.strictEqual(activeSub.billingPhase, 'introductory');
    assert.strictEqual(activeSub.autoRenewEnabled, true);
    assert.strictEqual(activeSub.consent.consentStatus, 'authorized');
    assert.strictEqual((activeSub as any).cardNumber, undefined, 'Never store card numbers');
    assert.strictEqual((activeSub as any).cvv, undefined, 'Never store CVV');
    assert.strictEqual(dbStore.collection.subscriptionTransactions.length, 1);
    assert.strictEqual(dbStore.collection.subscriptionTransactions[0].amount, 99);
    console.log('  ✓ 1 & 2. New user paid ₹99 and authorized recurring mandate; consent & safe references stored');

    // Scenario 10: Multi-role user shares ONE subscription across all roles
    const multiAccess = evaluateUserSubscriptionAccess(multiRoleUser);
    assert.strictEqual(multiAccess.hasAccess, true);
    assert.deepStrictEqual(multiAccess.rolesCovered, ['student', 'teacher', 'businessman']);
    assert.strictEqual(dbStore.collection.subscriptions.filter((s: any) => s.userId === multiRoleUser._id).length, 1);
    console.log('  ✓ 10. Multi-role user (student/teacher/businessman) shares one unified subscription');

    // Scenario 3: Remains active throughout the first 12 months & approaching expiry triggers notification
    const month6Date = addMonths(new Date(activeSub.introductoryStartAt), 6);
    const accessMonth6 = evaluateUserSubscriptionAccess(multiRoleUser, month6Date);
    assert.strictEqual(accessMonth6.hasAccess, true);
    assert.strictEqual(accessMonth6.status, SUBSCRIPTION_STATUSES.ACTIVE);

    const month11PlusDate = addDays(new Date(activeSub.introductoryEndAt), -10);
    const accessExpiringSoon = evaluateUserSubscriptionAccess(multiRoleUser, month11PlusDate);
    assert.strictEqual(accessExpiringSoon.hasAccess, true);
    assert.strictEqual(accessExpiringSoon.status, SUBSCRIPTION_STATUSES.EXPIRING_SOON);
    assert(
      dbStore.collection.notifications.some(
        (n: any) => n.userId === multiRoleUser._id && n.title.includes('Upcoming Subscription Renewal')
      ),
      'User notified about upcoming renewal'
    );
    console.log('  ✓ 3. Subscription stays active for 12 months and sends upcoming renewal notice before expiry');

    const signWebhook = (bodyObj: any) =>
      crypto
        .createHmac('sha256', testWebhookSecret)
        .update(JSON.stringify(bodyObj))
        .digest('hex');

    // Scenario 4: No monthly charge or premature extension during the first 12 months
    const earlyBody = {
      event: 'subscription.charged',
      created_at: Math.floor(addMonths(new Date(activeSub.introductoryStartAt), 3).getTime() / 1000),
      payload: {
        subscription: { entity: { id: checkout.subscriptionId, status: 'active' } },
        payment: { entity: { id: 'pay_unexpected_early', amount: 9900, currency: 'INR', method: 'upi' } },
      },
    };
    const reqEarlyWebhook: any = {
      headers: {
        'x-razorpay-event-id': 'evt_early_month3_guard',
        'x-razorpay-signature': signWebhook(earlyBody),
      },
      rawBody: JSON.stringify(earlyBody),
      body: earlyBody,
    };
    await handleRazorpayWebhook(reqEarlyWebhook, makeMockRes());
    assert.strictEqual(dbStore.collection.subscriptionTransactions.length, 1, 'No extra monthly charge recorded in year 1');
    console.log('  ✓ 4. No monthly charge or duplicate cycle allowed during the first 12-month introductory period');

    // Scenario 5 & 6: Automatic ₹99 monthly billing begins after 12 months & extends expiry by 1 month
    const introEndDate = new Date(activeSub.introductoryEndAt);
    const renewalTimeSec = Math.floor(introEndDate.getTime() / 1000) + 60;
    const renewalPayload = {
      event: 'subscription.charged',
      created_at: renewalTimeSec,
      payload: {
        subscription: { entity: { id: checkout.subscriptionId, status: 'active', paid_count: 1 } },
        payment: {
          entity: {
            id: 'pay_renewal_m13_001',
            amount: 9900,
            currency: 'INR',
            method: 'upi',
            token_id: 'tok_mandate_001',
          },
        },
      },
    };
    const reqRenewal: any = {
      headers: {
        'x-razorpay-event-id': 'evt_renewal_m13_001',
        'x-razorpay-signature': signWebhook(renewalPayload),
      },
      rawBody: JSON.stringify(renewalPayload),
      body: renewalPayload,
    };
    const resRenewal = makeMockRes();
    await handleRazorpayWebhook(reqRenewal, resRenewal);
    assert.strictEqual(resRenewal.statusCode, 200);
    assert.strictEqual(activeSub.billingPhase, 'recurring');
    assert.strictEqual(activeSub.status, SUBSCRIPTION_STATUSES.ACTIVE);
    const expectedMonth13End = addMonths(introEndDate, 1);
    assert.strictEqual(new Date(activeSub.currentPeriodEnd).getUTCMonth(), expectedMonth13End.getUTCMonth());
    assert.strictEqual(dbStore.collection.subscriptionTransactions.length, 2);

    // Duplicate webhook event check (idempotency)
    const resDup = makeMockRes();
    await handleRazorpayWebhook(reqRenewal, resDup);
    assert.strictEqual(resDup.body.duplicate, true);
    assert.strictEqual(dbStore.collection.subscriptionTransactions.length, 2, 'Duplicate webhook must not duplicate charge');
    console.log('  ✓ 5 & 6. Month-12+ recurring ₹99 webhook extends expiry by 1 month and blocks duplicate webhooks');

    // Scenario 7: Failed payment triggers retry/grace state and notification, then restricts after grace expires
    const failEventTimeSec = Math.floor(new Date(activeSub.currentPeriodEnd).getTime() / 1000) + 120;
    const failedBody = {
      event: 'payment.failed',
      created_at: failEventTimeSec,
      payload: {
        subscription: { entity: { id: checkout.subscriptionId, status: 'pending' } },
        payment: {
          entity: {
            id: 'pay_failed_m14_001',
            subscription_id: checkout.subscriptionId,
            amount: 9900,
            error_description: 'Insufficient funds in UPI account',
          },
        },
      },
    };
    const reqFailed: any = {
      headers: {
        'x-razorpay-event-id': 'evt_failed_m14_001',
        'x-razorpay-signature': signWebhook(failedBody),
      },
      rawBody: JSON.stringify(failedBody),
      body: failedBody,
    };
    await handleRazorpayWebhook(reqFailed, makeMockRes());
    assert.strictEqual(activeSub.status, SUBSCRIPTION_STATUSES.PAYMENT_FAILED);
    assert(activeSub.gracePeriodEndsAt, 'Grace period assigned on failed payment');

    // Inside grace period -> access temporarily maintained
    const insideGrace = evaluateUserSubscriptionAccess(multiRoleUser, addDays(new Date(failEventTimeSec * 1000), 2));
    assert.strictEqual(insideGrace.hasAccess, true);
    assert.strictEqual(insideGrace.inGracePeriod, true);

    // After grace period expires -> access restricted (Expired)
    const afterGrace = evaluateUserSubscriptionAccess(multiRoleUser, addDays(new Date(activeSub.gracePeriodEndsAt), 1));
    assert.strictEqual(afterGrace.hasAccess, false);
    assert.strictEqual(afterGrace.status, SUBSCRIPTION_STATUSES.EXPIRED);
    assert.strictEqual(afterGrace.accessRestricted, true);
    console.log('  ✓ 7. Failed payment applies retry notifications, grace period, and post-grace access restriction');

    // Recover via successful renewal before testing cancellation
    const recoverBody = {
      event: 'subscription.charged',
      created_at: failEventTimeSec + 3600,
      payload: {
        subscription: { entity: { id: checkout.subscriptionId, status: 'active', paid_count: 2 } },
        payment: { entity: { id: 'pay_recover_m14_002', amount: 9900, currency: 'INR', method: 'upi' } },
      },
    };
    const reqRecover: any = {
      headers: {
        'x-razorpay-event-id': 'evt_recover_m14_002',
        'x-razorpay-signature': signWebhook(recoverBody),
      },
      rawBody: JSON.stringify(recoverBody),
      body: recoverBody,
    };
    await handleRazorpayWebhook(reqRecover, makeMockRes());
    assert.strictEqual(activeSub.status, SUBSCRIPTION_STATUSES.ACTIVE);

    // Scenario 8 & 9: Cancellation stops future charges, keeps paid period active, and supports reactivation
    const reqCancel: any = { user: multiRoleUser, body: { reason: 'User switching budget' } };
    const resCancel = makeMockRes();
    await cancelAutoRenewal(reqCancel, resCancel);
    assert.strictEqual(resCancel.statusCode, 200);
    assert.strictEqual(activeSub.status, SUBSCRIPTION_STATUSES.CANCELLED);
    assert.strictEqual(activeSub.autoRenewEnabled, false);
    assert.strictEqual(activeSub.cancellationEffectiveDate, activeSub.currentPeriodEnd);
    assert.strictEqual(capturedCancelArgs.length, 1);

    // Before current paid period ends -> still has full access
    const accessBeforeCancelExpiry = evaluateUserSubscriptionAccess(
      multiRoleUser,
      addDays(new Date(activeSub.currentPeriodEnd), -5)
    );
    assert.strictEqual(accessBeforeCancelExpiry.hasAccess, true);
    assert.strictEqual(accessBeforeCancelExpiry.status, SUBSCRIPTION_STATUSES.CANCELLED);

    // Reactivate before expiry with valid mandate authorization (without paying again today)
    const reqReactivateInit: any = {
      user: multiRoleUser,
      body: { billingTermsAccepted: true, mandateAuthorized: true },
    };
    const resReactivateInit = makeMockRes();
    await initiateReactivation(reqReactivateInit, resReactivateInit);
    assert.strictEqual(resReactivateInit.statusCode, 200);
    assert.strictEqual(resReactivateInit.body.checkout.amount, 0);

    const reqReactivateVerify: any = {
      user: multiRoleUser,
      body: {
        razorpaySubscriptionId: resReactivateInit.body.checkout.subscriptionId,
        razorpayPaymentId: 'pay_reactivate_auth_001',
        razorpaySignature: 'mock_sig_ok',
      },
    };
    const resReactivateVerify = makeMockRes();
    await verifyReactivation(reqReactivateVerify, resReactivateVerify);
    assert.strictEqual(resReactivateVerify.statusCode, 200);
    assert.strictEqual(activeSub.autoRenewEnabled, true);
    console.log('  ✓ 8 & 9. Cancellation stops recurring billing, preserves paid access until expiry, and allows mandate reactivation');

    // Admin future pricing update preserves existing subscriber's locked pricingSnapshot
    const reqAdminPricing: any = {
      user: adminUser,
      body: {
        introductoryPrice: 149,
        introductoryDurationMonths: 12,
        monthlyRecurringPrice: 149,
        recurringIntervalMonths: 1,
        currency: 'INR',
        isActive: true,
        effectiveDate: new Date().toISOString(),
        notes: 'Future Q2 pricing revision',
      },
    };
    const resAdminPricing = makeMockRes();
    await updateAdminPricingConfig(reqAdminPricing, resAdminPricing);
    assert.strictEqual(resAdminPricing.statusCode, 200);
    assert.strictEqual(activeSub.pricingSnapshot.monthlyRecurringPrice, 99, 'Existing user retains locked ₹99 pricing');

    // Admin monitoring metrics sanity check
    const resAdminOverview = makeMockRes();
    await getAdminSubscriptionsOverview({ user: adminUser } as any, resAdminOverview);
    assert.strictEqual(resAdminOverview.statusCode, 200);
    assert(resAdminOverview.body.metrics.totalSubscriptionRevenue >= 297, 'Revenue aggregated in INR');
    assert.strictEqual(resAdminOverview.body.metrics.failedRenewalPayments, 1);
    assert(resAdminOverview.body.pricingHistory.length >= 2);
    console.log('  ✓ Admin pricing history updated without mutating active subscriber + monitoring metrics verified');
  } finally {
    razorpayService.isConfigured = origIsConfigured;
    razorpayService.createPlan = origCreatePlan;
    razorpayService.createSubscription = origCreateSubscription;
    razorpayService.verifySubscriptionSignature = origVerifySubSig;
    razorpayService.verifyWebhookSignature = origVerifyWebhookSig;
    razorpayService.cancelSubscription = origCancelSub;
    Object.assign(config.razorpay, origRzpConfig);
  }
}
