import React, { useState, useEffect } from 'react';
import { adminApi } from '../services/api';
export const AdminOrdersPage = () => {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const loadOrders = () => {
        setLoading(true);
        adminApi.getAllOrders()
            .then((res) => {
            if (res.data.success) {
                setOrders(res.data.data);
            }
        })
            .catch((err) => console.error(err))
            .finally(() => setLoading(false));
    };
    useEffect(() => {
        loadOrders();
    }, []);
    const handleStatusUpdate = async (id, status) => {
        try {
            await adminApi.updateOrderStatus(id, status);
            loadOrders();
        }
        catch (err) {
            alert(err.response?.data?.message || 'Error updating order');
        }
    };
    return (<div className="space-y-6 max-w-7xl mx-auto pb-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A255C]">Platform Orders &amp; Fulfillment</h1>
        <p className="text-xs text-slate-500 mt-1">
          Monitor transactions, track customer delivery stages, and handle fulfillment overrides.
        </p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-5">Order #</th>
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Items</th>
                <th className="py-3.5 px-4">Amount</th>
                <th className="py-3.5 px-4">Payment</th>
                <th className="py-3.5 px-4">Fulfillment Status</th>
                <th className="py-3.5 px-5 text-right">Update Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No marketplace orders recorded yet.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (<tr key={o._id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-4 px-5 font-mono font-bold text-indigo-600">{o.orderNumber}</td>
                  <td className="py-4 px-4">
                    <p className="font-bold text-slate-900 text-xs">{o.customerName || 'Customer'}</p>
                    <p className="text-[11px] text-slate-500">{o.customerEmail}</p>
                  </td>
                  <td className="py-4 px-4 font-medium text-slate-600">{o.items.length} product(s)</td>
                  <td className="py-4 px-4 font-extrabold text-slate-900">₹{o.totalAmount.toFixed(2)}</td>
                  <td className="py-4 px-4">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {o.paymentStatus}
                    </span>
                  </td>
                  <td className="py-4 px-4">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                      {o.orderStatus}
                    </span>
                  </td>
                  <td className="py-4 px-5 text-right">
                    <select value={o.orderStatus} onChange={(e) => handleStatusUpdate(o._id, e.target.value)} className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-800 focus:outline-none focus:border-indigo-500">
                      <option value="confirmed">Confirmed</option>
                      <option value="processing">Processing</option>
                      <option value="shipped">Shipped</option>
                      <option value="delivered">Delivered</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </td>
                </tr>))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>);
};
