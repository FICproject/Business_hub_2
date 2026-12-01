import { v4 as uuidv4 } from 'uuid';
import { dbStore } from '../../services/storage';
import { razorpayService } from '../../services/razorpay.service';
import { logAudit } from '../../middleware/audit.middleware';

export const SUBSCRIPTION_STATUSES = {
  PENDING: 'Pending',
  ACTIVE: 'Active',
  EXPIRING_SOON: 'Expiring Soon',
  RENEWAL_PENDING: 'Renewal Pending',
  PAYMENT_FAILED: 'Payment Failed',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

const DEFAULT_PRICING_CONFIG = {
  _id: 'sub_cfg_default',
  introductoryPrice: 99,
  introductoryDurationMonths: 12,
  monthlyRecurringPrice: 99,
  recurringIntervalMonths: 1,
  currency: 'INR',
  isActive: true,
  gracePeriodDays: 7,
  retryAttempts: 3,
  expiringSoonDays: 15,
  razorpayPlanId: null,
  version: 1,
};

/**
 * Add exact calendar months to a Date without mutating input.
 */
export function addMonths(dateInput, months) {
  const base = new Date(dateInput);
  const target = new Date(base.getTime());
  const expectedMonth = (target.getUTCMonth() + Number(months)) % 12;
  target.setUTCMonth(target.getUTCMonth() + Number(months));
  if (target.getUTCMonth() !== ((expectedMonth + 12) % 12)) {
    target.setUTCDate(0);
  }
  return target;
}

/**
 * Add days to a Date without mutating input.
 */
export function addDays(dateInput, days) {
  const base = new Date(dateInput);
  return new Date(base.getTime() + Number(days) * 24 * 60 * 60 * 1000);
}

/**
 * Ensure required collections exist on dbStore.
 */
function ensureCollections() {
  if (!dbStore.collection.subscriptionConfigs) dbStore.collection.subscriptionConfigs = [];
  if (!dbStore.collection.subscriptionPricingHistory) dbStore.collection.subscriptionPricingHistory = [];
  if (!dbStore.collection.subscriptions) dbStore.collection.subscriptions = [];
  if (!dbStore.collection.subscriptionTransactions) dbStore.collection.subscriptionTransactions = [];
  if (!dbStore.collection.processedWebhookEvents) dbStore.collection.processedWebhookEvents = [];
  if (!dbStore.collection.notifications) dbStore.collection.notifications = [];
}

/**
 * Get the currently effective pricing config (or seed the default INR 99 config).
 * Note: Scheduled future pricing (effectiveDate > now) is returned separately as upcomingPricing
 * so existing/current signups follow the effective date strictly.
 */
export function getEffectivePricingConfig(now = new Date()) {
  ensureCollections();
  const configs = dbStore.collection.subscriptionConfigs;

  if (configs.length === 0) {
    const initial = {
      ...DEFAULT_PRICING_CONFIG,
      effectiveDate: new Date('2026-01-01T00:00:00.000Z').toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    configs.push(initial);
    dbStore.collection.subscriptionPricingHistory.push({
      _id: `PRH-${uuidv4().slice(0, 8).toUpperCase()}`,
      configId: initial._id,
      version: initial.version,
      introductoryPrice: initial.introductoryPrice,
      introductoryDurationMonths: initial.introductoryDurationMonths,
      monthlyRecurringPrice: initial.monthlyRecurringPrice,
      recurringIntervalMonths: initial.recurringIntervalMonths,
      currency: initial.currency,
      isActive: initial.isActive,
      effectiveDate: initial.effectiveDate,
      changedBy: 'system',
      changedByName: 'System Default',
      changedAt: initial.createdAt,
      notes: 'Initialized Business Hub INR 99 Introductory (12m) + INR 99/month pricing.',
    });
    dbStore.save();
  }

  const nowMs = now.getTime();
  const sorted = [...configs].sort(
    (a, b) => new Date(b.effectiveDate || b.createdAt).getTime() - new Date(a.effectiveDate || a.createdAt).getTime()
  );
  const currentConfig =
    sorted.find((c) => new Date(c.effectiveDate || 0).getTime() <= nowMs) || sorted[sorted.length - 1];
  const scheduledConfig =
    sorted.find((c) => new Date(c.effectiveDate || 0).getTime() > nowMs) || null;

  return { currentConfig, scheduledConfig, allConfigs: sorted };
}

/**
 * Push a notification for a user without throwing on failure.
 */
function notifyUser(userId, title, message, type = 'info') {
  if (!userId) return;
  ensureCollections();
  dbStore.collection.notifications.unshift({
    _id: uuidv4(),
    userId,
    title,
    message,
    type,
    link: '/dashboard/subscription',
    isRead: false,
    createdAt: new Date().toISOString(),
  });
}

/**
 * Record a sanitized subscription billing transaction (never card numbers or CVV).
 */
function recordSubscriptionTransaction({
  subscriptionId,
  userId,
  razorpayPaymentId = null,
  razorpayInvoiceId = null,
  razorpaySubscriptionId = null,
  razorpayOrderId = null,
  billingStage,
  amount,
  currency = 'INR',
  status,
  paymentMethod = null,
  mandateReference = null,
  failureReason = null,
  billingCycleNumber = 1,
  periodStart = null,
  periodEnd = null,
  webhookEventId = null,
  isMock = false,
}) {
  ensureCollections();
  if (razorpayPaymentId && status === 'paid') {
    const duplicate = dbStore.collection.subscriptionTransactions.find(
      (t) => t.razorpayPaymentId === razorpayPaymentId && t.status === 'paid'
    );
    if (duplicate) {
      return { transaction: duplicate, isDuplicate: true };
    }
  }

  const tx = {
    _id: `SUBTX-${uuidv4().slice(0, 8).toUpperCase()}`,
    subscriptionId,
    userId,
    razorpayPaymentId,
    razorpayInvoiceId,
    razorpaySubscriptionId,
    razorpayOrderId,
    billingStage,
    amount: Number(amount),
    currency: currency.toUpperCase(),
    status,
    paymentMethod,
    mandateReference,
    failureReason,
    billingCycleNumber,
    periodStart,
    periodEnd,
    webhookEventId,
    isMock: Boolean(isMock),
    createdAt: new Date().toISOString(),
  };

  dbStore.collection.subscriptionTransactions.unshift(tx);
  return { transaction: tx, isDuplicate: false };
}

/**
 * Evaluate a user's subscription lifecycle and access entitlements cleanly.
 * - Multi-role users share ONE subscription keyed by userId.
 * - Admin access ALWAYS remains unrestricted.
 * - Cancelled users retain access until currentPeriodEnd.
 * - Failed/Pending renewals retain access only during gracePeriodEndsAt, then restrict access.
 */
export function evaluateSubscriptionLifecycle(sub, now = new Date(), { cfg = null, mutate = false } = {}) {
  if (!sub) {
    return {
      hasAccess: false,
      status: 'None',
      accessRestricted: false,
      reason: 'no_subscription',
    };
  }

  const configUsed = cfg || getEffectivePricingConfig(now).currentConfig;
  const expiringSoonDays = Number(configUsed?.expiringSoonDays ?? 15);
  const gracePeriodDays = Number(configUsed?.gracePeriodDays ?? 7);
  const nowMs = now.getTime();
  const periodEndMs = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : 0;
  const introEndMs = sub.introductoryEndAt ? new Date(sub.introductoryEndAt).getTime() : periodEndMs;
  const graceEndMs = sub.gracePeriodEndsAt ? new Date(sub.gracePeriodEndsAt).getTime() : 0;

  let nextStatus = sub.status;
  let nextPhase = sub.billingPhase || (nowMs < introEndMs ? 'introductory' : 'recurring');
  let hasAccess = false;
  let dirty = false;

  if (sub.status === SUBSCRIPTION_STATUSES.PENDING) {
    hasAccess = false;
  } else if (sub.status === SUBSCRIPTION_STATUSES.CANCELLED) {
    if (periodEndMs && nowMs < periodEndMs) {
      hasAccess = true;
    } else {
      hasAccess = false;
      nextStatus = SUBSCRIPTION_STATUSES.EXPIRED;
    }
  } else if (
    sub.status === SUBSCRIPTION_STATUSES.PAYMENT_FAILED ||
    sub.status === SUBSCRIPTION_STATUSES.RENEWAL_PENDING
  ) {
    if (graceEndMs && nowMs < graceEndMs) {
      hasAccess = true;
    } else if (periodEndMs && nowMs < periodEndMs) {
      hasAccess = true;
    } else {
      hasAccess = false;
      nextStatus = SUBSCRIPTION_STATUSES.EXPIRED;
    }
  } else if (sub.status === SUBSCRIPTION_STATUSES.ACTIVE || sub.status === SUBSCRIPTION_STATUSES.EXPIRING_SOON) {
    if (periodEndMs && nowMs >= periodEndMs) {
      // Paid period has elapsed without confirmed renewal webhook yet
      if (sub.autoRenewEnabled) {
        nextStatus = SUBSCRIPTION_STATUSES.RENEWAL_PENDING;
        const computedGrace = addDays(new Date(periodEndMs), gracePeriodDays);
        if (nowMs < computedGrace.getTime()) {
          hasAccess = true;
          if (mutate && !sub.gracePeriodEndsAt) {
            sub.gracePeriodEndsAt = computedGrace.toISOString();
            dirty = true;
          }
        } else {
          hasAccess = false;
          nextStatus = SUBSCRIPTION_STATUSES.EXPIRED;
        }
      } else {
        hasAccess = false;
        nextStatus = SUBSCRIPTION_STATUSES.EXPIRED;
      }
    } else {
      hasAccess = true;
      const msRemaining = periodEndMs - nowMs;
      const expiringWindowMs = expiringSoonDays * 24 * 60 * 60 * 1000;
      if (periodEndMs && msRemaining <= expiringWindowMs && msRemaining > 0) {
        nextStatus = SUBSCRIPTION_STATUSES.EXPIRING_SOON;
        if (mutate && sub.lastNotificationSentType !== 'UPCOMING_RENEWAL') {
          sub.lastNotificationSentType = 'UPCOMING_RENEWAL';
          const recurringAmt = sub.pricingSnapshot?.monthlyRecurringPrice ?? 99;
          notifyUser(
            sub.userId,
            'Upcoming Subscription Renewal Reminder',
            sub.autoRenewEnabled
              ? `Your Business Hub membership renews automatically for ₹${recurringAmt}/month on ${new Date(sub.nextBillingDate || sub.currentPeriodEnd).toLocaleDateString()}.`
              : `Your Business Hub membership expires on ${new Date(sub.currentPeriodEnd).toLocaleDateString()}. Enable auto-renewal to avoid interruption.`,
            'info'
          );
          dirty = true;
        }
      } else {
        nextStatus = SUBSCRIPTION_STATUSES.ACTIVE;
      }
    }
  } else if (sub.status === SUBSCRIPTION_STATUSES.EXPIRED) {
    hasAccess = false;
  }

  if (mutate) {
    if (sub.status !== nextStatus) {
      sub.status = nextStatus;
      sub.updatedAt = now.toISOString();
      dirty = true;
    }
    if (sub.billingPhase !== nextPhase) {
      sub.billingPhase = nextPhase;
      dirty = true;
    }
  }

  return {
    hasAccess,
    status: nextStatus,
    billingPhase: nextPhase,
    accessRestricted: !hasAccess && nextStatus === SUBSCRIPTION_STATUSES.EXPIRED,
    inGracePeriod:
      hasAccess &&
      [SUBSCRIPTION_STATUSES.PAYMENT_FAILED, SUBSCRIPTION_STATUSES.RENEWAL_PENDING].includes(nextStatus),
    dirty,
  };
}

/**
 * Evaluate overall access for a user across all roles.
 * Admin accounts always remain unrestricted.
 */
export function evaluateUserSubscriptionAccess(user, now = new Date()) {
  if (!user) {
    return { hasAccess: false, isAdminUnrestricted: false, status: 'None', subscription: null };
  }
  if (Array.isArray(user.roles) && user.roles.includes('admin')) {
    return {
      hasAccess: true,
      isAdminUnrestricted: true,
      status: 'Admin Unrestricted',
      rolesCovered: user.roles,
      subscription: null,
    };
  }

  ensureCollections();
  // One unified subscription per userId across all roles
  const userSubs = dbStore.collection.subscriptions
    .filter((s) => s.userId === user._id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const sub = userSubs[0] || null;
  if (!sub) {
    return {
      hasAccess: false,
      isAdminUnrestricted: false,
      status: 'None',
      rolesCovered: user.roles || [],
      subscription: null,
    };
  }

  const evalResult = evaluateSubscriptionLifecycle(sub, now, { mutate: true });
  if (evalResult.dirty) {
    dbStore.save();
  }

  return {
    ...evalResult,
    isAdminUnrestricted: false,
    rolesCovered: user.roles || [],
    subscription: sub,
  };
}

/**
 * Run lifecycle evaluation across all subscriptions (scheduled + admin-triggerable).
 */
export function runSubscriptionLifecycleSweep(now = new Date()) {
  ensureCollections();
  const { currentConfig } = getEffectivePricingConfig(now);
  let transitioned = 0;

  for (const sub of dbStore.collection.subscriptions) {
    const result = evaluateSubscriptionLifecycle(sub, now, { cfg: currentConfig, mutate: true });
    if (result.dirty) {
      transitioned += 1;
    }
  }

  if (transitioned > 0) {
    dbStore.save();
  }
  return { checked: dbStore.collection.subscriptions.length, transitioned };
}

/**
 * Helper to ensure a Razorpay recurring plan exists for a pricing config.
 */
async function ensureRazorpayPlanForConfig(cfg) {
  if (cfg.razorpayPlanId && !String(cfg.razorpayPlanId).startsWith('plan_mock_') && razorpayService.isConfigured()) {
    return cfg.razorpayPlanId;
  }
  if (cfg.razorpayPlanId && !razorpayService.isConfigured()) {
    return cfg.razorpayPlanId;
  }

  const plan = await razorpayService.createPlan({
    name: `Business Hub Membership (₹${cfg.monthlyRecurringPrice}/${cfg.recurringIntervalMonths}m)`,
    amount: cfg.monthlyRecurringPrice,
    currency: cfg.currency || 'INR',
    interval: cfg.recurringIntervalMonths || 1,
    period: 'monthly',
    description: `Introductory ₹${cfg.introductoryPrice} for ${cfg.introductoryDurationMonths} months, then ₹${cfg.monthlyRecurringPrice} every ${cfg.recurringIntervalMonths} month(s).`,
  });

  cfg.razorpayPlanId = plan.id;
  cfg.updatedAt = new Date().toISOString();
  dbStore.save();
  return plan.id;
}

/* ============================================================================
 * 1. GET ACTIVE PRICING & BILLING TERMS (Public / Authenticated)
 * ============================================================================ */
export const getSubscriptionPricing = async (req, res) => {
  try {
    const now = new Date();
    const { currentConfig, scheduledConfig } = getEffectivePricingConfig(now);
    const introEnd = addMonths(now, currentConfig.introductoryDurationMonths);

    return res.json({
      success: true,
      pricing: {
        introductoryPrice: currentConfig.introductoryPrice,
        introductoryDurationMonths: currentConfig.introductoryDurationMonths,
        monthlyRecurringPrice: currentConfig.monthlyRecurringPrice,
        recurringIntervalMonths: currentConfig.recurringIntervalMonths,
        currency: currentConfig.currency || 'INR',
        isActive: currentConfig.isActive,
        effectiveDate: currentConfig.effectiveDate,
        gracePeriodDays: currentConfig.gracePeriodDays,
        retryAttempts: currentConfig.retryAttempts,
        version: currentConfig.version,
      },
      previewDates: {
        introductoryStartAt: now.toISOString(),
        introductoryEndAt: introEnd.toISOString(),
        firstRecurringBillingDate: introEnd.toISOString(),
      },
      upcomingPricing: scheduledConfig
        ? {
            introductoryPrice: scheduledConfig.introductoryPrice,
            introductoryDurationMonths: scheduledConfig.introductoryDurationMonths,
            monthlyRecurringPrice: scheduledConfig.monthlyRecurringPrice,
            recurringIntervalMonths: scheduledConfig.recurringIntervalMonths,
            effectiveDate: scheduledConfig.effectiveDate,
            isActive: scheduledConfig.isActive,
          }
        : null,
      billingTerms: {
        summary: `Pay ₹${currentConfig.introductoryPrice} today for full access across all your Business Hub roles for ${currentConfig.introductoryDurationMonths} months. Starting ${introEnd.toLocaleDateString('en-IN')}, your authorized mandate will automatically charge ₹${currentConfig.monthlyRecurringPrice} every ${currentConfig.recurringIntervalMonths} month.`,
        cancellationPolicy:
          'You may cancel automatic renewal anytime from your Subscription & Billing dashboard. Your paid access remains active until the end of your current paid period with zero future charges.',
        multiRolePolicy:
          'Users with multiple roles (Student, Teacher, Business, General User) share one unified membership subscription.',
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/* ============================================================================
 * 2. GET CURRENT USER'S UNIFIED SUBSCRIPTION
 * ============================================================================ */
export const getMySubscription = async (req, res) => {
  try {
    ensureCollections();
    const now = new Date();
    const accessInfo = evaluateUserSubscriptionAccess(req.user, now);
    const { currentConfig } = getEffectivePricingConfig(now);

    const transactions = dbStore.collection.subscriptionTransactions
      .filter((t) => t.userId === req.user._id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return res.json({
      success: true,
      isAdminUnrestricted: accessInfo.isAdminUnrestricted,
      hasActiveAccess: accessInfo.hasAccess,
      accessRestricted: Boolean(accessInfo.accessRestricted),
      inGracePeriod: Boolean(accessInfo.inGracePeriod),
      rolesCovered: req.user.roles || [],
      subscription: accessInfo.subscription,
      transactions,
      currentPricing: currentConfig,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/* ============================================================================
 * 3. INITIATE INTRODUCTORY SUBSCRIPTION + MANDATE CHECKOUT
 * ============================================================================ */
export const initiateSubscription = async (req, res) => {
  try {
    ensureCollections();
    const { pricingAccepted, billingTermsAccepted, mandateAuthorized } = req.body || {};

    if (req.user.roles?.includes('admin')) {
      return res.status(400).json({
        success: false,
        message: 'Administrator accounts already have unrestricted platform access without a subscription.',
      });
    }

    if (pricingAccepted !== true || billingTermsAccepted !== true || mandateAuthorized !== true) {
      return res.status(400).json({
        success: false,
        message:
          'Explicit authorization required: Please accept the pricing schedule, billing terms, and recurring payment mandate before proceeding.',
      });
    }

    const now = new Date();
    const { currentConfig } = getEffectivePricingConfig(now);
    if (!currentConfig.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Subscriptions are currently paused by the platform administrator.',
      });
    }

    // Check if user already has an active / valid subscription (shared across all roles)
    const existingAccess = evaluateUserSubscriptionAccess(req.user, now);
    if (existingAccess.subscription && existingAccess.hasAccess) {
      return res.status(400).json({
        success: false,
        message:
          existingAccess.subscription.status === SUBSCRIPTION_STATUSES.CANCELLED
            ? 'Your current paid period is still active. Use "Reactivate Auto-Renewal" to resume recurring billing.'
            : 'You already have an active Business Hub subscription covering all your account roles.',
        subscription: existingAccess.subscription,
      });
    }

    const planId = await ensureRazorpayPlanForConfig(currentConfig);
    const introEnd = addMonths(now, currentConfig.introductoryDurationMonths);
    const startAtUnix = Math.floor(introEnd.getTime() / 1000);
    // Allow checkout window up to 48 hours to complete initial auth before expiring
    const expireByUnix = Math.floor(addDays(now, 2).getTime() / 1000);

    const rzpSub = await razorpayService.createSubscription({
      planId,
      totalCount: 120,
      startAtUnix,
      expireByUnix,
      introAmount: currentConfig.introductoryPrice,
      introLabel: `Business Hub Introductory Membership (${currentConfig.introductoryDurationMonths} Months)`,
      customerNotify: 1,
      notes: {
        userId: req.user._id,
        userEmail: req.user.email,
        introductoryMonths: currentConfig.introductoryDurationMonths,
        recurringMonthlyInr: currentConfig.monthlyRecurringPrice,
      },
    });

    const subId = `SUB-${uuidv4().slice(0, 8).toUpperCase()}`;
    const newSub = {
      _id: subId,
      userId: req.user._id,
      userName: req.user.fullName,
      userEmail: req.user.email,
      userMobile: req.user.mobile || '',
      rolesSnapshot: [...(req.user.roles || [])],
      status: SUBSCRIPTION_STATUSES.PENDING,
      billingPhase: 'introductory',
      autoRenewEnabled: false,
      pricingSnapshot: {
        introductoryPrice: currentConfig.introductoryPrice,
        introductoryDurationMonths: currentConfig.introductoryDurationMonths,
        monthlyRecurringPrice: currentConfig.monthlyRecurringPrice,
        recurringIntervalMonths: currentConfig.recurringIntervalMonths,
        currency: currentConfig.currency || 'INR',
        configVersion: currentConfig.version,
        pricingEffectiveDate: currentConfig.effectiveDate,
      },
      razorpay: {
        planId,
        subscriptionId: rzpSub.id,
        razorpayStatus: rzpSub.status || 'created',
        customerId: rzpSub.customer_id || null,
        mandateId: null,
        paymentMethod: null,
        initialPaymentId: null,
        lastPaymentId: null,
        shortUrl: rzpSub.short_url || null,
        isMock: Boolean(rzpSub.isMock),
      },
      consent: {
        mandateAuthorized: true,
        consentStatus: 'pending_verification',
        consentTimestamp: now.toISOString(),
        pricingAccepted: {
          introductoryPrice: currentConfig.introductoryPrice,
          introductoryDurationMonths: currentConfig.introductoryDurationMonths,
          monthlyRecurringPrice: currentConfig.monthlyRecurringPrice,
          recurringIntervalMonths: currentConfig.recurringIntervalMonths,
          currency: 'INR',
        },
        billingTermsAccepted: true,
        billingTermsVersion: 'v1.0-2026',
        ipAddress: req.ip || req.headers['x-forwarded-for'] || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      },
      subscribedAt: null,
      introductoryStartAt: now.toISOString(),
      introductoryEndAt: introEnd.toISOString(),
      currentPeriodStart: null,
      currentPeriodEnd: null,
      nextBillingDate: introEnd.toISOString(),
      gracePeriodEndsAt: null,
      cancelledAt: null,
      cancellationEffectiveDate: null,
      cancellationReason: null,
      failedAttemptsCount: 0,
      lastFailureReason: null,
      lastNotificationSentType: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    // Remove older Pending (unpaid) attempts for same user to keep store tidy
    dbStore.collection.subscriptions = dbStore.collection.subscriptions.filter(
      (s) => !(s.userId === req.user._id && s.status === SUBSCRIPTION_STATUSES.PENDING)
    );
    dbStore.collection.subscriptions.unshift(newSub);
    dbStore.save();

    logAudit(
      req.user._id,
      req.user.fullName,
      req.user.roles?.[0] || 'user',
      'SUBSCRIPTION_INITIATED',
      'Subscription',
      subId,
      `Initiated ₹${currentConfig.introductoryPrice} (${currentConfig.introductoryDurationMonths}m intro) + ₹${currentConfig.monthlyRecurringPrice}/month subscription with explicit user mandate consent.`
    );

    return res.status(201).json({
      success: true,
      message: 'Subscription checkout initialized. Complete ₹99 payment & mandate authorization.',
      subscription: newSub,
      checkout: {
        keyId: rzpSub.keyId || razorpayService.getKeyId(),
        subscriptionId: rzpSub.id,
        planId,
        amount: Math.round(currentConfig.introductoryPrice * 100),
        currency: 'INR',
        shortUrl: rzpSub.short_url,
        isMock: Boolean(rzpSub.isMock),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/* ============================================================================
 * 4. VERIFY INITIAL ₹99 PAYMENT & MANDATE AUTHORIZATION
 * ============================================================================ */
export const verifySubscriptionPayment = async (req, res) => {
  try {
    ensureCollections();
    const {
      subscriptionId,
      razorpaySubscriptionId,
      razorpayPaymentId,
      razorpaySignature,
      paymentMethod,
      mandateReference,
    } = req.body || {};

    const sub = dbStore.collection.subscriptions.find(
      (s) =>
        s.userId === req.user._id &&
        ((subscriptionId && s._id === subscriptionId) ||
          (razorpaySubscriptionId && s.razorpay?.subscriptionId === razorpaySubscriptionId))
    );

    if (!sub) {
      return res.status(404).json({ success: false, message: 'Pending subscription record not found.' });
    }

    if (!sub.consent?.mandateAuthorized || !sub.consent?.billingTermsAccepted) {
      return res.status(400).json({
        success: false,
        message: 'Automatic recurring billing cannot be enabled without valid user mandate authorization.',
      });
    }

    // Prevent duplicate verification of the same payment
    if (sub.razorpay?.initialPaymentId === razorpayPaymentId && sub.status === SUBSCRIPTION_STATUSES.ACTIVE) {
      return res.json({
        success: true,
        message: 'Subscription is already verified and active.',
        subscription: sub,
      });
    }

    const rzpSubId = razorpaySubscriptionId || sub.razorpay?.subscriptionId;
    const verification = razorpayService.verifySubscriptionSignature({
      razorpaySubscriptionId: rzpSubId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!verification.isVerified) {
      return res.status(400).json({
        success: false,
        message: verification.message || 'Razorpay subscription signature verification failed.',
      });
    }

    // When configured with live/test Razorpay credentials, cross-check payment & subscription status directly
    let verifiedMethod = paymentMethod || 'upi_or_card_mandate';
    let verifiedMandateRef = mandateReference || rzpSubId;
    if (razorpayService.isConfigured() && !sub.razorpay?.isMock && !verification.isMock) {
      const [rzpSubRemote, rzpPayRemote] = await Promise.all([
        razorpayService.fetchSubscription(rzpSubId),
        razorpayService.fetchPayment(razorpayPaymentId),
      ]);

      if (!['captured', 'authorized'].includes(rzpPayRemote?.status)) {
        return res.status(400).json({
          success: false,
          message: `Payment ${razorpayPaymentId} has not been captured (status: ${rzpPayRemote?.status}).`,
        });
      }
      const expectedPaise = Math.round(sub.pricingSnapshot.introductoryPrice * 100);
      if (Number(rzpPayRemote.amount) < expectedPaise) {
        return res.status(400).json({
          success: false,
          message: 'Paid amount is less than the required introductory price.',
        });
      }
      if (!['authenticated', 'active'].includes(rzpSubRemote?.status)) {
        return res.status(400).json({
          success: false,
          message: `Razorpay subscription mandate is not authenticated (status: ${rzpSubRemote?.status}).`,
        });
      }

      verifiedMethod = rzpPayRemote.method || rzpSubRemote.payment_method || verifiedMethod;
      // Store ONLY token/mandate reference — NEVER card numbers or CVV
      verifiedMandateRef = rzpPayRemote.token_id || rzpSubRemote.id;
      sub.razorpay.customerId = rzpSubRemote.customer_id || rzpPayRemote.customer_id || sub.razorpay.customerId;
      sub.razorpay.razorpayStatus = rzpSubRemote.status;
    } else {
      sub.razorpay.razorpayStatus = 'authenticated';
    }

    const now = new Date();
    const introEnd = addMonths(now, sub.pricingSnapshot.introductoryDurationMonths || 12);

    sub.status = SUBSCRIPTION_STATUSES.ACTIVE;
    sub.billingPhase = 'introductory';
    sub.autoRenewEnabled = true;
    sub.subscribedAt = now.toISOString();
    sub.introductoryStartAt = now.toISOString();
    sub.introductoryEndAt = introEnd.toISOString();
    sub.currentPeriodStart = now.toISOString();
    sub.currentPeriodEnd = introEnd.toISOString();
    sub.nextBillingDate = introEnd.toISOString();
    sub.gracePeriodEndsAt = null;
    sub.failedAttemptsCount = 0;
    sub.lastFailureReason = null;

    sub.razorpay.initialPaymentId = razorpayPaymentId;
    sub.razorpay.lastPaymentId = razorpayPaymentId;
    sub.razorpay.paymentMethod = verifiedMethod;
    sub.razorpay.mandateId = verifiedMandateRef;

    sub.consent.consentStatus = 'authorized';
    sub.consent.authorizedAt = now.toISOString();
    sub.updatedAt = now.toISOString();

    const { transaction } = recordSubscriptionTransaction({
      subscriptionId: sub._id,
      userId: sub.userId,
      razorpayPaymentId,
      razorpaySubscriptionId: rzpSubId,
      billingStage: 'introductory',
      amount: sub.pricingSnapshot.introductoryPrice,
      currency: sub.pricingSnapshot.currency || 'INR',
      status: 'paid',
      paymentMethod: verifiedMethod,
      mandateReference: verifiedMandateRef,
      billingCycleNumber: 0,
      periodStart: sub.currentPeriodStart,
      periodEnd: sub.currentPeriodEnd,
      isMock: Boolean(verification.isMock || sub.razorpay.isMock),
    });

    notifyUser(
      sub.userId,
      'Business Hub Membership Active (12 Months)',
      `Thank you! Your ₹${sub.pricingSnapshot.introductoryPrice} introductory payment and automatic renewal mandate are verified. Your membership is active until ${introEnd.toLocaleDateString('en-IN')}. Monthly auto-billing of ₹${sub.pricingSnapshot.monthlyRecurringPrice}/month begins after 12 months.`,
      'success'
    );

    dbStore.save();

    logAudit(
      req.user._id,
      req.user.fullName,
      req.user.roles?.[0] || 'user',
      'SUBSCRIPTION_ACTIVATED',
      'Subscription',
      sub._id,
      `Verified ₹${sub.pricingSnapshot.introductoryPrice} intro payment (${razorpayPaymentId}) and recurring mandate (${verifiedMandateRef}). Next billing date: ${sub.nextBillingDate}.`
    );

    return res.json({
      success: true,
      message: 'Subscription payment and recurring mandate verified successfully!',
      subscription: sub,
      transaction,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/* ============================================================================
 * 5. RAZORPAY WEBHOOK PROCESSOR (IDEMPOTENT + SIGNATURE VERIFIED)
 * ============================================================================ */
export const handleRazorpayWebhook = async (req, res) => {
  try {
    ensureCollections();
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const sigCheck = razorpayService.verifyWebhookSignature({
      rawBody,
      signature,
    });

    if (!sigCheck.isVerified) {
      return res.status(401).json({ success: false, message: sigCheck.message });
    }

    const payload = req.body || {};
    const event = payload.event;
    const subEntity = payload.payload?.subscription?.entity || null;
    const payEntity = payload.payload?.payment?.entity || null;
    const invEntity = payload.payload?.invoice?.entity || null;

    const rzpSubId = subEntity?.id || invEntity?.subscription_id || payEntity?.subscription_id || null;
    const rzpPayId = payEntity?.id || invEntity?.payment_id || null;
    const eventHeaderId = req.headers['x-razorpay-event-id'];
    const dedupKey = eventHeaderId
      ? String(eventHeaderId)
      : `${event || 'unknown'}:${rzpSubId || 'nosub'}:${rzpPayId || payload.created_at || 'notx'}`;

    // 1. Prevent duplicate webhook processing
    const alreadyProcessed = dbStore.collection.processedWebhookEvents.find((e) => e.eventKey === dedupKey);
    if (alreadyProcessed) {
      return res.json({
        success: true,
        duplicate: true,
        message: 'Webhook event already processed (idempotent skip).',
      });
    }

    const sub = rzpSubId
      ? dbStore.collection.subscriptions.find((s) => s.razorpay?.subscriptionId === rzpSubId)
      : null;

    if (!sub) {
      // Record event key cleanly and return 200 so Razorpay does not retry unrelated test webhooks
      dbStore.collection.processedWebhookEvents.unshift({
        _id: uuidv4(),
        eventKey: dedupKey,
        event,
        subscriptionId: rzpSubId,
        paymentId: rzpPayId,
        processedAt: new Date().toISOString(),
        payloadSummary: 'No matching Business Hub subscription found',
      });
      dbStore.save();
      return res.json({ success: true, ignored: true, message: 'No matching subscription.' });
    }

    const eventTimestamp = payload.created_at ? new Date(payload.created_at * 1000) : new Date();
    const { currentConfig } = getEffectivePricingConfig(eventTimestamp);

    // Handle event types
    if (event === 'subscription.authenticated') {
      sub.razorpay.razorpayStatus = 'authenticated';
      if (subEntity?.payment_method) sub.razorpay.paymentMethod = subEntity.payment_method;

      // Activate only if payment is verified in payload and subscription was still Pending
      if (sub.status === SUBSCRIPTION_STATUSES.PENDING && payEntity && payEntity.status === 'captured') {
        const introEnd = addMonths(eventTimestamp, sub.pricingSnapshot.introductoryDurationMonths || 12);
        sub.status = SUBSCRIPTION_STATUSES.ACTIVE;
        sub.billingPhase = 'introductory';
        sub.autoRenewEnabled = true;
        sub.subscribedAt = eventTimestamp.toISOString();
        sub.introductoryStartAt = eventTimestamp.toISOString();
        sub.introductoryEndAt = introEnd.toISOString();
        sub.currentPeriodStart = eventTimestamp.toISOString();
        sub.currentPeriodEnd = introEnd.toISOString();
        sub.nextBillingDate = introEnd.toISOString();
        sub.razorpay.initialPaymentId = payEntity.id;
        sub.razorpay.lastPaymentId = payEntity.id;
        sub.razorpay.mandateId = payEntity.token_id || sub.razorpay.mandateId || rzpSubId;
        sub.consent.consentStatus = 'authorized';

        recordSubscriptionTransaction({
          subscriptionId: sub._id,
          userId: sub.userId,
          razorpayPaymentId: payEntity.id,
          razorpaySubscriptionId: rzpSubId,
          billingStage: 'introductory',
          amount: Math.round((payEntity.amount || 9900) / 100),
          currency: payEntity.currency || 'INR',
          status: 'paid',
          paymentMethod: payEntity.method || sub.razorpay.paymentMethod,
          mandateReference: payEntity.token_id || rzpSubId,
          billingCycleNumber: 0,
          periodStart: sub.currentPeriodStart,
          periodEnd: sub.currentPeriodEnd,
          webhookEventId: dedupKey,
          isMock: Boolean(sigCheck.isMock),
        });
      }
    } else if (event === 'subscription.activated') {
      sub.razorpay.razorpayStatus = 'active';
      // Month-12 recurring cycle activated
      const introEndMs = sub.introductoryEndAt ? new Date(sub.introductoryEndAt).getTime() : 0;
      if (eventTimestamp.getTime() >= introEndMs) {
        sub.billingPhase = 'recurring';
      }
    } else if (event === 'subscription.charged') {
      sub.razorpay.razorpayStatus = 'active';
      const chargedAmountInr = payEntity?.amount
        ? Math.round(payEntity.amount / 100)
        : sub.pricingSnapshot.monthlyRecurringPrice;

      // Guard A: Never double-charge or double-extend for the initial introductory payment ID
      const isInitialPaymentReplay = rzpPayId && sub.razorpay?.initialPaymentId === rzpPayId;
      // Guard B: Never shorten or re-bill monthly during the first 12 months introductory coverage
      const introEndMs = sub.introductoryEndAt ? new Date(sub.introductoryEndAt).getTime() : 0;
      const isBeforeIntroEnds =
        sub.billingPhase === 'introductory' &&
        introEndMs > 0 &&
        eventTimestamp.getTime() < introEndMs - 24 * 60 * 60 * 1000;

      if (!isInitialPaymentReplay && !isBeforeIntroEnds) {
        const { isDuplicate } = recordSubscriptionTransaction({
          subscriptionId: sub._id,
          userId: sub.userId,
          razorpayPaymentId: rzpPayId || `pay_wh_${Date.now()}`,
          razorpayInvoiceId: invEntity?.id || null,
          razorpaySubscriptionId: rzpSubId,
          billingStage: 'recurring_renewal',
          amount: chargedAmountInr,
          currency: payEntity?.currency || 'INR',
          status: 'paid',
          paymentMethod: payEntity?.method || sub.razorpay.paymentMethod,
          mandateReference: payEntity?.token_id || sub.razorpay.mandateId || rzpSubId,
          billingCycleNumber:
            subEntity?.paid_count ||
            dbStore.collection.subscriptionTransactions.filter(
              (t) => t.subscriptionId === sub._id && t.billingStage === 'recurring_renewal' && t.status === 'paid'
            ).length + 1,
          periodStart: sub.currentPeriodEnd || eventTimestamp.toISOString(),
          periodEnd: addMonths(
            Math.max(
              eventTimestamp.getTime(),
              sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : 0
            ),
            sub.pricingSnapshot.recurringIntervalMonths || 1
          ).toISOString(),
          webhookEventId: dedupKey,
          isMock: Boolean(sigCheck.isMock),
        });

        if (!isDuplicate) {
          const anchorMs = Math.max(
            eventTimestamp.getTime(),
            sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : 0
          );
          const nextEnd = addMonths(anchorMs, sub.pricingSnapshot.recurringIntervalMonths || 1);

          sub.status = SUBSCRIPTION_STATUSES.ACTIVE;
          sub.billingPhase = 'recurring';
          sub.autoRenewEnabled = true;
          sub.currentPeriodStart = new Date(anchorMs).toISOString();
          sub.currentPeriodEnd = nextEnd.toISOString();
          sub.nextBillingDate = subEntity?.charge_at
            ? new Date(subEntity.charge_at * 1000).toISOString()
            : nextEnd.toISOString();
          sub.gracePeriodEndsAt = null;
          sub.failedAttemptsCount = 0;
          sub.lastFailureReason = null;
          sub.lastNotificationSentType = null;
          if (rzpPayId) sub.razorpay.lastPaymentId = rzpPayId;

          notifyUser(
            sub.userId,
            'Monthly Subscription Renewed',
            `Your automatic monthly renewal of ₹${chargedAmountInr} succeeded. Membership extended until ${nextEnd.toLocaleDateString('en-IN')}.`,
            'success'
          );

          logAudit(
            sub.userId,
            sub.userName,
            'subscriber',
            'SUBSCRIPTION_RENEWED',
            'Subscription',
            sub._id,
            `Automatic recurring charge of ₹${chargedAmountInr} confirmed via webhook (${rzpPayId || 'no-pay-id'}). Extended to ${sub.currentPeriodEnd}.`
          );
        }
      }
    } else if (
      event === 'subscription.pending' ||
      event === 'payment.failed' ||
      event === 'invoice.payment_failed'
    ) {
      const graceDays = Number(currentConfig.gracePeriodDays || 7);
      const failureReason =
        payEntity?.error_description ||
        payEntity?.error_reason ||
        'Automatic recurring payment failed. Razorpay will retry automatically.';

      sub.razorpay.razorpayStatus = 'pending';
      sub.status =
        event === 'subscription.pending' ? SUBSCRIPTION_STATUSES.RENEWAL_PENDING : SUBSCRIPTION_STATUSES.PAYMENT_FAILED;
      sub.failedAttemptsCount = (sub.failedAttemptsCount || 0) + 1;
      sub.lastFailureReason = failureReason;
      if (!sub.gracePeriodEndsAt) {
        const anchor = Math.max(
          eventTimestamp.getTime(),
          sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : 0
        );
        sub.gracePeriodEndsAt = addDays(new Date(anchor), graceDays).toISOString();
      }

      recordSubscriptionTransaction({
        subscriptionId: sub._id,
        userId: sub.userId,
        razorpayPaymentId: rzpPayId,
        razorpayInvoiceId: invEntity?.id || null,
        razorpaySubscriptionId: rzpSubId,
        billingStage: 'recurring_renewal',
        amount: sub.pricingSnapshot.monthlyRecurringPrice,
        currency: 'INR',
        status: 'failed',
        paymentMethod: payEntity?.method || sub.razorpay.paymentMethod,
        mandateReference: sub.razorpay.mandateId || rzpSubId,
        failureReason,
        webhookEventId: dedupKey,
        isMock: Boolean(sigCheck.isMock),
      });

      notifyUser(
        sub.userId,
        'Subscription Renewal Payment Failed — Action May Be Needed',
        `Your ₹${sub.pricingSnapshot.monthlyRecurringPrice} renewal charge failed (${failureReason}). We will retry automatically. Grace access runs until ${new Date(sub.gracePeriodEndsAt).toLocaleDateString('en-IN')}.`,
        'warning'
      );

      logAudit(
        sub.userId,
        sub.userName,
        'subscriber',
        'SUBSCRIPTION_PAYMENT_FAILED',
        'Subscription',
        sub._id,
        `Recurring charge failed (attempt #${sub.failedAttemptsCount}): ${failureReason}. Grace ends ${sub.gracePeriodEndsAt}.`
      );
    } else if (event === 'subscription.halted') {
      const graceDays = Number(currentConfig.gracePeriodDays || 7);
      sub.razorpay.razorpayStatus = 'halted';
      sub.status = SUBSCRIPTION_STATUSES.PAYMENT_FAILED;
      sub.lastFailureReason = 'All automatic payment retry attempts failed.';
      if (!sub.gracePeriodEndsAt) {
        sub.gracePeriodEndsAt = addDays(eventTimestamp, graceDays).toISOString();
      }

      notifyUser(
        sub.userId,
        'Subscription Halted After Retry Failures',
        `Automatic renewal attempts were unsuccessful. Please update or re-authorize your mandate before ${new Date(sub.gracePeriodEndsAt).toLocaleDateString('en-IN')} to avoid losing access.`,
        'warning'
      );
    } else if (event === 'subscription.cancelled') {
      sub.razorpay.razorpayStatus = 'cancelled';
      sub.autoRenewEnabled = false;
      if (sub.status !== SUBSCRIPTION_STATUSES.EXPIRED) {
        sub.status = SUBSCRIPTION_STATUSES.CANCELLED;
      }
      if (!sub.cancelledAt) sub.cancelledAt = eventTimestamp.toISOString();
      if (!sub.cancellationEffectiveDate) sub.cancellationEffectiveDate = sub.currentPeriodEnd;
    } else if (event === 'subscription.completed' || event === 'subscription.expired') {
      sub.razorpay.razorpayStatus = event.split('.')[1];
      sub.autoRenewEnabled = false;
      const periodEndMs = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : 0;
      if (!periodEndMs || eventTimestamp.getTime() >= periodEndMs) {
        sub.status = SUBSCRIPTION_STATUSES.EXPIRED;
      }
    }

    sub.updatedAt = new Date().toISOString();
    dbStore.collection.processedWebhookEvents.unshift({
      _id: uuidv4(),
      eventKey: dedupKey,
      event,
      subscriptionId: sub._id,
      paymentId: rzpPayId,
      processedAt: new Date().toISOString(),
      payloadSummary: `${event} handled cleanly`,
    });
    dbStore.save();

    return res.json({ success: true, event, subscriptionId: sub._id, status: sub.status });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/* ============================================================================
 * 6. CANCEL AUTOMATIC RENEWAL (PRESERVE ALREADY-PAID ACCESS)
 * ============================================================================ */
export const cancelAutoRenewal = async (req, res) => {
  try {
    ensureCollections();
    const { reason = 'User requested cancellation of automatic renewal.' } = req.body || {};
    const now = new Date();

    const sub = dbStore.collection.subscriptions
      .filter((s) => s.userId === req.user._id && s.status !== SUBSCRIPTION_STATUSES.PENDING)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

    if (!sub) {
      return res.status(404).json({ success: false, message: 'No active subscription found to cancel.' });
    }

    if (sub.status === SUBSCRIPTION_STATUSES.CANCELLED || !sub.autoRenewEnabled) {
      return res.status(400).json({
        success: false,
        message: 'Automatic renewal is already cancelled for your subscription.',
        subscription: sub,
      });
    }

    if (sub.status === SUBSCRIPTION_STATUSES.EXPIRED) {
      return res.status(400).json({
        success: false,
        message: 'Subscription has already expired.',
      });
    }

    // Cancel future recurring charges on Razorpay
    // Crucial: If subscription is still in 'authenticated'/'created' state (introductory period before month 12),
    // Razorpay requires cancel_at_cycle_end = false (which stops future cycle start; we preserve paid access in Business Hub).
    // If already in 'active' recurring cycle, pass cancel_at_cycle_end = true.
    const rzpSubId = sub.razorpay?.subscriptionId;
    if (rzpSubId) {
      const isAlreadyInActiveCycle = sub.razorpay?.razorpayStatus === 'active';
      await razorpayService.cancelSubscription(rzpSubId, isAlreadyInActiveCycle);
      sub.razorpay.razorpayStatus = 'cancelled';
    }

    sub.autoRenewEnabled = false;
    sub.status = SUBSCRIPTION_STATUSES.CANCELLED;
    sub.cancelledAt = now.toISOString();
    sub.cancellationEffectiveDate = sub.currentPeriodEnd;
    sub.cancellationReason = reason;
    sub.updatedAt = now.toISOString();

    notifyUser(
      sub.userId,
      'Automatic Renewal Cancelled',
      `Automatic renewal has been turned off. No future ₹${sub.pricingSnapshot.monthlyRecurringPrice}/month charges will occur. You retain full membership access until ${new Date(sub.currentPeriodEnd).toLocaleDateString('en-IN')}.`,
      'info'
    );

    dbStore.save();

    logAudit(
      req.user._id,
      req.user.fullName,
      req.user.roles?.[0] || 'user',
      'SUBSCRIPTION_AUTO_RENEW_CANCELLED',
      'Subscription',
      sub._id,
      `Cancelled auto-renewal via Razorpay. Access preserved until paid expiry: ${sub.cancellationEffectiveDate}. Reason: ${reason}`
    );

    return res.json({
      success: true,
      message: `Automatic renewal cancelled. Your paid access remains active until ${new Date(sub.currentPeriodEnd).toLocaleDateString('en-IN')}.`,
      subscription: sub,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/* ============================================================================
 * 7. REACTIVATE AUTO-RENEWAL BEFORE EXPIRY (WITH MANDATE AUTHORIZATION)
 * ============================================================================ */
export const initiateReactivation = async (req, res) => {
  try {
    ensureCollections();
    const { billingTermsAccepted, mandateAuthorized } = req.body || {};

    if (billingTermsAccepted !== true || mandateAuthorized !== true) {
      return res.status(400).json({
        success: false,
        message: 'Explicit mandate authorization and terms acceptance are required to reactivate automatic renewal.',
      });
    }

    const now = new Date();
    const sub = dbStore.collection.subscriptions
      .filter((s) => s.userId === req.user._id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

    if (!sub || sub.status !== SUBSCRIPTION_STATUSES.CANCELLED) {
      return res.status(400).json({
        success: false,
        message: 'Only a cancelled subscription before expiry can be reactivated.',
      });
    }

    if (!sub.currentPeriodEnd || now.getTime() >= new Date(sub.currentPeriodEnd).getTime()) {
      return res.status(400).json({
        success: false,
        message: 'Your current paid period has already expired. Please start a new subscription.',
      });
    }

    const { currentConfig } = getEffectivePricingConfig(now);
    const planId = await ensureRazorpayPlanForConfig(currentConfig);
    const startAtUnix = Math.floor(new Date(sub.currentPeriodEnd).getTime() / 1000);

    // Recurring-only Razorpay subscription starting at currentPeriodEnd (no upfront ₹99 double charge!)
    const rzpSub = await razorpayService.createSubscription({
      planId,
      totalCount: 120,
      startAtUnix,
      introAmount: 0,
      customerNotify: 1,
      notes: {
        userId: req.user._id,
        reactivationFor: sub._id,
      },
    });

    sub.razorpay.pendingReactivationSubId = rzpSub.id;
    sub.razorpay.pendingReactivationPlanId = planId;
    sub.updatedAt = now.toISOString();
    dbStore.save();

    return res.json({
      success: true,
      message: 'Mandate reactivation initialized. Complete mandate authorization (no charge today).',
      subscription: sub,
      checkout: {
        keyId: rzpSub.keyId || razorpayService.getKeyId(),
        subscriptionId: rzpSub.id,
        planId,
        amount: 0,
        currency: 'INR',
        isMock: Boolean(rzpSub.isMock),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const verifyReactivation = async (req, res) => {
  try {
    ensureCollections();
    const { razorpaySubscriptionId, razorpayPaymentId, razorpaySignature, paymentMethod } = req.body || {};
    const now = new Date();

    const sub = dbStore.collection.subscriptions.find(
      (s) =>
        s.userId === req.user._id &&
        (s.razorpay?.pendingReactivationSubId === razorpaySubscriptionId ||
          s.razorpay?.subscriptionId === razorpaySubscriptionId)
    );

    if (!sub) {
      return res.status(404).json({ success: false, message: 'Subscription reactivation record not found.' });
    }

    const targetRzpSubId = razorpaySubscriptionId || sub.razorpay?.pendingReactivationSubId;
    const verification = razorpayService.verifySubscriptionSignature({
      razorpaySubscriptionId: targetRzpSubId,
      razorpayPaymentId: razorpayPaymentId || `auth_reactivate_${Date.now()}`,
      razorpaySignature,
    });

    if (!verification.isVerified) {
      return res.status(400).json({
        success: false,
        message: verification.message || 'Reactivation mandate verification failed.',
      });
    }

    sub.razorpay.subscriptionId = targetRzpSubId;
    if (sub.razorpay.pendingReactivationPlanId) {
      sub.razorpay.planId = sub.razorpay.pendingReactivationPlanId;
    }
    delete sub.razorpay.pendingReactivationSubId;
    delete sub.razorpay.pendingReactivationPlanId;
    sub.razorpay.razorpayStatus = 'authenticated';
    sub.razorpay.mandateId = targetRzpSubId;
    if (paymentMethod) sub.razorpay.paymentMethod = paymentMethod;

    sub.autoRenewEnabled = true;
    sub.cancelledAt = null;
    sub.cancellationEffectiveDate = null;
    sub.cancellationReason = null;
    sub.status = SUBSCRIPTION_STATUSES.ACTIVE;
    sub.nextBillingDate = sub.currentPeriodEnd;
    sub.consent.consentStatus = 'authorized';
    sub.consent.mandateAuthorized = true;
    sub.consent.consentTimestamp = now.toISOString();
    sub.updatedAt = now.toISOString();

    evaluateSubscriptionLifecycle(sub, now, { mutate: true });
    dbStore.save();

    notifyUser(
      sub.userId,
      'Automatic Renewal Reactivated',
      `Your automatic renewal mandate has been reactivated. Monthly ₹${sub.pricingSnapshot.monthlyRecurringPrice}/month billing will resume on ${new Date(sub.nextBillingDate).toLocaleDateString('en-IN')}.`,
      'success'
    );

    logAudit(
      req.user._id,
      req.user.fullName,
      req.user.roles?.[0] || 'user',
      'SUBSCRIPTION_AUTO_RENEW_REACTIVATED',
      'Subscription',
      sub._id,
      `Reactivated auto-renewal with new mandate (${targetRzpSubId}) prior to expiry ${sub.currentPeriodEnd}.`
    );

    return res.json({
      success: true,
      message: 'Automatic renewal has been reactivated with valid mandate authorization!',
      subscription: sub,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/* ============================================================================
 * 8. ADMIN PRICING CONFIGURATION & MONITORING
 * ============================================================================ */
export const getAdminSubscriptionsOverview = async (req, res) => {
  try {
    ensureCollections();
    const now = new Date();
    const { currentConfig, scheduledConfig } = getEffectivePricingConfig(now);
    runSubscriptionLifecycleSweep(now);

    const subs = [...dbStore.collection.subscriptions].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const txs = [...dbStore.collection.subscriptionTransactions].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const history = [...dbStore.collection.subscriptionPricingHistory].sort(
      (a, b) => new Date(b.changedAt).getTime() - new Date(a.changedAt).getTime()
    );

    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const nowMs = now.getTime();

    const activeSubs = subs.filter((s) =>
      [SUBSCRIPTION_STATUSES.ACTIVE, SUBSCRIPTION_STATUSES.EXPIRING_SOON].includes(s.status)
    );
    const introSubs = activeSubs.filter((s) => s.billingPhase === 'introductory');
    const recurringSubs = activeSubs.filter((s) => s.billingPhase === 'recurring');
    const upcomingRenewals = subs.filter((s) => {
      if (!s.autoRenewEnabled || !s.nextBillingDate) return false;
      const nbMs = new Date(s.nextBillingDate).getTime();
      return nbMs >= nowMs && nbMs <= nowMs + thirtyDaysMs;
    });
    const successfulRenewals = txs.filter(
      (t) => t.billingStage === 'recurring_renewal' && t.status === 'paid'
    );
    const failedRenewals = txs.filter((t) => t.status === 'failed');
    const cancelledAutoRenewals = subs.filter((s) => s.status === SUBSCRIPTION_STATUSES.CANCELLED);
    const expiredSubs = subs.filter((s) => s.status === SUBSCRIPTION_STATUSES.EXPIRED);

    const totalRevenue = txs
      .filter((t) => t.status === 'paid')
      .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

    // Monthly Recurring Revenue (MRR): active recurring subscribers * their locked monthly rate
    const monthlyRecurringRevenue = recurringSubs.reduce(
      (acc, s) => acc + (Number(s.pricingSnapshot?.monthlyRecurringPrice) || 99),
      0
    );

    return res.json({
      success: true,
      metrics: {
        activeSubscriptions: activeSubs.length,
        introductorySubscriptions: introSubs.length,
        monthlyRecurringSubscriptions: recurringSubs.length,
        upcomingRenewals: upcomingRenewals.length,
        successfulRenewalPayments: successfulRenewals.length,
        failedRenewalPayments: failedRenewals.length,
        cancelledAutoRenewals: cancelledAutoRenewals.length,
        expiredSubscriptions: expiredSubs.length,
        totalSubscriptionRevenue: totalRevenue,
        monthlyRecurringRevenue,
      },
      subscriptions: subs,
      transactions: txs,
      pricingConfig: currentConfig,
      scheduledPricing: scheduledConfig,
      pricingHistory: history,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateAdminPricingConfig = async (req, res) => {
  try {
    ensureCollections();
    const {
      introductoryPrice,
      introductoryDurationMonths,
      monthlyRecurringPrice,
      recurringIntervalMonths,
      currency = 'INR',
      isActive = true,
      effectiveDate,
      gracePeriodDays = 7,
      retryAttempts = 3,
      expiringSoonDays = 15,
      notes = '',
    } = req.body || {};

    if (
      Number(introductoryPrice) < 1 ||
      Number(introductoryDurationMonths) < 1 ||
      Number(monthlyRecurringPrice) < 1 ||
      Number(recurringIntervalMonths) < 1
    ) {
      return res.status(400).json({
        success: false,
        message: 'Prices and intervals must be positive values (>= 1).',
      });
    }

    const now = new Date();
    const { currentConfig } = getEffectivePricingConfig(now);
    const parsedEffectiveDate = effectiveDate ? new Date(effectiveDate) : now;
    if (isNaN(parsedEffectiveDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid pricing effective date.' });
    }

    const nextVersion =
      Math.max(0, ...dbStore.collection.subscriptionConfigs.map((c) => Number(c.version) || 1)) + 1;

    // Create a corresponding Razorpay Plan for the new recurring price/interval if price/interval changed
    let rzpPlanId = currentConfig.razorpayPlanId;
    if (
      Number(monthlyRecurringPrice) !== Number(currentConfig.monthlyRecurringPrice) ||
      Number(recurringIntervalMonths) !== Number(currentConfig.recurringIntervalMonths) ||
      !rzpPlanId
    ) {
      const createdPlan = await razorpayService.createPlan({
        name: `Business Hub Monthly v${nextVersion} (₹${monthlyRecurringPrice})`,
        amount: Number(monthlyRecurringPrice),
        currency: String(currency).toUpperCase(),
        interval: Number(recurringIntervalMonths),
        period: 'monthly',
      });
      rzpPlanId = createdPlan.id;
    }

    // Store as versioned config so existing subscribers retain their locked pricingSnapshot untouched!
    const newConfig = {
      _id: `sub_cfg_v${nextVersion}_${Date.now()}`,
      introductoryPrice: Number(introductoryPrice),
      introductoryDurationMonths: Number(introductoryDurationMonths),
      monthlyRecurringPrice: Number(monthlyRecurringPrice),
      recurringIntervalMonths: Number(recurringIntervalMonths),
      currency: String(currency).toUpperCase(),
      isActive: Boolean(isActive),
      gracePeriodDays: Number(gracePeriodDays) || 7,
      retryAttempts: Number(retryAttempts) || 3,
      expiringSoonDays: Number(expiringSoonDays) || 15,
      effectiveDate: parsedEffectiveDate.toISOString(),
      razorpayPlanId: rzpPlanId,
      version: nextVersion,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    dbStore.collection.subscriptionConfigs.push(newConfig);

    const historyEntry = {
      _id: `PRH-${uuidv4().slice(0, 8).toUpperCase()}`,
      configId: newConfig._id,
      version: nextVersion,
      introductoryPrice: newConfig.introductoryPrice,
      introductoryDurationMonths: newConfig.introductoryDurationMonths,
      monthlyRecurringPrice: newConfig.monthlyRecurringPrice,
      recurringIntervalMonths: newConfig.recurringIntervalMonths,
      currency: newConfig.currency,
      isActive: newConfig.isActive,
      effectiveDate: newConfig.effectiveDate,
      razorpayPlanId: rzpPlanId,
      changedBy: req.user._id,
      changedByName: req.user.fullName,
      changedAt: now.toISOString(),
      notes: notes || 'Admin updated future subscription pricing configuration.',
    };
    dbStore.collection.subscriptionPricingHistory.unshift(historyEntry);

    dbStore.save();

    logAudit(
      req.user._id,
      req.user.fullName,
      'admin',
      'SUBSCRIPTION_PRICING_UPDATED',
      'SubscriptionConfig',
      newConfig._id,
      `Updated subscription pricing v${nextVersion}: Intro ₹${newConfig.introductoryPrice} (${newConfig.introductoryDurationMonths}m) -> Recurring ₹${newConfig.monthlyRecurringPrice}/${newConfig.recurringIntervalMonths}m, Active: ${newConfig.isActive}, Effective: ${newConfig.effectiveDate}. Existing active subscribers remain on locked terms.`
    );

    return res.json({
      success: true,
      message: 'Subscription pricing configuration updated for future subscriptions (existing paid plans preserved).',
      pricingConfig: newConfig,
      historyEntry,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const triggerAdminLifecycleCheck = async (req, res) => {
  try {
    const result = runSubscriptionLifecycleSweep(new Date());
    return res.json({
      success: true,
      message: `Lifecycle sweep checked ${result.checked} subscriptions (${result.transitioned} transitioned).`,
      ...result,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
