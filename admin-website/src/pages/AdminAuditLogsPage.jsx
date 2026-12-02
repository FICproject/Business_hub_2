import React, { useState, useEffect } from 'react';
import { Search } from 'lucide-react';
import { adminApi } from '../services/api';
export const AdminAuditLogsPage = () => {
    const [logs, setLogs] = useState([]);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        adminApi.getAuditLogs()
            .then((res) => {
            if (res.data.success) {
                setLogs(res.data.data);
            }
        })
            .catch((err) => console.error(err))
            .finally(() => setLoading(false));
    }, []);
    const filteredLogs = logs.filter((l) => l.action.toLowerCase().includes(search.toLowerCase()) ||
        l.actorName.toLowerCase().includes(search.toLowerCase()) ||
        l.details.toLowerCase().includes(search.toLowerCase()) ||
        l.entityType.toLowerCase().includes(search.toLowerCase()));
    return (<div className="space-y-6 max-w-7xl mx-auto pb-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A255C]">Security &amp; Audit Logs</h1>
        <p className="text-xs text-slate-500 mt-1">
          Immutable chronological ledger recording all critical administrative and authentication operations.
        </p>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"/>
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search audit trail..." className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:bg-white"/>
        </div>
        <span className="inline-flex items-center px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-xs font-bold self-start sm:self-auto">
          {filteredLogs.length} Events Recorded
        </span>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-5">Timestamp</th>
                <th className="py-3.5 px-4">Action</th>
                <th className="py-3.5 px-4">Actor</th>
                <th className="py-3.5 px-4">Target Entity</th>
                <th className="py-3.5 px-5">Operational Details</th>
                <th className="py-3.5 px-4 text-right">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredLogs.map((log) => (<tr key={log._id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-4 px-5 font-mono text-[11px] text-slate-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-4 px-4">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                      {log.action}
                    </span>
                  </td>
                  <td className="py-4 px-4 font-semibold text-slate-900">
                    {log.actorName} <span className="text-[10px] text-slate-500 font-normal">({log.actorRole})</span>
                  </td>
                  <td className="py-4 px-4 text-slate-700 font-medium">{log.entityType}</td>
                  <td className="py-4 px-5 text-slate-600 text-xs max-w-sm">{log.details}</td>
                  <td className="py-4 px-4 text-right font-mono text-[11px] text-slate-500">{log.ipAddress || '127.0.0.1'}</td>
                </tr>))}
            </tbody>
          </table>
        </div>
      </div>
    </div>);
};
