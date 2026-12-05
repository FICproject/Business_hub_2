import { v4 as uuidv4 } from 'uuid';
import { dbStore } from '../../services/storage';
import {
  ensureUserReferralCode,
  getOrCreateWallet,
  getActiveReferralSettings,
  createNotification,
  isAdminOnlyUser,
} from './referrals.service';

const getBaseUrl = (req) => req.headers.origin || process.env.USER_WEBSITE_URL || 'https://business-hub-2.vercel.app';

function maskIdentifier(user) {
  if (!user) return 'New Member';
  if (user.fullName) {
    const parts = user.fullName.trim().split(/\s+/);
    return parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];
  }
  return `User-${String(user.id || '').slice(-4)}`;
}

// --- USER ENDPOINTS ---
export const getMyReferralCode = async (req, res) => {
  try {
    const user = (dbStore.collection.users || []).find((u) => u.id === req.user.id || u._id === req.user.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    if (isAdminOnlyUser(user)) {
      return res.status(403).json({ success: false, message: 'Admin accounts are excluded from referral rewards.' });
    }
    const referralCode = await ensureUserReferralCode(user);
    const referralLink = `${getBaseUrl(req).replace(/\/$/, '')}/register?ref=${referralCode}`;
    res.json({ success: true, referralCode, referralLink });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getMyReferralSummary = async (req, res) => {
  try {
    const user = (dbStore.collection.users || []).find((u) => u.id === req.user.id || u._id === req.user.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    if (isAdminOnlyUser(user)) {
      return res.status(403).json({ success: false, message: 'Admin accounts are excluded from referral rewards.' });
    }
    const referralCode = await ensureUserReferralCode(user);
    const referralLink = `${getBaseUrl(req).replace(/\/$/, '')}/register?ref=${referralCode}`;
    const wallet = await getOrCreateWallet(user.id);
    const myReferrals = (dbStore.collection.referrals || []).filter((r) => r.referrerUserId === user.id);

    res.json({
      success: true,
      referralCode,
      referralLink,
      totalReferrals: myReferrals.length,
      successfulReferrals: myReferrals.filter((r) => r.referralStatus === 'successful').length,
      pendingReferrals: myReferrals.filter((r) => r.referralStatus === 'pending').length,
      totalPointsEarned: wallet.lifetimeEarnedPoints || 0,
      availablePoints: wallet.availablePoints || 0,
      totalPointsRedeemed: wallet.lifetimeRedeemedPoints || 0,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getMyReferralHistory = async (req, res) => {
  try {
    const myReferrals = (dbStore.collection.referrals || [])
      .filter((r) => r.referrerUserId === req.user.id)
      .map((r) => {
        const referredUser = (dbStore.collection.users || []).find((u) => u.id === r.referredUserId);
        return {
          id: r.id,
          referredUserIdentifier: maskIdentifier(referredUser),
          registeredAt: r.registeredAt || r.createdAt,
          referralStatus: r.referralStatus,
          pointsEarned: r.rewardPoints || 0,
          creditedAt: r.creditedAt || null,
        };
      });
    res.json({ success: true, data: myReferrals });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getMyWallet = async (req, res) => {
  try {
    const wallet = await getOrCreateWallet(req.user.id);
    res.json({ success: true, wallet });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getMyTransactions = async (req, res) => {
  try {
    const txns = (dbStore.collection.rewardTransactions || []).filter((t) => t.userId === req.user.id);
    res.json({ success: true, data: txns });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// --- ADMIN ENDPOINTS ---
export const adminGetReferralsSummary = async (req, res) => {
  try {
    const referrals = dbStore.collection.referrals || [];
    const wallets = dbStore.collection.rewardWallets || [];
    const users = dbStore.collection.users || [];

    const totalReferrals = referrals.length;
    const successfulReferrals = referrals.filter((r) => r.referralStatus === 'successful').length;
    const totalPointsDistributed = referrals.reduce((sum, r) => sum + (Number(r.rewardPoints) || 0), 0);
    const referrerIds = new Set(referrals.map((r) => r.referrerUserId));

    const topMap = {};
    referrals.forEach((r) => {
      if (!topMap[r.referrerUserId]) {
        topMap[r.referrerUserId] = { userId: r.referrerUserId, count: 0, points: 0 };
      }
      topMap[r.referrerUserId].count += 1;
      topMap[r.referrerUserId].points += Number(r.rewardPoints) || 0;
    });

    const topReferrers = Object.values(topMap)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
      .map((item) => {
        const u = users.find((x) => x.id === item.userId);
        return {
          ...item,
          fullName: u?.fullName || 'Unknown',
          email: u?.email || '',
          referralCode: u?.referralCode || '',
        };
      });

    res.json({
      success: true,
      summary: {
        totalReferrals,
        successfulReferrals,
        totalPointsDistributed,
        activeReferrersCount: referrerIds.size,
        totalWallets: wallets.length,
        topReferrers,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const adminGetReferrals = async (req, res) => {
  try {
    const { search = '', status = '', category = '', page = 1, limit = 20 } = req.query;
    const users = dbStore.collection.users || [];
    let list = (dbStore.collection.referrals || []).map((r) => {
      const referrer = users.find((u) => u.id === r.referrerUserId);
      const referred = users.find((u) => u.id === r.referredUserId);
      const referredRoles = referred?.roles || (referred?.role ? [referred.role] : []);
      return {
        ...r,
        referrerName: referrer?.fullName || 'Unknown',
        referrerEmail: referrer?.email || '',
        referredName: referred?.fullName || 'Unknown',
        referredEmail: referred?.email || '',
        referredCategory: referredRoles[0] || 'normal',
      };
    });

    if (search) {
      const q = String(search).toLowerCase();
      list = list.filter(
        (r) =>
          (r.id || '').toLowerCase().includes(q) ||
          (r.referralCode || '').toLowerCase().includes(q) ||
          (r.referrerName || '').toLowerCase().includes(q) ||
          (r.referredName || '').toLowerCase().includes(q)
      );
    }
    if (status) list = list.filter((r) => r.referralStatus === status);
    if (category) list = list.filter((r) => r.referredCategory === category);

    const p = Math.max(1, Number(page) || 1);
    const l = Math.max(1, Number(limit) || 20);
    const total = list.length;
    const data = list.slice((p - 1) * l, p * l);

    res.json({ success: true, data, total, page: p, limit: l });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const adminGetReferralSettings = async (req, res) => {
  try {
    const current = await getActiveReferralSettings();
    const history = [...(dbStore.collection.referralSettings || [])].reverse();
    res.json({ success: true, settings: current, history });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const adminUpdateReferralSettings = async (req, res) => {
  try {
    const { rewardEnabled, rewardPoints, effectiveFrom } = req.body;
    const now = new Date().toISOString();
    const newSetting = {
      id: `ref_set_${uuidv4().slice(0, 10)}`,
      rewardEnabled: rewardEnabled !== undefined ? Boolean(rewardEnabled) : true,
      rewardPoints: rewardPoints !== undefined ? Math.max(0, Number(rewardPoints)) : 50,
      rewardTrigger: 'successful_registration',
      rewardType: 'internal_points',
      effectiveFrom: effectiveFrom || now,
      updatedBy: req.user?.id || 'admin',
      updatedAt: now,
    };
    if (!dbStore.collection.referralSettings) dbStore.collection.referralSettings = [];
    dbStore.collection.referralSettings.push(newSetting);
    await dbStore.save('referralSettings', newSetting);
    res.json({ success: true, settings: newSetting });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const adminGetWallets = async (req, res) => {
  try {
    const users = dbStore.collection.users || [];
    const wallets = (dbStore.collection.rewardWallets || []).map((w) => {
      const u = users.find((x) => x.id === w.userId);
      return {
        ...w,
        fullName: u?.fullName || 'Unknown',
        email: u?.email || '',
        referralCode: u?.referralCode || '',
      };
    });
    res.json({ success: true, data: wallets });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const adminGetTransactions = async (req, res) => {
  try {
    const users = dbStore.collection.users || [];
    const txns = (dbStore.collection.rewardTransactions || []).map((t) => {
      const u = users.find((x) => x.id === t.userId);
      return {
        ...t,
        fullName: u?.fullName || 'Unknown',
        email: u?.email || '',
      };
    });
    res.json({ success: true, data: txns });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const adminAdjustPoints = async (req, res) => {
  try {
    const { userId, type, points, reason } = req.body;
    const pts = Number(points);
    if (!userId || !['CREDIT', 'DEBIT'].includes(type) || !pts || pts <= 0 || !String(reason || '').trim()) {
      return res.status(400).json({
        success: false,
        message: 'userId, type (CREDIT/DEBIT), positive points, and reason are required.',
      });
    }

    const wallet = await getOrCreateWallet(userId);
    const balanceBefore = Number(wallet.availablePoints || 0);
    if (type === 'DEBIT' && balanceBefore < pts) {
      return res.status(400).json({ success: false, message: 'Insufficient wallet balance for debit.' });
    }

    const balanceAfter = type === 'CREDIT' ? balanceBefore + pts : balanceBefore - pts;
    const now = new Date().toISOString();

    const txn = {
      id: `rtx_${uuidv4().slice(0, 12)}`,
      userId,
      transactionType: 'ADJUSTMENT',
      points: type === 'CREDIT' ? pts : -pts,
      referenceType: 'admin_adjustment',
      referenceId: req.user?.id || 'admin',
      description: String(reason).trim(),
      balanceBefore,
      balanceAfter,
      createdBy: req.user?.id || 'admin',
      createdAt: now,
    };
    if (!dbStore.collection.rewardTransactions) dbStore.collection.rewardTransactions = [];
    dbStore.collection.rewardTransactions.unshift(txn);
    await dbStore.save('rewardTransactions', txn);

    wallet.availablePoints = balanceAfter;
    if (type === 'CREDIT') {
      wallet.lifetimeEarnedPoints = Number(wallet.lifetimeEarnedPoints || 0) + pts;
    }
    wallet.updatedAt = now;
    await dbStore.save('rewardWallets', wallet);

    await createNotification({
      userId,
      title: 'Reward Points Updated',
      message: `An administrator ${type === 'CREDIT' ? 'credited' : 'debited'} ${pts} points. Reason: ${String(reason).trim()}`,
      type: 'rewards',
    });

    res.json({ success: true, wallet, transaction: txn });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
