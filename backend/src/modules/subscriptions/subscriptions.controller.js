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
  _id: 'plan_default_v1',
  planName: 'Business Hub Complete Membership',
  planDescription:
    'Unified SaaS membership covering Marketplace, Live Classes, Courses, Quotations, Job Portal & Business Networking across all your roles.',
  introductoryPrice: 99,
  introductoryDurationMonths: 12,
  monthlyRecurringPrice: 99,
  recurringIntervalMonths: 1,
  autoRecurringEnabled: true,
  currency: 'INR',
  isActive: true,
  gracePeriodDays: 7,
  retryAttempts: 3,
  expiringSoonDays: 15,
  promotionalPricing: {
    enabled: false,
    promoPrice: null,
    promoLabel: '',
    validUntil: null,
  },
  razorpayPlanId: null,
  version: 1,
};

/**
 * Compute active introductory checkout price (accounting for optional promotional pricing).
 */
export function resolveEffectiveIntroPrice(cfg, now = new Date()) {
  const promo = cfg?.promotionalPricing;
  if (promo && promo.enabled && Number(promo.promoPrice) > 0) {
    if (!promo.validUntil || now.getTime() <= new Date(promo.validUntil).getTime()) {
      return {
        amount: Number(promo.promoPrice),
        isPromoActive: true,
        promoLabel: promo.promoLabel || 'Limited Promotional Offer',
        promoValidUntil: promo.validUntil || null,
        regularIntroductoryPrice: Number(cfg.introductoryPrice),
      };
    }
  }
  return {
    amount: Number(cfg.introductoryPrice),
    isPromoActive: false,
    promoLabel: null,
    promoValidUntil: null,
    regularIntroductoryPrice: Number(cfg.introductoryPrice),
  };
}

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
  if (!dbStore.collection.subscriptionPlans) dbStore.collection.subscriptionPlans = [];
  if (!dbStore.collection.subscriptionConfigs) dbStore.collection.subscriptionConfigs = [];
  if (!dbStore.collection.subscriptionPricingHistory) dbStore.collection.subscriptionPricingHistory = [];
  if (!dbStore.collection.subscriptions) dbStore.collection.subscriptions = [];
  if (!dbStore.collection.subscriptionTransactions) dbStore.collection.subscriptionTransactions = [];
  if (!dbStore.collection.processedWebhookEvents) dbStore.collection.processedWebhookEvents = [];
  if (!dbStore.collection.studentSubscriptionOverrides) dbStore.collection.studentSubscriptionOverrides = [];
  if (!dbStore.collection.studentPolicyAuditLogs) dbStore.collection.studentPolicyAuditLogs = [];
  if (!dbStore.collection.notifications) dbStore.collection.notifications = [];
  if (!dbStore.collection.platformSettings) dbStore.collection.platformSettings = {};
  if (!dbStore.collection.platformSettings.studentGlobalPolicy) {
    dbStore.collection.platformSettings.studentGlobalPolicy = 'paid';
  }
}

/**
 * Get the currently effective SubscriptionPlan pricing config.
 * Syncs subscriptionPlans (primary) and subscriptionConfigs (compat) cleanly.
 * Scheduled future pricing (effectiveDate > now) is returned separately as scheduledConfig.
 */
