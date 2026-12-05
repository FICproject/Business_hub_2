import React, { useEffect, useState } from 'react';
import api from '../../services/api';

export const ReferralsRewardsView = () => {
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [sumRes, histRes, txnRes] = await Promise.all([
          api.get('/referrals/my-summary'),
          api.get('/referrals/my-history'),
          api.get('/rewards/transactions'),
        ]);
        if (sumRes.data?.success) setSummary(sumRes.data);
        if (histRes.data?.success) setHistory(histRes.data.data || []);
        if (txnRes.data?.success) setTransactions(txnRes.data.data || []);
      } catch (err) {
        console.error('Failed to load referrals:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const copyText = (text, label) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(''), 2000);
  };

  const shareReferral = async () => {
    if (!summary?.referralLink) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join Business Hub',
          text: `Use my referral code ${summary.referralCode} to join Business Hub!`,
          url: summary.referralLink,
        });
      } catch {}
    } else {
      copyText(summary.referralLink, 'link');
    }
  };

  if (loading) {
    return <div className="p-6 text-sm text-gray-500">Loading Referral & Rewards...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Referral & Rewards</h2>
        <p className="text-sm text-gray-500">Invite friends to Business Hub and earn 50 reward points per successful registration.</p>
      </div>

      {/* Referral Code & Link Card */}
      <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Your Referral Code</p>
            <p className="text-2xl font-extrabold text-gray-900 mt-1">{summary?.referralCode || '—'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => copyText(summary?.referralCode, 'code')}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50"
            >
              {copied === 'code' ? 'Copied Code!' : 'Copy Code'}
            </button>
            <button
              onClick={() => copyText(summary?.referralLink, 'link')}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50"
            >
              {copied === 'link' ? 'Copied Link!' : 'Copy Link'}
            </button>
            <button
              onClick={shareReferral}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
            >
              Share Referral
            </button>
          </div>
        </div>
        <div className="text-xs text-gray-600 bg-white rounded-lg px-3 py-2 border border-indigo-100 break-all">
          {summary?.referralLink || '—'}
        </div>
      </div>

      {/* Summary & Wallet Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: 'Total Referrals', value: summary?.totalReferrals ?? 0 },
          { label: 'Successful', value: summary?.successfulReferrals ?? 0 },
          { label: 'Pending', value: summary?.pendingReferrals ?? 0 },
          { label: 'Available Points', value: summary?.availablePoints ?? 0 },
          { label: 'Lifetime Earned', value: summary?.totalPointsEarned ?? 0 },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-xs text-gray-500">{s.label}</p>
            <p className="text-xl font-bold text-gray-900 mt-1">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Referral History */}
      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <h3 className="text-base font-bold text-gray-900 mb-3">Referral History</h3>
        {history.length === 0 ? (
          <p className="text-sm text-gray-500">No referrals yet. Share your code to start earning!</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs text-gray-500">
                  <th className="py-2 pr-4">Referral ID</th>
                  <th className="py-2 pr-4">Referred User</th>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Points</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b last:border-0">
                    <td className="py-2 pr-4 font-mono text-xs">{h.id}</td>
                    <td className="py-2 pr-4">{h.referredUserIdentifier}</td>
                    <td className="py-2 pr-4 text-xs text-gray-500">{new Date(h.registeredAt).toLocaleDateString()}</td>
                    <td className="py-2 pr-4 capitalize">{h.referralStatus}</td>
                    <td className="py-2 font-semibold text-emerald-600">+{h.pointsEarned}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reward Transactions */}
      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <h3 className="text-base font-bold text-gray-900 mb-3">Reward Wallet Transactions</h3>
        {transactions.length === 0 ? (
          <p className="text-sm text-gray-500">No reward transactions yet.</p>
        ) : (
          <div className="space-y-2">
            {transactions.map((t) => (
              <div key={t.id} className="flex items-center justify-between border-b pb-2 last:border-0 text-sm">
                <div>
                  <p className="font-medium text-gray-900">{t.description || t.transactionType}</p>
                  <p className="text-xs text-gray-500">{new Date(t.createdAt).toLocaleString()}</p>
                </div>
                <span className={`font-bold ${t.points >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {t.points >= 0 ? `+${t.points}` : t.points} pts
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
