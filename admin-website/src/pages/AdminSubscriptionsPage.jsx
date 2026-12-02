import React, { useState, useEffect, useMemo } from 'react';
import {
  CreditCard,
  TrendingUp,
  Users,
  Calendar,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  RefreshCw,
  Settings2,
  History,
  Search,
  ShieldCheck,
  Save,
  GraduationCap,
  Gift,
  RotateCcw,
} from 'lucide-react';
import { adminApi } from '../services/api';

const STATUS_COLORS = {
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Expiring Soon': 'bg-amber-50 text-amber-700 border-amber-200',
  'Renewal Pending': 'bg-sky-50 text-sky-700 border-sky-200',
  'Payment Failed': 'bg-rose-50 text-rose-700 border-rose-200',
  Cancelled: 'bg-slate-100 text-slate-700 border-slate-300',
  Expired: 'bg-red-50 text-red-700 border-red-200',
  Pending: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};

export const AdminSubscriptionsPage = () => {
  const [activeTab, setActiveTab] = useState('monitoring'); // 'monitoring' | 'pricing'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const [metrics, setMetrics] = useState({
    activeSubscriptions: 0,
    introductorySubscriptions: 0,
    monthlyRecurringSubscriptions: 0,
    upcomingRenewals: 0,
    successfulRenewalPayments: 0,
    failedRenewalPayments: 0,
    cancelledAutoRenewals: 0,
    expiredSubscriptions: 0,
    totalSubscriptionRevenue: 0,
    monthlyRecurringRevenue: 0,
  });
  const [subscriptions, setSubscriptions] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [pricingHistory, setPricingHistory] = useState([]);
  const [scheduledPricing, setScheduledPricing] = useState(null);
  const [activePricingConfig, setActivePricingConfig] = useState(null);
  const [isEditingPricing, setIsEditingPricing] = useState(false);
  const [confirmPricingModalOpen, setConfirmPricingModalOpen] = useState(false);

  // Filters for Monitoring
  const [subFilter, setSubFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Pricing Form
  const [pricingForm, setPricingForm] = useState({
    planName: 'Business Hub Complete Membership',
    planDescription: '',
    introductoryPrice: '',
    introductoryDurationMonths: '',
    monthlyRecurringPrice: '',
    recurringIntervalMonths: '',
    autoRecurringEnabled: true,
    currency: 'INR',
    isActive: true,
    effectiveDate: new Date().toISOString().slice(0, 16),
    promoEnabled: false,
    promoPrice: '',
    promoLabel: '',
    promoValidUntil: '',
    gracePeriodDays: 7,
    retryAttempts: 3,
    expiringSoonDays: 15,
    notes: '',
  });

  // Student Subscription Settings State
  const [studentPolicyData, setStudentPolicyData] = useState({
    globalStudentPolicy: 'paid',
    summary: {
      totalStudents: 0,
      freeStudentsCount: 0,
      individualFreeOverrides: 0,
      temporaryFreeOverrides: 0,
      activePaidStudentsCount: 0,
      paymentRequiredCount: 0,
    },
    students: [],
    policyAuditLogs: [],
  });
  const [studentSearch, setStudentSearch] = useState('');
  const [studentFilter, setStudentFilter] = useState('all'); // 'all' | 'free' | 'paid_active' | 'payment_required' | 'override'
  const [globalReason, setGlobalReason] = useState('');
  const [overrideModal, setOverrideModal] = useState(null); // student object
  const [overrideForm, setOverrideForm] = useState({
    policy: 'free',
    freeAccessType: 'permanent',
    expiresAt: '',
    reason: '',
    mandateHandling: 'keep_existing',
  });

  const loadOverview = async () => {
    try {
      setLoading(true);
      const [res, stuRes] = await Promise.all([
        adminApi.getSubscriptionsOverview(),
        adminApi.getStudentSubscriptionSettings(),
      ]);
      if (res.data?.success) {
        setMetrics(res.data.metrics || {});
        setSubscriptions(res.data.subscriptions || []);
        setTransactions(res.data.transactions || []);
        setPricingHistory(res.data.pricingHistory || []);
        setScheduledPricing(res.data.scheduledPricing || null);

        const cfg = res.data.pricingConfig;
        if (cfg) {
          setActivePricingConfig(cfg);
          setPricingForm((prev) => ({
            ...prev,
            planName: cfg.planName || 'Business Hub Complete Membership',
            planDescription: cfg.planDescription || '',
            introductoryPrice: cfg.introductoryPrice,
            introductoryDurationMonths: cfg.introductoryDurationMonths,
            monthlyRecurringPrice: cfg.monthlyRecurringPrice,
            recurringIntervalMonths: cfg.recurringIntervalMonths,
            autoRecurringEnabled: cfg.autoRecurringEnabled !== false,
            currency: cfg.currency || 'INR',
            isActive: cfg.isActive !== false,
            effectiveDate: cfg.effectiveDate
              ? new Date(cfg.effectiveDate).toISOString().slice(0, 16)
              : new Date().toISOString().slice(0, 16),
            promoEnabled: Boolean(cfg.promotionalPricing?.enabled),
            promoPrice: cfg.promotionalPricing?.promoPrice ?? '',
            promoLabel: cfg.promotionalPricing?.promoLabel || '',
            promoValidUntil: cfg.promotionalPricing?.validUntil
              ? new Date(cfg.promotionalPricing.validUntil).toISOString().slice(0, 16)
              : '',
            gracePeriodDays: cfg.gracePeriodDays ?? 7,
            retryAttempts: cfg.retryAttempts ?? 3,
            expiringSoonDays: cfg.expiringSoonDays ?? 15,
          }));
        }
      }
      if (stuRes.data?.success) {
        setStudentPolicyData(stuRes.data);
      }
    } catch (err) {
      setToast({ type: 'error', text: err.response?.data?.message || 'Failed to load subscription data.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleRequestPricingConfirm = (e) => {
    e.preventDefault();
    setConfirmPricingModalOpen(true);
  };

  const handleSavePricing = async () => {
    try {
      setSaving(true);
      const res = await adminApi.updateSubscriptionPricing({
        planName: pricingForm.planName,
        planDescription: pricingForm.planDescription,
        introductoryPrice: Number(pricingForm.introductoryPrice),
        introductoryDurationMonths: Number(pricingForm.introductoryDurationMonths),
        monthlyRecurringPrice: Number(pricingForm.monthlyRecurringPrice),
        recurringIntervalMonths: Number(pricingForm.recurringIntervalMonths),
        autoRecurringEnabled: Boolean(pricingForm.autoRecurringEnabled),
        currency: pricingForm.currency,
        isActive: Boolean(pricingForm.isActive),
        promotionalPricing: pricingForm.promoEnabled
          ? {
              enabled: true,
              promoPrice: Number(pricingForm.promoPrice),
              promoLabel: pricingForm.promoLabel,
              validUntil: pricingForm.promoValidUntil
                ? new Date(pricingForm.promoValidUntil).toISOString()
                : null,
            }
          : { enabled: false },
        gracePeriodDays: Number(pricingForm.gracePeriodDays),
        retryAttempts: Number(pricingForm.retryAttempts),
        expiringSoonDays: Number(pricingForm.expiringSoonDays),
        effectiveDate: new Date(pricingForm.effectiveDate).toISOString(),
        notes: pricingForm.notes,
      });

      if (res.data?.success) {
        setConfirmPricingModalOpen(false);
        setIsEditingPricing(false);
        setToast({ type: 'success', text: res.data.message });
        setPricingForm((prev) => ({ ...prev, notes: '' }));
        await loadOverview();
      }
    } catch (err) {
      setToast({ type: 'error', text: err.response?.data?.message || 'Error updating pricing.' });
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 4500);
    }
  };

  const handleRunSweep = async () => {
    try {
      setSaving(true);
      const res = await adminApi.runSubscriptionLifecycleSweep();
      setToast({ type: 'success', text: res.data?.message || 'Lifecycle sweep complete.' });
      await loadOverview();
    } catch (err) {
      setToast({ type: 'error', text: err.response?.data?.message || 'Lifecycle sweep failed.' });
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 4000);
    }
  };

  const handleGlobalStudentPolicyChange = async (nextPolicy) => {
    try {
      setSaving(true);
      const res = await adminApi.updateGlobalStudentPolicy({
        policy: nextPolicy,
        reason: globalReason.trim() || `Admin set Global Student Subscription Policy to ${nextPolicy.toUpperCase()}`,
      });
      if (res.data?.success) {
        setToast({ type: 'success', text: res.data.message });
        setGlobalReason('');
        await loadOverview();
      }
    } catch (err) {
      setToast({ type: 'error', text: err.response?.data?.message || 'Failed to update global student policy.' });
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 4500);
    }
  };

  const openStudentOverrideModal = (stu, defaultPolicy = 'free', defaultTemp = 'permanent') => {
    setOverrideModal(stu);
    const futureDefault = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
    setOverrideForm({
      policy: defaultPolicy,
      freeAccessType: defaultTemp,
      expiresAt: stu.freeExpiresAt ? new Date(stu.freeExpiresAt).toISOString().slice(0, 16) : futureDefault,
      reason: '',
      mandateHandling: stu.paidSubscription?.autoRenewEnabled ? '' : 'keep_existing',
    });
  };

  const handleSubmitStudentOverride = async (e) => {
    e.preventDefault();
    if (!overrideModal) return;

    const hasActiveMandate = Boolean(overrideModal.paidSubscription?.autoRenewEnabled);
    if (overrideForm.policy === 'free' && hasActiveMandate && !overrideForm.mandateHandling) {
      setToast({
        type: 'error',
        text: 'This student has an active recurring mandate. Explicitly choose whether to keep or cancel auto-renewal.',
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }

    try {
      setSaving(true);
      const res = await adminApi.setStudentPolicyOverride({
        userId: overrideModal._id,
        policy: overrideForm.policy,
        freeAccessType: overrideForm.freeAccessType,
        expiresAt:
          overrideForm.policy === 'free' && overrideForm.freeAccessType === 'temporary' && overrideForm.expiresAt
            ? new Date(overrideForm.expiresAt).toISOString()
            : null,
        reason: overrideForm.reason,
        mandateHandling: overrideForm.mandateHandling || 'keep_existing',
      });
      if (res.data?.success) {
        setOverrideModal(null);
        setToast({ type: 'success', text: res.data.message });
        await loadOverview();
      }
    } catch (err) {
      setToast({ type: 'error', text: err.response?.data?.message || 'Failed to save student policy override.' });
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 4500);
    }
  };

  const handleRevokeStudentOverride = async (stu) => {
    try {
      setSaving(true);
      const res = await adminApi.revokeStudentPolicyOverride(
        stu._id,
        'Admin revoked individual override to restore global/standard policy.'
      );
      if (res.data?.success) {
        setToast({ type: 'success', text: res.data.message });
        await loadOverview();
      }
    } catch (err) {
      setToast({ type: 'error', text: err.response?.data?.message || 'Failed to revoke override.' });
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 4000);
    }
  };

  const filteredStudents = useMemo(() => {
    return (studentPolicyData.students || []).filter((stu) => {
      if (studentFilter === 'free' && stu.effectivePolicy !== 'free') return false;
      if (studentFilter === 'override' && !stu.override) return false;
      if (studentFilter === 'paid_active' && !(stu.paidSubscription && stu.hasAccess && stu.effectivePolicy === 'paid')) return false;
      if (studentFilter === 'payment_required' && !stu.paymentRequired) return false;

      if (studentSearch.trim()) {
        const q = studentSearch.toLowerCase();
        return (
          (stu.fullName || '').toLowerCase().includes(q) ||
          (stu.email || '').toLowerCase().includes(q) ||
          (stu._id || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [studentPolicyData.students, studentFilter, studentSearch]);

  const filteredSubscriptions = useMemo(() => {
    return subscriptions.filter((s) => {
      if (subFilter === 'active' && !['Active', 'Expiring Soon'].includes(s.status)) return false;
      if (subFilter === 'introductory' && s.billingPhase !== 'introductory') return false;
      if (subFilter === 'recurring' && s.billingPhase !== 'recurring') return false;
      if (subFilter === 'failed' && !['Payment Failed', 'Renewal Pending'].includes(s.status)) return false;
      if (subFilter === 'cancelled' && s.status !== 'Cancelled') return false;
      if (subFilter === 'expired' && s.status !== 'Expired') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          (s.userName || '').toLowerCase().includes(q) ||
          (s.userEmail || '').toLowerCase().includes(q) ||
          (s._id || '').toLowerCase().includes(q) ||
          (s.razorpay?.subscriptionId || '').toLowerCase().includes(q) ||
          (s.razorpay?.lastPaymentId || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [subscriptions, subFilter, searchQuery]);

  const formatDate = (iso) => {
    if (!iso) return 'N/A';
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <div className="space-y-6 pb-12">
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 ${
            toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white text-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-200/80">
            <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
            SaaS Subscription &amp; Recurring Billing Management
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Subscription Monitoring &amp; Pricing Rules
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
            Monitor Razorpay automatic recurring mandates, introductory 12-month memberships (₹99), monthly renewals (₹99/mo), failed retries, and future pricing settings.
          </p>
        </div>

        <div className="flex flex-col items-start lg:items-end gap-3 shrink-0">
          <button
            onClick={handleRunSweep}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-200 flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${saving ? 'animate-spin' : ''}`} />
            <span>Run Lifecycle Sweep</span>
          </button>
          <div className="flex flex-wrap sm:flex-nowrap items-center p-1.5 rounded-xl bg-slate-100 border border-slate-200/80 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('monitoring')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                activeTab === 'monitoring' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monitoring &amp; Revenue
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pricing')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                activeTab === 'pricing' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pricing Config
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('students')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                activeTab === 'students' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Student Settings
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: MONITORING & SUBSCRIBERS */}
      {activeTab === 'monitoring' && (
        <div className="space-y-6">
          {/* All 10 Monitoring KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <KpiCard label="Active Subscriptions" value={metrics.activeSubscriptions} tone="emerald" icon={CheckCircle2} />
            <KpiCard label="Introductory (12m ₹99)" value={metrics.introductorySubscriptions} tone="indigo" icon={Clock} />
            <KpiCard label="Monthly Recurring (₹99/mo)" value={metrics.monthlyRecurringSubscriptions} tone="blue" icon={RefreshCw} />
            <KpiCard label="Upcoming Renewals (30d)" value={metrics.upcomingRenewals} tone="amber" icon={Calendar} />
            <KpiCard label="Successful Renewals" value={metrics.successfulRenewalPayments} tone="teal" icon={TrendingUp} />
            <KpiCard label="Failed Renewals" value={metrics.failedRenewalPayments} tone="rose" icon={AlertTriangle} />
            <KpiCard label="Cancelled Auto-Renewals" value={metrics.cancelledAutoRenewals} tone="slate" icon={XCircle} />
            <KpiCard label="Expired Subscriptions" value={metrics.expiredSubscriptions} tone="red" icon={XCircle} />
            <KpiCard
              label="Total Sub Revenue"
              value={`₹${Number(metrics.totalSubscriptionRevenue || 0).toLocaleString('en-IN')}`}
              tone="emerald"
              icon={CreditCard}
            />
            <KpiCard
              label="Monthly Recurring Revenue"
              value={`₹${Number(metrics.monthlyRecurringRevenue || 0).toLocaleString('en-IN')}`}
              tone="indigo"
              icon={TrendingUp}
            />
          </div>

          {/* Subscribers Monitoring Table */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'all', label: 'All Subscribers' },
                  { key: 'active', label: 'Active' },
                  { key: 'introductory', label: 'Introductory' },
                  { key: 'recurring', label: 'Monthly Recurring' },
                  { key: 'failed', label: 'Failed / Pending' },
                  { key: 'cancelled', label: 'Cancelled' },
                  { key: 'expired', label: 'Expired' },
                ].map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setSubFilter(f.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                      subFilter === f.key
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search user, sub ID, payment ID..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase text-slate-400">
                  <tr>
                    <th className="py-3.5 px-5">User</th>
                    <th className="py-3.5 px-4">Amount &amp; Phase</th>
                    <th className="py-3.5 px-4">Next Billing / Paid Until</th>
                    <th className="py-3.5 px-4">Subscription ID</th>
                    <th className="py-3.5 px-4">Last Payment ID</th>
                    <th className="py-3.5 px-4">Auto-Renew / Consent</th>
                    <th className="py-3.5 px-5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Loading subscriber records...
                      </td>
                    </tr>
                  ) : filteredSubscriptions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        No subscriptions match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredSubscriptions.map((s) => (
                      <tr key={s._id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-slate-900">{s.userName || 'Member'}</p>
                          <p className="text-[11px] text-slate-500">{s.userEmail}</p>
                          <p className="text-[10px] text-indigo-600 font-semibold capitalize">
                            {(s.rolesSnapshot || []).join(', ')}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-extrabold text-slate-900">
                            ₹
                            {s.billingPhase === 'introductory'
                              ? s.pricingSnapshot?.introductoryPrice ?? 99
                              : s.pricingSnapshot?.monthlyRecurringPrice ?? 99}{' '}
                            INR
                          </p>
                          <p className="text-[11px] text-slate-500 capitalize">
                            {s.billingPhase === 'introductory' ? 'Intro (12m)' : 'Monthly Recurring'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-800">{formatDate(s.nextBillingDate || s.currentPeriodEnd)}</p>
                          <p className="text-[11px] text-slate-400">Paid thru: {formatDate(s.currentPeriodEnd)}</p>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                          <p>{s._id}</p>
                          <p className="text-[10px] text-slate-400">{s.razorpay?.subscriptionId || 'N/A'}</p>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                          {s.razorpay?.lastPaymentId || 'Pending'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${
                              s.autoRenewEnabled
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {s.autoRenewEnabled ? 'AUTO-RENEW ON' : 'OFF'}
                          </span>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Consent: {s.consent?.consentStatus || 'N/A'}
                          </p>
                        </td>
                        <td className="py-3.5 px-5">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border ${
                              STATUS_COLORS[s.status] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Billing Transactions Ledger */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                Subscription Billing &amp; Renewal Ledger ({transactions.length})
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase text-slate-400">
                  <tr>
                    <th className="py-3 px-5">Billing Date</th>
                    <th className="py-3 px-4">User ID</th>
                    <th className="py-3 px-4">Stage</th>
                    <th className="py-3 px-4">Subscription ID</th>
                    <th className="py-3 px-4">Payment ID</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No billing events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((t) => (
                      <tr key={t._id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 text-slate-600">{formatDate(t.createdAt)}</td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600">{t.userId}</td>
                        <td className="py-3 px-4 font-bold text-slate-800 capitalize">
                          {t.billingStage === 'introductory' ? 'Intro (12 Months)' : 'Monthly Renewal'}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                          {t.razorpaySubscriptionId || t.subscriptionId}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                          {t.razorpayPaymentId || 'N/A'}
                        </td>
                        <td className="py-3 px-4 font-extrabold text-slate-900">
                          ₹{t.amount} {t.currency}
                        </td>
                        <td className="py-3 px-5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                              t.status === 'paid'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ADMIN PRICING CONFIGURATION & HISTORY */}
      {activeTab === 'pricing' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">Existing Subscribers Protection Guarantee</p>
              <p className="text-indigo-800 mt-0.5">
                Updating pricing only affects new signups on or after the Pricing Effective Date. Existing paid periods and active recurring mandates stay locked on their agreed terms unless explicit renewed consent is given.
              </p>
            </div>
          </div>

          {scheduledPricing && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <strong>Scheduled Upcoming Pricing:</strong> {scheduledPricing.planName} — Intro ₹{scheduledPricing.introductoryPrice} ({scheduledPricing.introductoryDurationMonths}m) → Recurring ₹{scheduledPricing.monthlyRecurringPrice}/{scheduledPricing.recurringIntervalMonths}m, effective{' '}
              <strong>{new Date(scheduledPricing.effectiveDate).toLocaleString('en-IN')}</strong>.
            </div>
          )}

          {/* Current Active Plan Overview Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-black text-slate-900">
                    {activePricingConfig?.planName || 'Subscription Plan'}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      activePricingConfig?.isActive !== false
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {activePricingConfig?.isActive !== false ? 'Plan Active' : 'Plan Deactivated'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-extrabold">
                    v{activePricingConfig?.version || 1} • {activePricingConfig?.currency || 'INR'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {activePricingConfig?.planDescription || 'Platform-wide membership plan'}
                </p>
              </div>

              {!isEditingPricing ? (
                <button
                  type="button"
                  onClick={() => setIsEditingPricing(true)}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm shrink-0 flex items-center gap-1.5"
                >
                  <Settings2 className="w-4 h-4" />
                  Edit Pricing
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsEditingPricing(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 shrink-0"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">First-Year Price</span>
                <span className="text-lg font-black text-slate-900">
                  ₹{activePricingConfig?.introductoryPrice ?? '—'}
                </span>
                {activePricingConfig?.promotionalPricing?.enabled && (
                  <span className="block text-[10px] font-bold text-emerald-700">
                    Promo: ₹{activePricingConfig.promotionalPricing.promoPrice}
                  </span>
                )}
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">First-Year Duration</span>
                <span className="text-lg font-black text-slate-900">
                  {activePricingConfig?.introductoryDurationMonths ?? '—'} mo
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Monthly Renewal</span>
                <span className="text-lg font-black text-slate-900">
                  ₹{activePricingConfig?.monthlyRecurringPrice ?? '—'}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Billing Interval</span>
                <span className="text-lg font-black text-slate-900">
                  {activePricingConfig?.recurringIntervalMonths ?? '—'} mo
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Auto Renewal</span>
                <span
                  className={`text-sm font-black block mt-1 ${
                    activePricingConfig?.autoRecurringEnabled !== false ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {activePricingConfig?.autoRecurringEnabled !== false ? 'Enabled' : 'Disabled'}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Effective Date</span>
                <span className="text-xs font-bold text-slate-800 block mt-1">
                  {formatDate(activePricingConfig?.effectiveDate)}
                </span>
              </div>
            </div>
          </div>

          {isEditingPricing && (
            <form
              onSubmit={handleRequestPricingConfirm}
              className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-200 shadow-sm space-y-6"
            >
              <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                    <Settings2 className="w-5 h-5 text-indigo-600" />
                    Edit Subscription Pricing Configuration
                  </h2>
                  <p className="text-xs text-slate-500">
                    All prices are stored dynamically in SubscriptionPlan and synced to Razorpay Plans.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-extrabold">
                  {pricingForm.currency}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Subscription Plan Name *</label>
                  <input
                    type="text"
                    required
                    value={pricingForm.planName}
                    onChange={(e) => setPricingForm({ ...pricingForm, planName: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Plan Description *</label>
                  <input
                    type="text"
                    required
                    value={pricingForm.planDescription}
                    onChange={(e) => setPricingForm({ ...pricingForm, planDescription: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    First-Year Introductory Price (₹ INR) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={pricingForm.introductoryPrice}
                    onChange={(e) => setPricingForm({ ...pricingForm, introductoryPrice: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Introductory Duration (Months) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={pricingForm.introductoryDurationMonths}
                    onChange={(e) => setPricingForm({ ...pricingForm, introductoryDurationMonths: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Monthly Recurring Price (₹ INR) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={pricingForm.monthlyRecurringPrice}
                    onChange={(e) => setPricingForm({ ...pricingForm, monthlyRecurringPrice: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Billing Interval (Months) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={pricingForm.recurringIntervalMonths}
                    onChange={(e) => setPricingForm({ ...pricingForm, recurringIntervalMonths: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Currency *</label>
                  <select
                    value={pricingForm.currency}
                    onChange={(e) => setPricingForm({ ...pricingForm, currency: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 font-bold bg-white"
                  >
                    <option value="INR">INR (₹ Indian Rupee)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Pricing Effective Date *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={pricingForm.effectiveDate}
                    onChange={(e) => setPricingForm({ ...pricingForm, effectiveDate: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 font-bold"
                  />
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div>
                    <span className="font-bold text-slate-800 block">Automatic Recurring Payment</span>
                    <span className="text-[11px] text-slate-500">Enable recurring auto-renewal mandate</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={pricingForm.autoRecurringEnabled}
                    onChange={(e) => setPricingForm({ ...pricingForm, autoRecurringEnabled: e.target.checked })}
                    className="w-5 h-5 rounded text-indigo-600"
                  />
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div>
                    <span className="font-bold text-slate-800 block">Plan Activation Status</span>
                    <span className="text-[11px] text-slate-500">Allow new subscription signups</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={pricingForm.isActive}
                    onChange={(e) => setPricingForm({ ...pricingForm, isActive: e.target.checked })}
                    className="w-5 h-5 rounded text-indigo-600"
                  />
                </div>
              </div>

              {/* Optional Promotional Pricing */}
              <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-extrabold text-emerald-950 uppercase text-[11px]">Optional Promotional Pricing</p>
                    <p className="text-[11px] text-emerald-700">Offer a discounted first-year introductory rate</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={pricingForm.promoEnabled}
                    onChange={(e) => setPricingForm({ ...pricingForm, promoEnabled: e.target.checked })}
                    className="w-5 h-5 rounded text-emerald-600"
                  />
                </div>

                {pricingForm.promoEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block font-bold text-slate-700 uppercase mb-1">Promo Price (₹ INR) *</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={pricingForm.promoPrice}
                        onChange={(e) => setPricingForm({ ...pricingForm, promoPrice: e.target.value })}
                        className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 uppercase mb-1">Promo Label</label>
                      <input
                        type="text"
                        value={pricingForm.promoLabel}
                        onChange={(e) => setPricingForm({ ...pricingForm, promoLabel: e.target.value })}
                        placeholder="e.g. Launch Offer"
                        className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 uppercase mb-1">Valid Until (Optional)</label>
                      <input
                        type="datetime-local"
                        value={pricingForm.promoValidUntil}
                        onChange={(e) => setPricingForm({ ...pricingForm, promoValidUntil: e.target.value })}
                        className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="text-xs">
                <label className="block font-bold text-slate-700 uppercase mb-1">Reason for Pricing Change *</label>
                <input
                  type="text"
                  required
                  value={pricingForm.notes}
                  onChange={(e) => setPricingForm({ ...pricingForm, notes: e.target.value })}
                  placeholder="Document reason for pricing configuration update..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditingPricing(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md flex items-center gap-2 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  Save Changes
                </button>
              </div>
            </form>
          )}

          {/* Pricing History & Audit Trail */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-600" />
                Pricing History &amp; Audit Trail ({pricingHistory.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase text-slate-400">
                  <tr>
                    <th className="py-3 px-5">Version</th>
                    <th className="py-3 px-4">Introductory (Prev → New)</th>
                    <th className="py-3 px-4">Recurring (Prev → New)</th>
                    <th className="py-3 px-4">Auto-Renew / Promo</th>
                    <th className="py-3 px-4">Effective Date</th>
                    <th className="py-3 px-4">Changed By</th>
                    <th className="py-3 px-5">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pricingHistory.map((h) => (
                    <tr key={h._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 font-extrabold text-indigo-700">
                        v{h.version}
                        <span className="block text-[10px] text-slate-400 font-normal truncate max-w-[140px]">
                          {h.planName}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {h.previousIntroductoryPrice != null && (
                          <span className="text-slate-400 line-through mr-1.5">₹{h.previousIntroductoryPrice}</span>
                        )}
                        ₹{h.introductoryPrice} / {h.introductoryDurationMonths}m
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {h.previousMonthlyRecurringPrice != null && (
                          <span className="text-slate-400 line-through mr-1.5">₹{h.previousMonthlyRecurringPrice}</span>
                        )}
                        ₹{h.monthlyRecurringPrice} / {h.recurringIntervalMonths}m
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            h.autoRecurringEnabled !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {h.autoRecurringEnabled !== false ? 'Auto-Renew' : 'One-Time'}
                        </span>
                        {h.promotionalPricing?.enabled && (
                          <span className="block text-[10px] text-emerald-700 font-bold mt-0.5">
                            Promo: ₹{h.promotionalPricing.promoPrice}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{formatDate(h.effectiveDate)}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {h.changedByName || h.changedBy}
                        <span className="block text-[10px] text-slate-400">
                          {new Date(h.changedAt).toLocaleString('en-IN')}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-slate-500">{h.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pricing Change Confirmation Modal */}
          {confirmPricingModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
              <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 space-y-4 shadow-2xl border border-slate-200">
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-500" />
                  Confirm Subscription Pricing Update
                </h3>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  <p>
                    <strong>Plan:</strong> {pricingForm.planName}
                  </p>
                  <p>
                    <strong>Introductory:</strong> ₹{activePricingConfig?.introductoryPrice} →{' '}
                    <span className="font-bold text-indigo-700">₹{pricingForm.introductoryPrice}</span> ({pricingForm.introductoryDurationMonths} months)
                  </p>
                  <p>
                    <strong>Monthly Recurring:</strong> ₹{activePricingConfig?.monthlyRecurringPrice} →{' '}
                    <span className="font-bold text-indigo-700">₹{pricingForm.monthlyRecurringPrice}</span> / {pricingForm.recurringIntervalMonths} month(s)
                  </p>
                  <p>
                    <strong>Auto-Renewal:</strong> {pricingForm.autoRecurringEnabled ? 'Enabled' : 'Disabled'} •{' '}
                    <strong>Plan Status:</strong> {pricingForm.isActive ? 'Active' : 'Inactive'}
                  </p>
                  {pricingForm.promoEnabled && (
                    <p>
                      <strong>Promotional Rate:</strong> ₹{pricingForm.promoPrice} ({pricingForm.promoLabel || 'Promo'})
                    </p>
                  )}
                  <p>
                    <strong>Effective Date:</strong> {new Date(pricingForm.effectiveDate).toLocaleString('en-IN')}
                  </p>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Existing paid periods and authorized recurring mandates will NOT be altered silently. Only new signups starting on or after the effective date will receive this pricing.
                </p>
                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setConfirmPricingModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-xs text-slate-600"
                  >
                    Review
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSavePricing}
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Confirm & Save Pricing'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STUDENT SUBSCRIPTION SETTINGS */}
      {activeTab === 'students' && (
        <div className="space-y-6">
          {/* Student Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <KpiCard label="Total Students" value={studentPolicyData.summary?.totalStudents || 0} tone="indigo" icon={GraduationCap} />
            <KpiCard label="Free Access Students" value={studentPolicyData.summary?.freeStudentsCount || 0} tone="emerald" icon={Gift} />
            <KpiCard label="Individual Overrides" value={studentPolicyData.summary?.individualFreeOverrides || 0} tone="teal" icon={ShieldCheck} />
            <KpiCard label="Active Paid Students" value={studentPolicyData.summary?.activePaidStudentsCount || 0} tone="blue" icon={CreditCard} />
            <KpiCard label="Payment Required" value={studentPolicyData.summary?.paymentRequiredCount || 0} tone="amber" icon={AlertTriangle} />
          </div>

          {/* Global Student Subscription Control Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-5">
            <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-indigo-600" />
                  Global Student Subscription Policy
                </h2>
                <p className="text-xs text-slate-500">
                  Policy priority order: 1) Individual Student Override → 2) Global Student Policy → 3) Standard Paid Policy (₹99/12m then ₹99/mo).
                </p>
              </div>
              <span
                className={`px-3.5 py-1 rounded-full text-xs font-extrabold uppercase ${
                  studentPolicyData.globalStudentPolicy === 'free'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-indigo-100 text-indigo-800'
                }`}
              >
                Current Default: {studentPolicyData.globalStudentPolicy === 'free' ? 'Option A — Free' : 'Option B — Paid'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                className={`p-5 rounded-2xl border-2 transition-all space-y-3 ${
                  studentPolicyData.globalStudentPolicy === 'free'
                    ? 'border-emerald-500 bg-emerald-50/40'
                    : 'border-slate-200 bg-slate-50/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                    Option A
                  </span>
                  {studentPolicyData.globalStudentPolicy === 'free' && (
                    <span className="text-[11px] font-extrabold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Active Default
                    </span>
                  )}
                </div>
                <h3 className="text-base font-black text-slate-900">Free Subscription for Students</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Students gain immediate access marked <strong>Admin Granted – Free</strong> without making a payment, creating fake transactions, or setting up Razorpay recurring mandates. Existing paid mandates are left untouched unless managed individually.
                </p>
                <button
                  type="button"
                  disabled={saving || studentPolicyData.globalStudentPolicy === 'free'}
                  onClick={() => handleGlobalStudentPolicyChange('free')}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs disabled:opacity-45"
                >
                  Enable Global Free Subscription
                </button>
              </div>

              <div
                className={`p-5 rounded-2xl border-2 transition-all space-y-3 ${
                  studentPolicyData.globalStudentPolicy === 'paid'
                    ? 'border-indigo-500 bg-indigo-50/40'
                    : 'border-slate-200 bg-slate-50/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-indigo-700 bg-indigo-100 px-2.5 py-0.5 rounded-full">
                    Option B
                  </span>
                  {studentPolicyData.globalStudentPolicy === 'paid' && (
                    <span className="text-[11px] font-extrabold text-indigo-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Active Default
                    </span>
                  )}
                </div>
                <h3 className="text-base font-black text-slate-900">Paid Subscription Required</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Standard pricing applies (₹99 first 12 months, then ₹99/month with user mandate authorization). Switching from Free to Paid notifies un-subscribed students to pay — never auto-charges them.
                </p>
                <button
                  type="button"
                  disabled={saving || studentPolicyData.globalStudentPolicy === 'paid'}
                  onClick={() => handleGlobalStudentPolicyChange('paid')}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs disabled:opacity-45"
                >
                  Require Paid Subscription Globally
                </button>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 uppercase mb-1">
                Audit Reason for Policy Switch (Optional)
              </label>
              <input
                type="text"
                value={globalReason}
                onChange={(e) => setGlobalReason(e.target.value)}
                placeholder="e.g. Scholarship semester access enabled / Standard billing resumed"
                className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Individual Student Overrides & Directory */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'all', label: 'All Students' },
                  { key: 'free', label: 'Free Access' },
                  { key: 'override', label: 'With Override' },
                  { key: 'paid_active', label: 'Paid Subscribers' },
                  { key: 'payment_required', label: 'Payment Required' },
                ].map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setStudentFilter(f.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                      studentFilter === f.key
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search student name or email..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase text-slate-400">
                  <tr>
                    <th className="py-3.5 px-5">Student</th>
                    <th className="py-3.5 px-4">Effective Policy &amp; Source</th>
                    <th className="py-3.5 px-4">Free Access Term</th>
                    <th className="py-3.5 px-4">Paid Sub / Mandate</th>
                    <th className="py-3.5 px-5 text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        No matching student records found.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((stu) => (
                      <tr key={stu._id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-slate-900">{stu.fullName}</p>
                          <p className="text-[11px] text-slate-500">{stu.email}</p>
                          <p className="text-[10px] text-indigo-600 font-semibold capitalize">
                            {(stu.roles || []).join(', ')}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                              stu.effectivePolicy === 'free'
                                ? 'bg-emerald-100 text-emerald-800'
                                : stu.hasAccess
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {stu.subscriptionTypeLabel}
                          </span>
                          <p className="text-[10px] text-slate-400 mt-1 capitalize">
                            Source: {(stu.policySource || '').replace(/_/g, ' ')}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          {stu.effectivePolicy === 'free' ? (
                            stu.isTemporary ? (
                              <div>
                                <span className="font-bold text-amber-700">Temporary</span>
                                <span className="block text-[10px] text-slate-500">
                                  Expires: {formatDate(stu.freeExpiresAt)}
                                </span>
                              </div>
                            ) : (
                              <span className="font-bold text-emerald-700">Permanent (Until Revoked)</span>
                            )
                          ) : stu.isTemporaryExpired ? (
                            <span className="text-[11px] font-bold text-rose-600">
                              Temp Free Expired ({formatDate(stu.freeExpiresAt)})
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          {stu.paidSubscription ? (
                            <div className="space-y-0.5">
                              <span className="font-bold text-slate-800">
                                {stu.paidSubscription.status} (₹{stu.paidSubscription.amountPaid})
                              </span>
                              <span className="block text-[10px] text-slate-500">
                                Auto-Renew: {stu.paidSubscription.autoRenewEnabled ? 'ON' : 'OFF'}
                              </span>
                              <span className="block font-mono text-[10px] text-slate-400">
                                {stu.paidSubscription.razorpaySubscriptionId || stu.paidSubscription._id}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400">No Paid Sub</span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openStudentOverrideModal(stu, 'free', 'permanent')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px]"
                            >
                              Grant Free
                            </button>
                            <button
                              type="button"
                              onClick={() => openStudentOverrideModal(stu, 'free', 'temporary')}
                              className="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 font-bold text-[11px]"
                            >
                              Temp Free
                            </button>
                            <button
                              type="button"
                              onClick={() => openStudentOverrideModal(stu, 'paid', 'permanent')}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px]"
                            >
                              Set Paid
                            </button>
                            {stu.override && stu.override.status !== 'revoked' && (
                              <button
                                type="button"
                                onClick={() => handleRevokeStudentOverride(stu)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" /> Revoke
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Student Policy Audit Trail */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-600" />
                Student Subscription Policy Audit Logs ({studentPolicyData.policyAuditLogs?.length || 0})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase text-slate-400">
                  <tr>
                    <th className="py-3 px-5">Timestamp</th>
                    <th className="py-3 px-4">Admin</th>
                    <th className="py-3 px-4">Scope / Student</th>
                    <th className="py-3 px-4">Previous → New Policy</th>
                    <th className="py-3 px-4">Mandate Handling</th>
                    <th className="py-3 px-5">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(studentPolicyData.policyAuditLogs || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No student policy changes audited yet.
                      </td>
                    </tr>
                  ) : (
                    (studentPolicyData.policyAuditLogs || []).map((log) => (
                      <tr key={log._id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 text-slate-500">
                          {new Date(log.timestamp).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-800">
                          {log.adminName}
                          <span className="block font-mono text-[10px] text-slate-400">{log.adminId}</span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-700 capitalize">
                          {log.scope}: {log.targetUserName || 'All Students'}
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-slate-500">{log.previousPolicy}</span>
                          <span className="mx-1.5 text-slate-400">→</span>
                          <span className="font-bold text-indigo-700">{log.newPolicy}</span>
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600">
                          {log.mandateActionTaken ? log.mandateActionTaken.replace(/_/g, ' ') : '—'}
                        </td>
                        <td className="py-3 px-5 text-slate-500">{log.reason}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Individual Student Override Modal */}
      {overrideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 space-y-5 shadow-2xl border border-slate-200">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-lg font-black text-slate-900">
                Manage Subscription Policy — {overrideModal.fullName}
              </h3>
              <p className="text-xs text-slate-500">{overrideModal.email}</p>
            </div>

            <form onSubmit={handleSubmitStudentOverride} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Subscription Policy</label>
                <select
                  value={overrideForm.policy}
                  onChange={(e) => setOverrideForm({ ...overrideForm, policy: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-bold"
                >
                  <option value="free">Admin Granted — Free Subscription</option>
                  <option value="paid">Paid Subscription Required (₹99/12m then ₹99/mo)</option>
                </select>
              </div>

              {overrideForm.policy === 'free' && (
                <div className="space-y-3 p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200">
                  <div>
                    <label className="block font-bold text-slate-700 uppercase mb-1">Free Access Duration</label>
                    <select
                      value={overrideForm.freeAccessType}
                      onChange={(e) => setOverrideForm({ ...overrideForm, freeAccessType: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-bold"
                    >
                      <option value="permanent">Permanent Free Access (Until Revoked)</option>
                      <option value="temporary">Temporary Free Access (With Expiry Date)</option>
                    </select>
                  </div>

                  {overrideForm.freeAccessType === 'temporary' && (
                    <div>
                      <label className="block font-bold text-slate-700 uppercase mb-1">
                        Free Access Expiry Date &amp; Time *
                      </label>
                      <input
                        type="datetime-local"
                        required
                        value={overrideForm.expiresAt}
                        onChange={(e) => setOverrideForm({ ...overrideForm, expiresAt: e.target.value })}
                        className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-bold"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Explicit Mandate Choice if Paid Student with Active Auto-Renew is Granted Free Access */}
              {overrideForm.policy === 'free' && overrideModal.paidSubscription?.autoRenewEnabled && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
                  <p className="font-extrabold text-amber-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    Existing Paid Recurring Mandate Detected
                  </p>
                  <p className="text-[11px] text-amber-800">
                    Subscription <span className="font-mono font-bold">{overrideModal.paidSubscription.razorpaySubscriptionId}</span> has Auto-Renewal ON (Next billing:{' '}
                    {formatDate(overrideModal.paidSubscription.nextBillingDate)}). Choose explicitly how to handle this mandate:
                  </p>
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                    <input
                      type="radio"
                      name="mandateHandling"
                      value="keep_existing"
                      checked={overrideForm.mandateHandling === 'keep_existing'}
                      onChange={(e) => setOverrideForm({ ...overrideForm, mandateHandling: e.target.value })}
                    />
                    Keep existing paid recurring mandate intact (Do NOT cancel)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-rose-700">
                    <input
                      type="radio"
                      name="mandateHandling"
                      value="cancel_auto_renewal"
                      checked={overrideForm.mandateHandling === 'cancel_auto_renewal'}
                      onChange={(e) => setOverrideForm({ ...overrideForm, mandateHandling: e.target.value })}
                    />
                    Cancel future automatic renewal via Razorpay (Preserve already-paid term)
                  </label>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Audit Reason / Notes</label>
                <input
                  type="text"
                  value={overrideForm.reason}
                  onChange={(e) => setOverrideForm({ ...overrideForm, reason: e.target.value })}
                  placeholder="Document reason for audit log..."
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setOverrideModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Applying Policy...' : 'Save Student Policy'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const KpiCard = ({ label, value, tone = 'indigo', icon: Icon }) => {
  const toneMap = {
    emerald: 'text-emerald-600 bg-emerald-50',
    indigo: 'text-indigo-600 bg-indigo-50',
    blue: 'text-blue-600 bg-blue-50',
    amber: 'text-amber-600 bg-amber-50',
    teal: 'text-teal-600 bg-teal-50',
    rose: 'text-rose-600 bg-rose-50',
    red: 'text-red-600 bg-red-50',
    slate: 'text-slate-600 bg-slate-100',
  };

  return (
    <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-slate-500 leading-tight">{label}</span>
        <span className={`p-1.5 rounded-lg ${toneMap[tone] || toneMap.indigo}`}>
          <Icon className="w-3.5 h-3.5" />
        </span>
      </div>
      <p className="text-xl font-black text-slate-900">{value}</p>
    </div>
  );
};