export function getEffectivePricingConfig(now = new Date()) {
  ensureCollections();
  const plans = dbStore.collection.subscriptionPlans;
  const legacyConfigs = dbStore.collection.subscriptionConfigs;

  if (plans.length === 0 && legacyConfigs.length > 0) {
    plans.push(...legacyConfigs);
  } else if (legacyConfigs.length === 0 && plans.length > 0) {
    // Allow tests resetting subscriptionConfigs to cleanly reset plans unless explicitly seeded
  }

  if (plans.length === 0) {
    const initial = {
      ...DEFAULT_PRICING_CONFIG,
      effectiveDate: new Date('2026-01-01T00:00:00.000Z').toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    plans.push(initial);
    legacyConfigs.push(initial);
    dbStore.collection.subscriptionPricingHistory.push({
      _id: `PRH-${uuidv4().slice(0, 8).toUpperCase()}`,
      configId: initial._id,
      version: initial.version,
      planName: initial.planName,
      previousIntroductoryPrice: null,
      introductoryPrice: initial.introductoryPrice,
      introductoryDurationMonths: initial.introductoryDurationMonths,
      previousMonthlyRecurringPrice: null,
      monthlyRecurringPrice: initial.monthlyRecurringPrice,
      recurringIntervalMonths: initial.recurringIntervalMonths,
      autoRecurringEnabled: initial.autoRecurringEnabled,
      promotionalPricing: initial.promotionalPricing,
      currency: initial.currency,
      isActive: initial.isActive,
      effectiveDate: initial.effectiveDate,
      changedBy: 'system',
      changedByName: 'System Default',
      changedAt: initial.createdAt,
      notes: `Initialized default plan "${initial.planName}" (INR ${initial.introductoryPrice}/${initial.introductoryDurationMonths}m + INR ${initial.monthlyRecurringPrice}/${initial.recurringIntervalMonths}m).`,
    });
    dbStore.save();
  }

  const nowMs = now.getTime();
  const sorted = [...plans].sort(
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
          const recurringAmt =
            sub.pricingSnapshot?.monthlyRecurringPrice ?? configUsed?.monthlyRecurringPrice;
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
 * Resolve Student subscription access policy using strict 3-tier priority:
 * 1. Individual Student subscription override
 * 2. Global Student subscription policy
 * 3. Standard paid subscription policy
 *
 * Access policy is stored separately from actual payment status & never generates fake payments.
 */
export function resolveStudentSubscriptionPolicy(user, now = new Date(), { mutate = false } = {}) {
  ensureCollections();
  const isStudent = Boolean(user && Array.isArray(user.roles) && user.roles.includes('student'));
  const globalPolicy = dbStore.collection.platformSettings?.studentGlobalPolicy === 'free' ? 'free' : 'paid';

  if (!isStudent) {
    return {
      isStudent: false,
      policy: 'paid',
      policySource: 'standard_paid_policy',
      isAdminFree: false,
      isTemporary: false,
      freeExpiresAt: null,
      override: null,
      globalPolicy,
    };
  }

  const override = dbStore.collection.studentSubscriptionOverrides.find(
    (o) => o.userId === user._id && o.status !== 'revoked'
  );

  // Priority 1: Individual Student subscription override
  if (override) {
    if (override.policy === 'free') {
      if (override.freeAccessType === 'temporary' && override.expiresAt) {
        const expMs = new Date(override.expiresAt).getTime();
        if (!isNaN(expMs) && now.getTime() >= expMs) {
          if (mutate && override.status !== 'expired') {
            override.status = 'expired';
            override.expiredAt = now.toISOString();
            notifyUser(
              user._id,
              'Temporary Free Access Expired — Payment Required',
              'Your Admin-granted temporary free subscription access has expired. Complete the ₹99 introductory subscription to continue accessing student features.',
              'warning'
            );
            dbStore.save();
          }
          return {
            isStudent: true,
            policy: 'paid',
            policySource: 'temporary_override_expired',
            isAdminFree: false,
            isTemporary: true,
            isTemporaryExpired: true,
            freeExpiresAt: override.expiresAt,
            override,
            globalPolicy,
          };
        }

        return {
          isStudent: true,
          policy: 'free',
          policySource: 'individual_override',
          isAdminFree: true,
          isTemporary: true,
          isTemporaryExpired: false,
          freeExpiresAt: override.expiresAt,
          override,
          globalPolicy,
        };
      }

      // Permanent free override until revoked
      return {
        isStudent: true,
        policy: 'free',
        policySource: 'individual_override',
        isAdminFree: true,
        isTemporary: false,
        isTemporaryExpired: false,
        freeExpiresAt: null,
        override,
        globalPolicy,
      };
    }

    if (override.policy === 'paid') {
      return {
        isStudent: true,
        policy: 'paid',
        policySource: 'individual_paid_override',
        isAdminFree: false,
        isTemporary: false,
        isTemporaryExpired: false,
        freeExpiresAt: null,
        override,
        globalPolicy,
      };
    }
  }

  // Priority 2: Global Student subscription policy
  if (globalPolicy === 'free') {
    return {
      isStudent: true,
      policy: 'free',
      policySource: 'global_student_policy',
      isAdminFree: true,
      isTemporary: false,
      isTemporaryExpired: false,
      freeExpiresAt: null,
      override: null,
      globalPolicy,
    };
  }

  // Priority 3: Standard paid subscription policy
  return {
    isStudent: true,
    policy: 'paid',
    policySource: globalPolicy === 'paid' ? 'global_student_policy' : 'standard_paid_policy',
    isAdminFree: false,
    isTemporary: false,
    isTemporaryExpired: false,
    freeExpiresAt: null,
    override: null,
    globalPolicy,
  };
}

/**
 * Evaluate overall access for a user across all roles.
 * Admin accounts always remain unrestricted.
 */
export function evaluateUserSubscriptionAccess(user, now = new Date()) {
  if (!user) {
    return { hasAccess: false, isAdminUnrestricted: false, status: 'None', subscription: null, studentAccess: null };
  }
  if (Array.isArray(user.roles) && user.roles.includes('admin')) {
    return {
      hasAccess: true,
      isAdminUnrestricted: true,
      status: 'Admin Unrestricted',
      rolesCovered: user.roles,
      subscription: null,
      studentAccess: null,
    };
  }

  ensureCollections();
  const studentPolicy = resolveStudentSubscriptionPolicy(user, now, { mutate: true });

  // One unified paid subscription per userId across all roles
  const userSubs = dbStore.collection.subscriptions
    .filter((s) => s.userId === user._id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const sub = userSubs[0] || null;
  const paidEval = sub
    ? evaluateSubscriptionLifecycle(sub, now, { mutate: true })
    : {
        hasAccess: false,
        status: 'None',
        accessRestricted: false,
        inGracePeriod: false,
        dirty: false,
      };

  if (paidEval.dirty) {
    dbStore.save();
  }

  const isFreeStudent = studentPolicy.isStudent && studentPolicy.policy === 'free';
  const effectiveAccess = Boolean(paidEval.hasAccess || isFreeStudent);

  const studentAccess = studentPolicy.isStudent
    ? {
        isStudent: true,
        effectivePolicy: studentPolicy.policy,
        policySource: studentPolicy.policySource,
        globalStudentPolicy: studentPolicy.globalPolicy,
        subscriptionTypeLabel: isFreeStudent
          ? 'Admin Granted – Free'
          : paidEval.hasAccess
          ? 'Paid Subscription'
          : 'Paid Subscription Required',
        paymentRequired: !effectiveAccess,
        accessStatus: effectiveAccess
          ? isFreeStudent
            ? 'Active'
            : paidEval.status
          : paidEval.status === 'None'
          ? 'Payment Required'
          : paidEval.status,
        isTemporary: Boolean(studentPolicy.isTemporary),
        isTemporaryExpired: Boolean(studentPolicy.isTemporaryExpired),
        freeExpiresAt: studentPolicy.freeExpiresAt || null,
        override: studentPolicy.override || null,
      }
    : null;

  return {
    ...paidEval,
    hasAccess: effectiveAccess,
    accessRestricted: !effectiveAccess && (paidEval.accessRestricted || studentPolicy.policy === 'paid'),
    status: effectiveAccess ? (isFreeStudent && !paidEval.hasAccess ? 'Admin Granted – Free' : paidEval.status) : paidEval.status,
    isAdminUnrestricted: false,
    rolesCovered: user.roles || [],
    subscription: sub,
    studentAccess,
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
    const promoResolved = resolveEffectiveIntroPrice(currentConfig, now);
    const autoRecurringEnabled = currentConfig.autoRecurringEnabled !== false;

    return res.json({
      success: true,
      pricing: {
        _id: currentConfig._id,
        planName: currentConfig.planName || DEFAULT_PRICING_CONFIG.planName,
        planDescription: currentConfig.planDescription || DEFAULT_PRICING_CONFIG.planDescription,
        introductoryPrice: currentConfig.introductoryPrice,
        effectiveIntroductoryPrice: promoResolved.amount,
        introductoryDurationMonths: currentConfig.introductoryDurationMonths,
        monthlyRecurringPrice: currentConfig.monthlyRecurringPrice,
        recurringIntervalMonths: currentConfig.recurringIntervalMonths,
        autoRecurringEnabled,
        currency: currentConfig.currency || 'INR',
        isActive: currentConfig.isActive,
        effectiveDate: currentConfig.effectiveDate,
        promotionalPricing: currentConfig.promotionalPricing || DEFAULT_PRICING_CONFIG.promotionalPricing,
        promoSummary: promoResolved,
        gracePeriodDays: currentConfig.gracePeriodDays,
        retryAttempts: currentConfig.retryAttempts,
        version: currentConfig.version,
      },
      previewDates: {
        introductoryStartAt: now.toISOString(),
        introductoryEndAt: introEnd.toISOString(),
        firstRecurringBillingDate: autoRecurringEnabled ? introEnd.toISOString() : null,
      },
      upcomingPricing: scheduledConfig
        ? {
            planName: scheduledConfig.planName,
            introductoryPrice: scheduledConfig.introductoryPrice,
            introductoryDurationMonths: scheduledConfig.introductoryDurationMonths,
            monthlyRecurringPrice: scheduledConfig.monthlyRecurringPrice,
            recurringIntervalMonths: scheduledConfig.recurringIntervalMonths,
            autoRecurringEnabled: scheduledConfig.autoRecurringEnabled !== false,
            effectiveDate: scheduledConfig.effectiveDate,
            isActive: scheduledConfig.isActive,
          }
        : null,
      billingTerms: {
        summary: autoRecurringEnabled
          ? `Pay ₹${promoResolved.amount} today for full access across all your Business Hub roles for ${currentConfig.introductoryDurationMonths} months. Starting ${introEnd.toLocaleDateString('en-IN')}, your authorized mandate will automatically charge ₹${currentConfig.monthlyRecurringPrice} every ${currentConfig.recurringIntervalMonths} month(s).`
          : `Pay ₹${promoResolved.amount} today for ${currentConfig.introductoryDurationMonths} months of full access across all your Business Hub roles. Automatic recurring billing is currently disabled for new signups.`,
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

    const sub = accessInfo.subscription;
    const hasPriceChangeForExisting =
      Boolean(
        sub &&
          ['Active', 'Expiring Soon'].includes(sub.status) &&
          sub.autoRenewEnabled &&
          Number(sub.pricingSnapshot?.monthlyRecurringPrice) !== Number(currentConfig.monthlyRecurringPrice)
      );

    return res.json({
      success: true,
      isAdminUnrestricted: accessInfo.isAdminUnrestricted,
      hasActiveAccess: accessInfo.hasAccess,
      accessRestricted: Boolean(accessInfo.accessRestricted),
      inGracePeriod: Boolean(accessInfo.inGracePeriod),
      rolesCovered: req.user.roles || [],
      subscription: sub,
      studentAccess: accessInfo.studentAccess,
      transactions,
      currentPricing: currentConfig,
      availablePriceUpdate: hasPriceChangeForExisting
        ? {
            planName: currentConfig.planName || DEFAULT_PRICING_CONFIG.planName,
            currentAgreedPrice: sub.pricingSnapshot?.monthlyRecurringPrice,
            newPlanPrice: currentConfig.monthlyRecurringPrice,
            recurringIntervalMonths: currentConfig.recurringIntervalMonths,
            configVersion: currentConfig.version,
          }
        : null,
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

    const now = new Date();
    const { currentConfig } = getEffectivePricingConfig(now);
    if (!currentConfig.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Subscriptions are currently paused by the platform administrator.',
      });
    }

    const autoRecurring = currentConfig.autoRecurringEnabled !== false;
    if (pricingAccepted !== true || billingTermsAccepted !== true || (autoRecurring && mandateAuthorized !== true)) {
      return res.status(400).json({
        success: false,
        message: autoRecurring
          ? 'Explicit authorization required: Please accept the pricing schedule, billing terms, and recurring payment mandate before proceeding.'
          : 'Explicit consent required: Please accept the subscription pricing and billing terms before proceeding.',
      });
    }

    // Check if user already has an active / valid subscription OR Admin-granted Free Student Access
    const existingAccess = evaluateUserSubscriptionAccess(req.user, now);
    const hasOnlyStudentRole =
      Array.isArray(req.user.roles) &&
      req.user.roles.includes('student') &&
      req.user.roles.every((r) => r === 'student' || r === 'normal' || r === 'user');
    if (existingAccess.studentAccess?.effectivePolicy === 'free' && hasOnlyStudentRole) {
      return res.status(400).json({
        success: false,
        message:
          'Your student account currently has Admin-granted Free access. No Razorpay payment or recurring mandate is required.',
        studentAccess: existingAccess.studentAccess,
      });
    }
    if (existingAccess.subscription && existingAccess.hasAccess && existingAccess.studentAccess?.effectivePolicy !== 'free') {
      return res.status(400).json({
        success: false,
        message:
          existingAccess.subscription.status === SUBSCRIPTION_STATUSES.CANCELLED
            ? 'Your current paid period is still active. Use "Reactivate Auto-Renewal" to resume recurring billing.'
            : 'You already have an active Business Hub subscription covering all your account roles.',
        subscription: existingAccess.subscription,
      });
    }

    const promoResolved = resolveEffectiveIntroPrice(currentConfig, now);
    const introChargeAmount = promoResolved.amount;
    const introEnd = addMonths(now, currentConfig.introductoryDurationMonths);
    const subId = `SUB-${uuidv4().slice(0, 8).toUpperCase()}`;

    let rzpSub = null;
    let rzpOrder = null;
    let planId = null;

    if (autoRecurring) {
      planId = await ensureRazorpayPlanForConfig(currentConfig);
      const startAtUnix = Math.floor(introEnd.getTime() / 1000);
      const expireByUnix = Math.floor(addDays(now, 2).getTime() / 1000);

      rzpSub = await razorpayService.createSubscription({
        planId,
        totalCount: 120,
        startAtUnix,
        expireByUnix,
        introAmount: introChargeAmount,
        introLabel: promoResolved.isPromoActive
          ? `${currentConfig.planName} (${promoResolved.promoLabel})`
          : `${currentConfig.planName} (${currentConfig.introductoryDurationMonths} Months)`,
        customerNotify: 1,
        notes: {
          userId: req.user._id,
          userEmail: req.user.email,
          introductoryMonths: currentConfig.introductoryDurationMonths,
          recurringMonthlyInr: currentConfig.monthlyRecurringPrice,
        },
      });
    } else {
      rzpOrder = await razorpayService.createOrder({
        amount: introChargeAmount,
        currency: currentConfig.currency || 'INR',
        receipt: `sub_intro_${Date.now()}`,
        notes: {
          userId: req.user._id,
          purpose: 'subscription_intro_one_time',
          planVersion: currentConfig.version,
        },
      });
    }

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
        planName: currentConfig.planName || DEFAULT_PRICING_CONFIG.planName,
        planDescription: currentConfig.planDescription || DEFAULT_PRICING_CONFIG.planDescription,
        introductoryPrice: introChargeAmount,
        regularIntroductoryPrice: currentConfig.introductoryPrice,
        isPromoApplied: promoResolved.isPromoActive,
        promoLabel: promoResolved.promoLabel,
        introductoryDurationMonths: currentConfig.introductoryDurationMonths,
        monthlyRecurringPrice: currentConfig.monthlyRecurringPrice,
        recurringIntervalMonths: currentConfig.recurringIntervalMonths,
        autoRecurringEnabled: autoRecurring,
        currency: currentConfig.currency || 'INR',
        configVersion: currentConfig.version,
        pricingEffectiveDate: currentConfig.effectiveDate,
      },
      razorpay: autoRecurring
        ? {
            mode: 'subscription',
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
          }
        : {
            mode: 'one_time_order',
            planId: null,
            subscriptionId: null,
            orderId: rzpOrder.orderId,
            razorpayStatus: 'created',
            customerId: null,
            mandateId: null,
            paymentMethod: null,
            initialPaymentId: null,
            lastPaymentId: null,
            shortUrl: null,
            isMock: Boolean(rzpOrder.isMock),
          },
      consent: {
        mandateAuthorized: Boolean(autoRecurring && mandateAuthorized),
        consentStatus: 'pending_verification',
        consentTimestamp: now.toISOString(),
        pricingAccepted: {
          planName: currentConfig.planName || DEFAULT_PRICING_CONFIG.planName,
          introductoryPrice: introChargeAmount,
          introductoryDurationMonths: currentConfig.introductoryDurationMonths,
          monthlyRecurringPrice: currentConfig.monthlyRecurringPrice,
          recurringIntervalMonths: currentConfig.recurringIntervalMonths,
          autoRecurringEnabled: autoRecurring,
          currency: currentConfig.currency || 'INR',
        },
        billingTermsAccepted: true,
        billingTermsVersion: `v${currentConfig.version}-2026`,
        ipAddress: req.ip || req.headers['x-forwarded-for'] || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      },
      subscribedAt: null,
      introductoryStartAt: now.toISOString(),
      introductoryEndAt: introEnd.toISOString(),
      currentPeriodStart: null,
      currentPeriodEnd: null,
      nextBillingDate: autoRecurring ? introEnd.toISOString() : null,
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
      `Initiated ₹${introChargeAmount} (${currentConfig.introductoryDurationMonths}m intro)${autoRecurring ? ` + ₹${currentConfig.monthlyRecurringPrice}/${currentConfig.recurringIntervalMonths}m recurring mandate` : ' (one-time)'}.`
    );

    return res.status(201).json({
      success: true,
      message: autoRecurring
        ? `Subscription checkout initialized. Complete ₹${introChargeAmount} payment & mandate authorization.`
        : `Checkout initialized. Complete ₹${introChargeAmount} payment for ${currentConfig.introductoryDurationMonths} months.`,
      subscription: newSub,
      checkout: autoRecurring
        ? {
            mode: 'subscription',
            keyId: rzpSub.keyId || razorpayService.getKeyId(),
            subscriptionId: rzpSub.id,
            planId,
            amount: Math.round(introChargeAmount * 100),
            currency: currentConfig.currency || 'INR',
            shortUrl: rzpSub.short_url,
            isMock: Boolean(rzpSub.isMock),
          }
        : {
            mode: 'order',
            keyId: rzpOrder.keyId || razorpayService.getKeyId(),
            orderId: rzpOrder.orderId,
            amount: rzpOrder.amount,
            currency: rzpOrder.currency || 'INR',
            isMock: Boolean(rzpOrder.isMock),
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
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      paymentMethod,
      mandateReference,
    } = req.body || {};

    const sub = dbStore.collection.subscriptions.find(
      (s) =>
        s.userId === req.user._id &&
        ((subscriptionId && s._id === subscriptionId) ||
          (razorpaySubscriptionId && s.razorpay?.subscriptionId === razorpaySubscriptionId) ||
          (razorpayOrderId && s.razorpay?.orderId === razorpayOrderId))
    );

    if (!sub) {
      return res.status(404).json({ success: false, message: 'Pending subscription record not found.' });
    }

    const isOneTimeMode = sub.razorpay?.mode === 'one_time_order' || sub.pricingSnapshot?.autoRecurringEnabled === false;

    if (!sub.consent?.billingTermsAccepted || (!isOneTimeMode && !sub.consent?.mandateAuthorized)) {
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
    const rzpOrderId = razorpayOrderId || sub.razorpay?.orderId;

    const verification = isOneTimeMode
      ? razorpayService.verifyPaymentSignature({
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId,
          razorpaySignature,
        })
      : razorpayService.verifySubscriptionSignature({
          razorpaySubscriptionId: rzpSubId,
          razorpayPaymentId,
          razorpaySignature,
        });

    if (!verification.isVerified) {
      return res.status(400).json({
        success: false,
        message: verification.message || 'Razorpay payment verification failed.',
      });
    }

    let verifiedMethod = paymentMethod || (isOneTimeMode ? 'one_time_inr' : 'upi_or_card_mandate');
    let verifiedMandateRef = isOneTimeMode ? null : mandateReference || rzpSubId;

    if (razorpayService.isConfigured() && !sub.razorpay?.isMock && !verification.isMock) {
      const rzpPayRemote = await razorpayService.fetchPayment(razorpayPaymentId);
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

      verifiedMethod = rzpPayRemote.method || verifiedMethod;
      if (!isOneTimeMode) {
        const rzpSubRemote = await razorpayService.fetchSubscription(rzpSubId);
        if (!['authenticated', 'active'].includes(rzpSubRemote?.status)) {
          return res.status(400).json({
            success: false,
            message: `Razorpay subscription mandate is not authenticated (status: ${rzpSubRemote?.status}).`,
          });
        }
        verifiedMethod = rzpSubRemote.payment_method || verifiedMethod;
        verifiedMandateRef = rzpPayRemote.token_id || rzpSubRemote.id;
        sub.razorpay.customerId = rzpSubRemote.customer_id || rzpPayRemote.customer_id || sub.razorpay.customerId;
        sub.razorpay.razorpayStatus = rzpSubRemote.status;
      } else {
        sub.razorpay.razorpayStatus = 'paid';
      }
    } else {
      sub.razorpay.razorpayStatus = isOneTimeMode ? 'paid' : 'authenticated';
    }

    const now = new Date();
    const introEnd = addMonths(now, sub.pricingSnapshot.introductoryDurationMonths || 12);

    sub.status = SUBSCRIPTION_STATUSES.ACTIVE;
    sub.billingPhase = 'introductory';
    sub.autoRenewEnabled = !isOneTimeMode;
    sub.subscribedAt = now.toISOString();
    sub.introductoryStartAt = now.toISOString();
    sub.introductoryEndAt = introEnd.toISOString();
    sub.currentPeriodStart = now.toISOString();
    sub.currentPeriodEnd = introEnd.toISOString();
    sub.nextBillingDate = isOneTimeMode ? null : introEnd.toISOString();
    sub.gracePeriodEndsAt = null;
    sub.failedAttemptsCount = 0;
    sub.lastFailureReason = null;

    sub.razorpay.initialPaymentId = razorpayPaymentId;
    sub.razorpay.lastPaymentId = razorpayPaymentId;
    sub.razorpay.paymentMethod = verifiedMethod;
    sub.razorpay.mandateId = verifiedMandateRef;

    sub.consent.consentStatus = isOneTimeMode ? 'one_time_accepted' : 'authorized';
    sub.consent.authorizedAt = now.toISOString();
    sub.updatedAt = now.toISOString();

    const { transaction } = recordSubscriptionTransaction({
      subscriptionId: sub._id,
      userId: sub.userId,
      razorpayPaymentId,
      razorpayOrderId: rzpOrderId || null,
      razorpaySubscriptionId: rzpSubId || null,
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
      `Business Hub Membership Active (${sub.pricingSnapshot.introductoryDurationMonths} Months)`,
      `Thank you! Your ₹${sub.pricingSnapshot.introductoryPrice} introductory payment is verified. Membership is active until ${introEnd.toLocaleDateString('en-IN')}.${!isOneTimeMode ? ` Monthly auto-billing of ₹${sub.pricingSnapshot.monthlyRecurringPrice}/${sub.pricingSnapshot.recurringIntervalMonths}m begins after this period.` : ''}`,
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
      `Verified ₹${sub.pricingSnapshot.introductoryPrice} intro payment (${razorpayPaymentId}). Auto-renew: ${sub.autoRenewEnabled}.`
    );

    return res.json({
      success: true,
      message: isOneTimeMode
        ? 'Introductory payment verified and membership activated!'
        : 'Subscription payment and recurring mandate verified successfully!',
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
      (acc, s) => acc + (Number(s.pricingSnapshot?.monthlyRecurringPrice ?? currentConfig.monthlyRecurringPrice) || 0),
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
      planName,
      planDescription,
      introductoryPrice,
      introductoryDurationMonths,
      monthlyRecurringPrice,
      recurringIntervalMonths,
      autoRecurringEnabled = true,
      currency = 'INR',
      isActive = true,
      effectiveDate,
      promotionalPricing = null,
      gracePeriodDays = 7,
      retryAttempts = 3,
      expiringSoonDays = 15,
      notes = '',
    } = req.body || {};

    if (
      Number(introductoryPrice) <= 0 ||
      isNaN(Number(introductoryPrice)) ||
      Number(introductoryDurationMonths) < 1 ||
      isNaN(Number(introductoryDurationMonths)) ||
      Number(monthlyRecurringPrice) <= 0 ||
      isNaN(Number(monthlyRecurringPrice)) ||
      Number(recurringIntervalMonths) < 1 ||
      isNaN(Number(recurringIntervalMonths))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Introductory price, recurring price, duration, and interval must be positive numbers.',
      });
    }

    if (String(currency).toUpperCase() !== 'INR') {
      return res.status(400).json({
        success: false,
        message: 'Currency must be INR.',
      });
    }

    let normalizedPromo = { enabled: false, promoPrice: null, promoLabel: '', validUntil: null };
    if (promotionalPricing && promotionalPricing.enabled) {
      if (!promotionalPricing.promoPrice || Number(promotionalPricing.promoPrice) <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Promotional price must be greater than zero when promotional pricing is enabled.',
        });
      }
      if (promotionalPricing.validUntil && isNaN(new Date(promotionalPricing.validUntil).getTime())) {
        return res.status(400).json({
          success: false,
          message: 'Invalid promotional offer expiry date.',
        });
      }
      normalizedPromo = {
        enabled: true,
        promoPrice: Number(promotionalPricing.promoPrice),
        promoLabel: String(promotionalPricing.promoLabel || 'Limited Promotional Offer').trim(),
        validUntil: promotionalPricing.validUntil ? new Date(promotionalPricing.validUntil).toISOString() : null,
      };
    }

    const now = new Date();
    const { currentConfig } = getEffectivePricingConfig(now);
    const parsedEffectiveDate = effectiveDate ? new Date(effectiveDate) : now;
    if (isNaN(parsedEffectiveDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid pricing effective date.' });
    }

    const nextVersion =
      Math.max(
        0,
        ...dbStore.collection.subscriptionPlans.map((c) => Number(c.version) || 1),
        ...dbStore.collection.subscriptionConfigs.map((c) => Number(c.version) || 1)
      ) + 1;

    // Create a new Razorpay Plan when recurring rate/interval changes & autoRecurring is enabled
    let rzpPlanId = currentConfig.razorpayPlanId;
    if (
      Boolean(autoRecurringEnabled) &&
      (Number(monthlyRecurringPrice) !== Number(currentConfig.monthlyRecurringPrice) ||
        Number(recurringIntervalMonths) !== Number(currentConfig.recurringIntervalMonths) ||
        !rzpPlanId)
    ) {
      const createdPlan = await razorpayService.createPlan({
        name: `${planName || currentConfig.planName || 'Business Hub'} Monthly v${nextVersion} (₹${monthlyRecurringPrice})`,
        amount: Number(monthlyRecurringPrice),
        currency: 'INR',
        interval: Number(recurringIntervalMonths),
        period: 'monthly',
      });
      rzpPlanId = createdPlan.id;
    }

    // Store as new versioned SubscriptionPlan so existing subscribers stay on their agreed pricingSnapshot untouched!
    const newConfig = {
      _id: `plan_v${nextVersion}_${Date.now()}`,
      planName: String(planName || currentConfig.planName || DEFAULT_PRICING_CONFIG.planName).trim(),
      planDescription: String(
        planDescription !== undefined ? planDescription : currentConfig.planDescription || DEFAULT_PRICING_CONFIG.planDescription
      ).trim(),
      introductoryPrice: Number(introductoryPrice),
      introductoryDurationMonths: Number(introductoryDurationMonths),
      monthlyRecurringPrice: Number(monthlyRecurringPrice),
      recurringIntervalMonths: Number(recurringIntervalMonths),
      autoRecurringEnabled: Boolean(autoRecurringEnabled),
      currency: 'INR',
      isActive: Boolean(isActive),
      promotionalPricing: normalizedPromo,
      gracePeriodDays: Number(gracePeriodDays) || 7,
      retryAttempts: Number(retryAttempts) || 3,
      expiringSoonDays: Number(expiringSoonDays) || 15,
      effectiveDate: parsedEffectiveDate.toISOString(),
      razorpayPlanId: rzpPlanId,
      version: nextVersion,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    dbStore.collection.subscriptionPlans.push(newConfig);
    dbStore.collection.subscriptionConfigs.push(newConfig);

    const historyEntry = {
      _id: `PRH-${uuidv4().slice(0, 8).toUpperCase()}`,
      configId: newConfig._id,
      version: nextVersion,
      planName: newConfig.planName,
      previousIntroductoryPrice: currentConfig.introductoryPrice,
      previousIntroductoryDurationMonths: currentConfig.introductoryDurationMonths,
      previousMonthlyRecurringPrice: currentConfig.monthlyRecurringPrice,
      previousRecurringIntervalMonths: currentConfig.recurringIntervalMonths,
      introductoryPrice: newConfig.introductoryPrice,
      introductoryDurationMonths: newConfig.introductoryDurationMonths,
      monthlyRecurringPrice: newConfig.monthlyRecurringPrice,
      recurringIntervalMonths: newConfig.recurringIntervalMonths,
      autoRecurringEnabled: newConfig.autoRecurringEnabled,
      promotionalPricing: normalizedPromo,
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
      'SubscriptionPlan',
      newConfig._id,
      `Updated pricing v${nextVersion} (${newConfig.planName}): Intro ₹${currentConfig.introductoryPrice}->₹${newConfig.introductoryPrice} (${newConfig.introductoryDurationMonths}m), Recurring ₹${currentConfig.monthlyRecurringPrice}->₹${newConfig.monthlyRecurringPrice}/${newConfig.recurringIntervalMonths}m, AutoRenew: ${newConfig.autoRecurringEnabled}, Effective: ${newConfig.effectiveDate}. Reason: ${historyEntry.notes}`
    );

    return res.json({
      success: true,
      message: 'Subscription pricing updated for new/future signups. Existing paid periods and mandates were preserved unchanged.',
      pricingConfig: newConfig,
      historyEntry,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Existing subscriber explicit renewed-consent opt-in if Admin changed monthly recurring price
 * and subscriber chooses to adopt updated rate + re-authorize Razorpay mandate cleanly.
 */
export const initiateUpdatedPricingConsent = async (req, res) => {
  try {
    ensureCollections();
    const { renewedConsentAccepted, mandateAuthorized } = req.body || {};
    if (renewedConsentAccepted !== true || mandateAuthorized !== true) {
      return res.status(400).json({
        success: false,
        message: 'Explicit renewed consent and recurring mandate authorization are required to adopt updated pricing.',
      });
    }

    const now = new Date();
    const { currentConfig } = getEffectivePricingConfig(now);
    const sub = dbStore.collection.subscriptions
      .filter((s) => s.userId === req.user._id && ['Active', 'Expiring Soon'].includes(s.status))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

    if (!sub) {
      return res.status(404).json({ success: false, message: 'No active subscription found.' });
    }

    const planId = await ensureRazorpayPlanForConfig(currentConfig);
    const startAtUnix = Math.floor(
      Math.max(now.getTime() + 60000, new Date(sub.currentPeriodEnd || now).getTime()) / 1000
    );

    const rzpSub = await razorpayService.createSubscription({
      planId,
      totalCount: 120,
      startAtUnix,
      introAmount: 0,
      customerNotify: 1,
      notes: {
        userId: req.user._id,
        priceConsentUpgradeFor: sub._id,
        newMonthlyRate: currentConfig.monthlyRecurringPrice,
      },
    });

    sub.razorpay.pendingPriceUpgradeSubId = rzpSub.id;
    sub.razorpay.pendingPriceUpgradePlanId = planId;
    sub.razorpay.pendingPriceUpgradeConfigVersion = currentConfig.version;
    sub.updatedAt = now.toISOString();
    dbStore.save();

    return res.json({
      success: true,
      message: 'Renewed pricing mandate authorization initialized (effective at next billing date).',
      checkout: {
        mode: 'subscription',
        keyId: rzpSub.keyId || razorpayService.getKeyId(),
        subscriptionId: rzpSub.id,
        planId,
        amount: 0,
        currency: currentConfig.currency || 'INR',
        isMock: Boolean(rzpSub.isMock),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const verifyUpdatedPricingConsent = async (req, res) => {
  try {
    ensureCollections();
    const { razorpaySubscriptionId, razorpayPaymentId, razorpaySignature } = req.body || {};
    const now = new Date();
    const { currentConfig } = getEffectivePricingConfig(now);

    const sub = dbStore.collection.subscriptions.find(
      (s) => s.userId === req.user._id && s.razorpay?.pendingPriceUpgradeSubId === razorpaySubscriptionId
    );
    if (!sub) {
      return res.status(404).json({ success: false, message: 'Pending pricing consent update not found.' });
    }

    const verification = razorpayService.verifySubscriptionSignature({
      razorpaySubscriptionId,
      razorpayPaymentId: razorpayPaymentId || `auth_price_consent_${Date.now()}`,
      razorpaySignature,
    });
    if (!verification.isVerified) {
      return res.status(400).json({ success: false, message: verification.message || 'Signature verification failed.' });
    }

    // Safely cancel old recurring Razorpay subscription before replacing with newly consented one
    if (sub.razorpay?.subscriptionId && sub.razorpay.subscriptionId !== razorpaySubscriptionId) {
      try {
        const oldActive = sub.razorpay.razorpayStatus === 'active';
        await razorpayService.cancelSubscription(sub.razorpay.subscriptionId, oldActive);
      } catch (e) {
        // Non-blocking cleanup log
      }
    }

    const oldRate = sub.pricingSnapshot?.monthlyRecurringPrice;
    sub.razorpay.subscriptionId = razorpaySubscriptionId;
    sub.razorpay.planId = sub.razorpay.pendingPriceUpgradePlanId || currentConfig.razorpayPlanId;
    sub.razorpay.mandateId = razorpaySubscriptionId;
    sub.razorpay.razorpayStatus = 'authenticated';
    delete sub.razorpay.pendingPriceUpgradeSubId;
    delete sub.razorpay.pendingPriceUpgradePlanId;
    delete sub.razorpay.pendingPriceUpgradeConfigVersion;

    sub.pricingSnapshot.monthlyRecurringPrice = currentConfig.monthlyRecurringPrice;
    sub.pricingSnapshot.recurringIntervalMonths = currentConfig.recurringIntervalMonths;
    sub.pricingSnapshot.configVersion = currentConfig.version;
    sub.consent.renewedPriceConsentAt = now.toISOString();
    sub.consent.consentTimestamp = now.toISOString();
    sub.updatedAt = now.toISOString();

    dbStore.save();

    logAudit(
      req.user._id,
      req.user.fullName,
      req.user.roles?.[0] || 'user',
      'SUBSCRIPTION_PRICING_CONSENT_UPDATED',
      'Subscription',
      sub._id,
      `Subscriber explicitly consented to updated monthly rate: ₹${oldRate} -> ₹${currentConfig.monthlyRecurringPrice} with new mandate ${razorpaySubscriptionId}.`
    );

    return res.json({
      success: true,
      message: `Updated monthly plan rate (₹${currentConfig.monthlyRecurringPrice}/month) confirmed with your new mandate authorization.`,
      subscription: sub,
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

/* ============================================================================
 * 9. ADMIN STUDENT SUBSCRIPTION ACCESS CONTROL (FREE / PAID / OVERRIDES)
 * ============================================================================ */

function recordStudentPolicyAudit({
  adminUser,
  targetUserId = null,
  targetUserName = null,
  scope,
  previousPolicy,
  newPolicy,
  reason = '',
  mandateActionTaken = null,
}) {
  ensureCollections();
  const timestamp = new Date().toISOString();
  const entry = {
    _id: `STPOL-${uuidv4().slice(0, 8).toUpperCase()}`,
    adminId: adminUser._id,
    adminName: adminUser.fullName || 'Administrator',
    targetUserId,
    targetUserName,
    scope,
    previousPolicy,
    newPolicy,
    reason,
    mandateActionTaken,
    timestamp,
  };
  dbStore.collection.studentPolicyAuditLogs.unshift(entry);

  logAudit(
    adminUser._id,
    adminUser.fullName || 'Administrator',
    'admin',
    scope === 'global' ? 'STUDENT_GLOBAL_SUBSCRIPTION_POLICY_UPDATED' : 'STUDENT_INDIVIDUAL_SUBSCRIPTION_OVERRIDE',
    'StudentSubscriptionPolicy',
    targetUserId || 'global_student_policy',
    `[${scope.toUpperCase()}] ${targetUserName ? targetUserName + ': ' : ''}${previousPolicy} -> ${newPolicy}${mandateActionTaken ? ` | Mandate: ${mandateActionTaken}` : ''}${reason ? ` | Reason: ${reason}` : ''}`
  );
  return entry;
}

export const getAdminStudentSubscriptionSettings = async (req, res) => {
  try {
    ensureCollections();
    const now = new Date();
    const globalStudentPolicy =
      dbStore.collection.platformSettings?.studentGlobalPolicy === 'free' ? 'free' : 'paid';

    const students = (dbStore.collection.users || [])
      .filter((u) => Array.isArray(u.roles) && u.roles.includes('student'))
      .map((student) => {
        const access = evaluateUserSubscriptionAccess(student, now);
        const sub = access.subscription;
        const paidTxs = dbStore.collection.subscriptionTransactions.filter(
          (t) => t.userId === student._id && t.status === 'paid'
        );
        const amountPaid = paidTxs.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

        return {
          _id: student._id,
          fullName: student.fullName,
          email: student.email,
          mobile: student.mobile,
          roles: student.roles || [],
          effectivePolicy: access.studentAccess?.effectivePolicy || 'paid',
          policySource: access.studentAccess?.policySource || 'standard_paid_policy',
          subscriptionTypeLabel: access.studentAccess?.subscriptionTypeLabel || 'Paid Subscription',
          hasAccess: access.hasAccess,
          paymentRequired: Boolean(access.studentAccess?.paymentRequired),
          accessStatus: access.studentAccess?.accessStatus || 'Payment Required',
          isTemporary: Boolean(access.studentAccess?.isTemporary),
          isTemporaryExpired: Boolean(access.studentAccess?.isTemporaryExpired),
          freeExpiresAt: access.studentAccess?.freeExpiresAt || null,
          override: access.studentAccess?.override || null,
          paidSubscription: sub
            ? {
                _id: sub._id,
                status: sub.status,
                billingPhase: sub.billingPhase,
                autoRenewEnabled: Boolean(sub.autoRenewEnabled),
                razorpaySubscriptionId: sub.razorpay?.subscriptionId || null,
                razorpayStatus: sub.razorpay?.razorpayStatus || null,
                currentPeriodEnd: sub.currentPeriodEnd || null,
                nextBillingDate: sub.nextBillingDate || null,
                amountPaid,
              }
            : null,
        };
      });

    const summary = {
      totalStudents: students.length,
      freeStudentsCount: students.filter((s) => s.effectivePolicy === 'free').length,
      individualFreeOverrides: students.filter(
        (s) => s.effectivePolicy === 'free' && s.policySource === 'individual_override'
      ).length,
      temporaryFreeOverrides: students.filter(
        (s) => s.effectivePolicy === 'free' && s.isTemporary
      ).length,
      activePaidStudentsCount: students.filter((s) => Boolean(s.paidSubscription && s.paidSubscription.status !== 'Expired' && s.paidSubscription.status !== 'Pending')).length,
      paymentRequiredCount: students.filter((s) => s.paymentRequired).length,
    };

    return res.json({
      success: true,
      globalStudentPolicy,
      globalPolicyMeta: {
        updatedAt: dbStore.collection.platformSettings?.studentGlobalPolicyUpdatedAt || null,
        updatedBy: dbStore.collection.platformSettings?.studentGlobalPolicyUpdatedBy || null,
      },
      summary,
      students,
      policyAuditLogs: [...(dbStore.collection.studentPolicyAuditLogs || [])].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      ),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateGlobalStudentSubscriptionPolicy = async (req, res) => {
  try {
    ensureCollections();
    const { policy, reason = '' } = req.body || {};
    if (!['free', 'paid'].includes(policy)) {
      return res.status(400).json({
        success: false,
        message: 'Policy must be either "free" or "paid".',
      });
    }

    const now = new Date();
    const previousPolicy =
      dbStore.collection.platformSettings?.studentGlobalPolicy === 'free' ? 'free' : 'paid';

    dbStore.collection.platformSettings.studentGlobalPolicy = policy;
    dbStore.collection.platformSettings.studentGlobalPolicyUpdatedAt = now.toISOString();
    dbStore.collection.platformSettings.studentGlobalPolicyUpdatedBy = req.user.fullName || req.user._id;

    // Notify impacted students WITHOUT creating fake charges or silently cancelling active paid mandates
    const allStudents = (dbStore.collection.users || []).filter(
      (u) => Array.isArray(u.roles) && u.roles.includes('student')
    );

    const { currentConfig: activePricingForNotif } = getEffectivePricingConfig(now);
    let notifiedCount = 0;
    for (const student of allStudents) {
      const access = evaluateUserSubscriptionAccess(student, now);
      if (policy === 'paid' && previousPolicy === 'free') {
        // Free -> Paid: Never auto-charge! Notify only if student has no free override & no active paid sub
        if (!access.hasAccess) {
          notifyUser(
            student._id,
            'Paid Subscription Now Required for Student Access',
            `The platform student subscription policy has been updated to Paid (₹${activePricingForNotif.introductoryPrice} for the first ${activePricingForNotif.introductoryDurationMonths} months${activePricingForNotif.autoRecurringEnabled !== false ? `, then ₹${activePricingForNotif.monthlyRecurringPrice}/month` : ''}). Please complete your subscription payment to retain full access.`,
            'warning'
          );
          notifiedCount += 1;
        }
      } else if (policy === 'free' && previousPolicy === 'paid') {
        // Paid -> Free: Do NOT silently cancel existing paid recurring mandates!
        const hasPaidMandate = Boolean(access.subscription?.autoRenewEnabled);
        notifyUser(
          student._id,
          'Admin Granted Free Student Access',
          hasPaidMandate
            ? 'Free Student Access is now enabled globally. Note: Your existing recurring payment mandate was not altered automatically — you may manage or cancel auto-renewal from Subscription & Billing.'
            : 'Free Student Access has been enabled by Admin. No payment or recurring mandate is required.',
          'success'
        );
        notifiedCount += 1;
      }
    }

    const auditEntry = recordStudentPolicyAudit({
      adminUser: req.user,
      scope: 'global',
      previousPolicy: `Global: ${previousPolicy}`,
      newPolicy: `Global: ${policy}`,
      reason: reason || `Admin switched global Student subscription policy from ${previousPolicy} to ${policy}.`,
    });

    dbStore.save();

    return res.json({
      success: true,
      message: `Global Student subscription policy updated to ${policy.toUpperCase()}. ${notifiedCount} student(s) notified.`,
      globalStudentPolicy: policy,
      notifiedCount,
      auditEntry,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const setIndividualStudentSubscriptionOverride = async (req, res) => {
  try {
    ensureCollections();
    const {
      userId,
      policy,
      freeAccessType = 'permanent',
      expiresAt = null,
      reason = '',
      mandateHandling = null, // 'keep_existing' | 'cancel_auto_renewal'
    } = req.body || {};

    if (!userId || !['free', 'paid'].includes(policy)) {
      return res.status(400).json({
        success: false,
        message: 'Valid student userId and policy ("free" or "paid") are required.',
      });
    }

    const student = (dbStore.collection.users || []).find((u) => u._id === userId);
    if (!student || !Array.isArray(student.roles) || !student.roles.includes('student')) {
      return res.status(404).json({
        success: false,
        message: 'Target student account not found.',
      });
    }

    const now = new Date();
    let parsedExpiresAt = null;
    if (policy === 'free') {
      if (!['permanent', 'temporary'].includes(freeAccessType)) {
        return res.status(400).json({
          success: false,
          message: 'freeAccessType must be "permanent" or "temporary".',
        });
      }
      if (freeAccessType === 'temporary') {
        if (!expiresAt || isNaN(new Date(expiresAt).getTime()) || new Date(expiresAt).getTime() <= now.getTime()) {
          return res.status(400).json({
            success: false,
            message: 'A valid future expiry date is required for temporary free access.',
          });
        }
        parsedExpiresAt = new Date(expiresAt).toISOString();
      }
    }

    const prevAccess = evaluateUserSubscriptionAccess(student, now);
    const previousPolicyLabel = `${prevAccess.studentAccess?.effectivePolicy || 'paid'} (${prevAccess.studentAccess?.policySource || 'default'})`;

    // Paid -> Free safety check: NEVER cancel existing paid recurring mandate silently!
    let mandateActionTaken = null;
    const existingSub = prevAccess.subscription;
    const hasActiveMandate = Boolean(
      existingSub &&
        existingSub.autoRenewEnabled &&
        !['Cancelled', 'Expired', 'Pending'].includes(existingSub.status)
    );

    if (policy === 'free' && hasActiveMandate) {
      if (!['keep_existing', 'cancel_auto_renewal'].includes(mandateHandling)) {
        return res.status(400).json({
          success: false,
          requiresMandateChoice: true,
          message:
            'This student has an active paid recurring payment mandate. Explicitly choose whether to keep existing auto-renewal or cancel future recurring charges.',
          activeMandate: {
            subscriptionId: existingSub._id,
            razorpaySubscriptionId: existingSub.razorpay?.subscriptionId || null,
            status: existingSub.status,
            currentPeriodEnd: existingSub.currentPeriodEnd,
            nextBillingDate: existingSub.nextBillingDate,
          },
        });
      }

      if (mandateHandling === 'cancel_auto_renewal') {
        const rzpSubId = existingSub.razorpay?.subscriptionId;
        if (rzpSubId) {
          const isAlreadyInActiveCycle = existingSub.razorpay?.razorpayStatus === 'active';
          await razorpayService.cancelSubscription(rzpSubId, isAlreadyInActiveCycle);
          existingSub.razorpay.razorpayStatus = 'cancelled';
        }
        existingSub.autoRenewEnabled = false;
        existingSub.status = SUBSCRIPTION_STATUSES.CANCELLED;
        existingSub.cancelledAt = now.toISOString();
        existingSub.cancellationEffectiveDate = existingSub.currentPeriodEnd;
        existingSub.cancellationReason = `Cancelled explicitly by Admin when granting free access (${reason || 'No note'}).`;
        existingSub.updatedAt = now.toISOString();
        mandateActionTaken = 'auto_renewal_cancelled_by_admin';
      } else {
        mandateActionTaken = 'existing_mandate_kept_active';
      }
    }

    // Upsert override
    let override = dbStore.collection.studentSubscriptionOverrides.find((o) => o.userId === userId);
    if (!override) {
      override = {
        _id: `STOVR-${uuidv4().slice(0, 8).toUpperCase()}`,
        userId,
        createdAt: now.toISOString(),
      };
      dbStore.collection.studentSubscriptionOverrides.unshift(override);
    }

    override.policy = policy;
    override.freeAccessType = policy === 'free' ? freeAccessType : null;
    override.expiresAt = parsedExpiresAt;
    override.status = 'active';
    override.expiredAt = null;
    override.reason = reason || '';
    override.grantedBy = req.user._id;
    override.grantedByName = req.user.fullName || 'Administrator';
    override.mandateActionTaken = mandateActionTaken;
    override.updatedAt = now.toISOString();

    const newPolicyLabel =
      policy === 'free'
        ? `free (${freeAccessType}${parsedExpiresAt ? ` until ${parsedExpiresAt}` : ''})`
        : 'paid (individual override)';

    // Notify student clearly (NEVER auto-charge on Free -> Paid)
    if (policy === 'free') {
      const expiryNote = parsedExpiresAt
        ? ` until ${new Date(parsedExpiresAt).toLocaleDateString('en-IN')}`
        : ' (permanent until revoked)';
      const mandateNote =
        mandateActionTaken === 'auto_renewal_cancelled_by_admin'
          ? ' Your previous automatic recurring mandate was cancelled by Admin so no future renewal deductions will happen.'
          : mandateActionTaken === 'existing_mandate_kept_active'
          ? ' Your existing paid recurring mandate was left unchanged.'
          : '';
      notifyUser(
        userId,
        'Admin Granted Free Subscription Access',
        `An administrator has granted you Free Student access${expiryNote}. Payment Required: No.${mandateNote}`,
        'success'
      );
    } else {
      const hasPaidActive = Boolean(prevAccess.subscription && ['Active', 'Expiring Soon'].includes(prevAccess.subscription.status));
      if (!hasPaidActive) {
        const { currentConfig: cfg } = getEffectivePricingConfig(now);
        notifyUser(
          userId,
          'Paid Subscription Now Required',
          `Your student account has been updated to require a Paid Subscription (₹${cfg.introductoryPrice} for the first ${cfg.introductoryDurationMonths} months${cfg.autoRecurringEnabled !== false ? `, then ₹${cfg.monthlyRecurringPrice}/month` : ''}). Please subscribe from your Subscription page.`,
          'warning'
        );
      }
    }

    const auditEntry = recordStudentPolicyAudit({
      adminUser: req.user,
      targetUserId: userId,
      targetUserName: student.fullName,
      scope: 'individual',
      previousPolicy: previousPolicyLabel,
      newPolicy: newPolicyLabel,
      reason: reason || `Admin set student override to ${newPolicyLabel}.`,
      mandateActionTaken,
    });

    dbStore.save();

    return res.json({
      success: true,
      message: `Student subscription override saved (${newPolicyLabel}).`,
      override,
      auditEntry,
      mandateActionTaken,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const revokeIndividualStudentOverride = async (req, res) => {
  try {
    ensureCollections();
    const { userId } = req.params;
    const { reason = 'Admin revoked individual student override to restore standard policy.' } = req.body || {};

    const student = (dbStore.collection.users || []).find((u) => u._id === userId);
    const override = dbStore.collection.studentSubscriptionOverrides.find(
      (o) => o.userId === userId && o.status !== 'revoked'
    );

    if (!override) {
      return res.status(404).json({
        success: false,
        message: 'No active individual override found for this student.',
      });
    }

    const now = new Date();
    const prevLabel = `${override.policy} (${override.freeAccessType || 'standard'})`;
    override.status = 'revoked';
    override.revokedAt = now.toISOString();
    override.revokedBy = req.user._id;
    override.updatedAt = now.toISOString();

    const updatedAccess = student ? evaluateUserSubscriptionAccess(student, now) : null;
    const newLabel = updatedAccess
      ? `${updatedAccess.studentAccess?.effectivePolicy} (${updatedAccess.studentAccess?.policySource})`
      : 'restored_default';

    // Never auto-charge when revoking free access! Notify if payment is now required.
    if (student && updatedAccess && !updatedAccess.hasAccess) {
      const { currentConfig: cfg } = getEffectivePricingConfig(now);
      notifyUser(
        student._id,
        'Free Access Revoked — Paid Subscription Required',
        `Your individual free subscription access was revoked. Complete the standard ₹${cfg.introductoryPrice} introductory subscription to access student features.`,
        'warning'
      );
    }

    const auditEntry = recordStudentPolicyAudit({
      adminUser: req.user,
      targetUserId: userId,
      targetUserName: student?.fullName || userId,
      scope: 'individual',
      previousPolicy: prevLabel,
      newPolicy: newLabel,
      reason,
    });

    dbStore.save();

    return res.json({
      success: true,
      message: 'Individual student override revoked and standard policy restored.',
      override,
      auditEntry,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
