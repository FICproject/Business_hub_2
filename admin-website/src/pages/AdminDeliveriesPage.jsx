import React, { useState, useEffect, useMemo } from 'react';
import {
  Truck,
  Package,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Building2,
  ShieldCheck,
  Search,
  RefreshCw,
  MapPin,
  Phone,
  Mail,
  User,
  IndianRupee,
  Calendar,
  Eye,
  X,
  ArrowRight,
  Upload,
  Check,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../services/api';

const DELIVERY_TABS = [
  { key: 'all', label: 'All Deliveries' },
  { key: 'pending_assignment', label: 'Pending Assignment' },
  { key: 'business_hub', label: 'Business Hub Deliveries' },
  { key: 'businessman', label: 'Businessman Deliveries' },
  { key: 'order_processing', label: 'Order Processing' },
  { key: 'ready_for_dispatch', label: 'Ready for Dispatch' },
  { key: 'dispatched', label: 'Dispatched' },
  { key: 'in_transit', label: 'In Transit' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'failed_returned', label: 'Failed / Returned' },
];

const STATUS_STYLE_MAP = {
  PENDING_ADMIN_ASSIGNMENT: 'bg-amber-100 text-amber-800 border-amber-200',
  DELIVERY_ASSIGNED: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  ORDER_PROCESSING: 'bg-sky-100 text-sky-800 border-sky-200',
  READY_FOR_DISPATCH: 'bg-cyan-100 text-cyan-800 border-cyan-200',
  DISPATCHED: 'bg-blue-100 text-blue-800 border-blue-200',
  IN_TRANSIT: 'bg-purple-100 text-purple-800 border-purple-200',
  OUT_FOR_DELIVERY: 'bg-violet-100 text-violet-800 border-violet-200',
  DELIVERED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  DELIVERY_FAILED: 'bg-rose-100 text-rose-800 border-rose-200',
  RETURNED: 'bg-orange-100 text-orange-800 border-orange-200',
  CANCELLED: 'bg-slate-200 text-slate-700 border-slate-300',
};

const formatDate = (iso) => {
  if (!iso) return 'Not set';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? String(iso) : d.toLocaleDateString('en-IN');
};

export const AdminDeliveriesPage = () => {
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deliveries, setDeliveries] = useState([]);
  const [metrics, setMetrics] = useState({
    totalDeliveries: 0,
    pendingAssignment: 0,
    businessHubDeliveries: 0,
    businessmanDeliveries: 0,
    pendingDispatch: 0,
    inTransit: 0,
    delivered: 0,
    failedOrReturned: 0,
  });
  const [approvedBusinesses, setApprovedBusinesses] = useState([]);
  const [deliveryPersonnel, setDeliveryPersonnel] = useState([]);
  const [feedback, setFeedback] = useState(null);

  // Assign / Reassign Delivery Modal State
  const [assignModalOrder, setAssignModalOrder] = useState(null);
  const [assignStep, setAssignStep] = useState('form'); // 'form' | 'confirm'
  const [assignForm, setAssignForm] = useState({
    deliveryResponsibility: 'BUSINESS_HUB',
    assignedBusinessProfileId: '',
    assignedDeliveryPersonId: '',
    assignedDeliveryPersonName: '',
    assignedDeliveryPartner: 'Business Hub Fleet',
    deliveryCharges: '0',
    deliveryChargePaymentRequired: false,
    expectedDeliveryDate: '',
    courierName: '',
    trackingNumber: '',
    deliveryNotes: '',
    reassignmentReason: '',
  });
  const [actionLoading, setActionLoading] = useState(false);

  // Manage Delivery / Status / Proof / History Modal State
  const [manageModalOrder, setManageModalOrder] = useState(null);
  const [statusForm, setStatusForm] = useState({
    deliveryStatus: '',
    courierName: '',
    trackingNumber: '',
    dispatchDate: '',
    expectedDeliveryDate: '',
    deliveryNotes: '',
    proofUrl: '',
    proofNotes: '',
    reason: '',
  });
  const [uploadingProof, setUploadingProof] = useState(false);

  const loadDeliveries = async (quiet = false) => {
    try {
      if (quiet) setRefreshing(true);
      else setLoading(true);
      const res = await adminApi.getDeliveriesOverview({
        tab: activeTab,
        search: searchQuery.trim() || undefined,
      });
      if (res.data?.success) {
        setDeliveries(res.data.data || []);
        if (res.data.metrics) setMetrics(res.data.metrics);
        if (res.data.approvedBusinesses) setApprovedBusinesses(res.data.approvedBusinesses);
        if (res.data.deliveryPersonnel) setDeliveryPersonnel(res.data.deliveryPersonnel);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Failed to load deliveries.' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDeliveries(false);
  }, [activeTab]);

  const handleOpenAssignModal = (order) => {
    setAssignModalOrder(order);
    setAssignStep('form');
    setAssignForm({
      deliveryResponsibility: order.deliveryResponsibility || 'BUSINESS_HUB',
      assignedBusinessProfileId:
        order.assignedBusinessProfileId || order.items?.[0]?.businessId || approvedBusinesses[0]?._id || '',
      assignedDeliveryPersonId: order.assignedDeliveryPersonId || '',
      assignedDeliveryPersonName: order.assignedDeliveryPersonName || '',
      assignedDeliveryPartner: order.assignedDeliveryPartner || 'Business Hub Fleet',
      deliveryCharges: String(order.deliveryCharges ?? 0),
      deliveryChargePaymentRequired: Boolean(order.deliveryChargePaymentRequired),
      expectedDeliveryDate: order.expectedDeliveryDate ? String(order.expectedDeliveryDate).slice(0, 10) : '',
      courierName: order.courierName || '',
      trackingNumber: order.trackingNumber || '',
      deliveryNotes: order.deliveryNotes || '',
      reassignmentReason: '',
    });
  };

  const handleConfirmAssign = async () => {
    if (!assignModalOrder) return;
    try {
      setActionLoading(true);
      const res = await adminApi.assignDelivery(assignModalOrder._id, {
        ...assignForm,
        deliveryCharges: Number(assignForm.deliveryCharges || 0),
        confirmAssignment: true,
      });
      setFeedback({ type: 'success', text: res.data?.message || 'Delivery assignment saved.' });
      setAssignModalOrder(null);
      loadDeliveries(true);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to assign delivery.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenManageModal = async (order) => {
    setManageModalOrder(order);
    setStatusForm({
      deliveryStatus: order.deliveryStatus || 'DELIVERY_ASSIGNED',
      courierName: order.courierName || '',
      trackingNumber: order.trackingNumber || '',
      dispatchDate: order.dispatchDate ? String(order.dispatchDate).slice(0, 10) : '',
      expectedDeliveryDate: order.expectedDeliveryDate ? String(order.expectedDeliveryDate).slice(0, 10) : '',
      deliveryNotes: order.deliveryNotes || '',
      proofUrl: order.proofOfDelivery?.url || '',
      proofNotes: order.proofOfDelivery?.notes || '',
      reason: '',
    });
    try {
      const res = await adminApi.getDeliveryHistory(order._id);
      if (res.data?.success && res.data.order) {
        setManageModalOrder(res.data.order);
      }
    } catch {
      // Keep existing order snapshot cleanly
    }
  };

  const handleProofFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingProof(true);
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminApi.uploadFile(fd);
      const url = res.data?.fileUrl || res.data?.url || res.data?.data?.url;
      if (url) {
        setStatusForm((prev) => ({ ...prev, proofUrl: url }));
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Proof upload failed.');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSaveStatusUpdate = async (e) => {
    e.preventDefault();
    if (!manageModalOrder) return;
    try {
      setActionLoading(true);
      const res = await adminApi.updateAdminDeliveryStatus(manageModalOrder._id, {
        deliveryStatus: statusForm.deliveryStatus,
        courierName: statusForm.courierName,
        trackingNumber: statusForm.trackingNumber,
        dispatchDate: statusForm.dispatchDate || undefined,
        expectedDeliveryDate: statusForm.expectedDeliveryDate || undefined,
        deliveryNotes: statusForm.deliveryNotes,
        reason: statusForm.reason,
        proofOfDelivery: statusForm.proofUrl
          ? { url: statusForm.proofUrl, notes: statusForm.proofNotes }
          : undefined,
      });
      setFeedback({ type: 'success', text: res.data?.message || 'Delivery updated.' });
      setManageModalOrder(res.data?.order || manageModalOrder);
      loadDeliveries(true);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update delivery status.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleVerifyCompletion = async () => {
    if (!manageModalOrder) return;
    if (!window.confirm(`Confirm and verify final delivery completion for Order #${manageModalOrder.orderNumber}?`)) return;
    try {
      setActionLoading(true);
      const res = await adminApi.verifyDeliveryCompletion(manageModalOrder._id, {
        notes: statusForm.deliveryNotes || 'Verified completed by Admin.',
        proofOfDelivery: statusForm.proofUrl ? { url: statusForm.proofUrl, notes: statusForm.proofNotes } : undefined,
      });
      setFeedback({ type: 'success', text: res.data?.message || 'Delivery verified & completed.' });
      setManageModalOrder(res.data?.order || manageModalOrder);
      loadDeliveries(true);
    } catch (err) {
      alert(err.response?.data?.message || 'Verification failed.');
    } finally {
      setActionLoading(false);
    }
  };

  const previewFinalAmount = useMemo(() => {
    if (!assignModalOrder) return 0;
    const base = Number(assignModalOrder.acceptedQuotationAmount ?? assignModalOrder.subtotal ?? 0);
    const charges = Number(assignForm.deliveryCharges || 0);
    const tax = assignModalOrder.sourceType === 'marketplace' ? Number(assignModalOrder.taxAmount || 0) : 0;
    return Math.round((base + tax + charges) * 100) / 100;
  }, [assignModalOrder, assignForm.deliveryCharges]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A255C] flex items-center gap-2.5">
            <Truck className="w-7 h-7 text-indigo-600" />
            <span>Delivery Management</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Assign delivery responsibility (Business Hub or Businessman), manage charges, dispatch, tracking, and final verification.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadDeliveries(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-sm"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
          <span>Refresh Deliveries</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-current opacity-60 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Delivery Overview Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Pending Assignment', val: metrics.pendingAssignment, color: 'text-amber-600 bg-amber-50 border-amber-200' },
          { label: 'Business Hub', val: metrics.businessHubDeliveries, color: 'text-indigo-600 bg-indigo-50 border-indigo-200' },
          { label: 'Businessman', val: metrics.businessmanDeliveries, color: 'text-blue-600 bg-blue-50 border-blue-200' },
          { label: 'Pending Dispatch', val: metrics.pendingDispatch, color: 'text-cyan-700 bg-cyan-50 border-cyan-200' },
          { label: 'In Transit', val: metrics.inTransit, color: 'text-purple-700 bg-purple-50 border-purple-200' },
          { label: 'Delivered', val: metrics.delivered, color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
          { label: 'Failed / Returned', val: metrics.failedOrReturned, color: 'text-rose-700 bg-rose-50 border-rose-200' },
        ].map((card) => (
          <div key={card.label} className={`rounded-2xl p-4 border shadow-xs ${card.color}`}>
            <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-80">{card.label}</p>
            <p className="text-2xl font-black mt-1">{card.val}</p>
          </div>
        ))}
      </div>

      {/* Filter Tabs & Search */}
      <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {DELIVERY_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all ${
                activeTab === tab.key
                  ? 'bg-[#0A255C] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadDeliveries(true);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Order ID, Quotation ID, product, customer, tracking ID, or business..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
          >
            Search
          </button>
        </form>
      </div>

      {/* Deliveries List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-36 bg-slate-100 rounded-3xl animate-pulse" />
          ))}
        </div>
      ) : deliveries.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 border border-slate-200 text-center space-y-2">
          <Truck className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="font-bold text-slate-800 text-sm">No Deliveries in This View</h3>
          <p className="text-xs text-slate-400">Accepted quotations and orders matching this filter will appear here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {deliveries.map((o) => (
            <div
              key={o._id}
              className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-4 hover:border-indigo-300 transition-all"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-black text-xs px-2.5 py-1 rounded-lg bg-slate-900 text-white">
                    #{o.orderNumber}
                  </span>
                  {o.quotationRequestId && (
                    <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {o.quotationRequestId}
                    </span>
                  )}
                  {o.quotationId && (
                    <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                      Quote: {o.quotationId}
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full border ${
                      STATUS_STYLE_MAP[o.deliveryStatus] || 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {(o.deliveryStatus || 'PENDING_ADMIN_ASSIGNMENT').replace(/_/g, ' ')}
                  </span>
                  {o.deliveryResponsibility && (
                    <span
                      className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full ${
                        o.deliveryResponsibility === 'BUSINESS_HUB'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-blue-600 text-white'
                      }`}
                    >
                      {o.deliveryResponsibility === 'BUSINESS_HUB' ? 'Business Hub Delivery' : 'Businessman Delivery'}
                    </span>
                  )}
                </div>

                <div className="text-[11px] text-slate-400 font-semibold">
                  Order Date: {formatDate(o.createdAt)}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                {/* Product & Financials */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400">Product / Order Details</p>
                  <p className="font-bold text-slate-900">
                    {o.items?.map((i) => `${i.title} (${i.quantity} ${i.unit || 'Units'})`).join(', ')}
                  </p>
                  <p className="text-slate-600">
                    Accepted Quote: <strong className="text-slate-900">₹{Number(o.acceptedQuotationAmount || 0).toLocaleString()}</strong>
                  </p>
                  <p className="text-slate-600">
                    Delivery Charges: <strong className="text-slate-900">₹{Number(o.deliveryCharges || 0).toLocaleString()}</strong>
                    {' '}• Final Order Total: <strong className="text-emerald-700">₹{Number(o.totalAmount || 0).toLocaleString()}</strong>
                  </p>
                </div>

                {/* Customer & Address */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400">Customer &amp; Delivery Address</p>
                  <p className="font-bold text-slate-900 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-500" />
                    <span>{o.customerName}</span>
                  </p>
                  {o.customerMobile && (
                    <p className="text-slate-600 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>{o.customerMobile}</span>
                    </p>
                  )}
                  <p className="text-slate-600 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <span>{o.deliveryAddressText}</span>
                  </p>
                </div>

                {/* Business / Delivery Partner & Tracking */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400">Assigned Party &amp; Tracking</p>
                  {o.businessDetails && (
                    <p className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-blue-600" />
                      <span>{o.businessDetails.businessName}</span>
                    </p>
                  )}
                  {o.deliveryPersonDetails?.fullName && (
                    <p className="text-slate-600">
                      Personnel: <strong className="text-slate-900">{o.deliveryPersonDetails.fullName}</strong>
                    </p>
                  )}
                  <p className="text-slate-600">
                    Expected Delivery: <strong className="text-slate-900">{formatDate(o.expectedDeliveryDate)}</strong>
                  </p>
                  {o.trackingNumber && (
                    <p className="text-indigo-700 font-mono font-bold">
                      {o.courierName || 'Courier'}: {o.trackingNumber}
                    </p>
                  )}
                </div>
              </div>

              {/* Action Row */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleOpenManageModal(o)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5 text-slate-500" />
                  <span>Manage Progress &amp; History ({o.deliveryStatusHistory?.length || 1})</span>
                </button>

                {o.deliveryStatus !== 'DELIVERED' && o.deliveryStatus !== 'CANCELLED' && (
                  <button
                    type="button"
                    onClick={() => handleOpenAssignModal(o)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm flex items-center gap-1.5"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>{o.deliveryResponsibility ? 'Reassign / Edit Assignment' : 'Assign Delivery'}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* =====================================================================
          MODAL 1: ASSIGN / REASSIGN DELIVERY (WITH CONFIRMATION REVIEW)
      ===================================================================== */}
      {assignModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden text-xs">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Truck className="w-5 h-5 text-indigo-600" />
                  <span>
                    {assignStep === 'confirm'
                      ? 'Review & Confirm Delivery Assignment'
                      : `Assign Delivery Responsibility — #${assignModalOrder.orderNumber}`}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Customer: {assignModalOrder.customerName} • Accepted Quote: ₹{Number(assignModalOrder.acceptedQuotationAmount || 0).toLocaleString()}
                </p>
              </div>
              <button onClick={() => setAssignModalOrder(null)} className="p-1 text-slate-400 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              {assignStep === 'form' ? (
                <>
                  {/* Two Options Selection */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setAssignForm((p) => ({ ...p, deliveryResponsibility: 'BUSINESS_HUB' }))}
                      className={`p-4 rounded-2xl border-2 text-left transition-all ${
                        assignForm.deliveryResponsibility === 'BUSINESS_HUB'
                          ? 'border-indigo-600 bg-indigo-50/70'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <p className="font-black text-slate-900 text-xs">Option A – Business Hub Delivery</p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Platform logistics team or assigned delivery personnel handles dispatch and delivery.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAssignForm((p) => ({ ...p, deliveryResponsibility: 'BUSINESSMAN' }))}
                      className={`p-4 rounded-2xl border-2 text-left transition-all ${
                        assignForm.deliveryResponsibility === 'BUSINESSMAN'
                          ? 'border-blue-600 bg-blue-50/70'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <p className="font-black text-slate-900 text-xs">Option B – Businessman Delivery</p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Assigned verified business packs, dispatches, and enters courier tracking.
                      </p>
                    </button>
                  </div>

                  {assignForm.deliveryResponsibility === 'BUSINESS_HUB' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-indigo-50/40 border border-indigo-100">
                      <div>
                        <label className="block font-bold text-slate-700 uppercase mb-1">
                          Assign Delivery Personnel
                        </label>
                        <select
                          value={assignForm.assignedDeliveryPersonId}
                          onChange={(e) => {
                            const found = deliveryPersonnel.find((u) => u._id === e.target.value);
                            setAssignForm((p) => ({
                              ...p,
                              assignedDeliveryPersonId: e.target.value,
                              assignedDeliveryPersonName: found?.fullName || p.assignedDeliveryPersonName,
                            }));
                          }}
                          className="w-full p-2.5 rounded-xl border border-slate-200 bg-white outline-none"
                        >
                          <option value="">Select Staff / Admin Personnel (Optional)</option>
                          {deliveryPersonnel.map((u) => (
                            <option key={u._id} value={u._id}>
                              {u.fullName} ({u.roles?.join(', ')})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 uppercase mb-1">
                          Delivery Partner / Personnel Name
                        </label>
                        <input
                          type="text"
                          value={assignForm.assignedDeliveryPartner}
                          onChange={(e) => setAssignForm((p) => ({ ...p, assignedDeliveryPartner: e.target.value }))}
                          placeholder="e.g. Business Hub Fleet / Delhivery Express"
                          className="w-full p-2.5 rounded-xl border border-slate-200 bg-white outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-blue-50/40 border border-blue-100 space-y-2">
                      <label className="block font-bold text-slate-700 uppercase">
                        Assigned Businessman Profile *
                      </label>
                      <select
                        value={assignForm.assignedBusinessProfileId}
                        onChange={(e) => setAssignForm((p) => ({ ...p, assignedBusinessProfileId: e.target.value }))}
                        className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-semibold outline-none"
                      >
                        <option value="">Select Approved Business Profile</option>
                        {approvedBusinesses.map((b) => (
                          <option key={b._id} value={b._id}>
                            {b.businessName} ({b.category} • {b.roleType})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Charges, Payment Requirement & Expected Date */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 uppercase mb-1">
                        Delivery Charges (₹ — 0 allowed)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={assignForm.deliveryCharges}
                        onChange={(e) => setAssignForm((p) => ({ ...p, deliveryCharges: e.target.value }))}
                        className="w-full p-2.5 rounded-xl border border-slate-200 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 uppercase mb-1">
                        Expected Delivery Date
                      </label>
                      <input
                        type="date"
                        value={assignForm.expectedDeliveryDate}
                        onChange={(e) => setAssignForm((p) => ({ ...p, expectedDeliveryDate: e.target.value }))}
                        className="w-full p-2.5 rounded-xl border border-slate-200 outline-none"
                      />
                    </div>
                  </div>

                  {Number(assignForm.deliveryCharges || 0) > 0 && (
                    <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={assignForm.deliveryChargePaymentRequired}
                        onChange={(e) =>
                          setAssignForm((p) => ({ ...p, deliveryChargePaymentRequired: e.target.checked }))
                        }
                        className="rounded text-indigo-600"
                      />
                      <span className="font-bold text-amber-900">
                        Require Customer to pay delivery charges separately via Razorpay (₹{assignForm.deliveryCharges})
                      </span>
                    </label>
                  )}

                  {/* Optional Initial Courier & Tracking */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 uppercase mb-1">
                        Courier / Partner (Optional)
                      </label>
                      <input
                        type="text"
                        value={assignForm.courierName}
                        onChange={(e) => setAssignForm((p) => ({ ...p, courierName: e.target.value }))}
                        placeholder="e.g. BlueDart, Delhivery, Hub Express"
                        className="w-full p-2.5 rounded-xl border border-slate-200 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 uppercase mb-1">
                        Tracking ID (Optional)
                      </label>
                      <input
                        type="text"
                        value={assignForm.trackingNumber}
                        onChange={(e) => setAssignForm((p) => ({ ...p, trackingNumber: e.target.value }))}
                        placeholder="e.g. BDHUB984231"
                        className="w-full p-2.5 rounded-xl border border-slate-200 outline-none"
                      />
                    </div>
                  </div>

                  {assignModalOrder.deliveryResponsibility && (
                    <div>
                      <label className="block font-bold text-slate-700 uppercase mb-1">
                        Reassignment / Update Reason
                      </label>
                      <input
                        type="text"
                        value={assignForm.reassignmentReason}
                        onChange={(e) => setAssignForm((p) => ({ ...p, reassignmentReason: e.target.value }))}
                        placeholder="Reason for changing or updating delivery assignment..."
                        className="w-full p-2.5 rounded-xl border border-slate-200 outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-slate-700 uppercase mb-1">Delivery Notes</label>
                    <textarea
                      rows={2}
                      value={assignForm.deliveryNotes}
                      onChange={(e) => setAssignForm((p) => ({ ...p, deliveryNotes: e.target.value }))}
                      placeholder="Handling instructions, SLA expectations..."
                      className="w-full p-2.5 rounded-xl border border-slate-200 outline-none"
                    />
                  </div>
                </>
              ) : (
                /* Confirmation Review Step */
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <p className="font-extrabold text-slate-900 text-sm">Assignment Summary</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="text-slate-400 uppercase font-bold block">Responsibility</span>
                        <span className="font-black text-indigo-700">
                          {assignForm.deliveryResponsibility === 'BUSINESS_HUB'
                            ? 'Business Hub Delivery'
                            : 'Businessman Delivery'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 uppercase font-bold block">Assigned Party</span>
                        <span className="font-bold text-slate-900">
                          {assignForm.deliveryResponsibility === 'BUSINESS_HUB'
                            ? assignForm.assignedDeliveryPersonName || assignForm.assignedDeliveryPartner || 'Business Hub Team'
                            : approvedBusinesses.find((b) => b._id === assignForm.assignedBusinessProfileId)?.businessName ||
                              'Selected Business'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 uppercase font-bold block">Accepted Quotation Amount</span>
                        <span className="font-bold text-slate-900">
                          ₹{Number(assignModalOrder.acceptedQuotationAmount || 0).toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 uppercase font-bold block">Delivery Charges</span>
                        <span className="font-bold text-slate-900">
                          ₹{Number(assignForm.deliveryCharges || 0).toLocaleString()}
                          {assignForm.deliveryChargePaymentRequired ? ' (Customer Razorpay Due)' : ''}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 uppercase font-bold block">Final Payable Amount</span>
                        <span className="font-black text-emerald-700">₹{previewFinalAmount.toLocaleString()}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 uppercase font-bold block">Expected Delivery</span>
                        <span className="font-bold text-slate-900">{assignForm.expectedDeliveryDate || 'Not set'}</span>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Confirming will save this assignment, record an audit log entry, and notify the assigned delivery party and customer.
                  </p>
                </div>
              )}
            </div>

            <div className="p-5 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50">
              {assignStep === 'confirm' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setAssignStep('form')}
                    className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 bg-white"
                  >
                    Back to Edit
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleConfirmAssign}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>{actionLoading ? 'Saving...' : 'Confirm & Save Assignment'}</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setAssignModalOrder(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 bg-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        assignForm.deliveryResponsibility === 'BUSINESSMAN' &&
                        !assignForm.assignedBusinessProfileId
                      ) {
                        alert('Please select an approved Businessman profile.');
                        return;
                      }
                      setAssignStep('confirm');
                    }}
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-sm flex items-center gap-1.5"
                  >
                    <span>Review Assignment</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: MANAGE PROGRESS, PROOF UPLOAD, VERIFY & STATUS HISTORY
      ===================================================================== */}
      {manageModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden text-xs">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Delivery Lifecycle — #{manageModalOrder.orderNumber}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Responsibility: {manageModalOrder.deliveryResponsibility || 'Pending Assignment'} • Status: {(manageModalOrder.deliveryStatus || '').replace(/_/g, ' ')}
                </p>
              </div>
              <button onClick={() => setManageModalOrder(null)} className="p-1 text-slate-400 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              <form onSubmit={handleSaveStatusUpdate} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <p className="font-extrabold text-slate-900 uppercase text-[11px]">
                  Update Delivery Status, Courier &amp; Proof
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 uppercase mb-1">Status</label>
                    <select
                      value={statusForm.deliveryStatus}
                      onChange={(e) => setStatusForm((p) => ({ ...p, deliveryStatus: e.target.value }))}
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-semibold"
                    >
                      <option value="PENDING_ADMIN_ASSIGNMENT">PENDING ADMIN ASSIGNMENT</option>
                      <option value="DELIVERY_ASSIGNED">DELIVERY ASSIGNED</option>
                      <option value="ORDER_PROCESSING">ORDER PROCESSING</option>
                      <option value="READY_FOR_DISPATCH">READY FOR DISPATCH</option>
                      <option value="DISPATCHED">DISPATCHED</option>
                      <option value="IN_TRANSIT">IN TRANSIT</option>
                      <option value="OUT_FOR_DELIVERY">OUT FOR DELIVERY</option>
                      <option value="DELIVERED">DELIVERED</option>
                      <option value="DELIVERY_FAILED">DELIVERY FAILED</option>
                      <option value="RETURNED">RETURNED</option>
                      <option value="CANCELLED">CANCELLED</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 uppercase mb-1">Courier Company</label>
                    <input
                      type="text"
                      value={statusForm.courierName}
                      onChange={(e) => setStatusForm((p) => ({ ...p, courierName: e.target.value }))}
                      placeholder="e.g. Delhivery, BlueDart"
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 uppercase mb-1">Tracking ID</label>
                    <input
                      type="text"
                      value={statusForm.trackingNumber}
                      onChange={(e) => setStatusForm((p) => ({ ...p, trackingNumber: e.target.value }))}
                      placeholder="e.g. TRK123456"
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>

                {['DELIVERY_FAILED', 'RETURNED', 'CANCELLED'].includes(statusForm.deliveryStatus) && (
                  <div>
                    <label className="block font-bold text-rose-700 uppercase mb-1">
                      Failure / Return Reason *
                    </label>
                    <input
                      type="text"
                      required
                      value={statusForm.reason}
                      onChange={(e) => setStatusForm((p) => ({ ...p, reason: e.target.value }))}
                      placeholder="Specify failure or return reason..."
                      className="w-full p-2.5 rounded-xl border border-rose-300 bg-white"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 uppercase mb-1">Proof of Delivery Upload / URL</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={statusForm.proofUrl}
                        onChange={(e) => setStatusForm((p) => ({ ...p, proofUrl: e.target.value }))}
                        placeholder="Proof URL or upload file..."
                        className="flex-1 p-2.5 rounded-xl border border-slate-200 bg-white"
                      />
                      <label className="px-3 py-2 rounded-xl bg-slate-900 text-white font-bold cursor-pointer flex items-center gap-1 shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingProof ? '...' : 'Upload'}</span>
                        <input type="file" onChange={handleProofFileUpload} className="hidden" />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 uppercase mb-1">Dispatch Date</label>
                    <input
                      type="date"
                      value={statusForm.dispatchDate}
                      onChange={(e) => setStatusForm((p) => ({ ...p, dispatchDate: e.target.value }))}
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                  {manageModalOrder.deliveryStatus !== 'DELIVERED' && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={handleVerifyCompletion}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Verify Delivery Completion</span>
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                  >
                    {actionLoading ? 'Updating...' : 'Save Progress Update'}
                  </button>
                </div>
              </form>

              {/* Status Timeline History */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-slate-900 uppercase text-[11px]">
                  Delivery Status History
                </h4>
                <div className="space-y-2.5">
                  {(manageModalOrder.deliveryStatusHistory || []).map((entry, idx) => (
                    <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3">
                      <div>
                        <p className="font-extrabold text-slate-900">
                          {(entry.status || '').replace(/_/g, ' ')}
                        </p>
                        <p className="text-slate-600 mt-0.5">{entry.note}</p>
                        <p className="text-[10px] text-slate-400 mt-1">
                          By: {entry.actorName || 'System'} ({entry.actorRole || 'system'})
                        </p>
                      </div>
                      <span className="text-[10px] text-slate-400 font-semibold shrink-0">
                        {new Date(entry.timestamp).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
