import React, { useState, useEffect } from 'react';
import {
  Truck,
  Package,
  Clock,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  Phone,
  User,
  Send,
  RefreshCw,
  Upload,
  Eye,
  X,
  ShieldCheck,
} from 'lucide-react';
import { deliveriesApi, uploadApi } from '../../services/api';

const STATUS_BADGE_MAP = {
  DELIVERY_ASSIGNED: 'bg-indigo-100 text-indigo-800',
  ORDER_PROCESSING: 'bg-sky-100 text-sky-800',
  READY_FOR_DISPATCH: 'bg-cyan-100 text-cyan-800',
  DISPATCHED: 'bg-blue-100 text-blue-800',
  IN_TRANSIT: 'bg-purple-100 text-purple-800',
  OUT_FOR_DELIVERY: 'bg-violet-100 text-violet-800',
  DELIVERED: 'bg-emerald-100 text-emerald-800',
  DELIVERY_FAILED: 'bg-rose-100 text-rose-800',
  RETURNED: 'bg-orange-100 text-orange-800',
  CANCELLED: 'bg-slate-200 text-slate-700',
};

export const BusinessDeliveriesModule = ({ business, isApproved }) => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Modals
  const [courierModalOrder, setCourierModalOrder] = useState(null);
  const [courierForm, setCourierForm] = useState({
    courierName: '',
    trackingNumber: '',
    dispatchDate: '',
    deliveryNotes: '',
  });

  const [proofModalOrder, setProofModalOrder] = useState(null);
  const [proofForm, setProofForm] = useState({ url: '', notes: '' });
  const [uploadingProof, setUploadingProof] = useState(false);

  const [failureModalOrder, setFailureModalOrder] = useState(null);
  const [failureForm, setFailureForm] = useState({ status: 'DELIVERY_FAILED', reason: '' });

  const [timelineOrder, setTimelineOrder] = useState(null);

  const loadOrders = async () => {
    try {
      setLoading(true);
      const res = await deliveriesApi.getBusinessDeliveries();
      if (res.data?.success) {
        setOrders(res.data.data || []);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Failed to load delivery orders.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const handleQuickStatus = async (orderId, nextStatus) => {
    try {
      setActionLoading(true);
      const res = await deliveriesApi.updateBusinessDeliveryStatus(orderId, { deliveryStatus: nextStatus });
      setFeedback({ type: 'success', text: res.data?.message || `Updated to ${nextStatus.replace(/_/g, ' ')}.` });
      loadOrders();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not update delivery status.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveCourier = async (e) => {
    e.preventDefault();
    if (!courierModalOrder) return;
    try {
      setActionLoading(true);
      const res = await deliveriesApi.updateBusinessCourier(courierModalOrder._id, courierForm);
      setFeedback({ type: 'success', text: res.data?.message || 'Courier details saved.' });
      setCourierModalOrder(null);
      loadOrders();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save courier details.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleProofUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingProof(true);
      const res = await uploadApi.uploadFile(file, 'delivery-proofs');
      const url = res.data?.fileUrl || res.data?.url || res.data?.data?.url;
      if (url) setProofForm((p) => ({ ...p, url }));
    } catch (err) {
      alert(err.response?.data?.message || 'File upload failed.');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleConfirmDeliveryWithProof = async (e) => {
    e.preventDefault();
    if (!proofModalOrder) return;
    try {
      setActionLoading(true);
      const res = await deliveriesApi.updateBusinessDeliveryStatus(proofModalOrder._id, {
        deliveryStatus: 'DELIVERED',
        proofOfDelivery: proofForm.url ? { url: proofForm.url, notes: proofForm.notes } : undefined,
        deliveryNotes: proofForm.notes || undefined,
      });
      setFeedback({ type: 'success', text: res.data?.message || 'Delivery confirmed.' });
      setProofModalOrder(null);
      loadOrders();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to confirm delivery.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitFailure = async (e) => {
    e.preventDefault();
    if (!failureModalOrder) return;
    try {
      setActionLoading(true);
      const res = await deliveriesApi.reportBusinessFailure(failureModalOrder._id, {
        deliveryStatus: failureForm.status,
        reason: failureForm.reason,
      });
      setFeedback({ type: 'success', text: res.data?.message || 'Delivery issue reported to Admin & Customer.' });
      setFailureModalOrder(null);
      loadOrders();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit failure report.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-black text-navy-950 flex items-center gap-2">
            <Truck className="w-5 h-5 text-blue-600" />
            <span>Delivery Orders (Businessman Assigned)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Orders where Admin assigned Businessman Delivery to {business?.businessName || 'your approved profile'}. Orders handled by Business Hub Delivery do not appear here.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOrders}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {!isApproved && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>Only approved business profiles can receive and manage delivery assignments.</span>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div key={n} className="h-32 bg-slate-100 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="py-16 text-center space-y-2 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No Businessman Delivery Orders Assigned Yet</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            When Central Admin assigns delivery responsibility for an accepted quotation or order to your Business Profile, it will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <div key={o._id} className="rounded-2xl border border-slate-200 p-5 space-y-4 hover:border-blue-300 transition-all">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-black text-xs px-2.5 py-1 rounded-lg bg-navy-950 text-white">
                    #{o.orderNumber}
                  </span>
                  {o.quotationRequestId && (
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                      {o.quotationRequestId}
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full ${
                      STATUS_BADGE_MAP[o.deliveryStatus] || 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {(o.deliveryStatus || '').replace(/_/g, ' ')}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Assigned by Admin (Locked)
                  </span>
                </div>
                <span className="text-xs font-extrabold text-emerald-700">
                  Accepted Price: ₹{Number(o.acceptedQuotationAmount || 0).toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Product &amp; Quantity</p>
                  <p className="font-bold text-navy-950">
                    {o.items?.map((i) => `${i.title} — ${i.quantity} ${i.unit || 'Units'}`).join(', ')}
                  </p>
                  <p className="text-slate-500">
                    Expected Delivery: <strong>{o.expectedDeliveryDate || 'Will be updated after assignment'}</strong>
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Customer Delivery Info</p>
                  <p className="font-bold text-navy-950 flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    {o.customerName}
                  </p>
                  {o.customerMobile && (
                    <p className="text-slate-600 flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {o.customerMobile}
                    </p>
                  )}
                  <p className="text-slate-600 flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <span>{o.deliveryAddressText}</span>
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Courier &amp; Tracking</p>
                  <p className="font-bold text-navy-950">{o.courierName || 'Not entered yet'}</p>
                  <p className="font-mono text-blue-700 font-bold">{o.trackingNumber || 'No tracking number'}</p>
                  {o.proofOfDelivery?.url && (
                    <a
                      href={o.proofOfDelivery.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-700 font-bold underline block"
                    >
                      View Delivery Proof
                    </a>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTimelineOrder(o)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Timeline ({o.deliveryStatusHistory?.length || 1})</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {o.deliveryStatus !== 'DELIVERED' && o.deliveryStatus !== 'CANCELLED' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCourierModalOrder(o);
                        setCourierForm({
                          courierName: o.courierName || '',
                          trackingNumber: o.trackingNumber || '',
                          dispatchDate: o.dispatchDate ? String(o.dispatchDate).slice(0, 10) : '',
                          deliveryNotes: o.deliveryNotes || '',
                        });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                    >
                      Add Courier Details
                    </button>
                  )}

                  {o.deliveryStatus === 'DELIVERY_ASSIGNED' && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleQuickStatus(o._id, 'ORDER_PROCESSING')}
                      className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                    >
                      Mark as Processing
                    </button>
                  )}

                  {['DELIVERY_ASSIGNED', 'ORDER_PROCESSING'].includes(o.deliveryStatus) && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleQuickStatus(o._id, 'READY_FOR_DISPATCH')}
                      className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold"
                    >
                      Mark as Ready for Dispatch
                    </button>
                  )}

                  {['DELIVERY_ASSIGNED', 'ORDER_PROCESSING', 'READY_FOR_DISPATCH'].includes(o.deliveryStatus) && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleQuickStatus(o._id, 'DISPATCHED')}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                    >
                      Mark as Dispatched
                    </button>
                  )}

                  {o.deliveryStatus === 'DISPATCHED' && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleQuickStatus(o._id, 'IN_TRANSIT')}
                      className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold"
                    >
                      Update In Transit
                    </button>
                  )}

                  {['DISPATCHED', 'IN_TRANSIT'].includes(o.deliveryStatus) && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleQuickStatus(o._id, 'OUT_FOR_DELIVERY')}
                      className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold"
                    >
                      Mark as Out for Delivery
                    </button>
                  )}

                  {['DISPATCHED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(o.deliveryStatus) && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => {
                        setProofModalOrder(o);
                        setProofForm({ url: o.proofOfDelivery?.url || '', notes: '' });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      Confirm Delivery
                    </button>
                  )}

                  {!['DELIVERED', 'CANCELLED'].includes(o.deliveryStatus) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFailureModalOrder(o);
                        setFailureForm({ status: 'DELIVERY_FAILED', reason: '' });
                      }}
                      className="px-3 py-1.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold"
                    >
                      Report Delivery Failure
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Add Courier Details */}
      {courierModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-navy-950">Courier &amp; Tracking Details</h3>
              <button onClick={() => setCourierModalOrder(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveCourier} className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Courier Company *</label>
                <input
                  type="text"
                  required
                  value={courierForm.courierName}
                  onChange={(e) => setCourierForm((p) => ({ ...p, courierName: e.target.value }))}
                  placeholder="e.g. BlueDart, DTDC, Own Fleet"
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Tracking Number *</label>
                <input
                  type="text"
                  required
                  value={courierForm.trackingNumber}
                  onChange={(e) => setCourierForm((p) => ({ ...p, trackingNumber: e.target.value }))}
                  placeholder="e.g. BD99881234"
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Dispatch Date</label>
                <input
                  type="date"
                  value={courierForm.dispatchDate}
                  onChange={(e) => setCourierForm((p) => ({ ...p, dispatchDate: e.target.value }))}
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={courierForm.deliveryNotes}
                  onChange={(e) => setCourierForm((p) => ({ ...p, deliveryNotes: e.target.value }))}
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCourierModalOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="px-5 py-2 rounded-xl bg-blue-600 text-white font-bold">
                  {actionLoading ? 'Saving...' : 'Save Courier Details'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delivery & Upload Proof */}
      {proofModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-navy-950">Confirm Delivery &amp; Upload Proof</h3>
              <button onClick={() => setProofModalOrder(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleConfirmDeliveryWithProof} className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Proof of Delivery (Receipt / Photo URL or File)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={proofForm.url}
                    onChange={(e) => setProofForm((p) => ({ ...p, url: e.target.value }))}
                    placeholder="Upload proof or paste image/PDF link..."
                    className="flex-1 p-2.5 rounded-xl border border-slate-200"
                  />
                  <label className="px-3 py-2 rounded-xl bg-navy-950 text-white font-bold cursor-pointer flex items-center gap-1">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingProof ? '...' : 'Upload'}</span>
                    <input type="file" onChange={handleProofUpload} className="hidden" />
                  </label>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Delivery Completion Notes</label>
                <textarea
                  rows={2}
                  value={proofForm.notes}
                  onChange={(e) => setProofForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Signed by recipient, handover complete..."
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setProofModalOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold">
                  {actionLoading ? 'Confirming...' : 'Confirm Delivered'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Report Delivery Failure */}
      {failureModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-rose-700">Report Delivery Failure / Return</h3>
              <button onClick={() => setFailureModalOrder(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSubmitFailure} className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Issue Type *</label>
                <select
                  value={failureForm.status}
                  onChange={(e) => setFailureForm((p) => ({ ...p, status: e.target.value }))}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                >
                  <option value="DELIVERY_FAILED">Delivery Failed / Delayed</option>
                  <option value="RETURNED">Package Returned</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Failure Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={failureForm.reason}
                  onChange={(e) => setFailureForm((p) => ({ ...p, reason: e.target.value }))}
                  placeholder="Describe why the delivery failed or was returned..."
                  className="w-full p-2.5 rounded-xl border border-rose-200"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setFailureModalOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="px-5 py-2 rounded-xl bg-rose-600 text-white font-bold">
                  {actionLoading ? 'Submitting...' : 'Report to Admin & Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Timeline */}
      {timelineOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[85vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-navy-950">Delivery History — #{timelineOrder.orderNumber}</h3>
              <button onClick={() => setTimelineOrder(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="space-y-2.5">
              {(timelineOrder.deliveryStatusHistory || []).map((entry, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-navy-950">{(entry.status || '').replace(/_/g, ' ')}</p>
                    <p className="text-slate-600 mt-0.5">{entry.note}</p>
                    <p className="text-[10px] text-slate-400 mt-1">By: {entry.actorName || 'System'}</p>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">{new Date(entry.timestamp).toLocaleString('en-IN')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
