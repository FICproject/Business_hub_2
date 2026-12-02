import React, { useState, useEffect } from 'react';
import { Trash2, Search } from 'lucide-react';
import { adminApi } from '../services/api';
export const AdminMarketplacePage = () => {
    const [products, setProducts] = useState([]);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const loadProducts = () => {
        setLoading(true);
        adminApi.getProducts({ search: search || undefined })
            .then((res) => {
            if (res.data.success) {
                setProducts(res.data.data);
            }
        })
            .catch((err) => console.error(err))
            .finally(() => setLoading(false));
    };
    useEffect(() => {
        loadProducts();
    }, []);
    const handleDelete = async (id, title) => {
        if (!confirm(`Are you sure you want to remove "${title}" from the marketplace?`))
            return;
        try {
            await adminApi.deleteProduct(id);
            loadProducts();
        }
        catch (err) {
            alert(err.response?.data?.message || 'Error removing product');
        }
    };
    return (<div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A255C]">Marketplace Moderation</h1>
        <p className="text-xs text-slate-500 mt-1">
          Monitor approved listings, enforce quality guidelines, and remove non-compliant items.
        </p>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3"/>
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadProducts()} placeholder="Search products..." className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:bg-white transition-colors"/>
        </div>
        <span className="inline-flex items-center px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-xs font-bold self-start sm:self-auto">
          {products.length} Products Online
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {products.map((p) => (<div key={p._id} className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition-all space-y-3 flex flex-col justify-between">
            <div className="space-y-2.5">
              <img src={p.images?.[0]} alt={p.title} className="w-full h-40 rounded-2xl object-cover bg-slate-100 border border-slate-100"/>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                  {p.category}
                </span>
                <span className="text-xs font-semibold text-slate-500">Stock: {p.stock}</span>
              </div>
              <h4 className="font-bold text-sm text-[#0A255C] line-clamp-1">{p.title}</h4>
              <p className="text-xs text-slate-500 line-clamp-2">{p.description}</p>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-base font-extrabold text-[#0A255C]">₹{p.price}</span>
              <button
                onClick={() => handleDelete(p._id, p.title)}
                title="Remove product"
                aria-label={`Remove ${p.title}`}
                className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center border border-rose-200 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4"/>
              </button>
            </div>
          </div>))}
      </div>
    </div>);
};
