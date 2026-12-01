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

  // Filters for Monitoring
  const [subFilter, setSubFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Pricing Form
  const [pricingForm, setPricingForm] = useState({
    introductoryPrice: 99,
    introductoryDurationMonths: 12,
    monthlyRecurringPrice: 99,
    recurringIntervalMonths: 1,
    currency: 'INR',
    isActive: true,
    effectiveDate: new Date().toISOString().slice(0, 16),
    gracePeriodDays: 7,
    retryAttempts: 3,
    expiringSoonDays: 15,
    notes: '',
  });

  const loadOverview = async () => {
    try {
      setLoading(true);
      const res = await adminApi.getSubscriptionsOverview();
      if (res.data?.success) {
        setMetrics(res.data.metrics || {});
        setSubscriptions(res.data.subscriptions || []);
        setTransactions(res.data.transactions || []);
        setPricingHistory(res.data.pricingHistory || []);
        setScheduledPricing(res.data.scheduledPricing || null);

        const cfg = res.data.pricingConfig;
        if (cfg) {
          setPricingForm((prev) => ({
            ...prev,
            introductoryPrice: cfg.introductoryPrice ?? 99,
            introductoryDurationMonths: cfg.introductoryDurationMonths ?? 12,
            monthlyRecurringPrice: cfg.monthlyRecurringPrice ?? 99,
            recurringIntervalMonths: cfg.recurringIntervalMonths ?? 1,
            currency: cfg.currency || 'INR',
            isActive: cfg.isActive !== false,
            effectiveDate: cfg.effectiveDate
              ? new Date(cfg.effectiveDate).toISOString().slice(0, 16)
              : new Date().toISOString().slice(0, 16),
            gracePeriodDays: cfg.gracePeriodDays ?? 7,
            retryAttempts: cfg.retryAttempts ?? 3,
            expiringSoonDays: cfg.expiringSoonDays ?? 15,
          }));
        }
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

  const handleSavePricing = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await adminApi.updateSubscriptionPricing({
        ...pricingForm,
        introductoryPrice: Number(pricingForm.introductoryPrice),
        introductoryDurationMonths: Number(pricingForm.introductoryDurationMonths),
        monthlyRecurringPrice: Number(pricingForm.monthlyRecurringPrice),
        recurringIntervalMonths: Number(pricingForm.recurringIntervalMonths),
        gracePeriodDays: Number(pricingForm.gracePeriodDays),
        retryAttempts: Number(pricingForm.retryAttempts),
        expiringSoonDays: Number(pricingForm.expiringSoonDays),
        effectiveDate: new Date(pricingForm.effectiveDate).toISOString(),
      });

      if (res.data?.success) {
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
      <div className="bg-gradient-to-r from-[#121226] via-[#1a1a36] to-[#25254d] text-white p-6 sm:p-8 rounded-3xl shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-bold border border-indigo-500/30">
            <CreditCard className="w-3.5 h-3.5 text-indigo-400" />
            SaaS Subscription &amp; Recurring Billing Management
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Subscription Monitoring &amp; Pricing Rules
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Monitor Razorpay automatic recurring mandates, introductory 12-month memberships (₹99), monthly renewals (₹99/mo), failed retries, and future pricing settings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleRunSweep}
            disabled={saving}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs border border-white/15 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${saving ? 'animate-spin' : ''}`} />
            Run Lifecycle Sweep
          </button>
          <div className="flex items-center p-1 rounded-xl bg-white/10 border border-white/15">
            <button
              type="button"
              onClick={() => setActiveTab('monitoring')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'monitoring' ? 'bg-indigo-600 text-white shadow' : 'text-slate-300 hover:text-white'
              }`}
            >
              Monitoring &amp; Revenue
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pricing')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'pricing' ? 'bg-indigo-600 text-white shadow' : 'text-slate-300 hover:text-white'
              }`}
            >
              Pricing Config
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
              <p className="font-extrabold">Future Pricing Versioning Protection</p>
              <p className="text-indigo-800 mt-0.5">
                Updating pricing applies strictly to future subscriptions starting on/after the Pricing Effective Date. Existing paid periods and active recurring mandates remain locked on their accepted terms.
              </p>
            </div>
          </div>

          {scheduledPricing && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <strong>Scheduled Upcoming Pricing:</strong> Intro ₹{scheduledPricing.introductoryPrice} ({scheduledPricing.introductoryDurationMonths}m) → Recurring ₹{scheduledPricing.monthlyRecurringPrice}/{scheduledPricing.recurringIntervalMonths}m, effective{' '}
              <strong>{new Date(scheduledPricing.effectiveDate).toLocaleString('en-IN')}</strong>.
            </div>
          )}

          <form
            onSubmit={handleSavePricing}
            className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6"
          >
            <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <Settings2 className="w-5 h-5 text-indigo-600" />
                  Subscription Pricing Rules
                </h2>
                <p className="text-xs text-slate-500">
                  Configure introductory period, automatic monthly recurring fee, currency, and activation toggles.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-extrabold">
                {pricingForm.currency}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Introductory Price (₹ INR) *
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
                  Recurring Interval (Months) *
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

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Grace Period on Failed Renewal (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  value={pricingForm.gracePeriodDays}
                  onChange={(e) => setPricingForm({ ...pricingForm, gracePeriodDays: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Upcoming Renewal Reminder Window (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  value={pricingForm.expiringSoonDays}
                  onChange={(e) => setPricingForm({ ...pricingForm, expiringSoonDays: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 font-bold"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="font-bold text-slate-800 block">Subscription Activation Status</span>
                  <span className="text-[11px] text-slate-500">Allow new recurring signups</span>
                </div>
                <input
                  type="checkbox"
                  checked={pricingForm.isActive}
                  onChange={(e) => setPricingForm({ ...pricingForm, isActive: e.target.checked })}
                  className="w-5 h-5 rounded text-indigo-600"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 uppercase mb-1">Audit / Change Reason Notes</label>
              <input
                type="text"
                value={pricingForm.notes}
                onChange={(e) => setPricingForm({ ...pricingForm, notes: e.target.value })}
                placeholder="Document reason for pricing configuration update..."
                className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md flex items-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving Pricing...' : 'Save Future Pricing Configuration'}
              </button>
            </div>
          </form>

          {/* Pricing History & Audit Trail */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-600" />
                Pricing Version History &amp; Audit Trail ({pricingHistory.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase text-slate-400">
                  <tr>
                    <th className="py-3 px-5">Version</th>
                    <th className="py-3 px-4">Introductory</th>
                    <th className="py-3 px-4">Recurring</th>
                    <th className="py-3 px-4">Effective Date</th>
                    <th className="py-3 px-4">Changed By</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5">Audit Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pricingHistory.map((h) => (
                    <tr key={h._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 font-extrabold text-indigo-700">v{h.version}</td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        ₹{h.introductoryPrice} / {h.introductoryDurationMonths}m
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        ₹{h.monthlyRecurringPrice} / {h.recurringIntervalMonths}m
                      </td>
                      <td className="py-3 px-4 text-slate-600">{formatDate(h.effectiveDate)}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {h.changedByName || h.changedBy}
                        <span className="block text-[10px] text-slate-400">{formatDate(h.changedAt)}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            h.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {h.isActive ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-slate-500">{h.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
