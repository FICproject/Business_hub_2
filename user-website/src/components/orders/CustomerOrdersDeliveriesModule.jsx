import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  Truck,
  Package,
  Clock,
  CheckCircle2,
  MapPin,
  CreditCard,
  ShieldCheck,
  RefreshCw,
  Eye,
  X,
} from 'lucide-react';
import { deliveriesApi } from '../../services/api';
import { loadRazorpayScript } from '../../utils/razorpay';

const STATUS_STYLE = {
  PENDING_ADMIN_ASSIGNMENT: 'bg-amber-100 text-amber-800',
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

export const CustomerOrdersDeliveriesModule = () => {
  const { user } = useSelector((state) => state.auth);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadOrders = async () => {
    try {
      setLoading(true);
      const res = await deliveriesApi.getCustomerOrders();
      if (res.data?.success) {
        setOrders(res.data.data || []);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Failed to load orders and deliveries.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const handleConfirmReceipt = async (orderId) => {
    if (!window.confirm('Confirm that you have received this delivery in satisfactory condition?')) return;
    try {
      setActionLoading(true);
      const res = await deliveriesApi.confirmDeliveryReceipt(orderId);
      setFeedback({ type: 'success', text: res.data?.message || 'Delivery receipt confirmed!' });
      if (selectedOrder?._id === orderId && res.data?.order) {
        setSelectedOrder(res.data.order);
      }
      loadOrders();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not confirm receipt.');
    } finally {
      setActionLoading(false);
    }
  };

  const handlePayDeliveryCharge = async (order) => {
    try {
      setActionLoading(true);
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        alert('Could not load Razorpay SDK. Please check your connection.');
        return;
      }

      const initRes = await deliveriesApi.initiateDeliveryChargePayment(order._id);
      if (!initRes.data?.success) {
        alert(initRes.data?.message || 'Unable to initiate delivery charge payment.');
        return;
      }

      const data = initRes.data;
      if (data.isMock) {
        const verRes = await deliveriesApi.verifyDeliveryChargePayment(order._id, {
          razorpayOrderId: data.orderId,
          razorpayPaymentId: `pay_dlv_mock_${Date.now()}`,
          razorpaySignature: 'mock_sig_ok',
        });
        setFeedback({ type: 'success', text: verRes.data?.message || 'Delivery charge paid!' });
        loadOrders();
        return;
      }

      const options = {
        key: data.keyId,
        amount: data.amount,
        currency: data.currency || 'INR',
        name: 'Business Hub',
        description: `Delivery Charges for Order #${order.orderNumber}`,
        order_id: data.orderId,
        prefill: {
          name: user?.fullName || '',
          email: user?.email || '',
          contact: user?.mobile || '',
        },
        theme: { color: '#0A255C' },
        handler: async (response) => {
          try {
            const verRes = await deliveriesApi.verifyDeliveryChargePayment(order._id, {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            setFeedback({ type: 'success', text: verRes.data?.message || 'Delivery charge paid successfully!' });
            loadOrders();
          } catch (err) {
            alert(err.response?.data?.message || 'Payment verification failed.');
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      alert(err.response?.data?.message || 'Delivery charge checkout failed.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-xl font-extrabold text-navy-950 flex items-center gap-2">
            <Truck className="w-5 h-5 text-blue-600" />
            <span>My Orders &amp; Deliveries</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Track order amounts, Admin-assigned delivery responsibility, courier tracking numbers, and delivery timelines.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadOrders}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link to="/marketplace" className="px-4 py-2 rounded-xl bg-navy-900 text-white font-bold text-xs">
            Explore Marketplace
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between ${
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
        <div className="py-12 text-center space-y-2">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No Orders or Deliveries Yet</p>
          <p className="text-xs text-slate-500">
            Accepted quotations and marketplace purchases will automatically appear here for live delivery tracking.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => (
            <div key={ord._id} className="p-5 rounded-2xl border border-slate-200 space-y-4 hover:border-blue-300 transition-all">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-black text-xs px-2.5 py-1 rounded-lg bg-navy-950 text-white">
                    #{ord.orderNumber || ord._id.slice(0, 8)}
                  </span>
                  {ord.quotationId && (
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                      Quote: {ord.quotationId}
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full ${
                      STATUS_STYLE[ord.deliveryStatus] || 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {(ord.deliveryStatus || 'PENDING_ADMIN_ASSIGNMENT').replace(/_/g, ' ')}
                  </span>
                </div>

                <span className="text-[11px] text-slate-400 font-semibold">
                  {new Date(ord.createdAt).toLocaleDateString('en-IN')}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Item &amp; Quantity</p>
                  <p className="font-bold text-navy-950">
                    {ord.items?.map((i) => `${i.title} (${i.quantity} ${i.unit || 'Units'})`).join(', ')}
                  </p>
                  <p className="text-slate-600">
                    Accepted Quote/Order Amount: <strong>₹{Number(ord.acceptedQuotationAmount || 0).toLocaleString()}</strong>
                  </p>
                  <p className="text-slate-600">
                    Delivery Charges: <strong>₹{Number(ord.deliveryCharges || 0).toLocaleString()}</strong>
                  </p>
                  <p className="font-black text-emerald-700">
                    Total Payable: ₹{Number(ord.totalAmount || 0).toLocaleString()}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Delivery Responsibility &amp; Address</p>
                  <p className="font-bold text-navy-950 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                    <span>
                      {ord.deliveryResponsibility === 'BUSINESS_HUB'
                        ? 'Business Hub Delivery'
                        : ord.deliveryResponsibility === 'BUSINESSMAN'
                        ? `${ord.assignedBusinessName || 'Verified Seller'} Delivery`
                        : 'Pending Admin Assignment'}
                    </span>
                  </p>
                  <p className="text-slate-600 flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <span>{ord.deliveryAddressText}</span>
                  </p>
                  <p className="text-slate-500">
                    Expected Delivery: <strong>{ord.expectedDeliveryDate || 'Will be updated after assignment'}</strong>
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Courier &amp; Tracking</p>
                  <p className="font-bold text-navy-950">{ord.courierName || 'Awaiting courier update'}</p>
                  <p className="font-mono font-bold text-blue-700">{ord.trackingNumber || 'Tracking pending'}</p>
                  {ord.failureReason && (
                    <p className="text-rose-600 font-bold">Issue: {ord.failureReason}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedOrder(ord)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Delivery Status History ({ord.deliveryStatusHistory?.length || 1})</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {ord.deliveryChargePaymentRequired && ord.unpaidDeliveryCharge > 0 && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handlePayDeliveryCharge(ord)}
                      className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-navy-950 text-xs font-black flex items-center gap-1.5"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Pay Delivery Charge (₹{ord.unpaidDeliveryCharge})</span>
                    </button>
                  )}

                  {['DISPATCHED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(ord.deliveryStatus) &&
                    !ord.customerConfirmedReceipt && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleConfirmReceipt(ord._id)}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Confirm Delivery Receipt</span>
                      </button>
                    )}

                  {ord.customerConfirmedReceipt && (
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-xl">
                      Receipt Confirmed
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Order & Delivery Timeline Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden text-xs">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="text-base font-black text-navy-950">
                  Delivery Tracking — #{selectedOrder.orderNumber}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Assigned by Admin to {selectedOrder.deliveryResponsibility === 'BUSINESS_HUB' ? 'Business Hub Delivery' : selectedOrder.deliveryResponsibility === 'BUSINESSMAN' ? `${selectedOrder.assignedBusinessName} Delivery` : 'Pending Assignment'}
                </p>
              </div>
              <button onClick={() => setSelectedOrder(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {selectedOrder.proofOfDelivery?.url && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <span className="font-bold text-emerald-900">Proof of Delivery Uploaded</span>
                  <a
                    href={selectedOrder.proofOfDelivery.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-black text-emerald-700 underline"
                  >
                    Open Proof
                  </a>
                </div>
              )}
              <div className="space-y-2.5">
                {(selectedOrder.deliveryStatusHistory || []).map((entry, idx) => (
                  <div key={idx} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-extrabold text-navy-950">{(entry.status || '').replace(/_/g, ' ')}</p>
                      <p className="text-slate-600 mt-0.5">{entry.note}</p>
                      <p className="text-[10px] text-slate-400 mt-1">Updated by: {entry.actorName || 'System'}</p>
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {new Date(entry.timestamp).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
