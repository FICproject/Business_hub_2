import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import {
  CreditCard,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  RefreshCw,
  XCircle,
  Sparkles,
  FileText,
  Lock,
  Layers,
  Info,
  RotateCcw,
} from 'lucide-react';
import { subscriptionsApi } from '../../services/api';
import { startRazorpaySubscriptionCheckout } from '../../utils/razorpay';

const STATUS_BADGE_MAP = {
  Active: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Expiring Soon': 'bg-amber-100 text-amber-800 border-amber-200',
  'Renewal Pending': 'bg-sky-100 text-sky-800 border-sky-200',
  'Payment Failed': 'bg-rose-100 text-rose-800 border-rose-200',
  Cancelled: 'bg-slate-200 text-slate-700 border-slate-300',
  Expired: 'bg-red-100 text-red-800 border-red-200',
  Pending: 'bg-indigo-100 text-indigo-800 border-indigo-200',
};

export const SubscriptionPage = () => {
  const { user } = useSelector((state) => state.auth);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [pricingData, setPricingData] = useState(null);
  const [subState, setSubState] = useState(null);
  const [message, setMessage] = useState(null);

  // Explicit Mandate Consent Checkboxes (Checkout)
  const [pricingAccepted, setPricingAccepted] = useState(false);
  const [billingTermsAccepted, setBillingTermsAccepted] = useState(false);
  const [mandateAuthorized, setMandateAuthorized] = useState(false);

  // Cancel modal & Reactivate consent state
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [reactivateModalOpen, setReactivateModalOpen] = useState(false);
  const [reactivateConsent, setReactivateConsent] = useState(false);

  const loadSubscriptionData = async () => {
    try {
      setLoading(true);
      const [priceRes, meRes] = await Promise.all([
        subscriptionsApi.getPricing(),
        subscriptionsApi.getMySubscription(),
      ]);
      if (priceRes.data?.success) setPricingData(priceRes.data);
      if (meRes.data?.success) setSubState(meRes.data);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Could not load subscription status.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubscriptionData();
  }, []);

  const pricing = pricingData?.pricing || null;
  const effectiveIntroPrice = pricing?.effectiveIntroductoryPrice ?? pricing?.introductoryPrice ?? 0;
  const isPromoActive = Boolean(pricing?.promoSummary?.isPromoActive);
  const autoRecurringEnabled = pricing?.autoRecurringEnabled !== false;
  const previewDates = pricingData?.previewDates || {};
  const sub = subState?.subscription;
  const studentAccess = subState?.studentAccess;
  const availablePriceUpdate = subState?.availablePriceUpdate;
  const transactions = subState?.transactions || [];
  const totalAmountPaid = transactions
    .filter((t) => t.status === 'paid')
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  const isFreeStudent = Boolean(studentAccess?.isStudent && studentAccess?.effectivePolicy === 'free');
  const hasUsableSubscription = Boolean(sub && sub.status !== 'Pending' && sub.status !== 'Expired');
  const hasOnlyStudentRole =
    Array.isArray(user?.roles) &&
    user.roles.includes('student') &&
    user.roles.every((r) => r === 'student' || r === 'normal' || r === 'user');
  const shouldHidePaidSignupForFreeStudent = isFreeStudent && hasOnlyStudentRole && !hasUsableSubscription;

  const formatDate = (iso) => {
    if (!iso) return 'N/A';
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const handleStartSubscription = async (e) => {
    e.preventDefault();
    if (!pricing) return;
    if (!pricingAccepted || !billingTermsAccepted || (autoRecurringEnabled && !mandateAuthorized)) {
      setMessage({
        type: 'error',
        text: autoRecurringEnabled
          ? 'Please read and accept all pricing, billing terms, and recurring mandate authorizations.'
          : 'Please accept pricing and billing terms before proceeding.',
      });
      return;
    }

    try {
      setActionLoading(true);
      setMessage(null);
      const initRes = await subscriptionsApi.initiate({
        pricingAccepted,
        billingTermsAccepted,
        mandateAuthorized: autoRecurringEnabled ? mandateAuthorized : false,
      });

      const { subscription, checkout } = initRes.data;
      await startRazorpaySubscriptionCheckout({
        checkout,
        user,
        description: `${pricing.planName}: ₹${effectiveIntroPrice} for ${pricing.introductoryDurationMonths} months${autoRecurringEnabled ? `, then ₹${pricing.monthlyRecurringPrice}/${pricing.recurringIntervalMonths}m` : ''}`,
        onAuthorize: async (rzpPayload) => {
          const verifyRes = await subscriptionsApi.verify({
            subscriptionId: subscription._id,
            ...rzpPayload,
          });
          if (verifyRes.data?.success) {
            setMessage({
              type: 'success',
              text: verifyRes.data.message || 'Subscription activated!',
            });
            await loadSubscriptionData();
          }
        },
        onFailure: (err) => {
          setMessage({
            type: 'error',
            text: err?.response?.data?.message || err?.message || 'Subscription checkout was not completed.',
          });
        },
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to initiate subscription.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleOptIntoUpdatedPrice = async () => {
    if (!availablePriceUpdate) return;
    try {
      setActionLoading(true);
      const initRes = await subscriptionsApi.initiatePriceConsent({
        renewedConsentAccepted: true,
        mandateAuthorized: true,
      });
      const { checkout } = initRes.data;
      await startRazorpaySubscriptionCheckout({
        checkout,
        user,
        description: `Authorize updated rate: ₹${availablePriceUpdate.newPlanPrice}/${availablePriceUpdate.recurringIntervalMonths}m`,
        onAuthorize: async (rzpPayload) => {
          const verifyRes = await subscriptionsApi.verifyPriceConsent(rzpPayload);
          if (verifyRes.data?.success) {
            setMessage({ type: 'success', text: verifyRes.data.message });
            await loadSubscriptionData();
          }
        },
        onFailure: (err) => {
          setMessage({ type: 'error', text: err?.message || 'Updated mandate authorization cancelled.' });
        },
      });
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Could not update pricing consent.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      const res = await subscriptionsApi.cancel({
        reason: cancelReason.trim() || 'User turned off automatic renewal.',
      });
      if (res.data?.success) {
        setCancelModalOpen(false);
        setCancelReason('');
        setMessage({
          type: 'success',
          text: res.data.message,
        });
        await loadSubscriptionData();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to cancel automatic renewal.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleReactivateRenewal = async (e) => {
    e.preventDefault();
    if (!reactivateConsent) {
      setMessage({
        type: 'error',
        text: 'You must explicitly authorize automatic recurring payments to reactivate renewal.',
      });
      return;
    }

    try {
      setActionLoading(true);
      const initRes = await subscriptionsApi.initiateReactivation({
        billingTermsAccepted: true,
        mandateAuthorized: true,
      });
      const { checkout } = initRes.data;

      await startRazorpaySubscriptionCheckout({
        checkout,
        user,
        description: `Reactivate Automatic Renewal (₹${sub?.pricingSnapshot?.monthlyRecurringPrice || pricing.monthlyRecurringPrice}/month starting ${formatDate(sub?.currentPeriodEnd)})`,
        onAuthorize: async (rzpPayload) => {
          const verifyRes = await subscriptionsApi.verifyReactivation(rzpPayload);
          if (verifyRes.data?.success) {
            setReactivateModalOpen(false);
            setReactivateConsent(false);
            setMessage({
              type: 'success',
              text: verifyRes.data.message,
            });
            await loadSubscriptionData();
          }
        },
        onFailure: (err) => {
          setMessage({
            type: 'error',
            text: err?.response?.data?.message || err?.message || 'Mandate reactivation was cancelled.',
          });
        },
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to reactivate automatic renewal.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-3">
        <div className="w-10 h-10 border-4 border-teal-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold text-slate-500">Loading Subscription &amp; Billing Details...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-teal-50 text-teal-700">
              <CreditCard className="w-5 h-5" />
            </span>
            <h1 className="text-2xl font-black text-navy-950 tracking-tight">Subscription &amp; Billing</h1>
          </div>
          <p className="text-xs text-slate-500">
            Manage your Business Hub SaaS membership, automatic recurring mandate, billing dates, and invoices in INR (₹).
          </p>
        </div>

        <button
          onClick={loadSubscriptionData}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Status
        </button>
      </div>

      {/* Unified Multi-Role Notice */}
      <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <Layers className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold text-navy-950">One Unified Membership Across All Your Account Roles</p>
            <p className="text-slate-600 mt-0.5">
              Active roles covered by this single subscription:{' '}
              <span className="font-bold text-blue-800 capitalize">
                {(subState?.rolesCovered || user?.roles || ['member']).join(' • ')}
              </span>
            </p>
          </div>
        </div>
        {subState?.isAdminUnrestricted && (
          <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[11px] shrink-0">
            Admin Access Unrestricted
          </span>
        )}
      </div>

      {message && (
        <div
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-start gap-2.5 ${
            message.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Admin Unrestricted Card */}
      {subState?.isAdminUnrestricted && (
        <div className="bg-white rounded-3xl p-7 border border-emerald-200 shadow-sm space-y-2">
          <h3 className="text-lg font-extrabold text-navy-950 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            Administrator Unrestricted Access
          </h3>
          <p className="text-xs text-slate-600">
            Platform Administrator accounts enjoy permanent unrestricted access and never require a paid subscription.
          </p>
        </div>
      )}

      {/* ADMIN-GRANTED FREE STUDENT SUBSCRIPTION CARD */}
      {!subState?.isAdminUnrestricted && isFreeStudent && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-emerald-200 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-100 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-black text-navy-950 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-600" />
                  Student Subscription Status
                </h2>
                <span className="px-3 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-extrabold uppercase">
                  Active
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Policy Source: <span className="font-bold text-emerald-700 capitalize">{(studentAccess.policySource || '').replace(/_/g, ' ')}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100 space-y-1">
              <span className="text-[10px] font-extrabold uppercase text-slate-400">Subscription Type</span>
              <p className="font-black text-emerald-800 text-sm">Admin Granted – Free</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
              <span className="text-[10px] font-extrabold uppercase text-slate-400">Payment Required</span>
              <p className="font-black text-navy-950 text-sm">No</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
              <span className="text-[10px] font-extrabold uppercase text-slate-400">Access Status</span>
              <p className="font-black text-emerald-700 text-sm">{studentAccess.accessStatus || 'Active'}</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
              <span className="text-[10px] font-extrabold uppercase text-slate-400">Free Access Expiry</span>
              <p className="font-bold text-navy-950 text-sm">
                {studentAccess.isTemporary && studentAccess.freeExpiresAt
                  ? formatDate(studentAccess.freeExpiresAt)
                  : 'Permanent (Until Revoked)'}
              </p>
            </div>
          </div>

          {hasUsableSubscription && (
            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 text-xs text-blue-950 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-extrabold">Existing Paid Subscription / Recurring Mandate Notice</p>
                <p>
                  You also have a paid subscription record ({sub.razorpay?.subscriptionId || sub._id}) — Status:{' '}
                  <strong>{sub.status}</strong>, Auto-Renewal:{' '}
                  <strong>{sub.autoRenewEnabled ? 'Enabled' : 'Cancelled / Off'}</strong>. Admin-granted free access does not automatically alter your recurring mandate unless explicitly chosen.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TEMPORARY FREE ACCESS EXPIRED ALERT */}
      {!subState?.isAdminUnrestricted && studentAccess?.isTemporaryExpired && !hasUsableSubscription && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold">Temporary Free Access Expired</p>
            <p>
              Your Admin-granted temporary free student access expired on <strong>{formatDate(studentAccess.freeExpiresAt)}</strong>. Complete the standard ₹{pricing.introductoryPrice} subscription below to regain full access.
            </p>
          </div>
        </div>
      )}

      {/* ACTIVE / CANCELLED / FAILED SUBSCRIPTION DETAILS CARD */}
      {!subState?.isAdminUnrestricted && hasUsableSubscription && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-black text-navy-950">Business Hub SaaS Membership</h2>
                <span
                  className={`px-3 py-0.5 rounded-full text-[11px] font-extrabold uppercase border ${
                    STATUS_BADGE_MAP[sub.status] || 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {sub.status}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-extrabold uppercase">
                  {sub.billingPhase === 'introductory' ? 'Introductory 12-Month Period' : 'Monthly Recurring'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Subscription ID: <span className="font-mono font-bold text-slate-700">{sub._id}</span> • Razorpay Ref:{' '}
                <span className="font-mono font-bold text-slate-700">{sub.razorpay?.subscriptionId || 'N/A'}</span>
              </p>
            </div>

            {/* Cancellation / Reactivation Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {sub.status === 'Cancelled' ? (
                <button
                  type="button"
                  onClick={() => setReactivateModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-sm flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reactivate Auto-Renewal
                </button>
              ) : (
                sub.autoRenewEnabled && (
                  <button
                    type="button"
                    onClick={() => setCancelModalOpen(true)}
                    className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs flex items-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Cancel Automatic Renewal
                  </button>
                )
              )}
            </div>
          </div>

          {/* Alerts for Cancelled / Payment Failed / Expiring Soon */}
          {sub.status === 'Cancelled' && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-extrabold">
                  Automatic renewal is cancelled — No future recurring charges will be deducted.
                </p>
                <p>
                  Your already-paid membership remains <strong>100% active</strong> until{' '}
                  <strong>{formatDate(sub.cancellationEffectiveDate || sub.currentPeriodEnd)}</strong> (Cancellation Effective Date). You can reactivate automatic renewal anytime before expiry.
                </p>
              </div>
            </div>
          )}

          {(sub.status === 'Payment Failed' || sub.status === 'Renewal Pending') && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-extrabold">Renewal Payment Attention Required</p>
                <p>
                  {sub.lastFailureReason || 'A scheduled ₹99 monthly renewal payment failed or is awaiting confirmation.'}{' '}
                  {sub.gracePeriodEndsAt && (
                    <span>
                      Grace period access remains active until{' '}
                      <strong>{formatDate(sub.gracePeriodEndsAt)}</strong>.
                    </span>
                  )}
                </p>
              </div>
            </div>
          )}

          {/* Billing & Mandate Summary Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
              <p className="text-[10px] font-extrabold uppercase text-slate-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-teal-600" />
                Subscription Dates
              </p>
              <div>
                <span className="text-slate-400 block text-[10px]">Subscription Expiry (Paid Through)</span>
                <span className="font-extrabold text-navy-950 text-sm">
                  {formatDate(sub.currentPeriodEnd)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">
                  {sub.autoRenewEnabled ? 'Next Automatic Billing Date' : 'Cancellation Effective Date'}
                </span>
                <span className="font-bold text-slate-800">
                  {sub.autoRenewEnabled
                    ? formatDate(sub.nextBillingDate)
                    : formatDate(sub.cancellationEffectiveDate || sub.currentPeriodEnd)}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
              <p className="text-[10px] font-extrabold uppercase text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Current Plan &amp; Amount Paid
              </p>
              <div>
                <span className="text-slate-400 block text-[10px]">Current Plan</span>
                <span className="font-extrabold text-navy-950 text-sm">
                  ₹{sub.pricingSnapshot?.introductoryPrice} Intro ({sub.pricingSnapshot?.introductoryDurationMonths}m) → ₹{sub.pricingSnapshot?.monthlyRecurringPrice}/mo
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Total Amount Paid</span>
                <span className="font-bold text-emerald-700">
                  ₹{totalAmountPaid > 0 ? totalAmountPaid : sub.pricingSnapshot?.introductoryPrice} INR
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
              <p className="text-[10px] font-extrabold uppercase text-slate-400 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-blue-600" />
                Auto-Renewal &amp; Mandate Status
              </p>
              <div>
                <span className="text-slate-400 block text-[10px]">Auto-Renewal Status</span>
                <span className={`font-extrabold text-sm block ${sub.autoRenewEnabled ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {sub.autoRenewEnabled ? 'Active (Enabled)' : 'Cancelled / Disabled'}
                </span>
                <span className="font-mono text-[10px] text-slate-500 block truncate">
                  Ref: {sub.razorpay?.mandateId || sub.razorpay?.subscriptionId}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Consent Authorized On</span>
                <span className="font-bold text-emerald-700">
                  {sub.consent?.consentStatus === 'authorized'
                    ? `Authorized (${formatDate(sub.consent?.consentTimestamp)})`
                    : sub.consent?.consentStatus}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Optional Consent Banner When Admin Updates Future Recurring Price */}
      {!subState?.isAdminUnrestricted && hasUsableSubscription && availablePriceUpdate && (
        <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-extrabold">Updated Plan Pricing Available (Your Existing Rate Remains Protected)</p>
            <p className="text-indigo-800 mt-0.5">
              Your agreed recurring rate of <strong>₹{availablePriceUpdate.currentAgreedPrice}/month</strong> remains locked. If you wish to opt into the updated plan rate (<strong>₹{availablePriceUpdate.newPlanPrice}/{availablePriceUpdate.recurringIntervalMonths}m</strong>), you may explicitly re-authorize below.
            </p>
          </div>
          <button
            type="button"
            disabled={actionLoading}
            onClick={handleOptIntoUpdatedPrice}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shrink-0"
          >
            Consent &amp; Update Mandate
          </button>
        </div>
      )}

      {/* PRE-CHECKOUT SUBSCRIPTION SIGNUP + MANDATE AUTHORIZATION */}
      {!subState?.isAdminUnrestricted && !hasUsableSubscription && !shouldHidePaidSignupForFreeStudent && pricing && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6">
          {!pricing.isActive && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
              Subscriptions are temporarily paused by the platform administrator. New signups are currently disabled.
            </div>
          )}

          {sub?.status === 'Expired' && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold">Your Previous Subscription Expired</p>
                <p>
                  Your paid period and grace window ended on {formatDate(sub.gracePeriodEndsAt || sub.currentPeriodEnd)}. Subscribe below to restore full access.
                </p>
              </div>
            </div>
          )}

          {/* Pricing Highlights Banner */}
          <div className="rounded-3xl bg-gradient-to-br from-navy-950 via-navy-900 to-teal-900 text-white p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[11px] font-extrabold uppercase">
                  <Sparkles className="w-3.5 h-3.5" />
                  {pricing.planName}
                </span>
                {isPromoActive && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/25 text-emerald-200 border border-emerald-400/30 text-[10px] font-extrabold uppercase">
                    {pricing.promoSummary?.promoLabel}
                  </span>
                )}
              </div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                {isPromoActive && (
                  <span className="text-lg text-slate-400 line-through mr-2">₹{pricing.introductoryPrice}</span>
                )}
                ₹{effectiveIntroPrice}{' '}
                <span className="text-base font-bold text-teal-300">
                  for the first {pricing.introductoryDurationMonths} months
                </span>
              </h2>
              <p className="text-xs text-slate-200 leading-relaxed">
                {pricing.planDescription} Zero monthly deductions during the introductory {pricing.introductoryDurationMonths}-month period.
                {autoRecurringEnabled ? (
                  <>
                    {' '}Afterward, automatic billing continues at{' '}
                    <strong className="text-white">
                      ₹{pricing.monthlyRecurringPrice}/{pricing.recurringIntervalMonths} month(s)
                    </strong>{' '}
                    via your authorized Razorpay recurring mandate.
                  </>
                ) : (
                  ' Automatic recurring billing is currently disabled; access covers this paid introductory term.'
                )}
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm space-y-2.5 text-xs">
              <p className="font-extrabold uppercase text-[10px] tracking-wider text-amber-300">
                Dynamic Billing Schedule ({pricing.currency})
              </p>
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-slate-200">Due Today ({pricing.introductoryDurationMonths} Months)</span>
                <span className="font-black text-base text-white">₹{effectiveIntroPrice} {pricing.currency}</span>
              </div>
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-slate-200">Introductory Coverage Ends</span>
                <span className="font-bold text-teal-200">{formatDate(previewDates.introductoryEndAt)}</span>
              </div>
              {autoRecurringEnabled ? (
                <>
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="text-slate-200">First Auto-Debit After Intro</span>
                    <span className="font-bold text-teal-200">{formatDate(previewDates.firstRecurringBillingDate)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-200">Recurring Renewal Fee</span>
                    <span className="font-extrabold text-amber-300">
                      ₹{pricing.monthlyRecurringPrice} / {pricing.recurringIntervalMonths} month(s)
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-slate-200">Automatic Renewal</span>
                  <span className="font-extrabold text-amber-300">Disabled (One-Time)</span>
                </div>
              )}
            </div>
          </div>

          {/* Mandatory Disclosure & Cancellation Terms */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3 text-xs text-slate-700">
            <h3 className="font-extrabold text-navy-950 text-xs uppercase tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              Billing Terms &amp; Cancellation Policy
            </h3>
            <ul className="space-y-1.5 list-disc pl-5 leading-relaxed">
              <li>
                <strong>Introductory Period:</strong> You pay <strong>₹{effectiveIntroPrice} {pricing.currency}</strong> today covering{' '}
                {pricing.introductoryDurationMonths} full months ({formatDate(previewDates.introductoryStartAt)} to{' '}
                {formatDate(previewDates.introductoryEndAt)}). <strong>No monthly deductions occur during this introductory period.</strong>
              </li>
              {autoRecurringEnabled && (
                <li>
                  <strong>Automatic Renewals:</strong> Starting on{' '}
                  <strong>{formatDate(previewDates.firstRecurringBillingDate)}</strong>, Razorpay will automatically charge{' '}
                  <strong>₹{pricing.monthlyRecurringPrice} {pricing.currency} every {pricing.recurringIntervalMonths} month(s)</strong> using your authorized mandate (UPI AutoPay / Card / e-Mandate).
                </li>
              )}
              <li>
                <strong>How to Cancel Automatic Renewal:</strong> You can cancel auto-renewal anytime in one click from{' '}
                <em>Dashboard → Subscription &amp; Billing</em>. Cancellation stops all future Razorpay recurring debits while keeping your already-paid access active until expiry.
              </li>
              <li>
                <strong>Privacy &amp; Security:</strong> Card numbers and CVV are never stored by Business Hub. All payments &amp; mandates are secured by Razorpay.
              </li>
            </ul>
          </div>

          {/* Explicit Authorization Consent Form */}
          <form onSubmit={handleStartSubscription} className="space-y-4">
            <div className="space-y-3">
              <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-slate-200 hover:border-teal-300 cursor-pointer bg-white">
                <input
                  type="checkbox"
                  checked={pricingAccepted}
                  onChange={(e) => setPricingAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-teal-600"
                />
                <span className="text-xs text-slate-700">
                  I understand and accept the subscription pricing: <strong>₹{effectiveIntroPrice} for the first {pricing.introductoryDurationMonths} months</strong>
                  {autoRecurringEnabled && (
                    <>
                      , followed by <strong>₹{pricing.monthlyRecurringPrice}/{pricing.recurringIntervalMonths} month(s)</strong> automatically after {formatDate(previewDates.firstRecurringBillingDate)}
                    </>
                  )}
                  .
                </span>
              </label>

              <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-slate-200 hover:border-teal-300 cursor-pointer bg-white">
                <input
                  type="checkbox"
                  checked={billingTermsAccepted}
                  onChange={(e) => setBillingTermsAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-teal-600"
                />
                <span className="text-xs text-slate-700">
                  I agree to the billing terms, grace period policy ({pricing.gracePeriodDays || 7} days on failed renewal), and cancellation instructions.
                </span>
              </label>

              {autoRecurringEnabled && (
                <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-teal-200 bg-teal-50/40 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mandateAuthorized}
                    onChange={(e) => setMandateAuthorized(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded text-teal-600"
                  />
                  <span className="text-xs text-navy-950 font-semibold">
                    I explicitly authorize Business Hub and Razorpay to set up an automatic recurring payment mandate (UPI AutoPay / Card e-Mandate) for ₹{pricing.monthlyRecurringPrice}/{pricing.recurringIntervalMonths} month(s) starting after my introductory period.
                  </span>
                </label>
              )}
            </div>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Secured via Razorpay • {pricing.currency}
              </p>
              <button
                type="submit"
                disabled={
                  actionLoading ||
                  !pricing.isActive ||
                  !pricingAccepted ||
                  !billingTermsAccepted ||
                  (autoRecurringEnabled && !mandateAuthorized)
                }
                className="px-7 py-3.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs shadow-lg shadow-teal-600/20 disabled:opacity-45 disabled:cursor-not-allowed transition-all"
              >
                {actionLoading
                  ? 'Opening Razorpay Checkout...'
                  : autoRecurringEnabled
                  ? `Authorize Mandate & Pay ₹${effectiveIntroPrice} (${pricing.introductoryDurationMonths} Months)`
                  : `Pay ₹${effectiveIntroPrice} (${pricing.introductoryDurationMonths} Months)`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BILLING & TRANSACTION HISTORY */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-sm font-black text-navy-950 uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-4 h-4 text-teal-600" />
            Subscription Billing History
          </h3>
          <span className="text-xs font-bold text-slate-400">{transactions.length} Transaction(s)</span>
        </div>

        {transactions.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            No subscription billing transactions recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase text-slate-400">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Billing Stage</th>
                  <th className="py-3 px-4">Payment ID</th>
                  <th className="py-3 px-4">Method / Mandate</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <tr key={tx._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-600">{formatDate(tx.createdAt)}</td>
                    <td className="py-3 px-4 font-bold text-navy-950 capitalize">
                      {tx.billingStage === 'introductory'
                        ? 'Introductory (12 Months)'
                        : 'Monthly Auto-Renewal'}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                      {tx.razorpayPaymentId || 'N/A'}
                    </td>
                    <td className="py-3 px-4 text-[11px] text-slate-500 uppercase">
                      {tx.paymentMethod || 'Mandate'}
                    </td>
                    <td className="py-3 px-4 font-extrabold text-navy-950">₹{tx.amount} INR</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          tx.status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cancel Auto-Renewal Modal */}
      {cancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 space-y-4 shadow-2xl border border-slate-200">
            <h3 className="text-lg font-black text-navy-950 flex items-center gap-2">
              <XCircle className="w-5 h-5 text-rose-600" />
              Cancel Automatic Renewal
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Stopping automatic renewal cancels future Razorpay recurring charges immediately. Your already-paid access remains active until{' '}
              <strong>{formatDate(sub?.currentPeriodEnd)}</strong>.
            </p>
            <form onSubmit={handleConfirmCancel} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Optional Reason</label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Pausing recurring billing for now"
                  className="w-full p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
                >
                  Keep Auto-Renew
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
                >
                  {actionLoading ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reactivate Auto-Renewal Modal */}
      {reactivateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 space-y-4 shadow-2xl border border-slate-200">
            <h3 className="text-lg font-black text-navy-950 flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-teal-600" />
              Reactivate Automatic Renewal
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              No charge is due today. You will authorize a fresh recurring mandate for{' '}
              <strong>₹{sub?.pricingSnapshot?.monthlyRecurringPrice || pricing?.monthlyRecurringPrice}/month</strong>{' '}
              starting automatically on <strong>{formatDate(sub?.currentPeriodEnd)}</strong>.
            </p>
            <form onSubmit={handleReactivateRenewal} className="space-y-4 text-xs">
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-teal-50/70 border border-teal-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reactivateConsent}
                  onChange={(e) => setReactivateConsent(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-teal-600"
                />
                <span className="font-semibold text-navy-950">
                  I explicitly authorize Razorpay automatic monthly payments of ₹{sub?.pricingSnapshot?.monthlyRecurringPrice || pricing?.monthlyRecurringPrice}/month starting on {formatDate(sub?.currentPeriodEnd)}.
                </span>
              </label>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setReactivateModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading || !reactivateConsent}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold disabled:opacity-45"
                >
                  {actionLoading ? 'Authorizing...' : 'Authorize Mandate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
