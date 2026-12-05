import { v4 as uuidv4 } from 'uuid';
import { dbStore } from '../../services/storage';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function ensureCollections() {
  if (!dbStore.collection.referrals) dbStore.collection.referrals = [];
  if (!dbStore.collection.rewardWallets) dbStore.collection.rewardWallets = [];
  if (!dbStore.collection.rewardTransactions) dbStore.collection.rewardTransactions = [];
  if (!dbStore.collection.referralSettings) dbStore.collection.referralSettings = [];
  if (!dbStore.collection.notifications) dbStore.collection.notifications = [];
}

export function isAdminOnlyUser(user) {
  const roles = Array.isArray(user?.roles) ? user.roles : user?.role ? [user.role] : [];
  return roles.length > 0 && roles.every((r) => String(r).toLowerCase() === 'admin');
}

export function generateReferralCodeCandidate() {
  let code = 'BH-';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  }
  return code;
}

export async function ensureUserReferralCode(user) {
  if (!user || isAdminOnlyUser(user)) return null;
  if (user.referralCode) return user.referralCode;

  const existingCodes = new Set(
    (dbStore.collection.users || []).map((u) => (u.referralCode || '').toUpperCase()).filter(Boolean)
  );
  let candidate = generateReferralCodeCandidate();
  while (existingCodes.has(candidate)) {
    candidate = generateReferralCodeCandidate();
  }
  user.referralCode = candidate;
  await dbStore.save('users', user);
  return candidate;
}

export async function getOrCreateWallet(userId) {
  ensureCollections();
  let wallet = dbStore.collection.rewardWallets.find((w) => w.userId === userId);
  if (!wallet) {
    const now = new Date().toISOString();
    wallet = {
      id: `wal_${uuidv4().slice(0, 12)}`,
      userId,
      availablePoints: 0,
      lifetimeEarnedPoints: 0,
      lifetimeRedeemedPoints: 0,
      createdAt: now,
      updatedAt: now,
    };
    dbStore.collection.rewardWallets.push(wallet);
    await dbStore.save('rewardWallets', wallet);
  }
  return wallet;
}

export async function getActiveReferralSettings() {
  ensureCollections();
  const list = dbStore.collection.referralSettings;
  if (list.length === 0) {
    const now = new Date().toISOString();
    const initial = {
      id: 'ref_settings_default',
      rewardEnabled: true,
      rewardPoints: 50,
      rewardTrigger: 'successful_registration',
      rewardType: 'internal_points',
      effectiveFrom: now,
      updatedBy: 'system',
      updatedAt: now,
    };
    list.push(initial);
    await dbStore.save('referralSettings', initial);
    return initial;
  }
  return list[list.length - 1];
}

export async function createNotification({ userId, title, message, type = 'referral' }) {
  ensureCollections();
  const notif = {
    id: `notif_${uuidv4().slice(0, 12)}`,
    userId,
    title,
    message,
    type,
    read: false,
    createdAt: new Date().toISOString(),
  };
  dbStore.collection.notifications.unshift(notif);
  await dbStore.save('notifications', notif);
  return notif;
}

export async function processRegistrationReferral({ newUser, referralCode }) {
  ensureCollections();
  if (!newUser || isAdminOnlyUser(newUser)) return { attributed: false };

  const uid = newUser.id || newUser._id;
  // Ensure new user gets their own referral code & wallet
  await ensureUserReferralCode(newUser);
  await getOrCreateWallet(uid);

  const normalizedCode = String(referralCode || '').trim().toUpperCase();
  if (!normalizedCode) {
    await createNotification({
      userId: newUser.id,
      title: 'Welcome to Business Hub',
      message: 'Your registration is complete. Share your referral code to earn 50 reward points per invite!',
      type: 'registration',
    });
    return { attributed: false };
  }

  // Prevent duplicate attribution
  const existingReferral = dbStore.collection.referrals.find((r) => r.referredUserId === newUser.id);
  if (existingReferral) return { attributed: false, reason: 'already_attributed' };

  // Find referrer
  const referrer = (dbStore.collection.users || []).find(
    (u) => (u.referralCode || '').toUpperCase() === normalizedCode
  );
  if (!referrer || isAdminOnlyUser(referrer)) {
    return { attributed: false, reason: 'invalid_code' };
  }

  const referrerId = referrer.id || referrer._id;
  const newUserId = newUser.id || newUser._id;

  // Prevent self-referral
  if (
    referrerId === newUserId ||
    (referrer.email && newUser.email && referrer.email.toLowerCase() === newUser.email.toLowerCase()) ||
    (referrer.mobile && newUser.mobile && referrer.mobile === newUser.mobile)
  ) {
    return { attributed: false, reason: 'self_referral' };
  }

  const settings = await getActiveReferralSettings();
  const now = new Date().toISOString();
  const isRewardActive =
    Boolean(settings.rewardEnabled) &&
    Number(settings.rewardPoints) > 0 &&
    (!settings.effectiveFrom || new Date(settings.effectiveFrom).getTime() <= Date.now());

  const pointsToCredit = isRewardActive ? Number(settings.rewardPoints) : 0;
  const referralId = `ref_${uuidv4().slice(0, 12)}`;
  let txnId = null;

  if (pointsToCredit > 0) {
    const wallet = await getOrCreateWallet(referrerId);
    const balanceBefore = Number(wallet.availablePoints || 0);
    const balanceAfter = balanceBefore + pointsToCredit;

    txnId = `rtx_${uuidv4().slice(0, 12)}`;
    const txn = {
      id: txnId,
      userId: referrerId,
      transactionType: 'CREDIT',
      points: pointsToCredit,
      referenceType: 'referral',
      referenceId: referralId,
      description: `Referral reward for inviting a new user (${normalizedCode})`,
      balanceBefore,
      balanceAfter,
      createdBy: 'system',
      createdAt: now,
    };
    dbStore.collection.rewardTransactions.unshift(txn);
    await dbStore.save('rewardTransactions', txn);

    wallet.availablePoints = balanceAfter;
    wallet.lifetimeEarnedPoints = Number(wallet.lifetimeEarnedPoints || 0) + pointsToCredit;
    wallet.updatedAt = now;
    await dbStore.save('rewardWallets', wallet);
  }

  const referralRecord = {
    id: referralId,
    referrerUserId: referrerId,
    referredUserId: newUserId,
    referralCode: normalizedCode,
    referralStatus: 'successful',
    rewardPoints: pointsToCredit,
    rewardCredited: pointsToCredit > 0,
    rewardTransactionId: txnId,
    registeredAt: now,
    creditedAt: pointsToCredit > 0 ? now : null,
    createdAt: now,
    updatedAt: now,
  };
  dbStore.collection.referrals.unshift(referralRecord);
  await dbStore.save('referrals', referralRecord);

  // Lock attribution on user record
  newUser.referredByUserId = referrerId;
  newUser.referredByCode = normalizedCode;
  await dbStore.save('users', newUser);

  // Notify referrer & new user
  await createNotification({
    userId: referrerId,
    title: 'Referral Reward Credited!',
    message:
      pointsToCredit > 0
        ? `You earned ${pointsToCredit} reward points! A new user successfully registered with your referral code.`
        : 'A new user successfully registered with your referral code.',
    type: 'referral',
  });

  await createNotification({
    userId: newUser.id,
    title: 'Welcome to Business Hub',
    message: 'Your registration is complete and your referral attribution has been recorded.',
    type: 'registration',
  });

  return { attributed: true, referral: referralRecord, pointsCredited: pointsToCredit };
}
