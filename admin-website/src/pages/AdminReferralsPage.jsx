import React, { useEffect, useState } from 'react';
import api from '../services/api';

export const AdminReferralsPage = () => {
  const [summary, setSummary] = useState(null);
  const [referrals, setReferrals] = useState([]);
  const [settings, setSettings] = useState({ rewardEnabled: true, rewardPoints: 50 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sumRes, listRes, setRes] = await Promise.all([
        api.get('/admin/referrals/summary'),
        api.get('/admin/referrals', { params: { search: search || undefined } }),
        api.get('/admin/referrals/settings'),
      ]);
      if (sumRes.data?.success) setSummary(sumRes.data.summary);
      if (listRes.data?.success) setReferrals(listRes.data.data || []);
      if (setRes.data?.success && setRes.data.settings) setSettings(setRes.data.settings);
    } catch (err) {
      console.error('Failed to load admin referrals:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [search]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await api.put('/admin/referrals/settings', {
        rewardEnabled: settings.rewardEnabled,
        rewardPoints: Number(settings.rewardPoints) || 50,
      });
      if (res.data?.success) {
        setSettings(res.data.settings);
      }
    } catch (err) {
      console.error('Failed to update settings:', err);
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Referral & Rewards Management</h1>
          <p className="text-sm text-slate-500">Monitor user referrals, reward points distributed, and reward settings.</p>
        </div>
        <button
          onClick={loadAll}
          className="px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
        >
          Refresh
        </button>
      </div>

      {/* Overview KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Referrals', value: summary?.totalReferrals ?? 0 },
          { label: 'Successful Referrals', value: summary?.successfulReferrals ?? 0 },
          { label: 'Points Distributed', value: summary?.totalPointsDistributed ?? 0 },
          { label: 'Active Referrers', value: summary?.activeReferrersCount ?? 0 },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{k.label}</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{k.value}</p>
          </div>
        ))}
      </div>

      {/* Reward Settings */}
      <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Reward Settings (Future Registrations)</h2>
        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={Boolean(settings.rewardEnabled)}
              onChange={(e) => setSettings({ ...settings, rewardEnabled: e.target.checked })}
            />
            Enable Referral Rewards
          </label>
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-600">Points per Referral:</span>
            <input
              type="number"
              min="0"
              value={settings.rewardPoints ?? 50}
              onChange={(e) => setSettings({ ...settings, rewardPoints: e.target.value })}
              className="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="px-4 py-2 text-sm font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {savingSettings ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Referral Records */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Referral Records</h2>
          <input
            type="text"
            placeholder="Search by code, referrer, or referred user..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-72 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        {loading ? (
          <p className="text-sm text-slate-500">Loading referral records...</p>
        ) : referrals.length === 0 ? (
          <p className="text-sm text-slate-500">No referral records yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs text-slate-500">
                  <th className="py-2 pr-4">Referral ID</th>
                  <th className="py-2 pr-4">Referrer</th>
                  <th className="py-2 pr-4">Referred User</th>
                  <th className="py-2 pr-4">Code</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Points</th>
                </tr>
              </thead>
              <tbody>
                {referrals.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="py-2 pr-4 font-mono text-xs">{r.id}</td>
                    <td className="py-2 pr-4">{r.referrerName}</td>
                    <td className="py-2 pr-4">{r.referredName}</td>
                    <td className="py-2 pr-4 font-mono text-xs">{r.referralCode}</td>
                    <td className="py-2 pr-4 capitalize">{r.referredCategory}</td>
                    <td className="py-2 pr-4 capitalize">{r.referralStatus}</td>
                    <td className="py-2 font-semibold text-emerald-600">+{r.rewardPoints}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
