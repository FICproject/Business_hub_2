import assert from 'assert';
import { dbStore } from '../src/services/storage';
import { razorpayService } from '../src/services/razorpay.service';
import { requireRoles, requireStudentSubscriptionAccess } from '../src/middleware/auth.middleware';
import {
  addDays,
  addMonths,
  getMySubscription,
  initiateSubscription,
  updateGlobalStudentSubscriptionPolicy,
  setIndividualStudentSubscriptionOverride,
  revokeIndividualStudentOverride,
  getAdminStudentSubscriptionSettings,
  getAdminSubscriptionsOverview,
  evaluateUserSubscriptionAccess,
} from '../src/modules/subscriptions/subscriptions.controller';

function makeRes() {
  const res: any = { statusCode: 200, body: null };
  res.status = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data: any) => {
    res.body = data;
    return res;
  };
  return res;
}

export async function runStudentSubscriptionTests() {
  console.log('\n▶ Test 15: Admin-Controlled Student Subscription Access');

  const origCancel = razorpayService.cancelSubscription;
  let cancelCalls: any[] = [];

  try {
    razorpayService.cancelSubscription = async (subId: string, cancelAtCycleEnd: boolean) => {
      cancelCalls.push({ subId, cancelAtCycleEnd });
      return { id: subId, status: 'cancelled', cancel_at_cycle_end: cancelAtCycleEnd, isMock: true };
    };

    // Setup clean state
    const prevUsers = [...(dbStore.collection.users || [])];
    dbStore.collection.subscriptionPlans = [];
    dbStore.collection.subscriptionConfigs = [];
    dbStore.collection.studentSubscriptionOverrides = [];
    dbStore.collection.studentPolicyAuditLogs = [];
    dbStore.collection.notifications = [];
    dbStore.collection.subscriptions = [];
    dbStore.collection.subscriptionTransactions = [];
    dbStore.collection.platformSettings.studentGlobalPolicy = 'paid';

    const adminUser = { _id: 'adm-stu-test-1', fullName: 'Chief Admin', roles: ['admin'] };
    const freeStudent = {
      _id: 'stu-test-free-01',
      fullName: 'Meera Student',
      email: 'meera@student.edu',
      mobile: '+919900001111',
      roles: ['student'],
    };
    const paidStudent = {
      _id: 'stu-test-paid-02',
      fullName: 'Rohan PaidStudent',
      email: 'rohan@student.edu',
      mobile: '+919900002222',
      roles: ['student'],
    };
    dbStore.collection.users = [
      ...prevUsers.filter((u: any) => ![freeStudent._id, paidStudent._id, adminUser._id].includes(u._id)),
      adminUser,
      freeStudent,
      paidStudent,
    ];

    // Seed active paid subscription with recurring mandate for paidStudent
    const now = new Date();
    const paidSubEnd = addMonths(now, 12);
    dbStore.collection.subscriptions.push({
      _id: 'SUB-STU-PAID-001',
      userId: paidStudent._id,
      userName: paidStudent.fullName,
      userEmail: paidStudent.email,
      status: 'Active',
      billingPhase: 'introductory',
      autoRenewEnabled: true,
      pricingSnapshot: {
        introductoryPrice: 99,
        introductoryDurationMonths: 12,
        monthlyRecurringPrice: 99,
        recurringIntervalMonths: 1,
        currency: 'INR',
      },
      razorpay: {
        subscriptionId: 'sub_stu_paid_mandate_001',
        razorpayStatus: 'authenticated',
        planId: 'plan_99_1m',
        lastPaymentId: 'pay_stu_99_001',
      },
      currentPeriodEnd: paidSubEnd.toISOString(),
      nextBillingDate: paidSubEnd.toISOString(),
      createdAt: now.toISOString(),
    });
    dbStore.collection.subscriptionTransactions.push({
      _id: 'SUBTX-STU-001',
      subscriptionId: 'SUB-STU-PAID-001',
      userId: paidStudent._id,
      razorpayPaymentId: 'pay_stu_99_001',
      billingStage: 'introductory',
      amount: 99,
      currency: 'INR',
      status: 'paid',
      createdAt: now.toISOString(),
    });

    // 1. Security: Prevent student from calling Admin policy endpoints
    let adminRolePassed = false;
    const resForbidden = makeRes();
    requireRoles('admin')({ user: freeStudent } as any, resForbidden, () => {
      adminRolePassed = true;
    });
    assert.strictEqual(adminRolePassed, false);
    assert.strictEqual(resForbidden.statusCode, 403);
    console.log('  ✓ Security: Students cannot modify their own free/paid subscription policy (403 Forbidden)');

    // 2. Default Global Paid Policy blocks un-subscribed student via backend middleware
    let middlewareAllowed = false;
    const resBlocked = makeRes();
    requireStudentSubscriptionAccess({ user: freeStudent, params: {} } as any, resBlocked, () => {
      middlewareAllowed = true;
    });
    assert.strictEqual(middlewareAllowed, false);
    assert.strictEqual(resBlocked.statusCode, 403);
    assert.strictEqual(resBlocked.body.code, 'SUBSCRIPTION_REQUIRED');
    console.log('  ✓ Middleware enforces Paid policy: unsubscribed student blocked with 403 SUBSCRIPTION_REQUIRED');

    // 3. Global Option A: Admin sets Global Student Policy to FREE
    const resGlobalFree = makeRes();
    await updateGlobalStudentSubscriptionPolicy(
      { user: adminUser, body: { policy: 'free', reason: 'Semester scholarship grant' } } as any,
      resGlobalFree
    );
    assert.strictEqual(resGlobalFree.statusCode, 200);
    assert.strictEqual(resGlobalFree.body.globalStudentPolicy, 'free');

    // Free student now passes middleware cleanly with zero fake payments!
    let freePassed = false;
    requireStudentSubscriptionAccess({ user: freeStudent, params: {} } as any, makeRes(), () => {
      freePassed = true;
    });
    assert.strictEqual(freePassed, true);
    assert.strictEqual(
      dbStore.collection.subscriptionTransactions.filter((t: any) => t.userId === freeStudent._id).length,
      0,
      'No fake transaction created for free student'
    );

    // Student Dashboard /me returns exact Admin Granted – Free metadata
    const resMeFree = makeRes();
    await getMySubscription({ user: freeStudent } as any, resMeFree);
    assert.strictEqual(resMeFree.body.studentAccess.subscriptionTypeLabel, 'Admin Granted – Free');
    assert.strictEqual(resMeFree.body.studentAccess.paymentRequired, false);
    assert.strictEqual(resMeFree.body.studentAccess.accessStatus, 'Active');

    // Paid student's existing recurring mandate was NOT silently cancelled when global changed to Free
    const existingPaidSub = dbStore.collection.subscriptions.find((s: any) => s.userId === paidStudent._id);
    assert.strictEqual(existingPaidSub.autoRenewEnabled, true, 'Global Free must NOT cancel existing paid mandate');
    console.log('  ✓ Global Free Policy enables free student access with zero fake transactions and preserves existing paid mandates');

    // 4. Policy Priority Test: Individual 'paid' override overrides Global 'free'
    const resIndPaid = makeRes();
    await setIndividualStudentSubscriptionOverride(
      { user: adminUser, body: { userId: freeStudent._id, policy: 'paid', reason: 'Individual paid test' } } as any,
      resIndPaid
    );
    assert.strictEqual(resIndPaid.statusCode, 200);
    let blockedByOverride = false;
    const resBlockedOverride = makeRes();
    requireStudentSubscriptionAccess({ user: freeStudent, params: {} } as any, resBlockedOverride, () => {
      blockedByOverride = true;
    });
    assert.strictEqual(blockedByOverride, false);
    assert.strictEqual(resBlockedOverride.statusCode, 403);
    console.log('  ✓ Priority Order: Individual Paid Override supersedes Global Free Policy');

    // 5. Switch Global Policy Free -> Paid & Revoke override: Never auto-charges student, sends notification
    await updateGlobalStudentSubscriptionPolicy(
      { user: adminUser, body: { policy: 'paid', reason: 'Resume paid policy' } } as any,
      makeRes()
    );
    await revokeIndividualStudentOverride(
      { user: adminUser, params: { userId: freeStudent._id }, body: { reason: 'Restore global' } } as any,
      makeRes()
    );
    assert.strictEqual(
      dbStore.collection.subscriptionTransactions.filter((t: any) => t.userId === freeStudent._id).length,
      0,
      'Free -> Paid transition must NEVER auto-charge'
    );
    assert(
      dbStore.collection.notifications.some(
        (n: any) => n.userId === freeStudent._id && n.title.includes('Paid Subscription Required')
      ),
      'Student notified when paid subscription becomes required'
    );
    console.log('  ✓ Free -> Paid transition notifies student and never auto-charges or creates mandates');

    // 6. Temporary Free Override & Post-Expiry Restriction
    const tempExpiry = addDays(new Date(), 5).toISOString();
    const resTemp = makeRes();
    await setIndividualStudentSubscriptionOverride(
      {
        user: adminUser,
        body: {
          userId: freeStudent._id,
          policy: 'free',
          freeAccessType: 'temporary',
          expiresAt: tempExpiry,
          reason: '5-day workshop pass',
        },
      } as any,
      resTemp
    );
    assert.strictEqual(resTemp.statusCode, 200);

    const beforeTempExpiry = evaluateUserSubscriptionAccess(freeStudent, addDays(new Date(), 2));
    assert.strictEqual(beforeTempExpiry.hasAccess, true);
    assert.strictEqual(beforeTempExpiry.studentAccess?.isTemporary, true);

    const afterTempExpiry = evaluateUserSubscriptionAccess(freeStudent, addDays(new Date(), 6));
    assert.strictEqual(afterTempExpiry.hasAccess, false);
    assert.strictEqual(afterTempExpiry.studentAccess?.isTemporaryExpired, true);
    assert.strictEqual(afterTempExpiry.studentAccess?.paymentRequired, true);
    console.log('  ✓ Temporary Free Override grants access until expiry and requires payment after expiring');

    // Guard: Free student cannot accidentally initiate a Razorpay paid subscription checkout
    await setIndividualStudentSubscriptionOverride(
      {
        user: adminUser,
        body: { userId: freeStudent._id, policy: 'free', freeAccessType: 'permanent', reason: 'Permanent grant' },
      } as any,
      makeRes()
    );
    const resInitBlocked = makeRes();
    await initiateSubscription(
      { user: freeStudent, body: { pricingAccepted: true, billingTermsAccepted: true, mandateAuthorized: true } } as any,
      resInitBlocked
    );
    assert.strictEqual(resInitBlocked.statusCode, 400);
    console.log('  ✓ Free student blocked from accidental Razorpay paid checkout creation');

    // 7. Paid -> Free Override Requires Explicit Mandate Choice (never silently cancels!)
    const resMissingMandateChoice = makeRes();
    await setIndividualStudentSubscriptionOverride(
      {
        user: adminUser,
        body: { userId: paidStudent._id, policy: 'free', freeAccessType: 'permanent', reason: 'Scholarship award' },
      } as any,
      resMissingMandateChoice
    );
    assert.strictEqual(resMissingMandateChoice.statusCode, 400);
    assert.strictEqual(resMissingMandateChoice.body.requiresMandateChoice, true);
    assert.strictEqual(cancelCalls.length, 0);

    // Explicit choice: cancel_auto_renewal cancels recurring mandate while keeping audit log
    const resWithCancelChoice = makeRes();
    await setIndividualStudentSubscriptionOverride(
      {
        user: adminUser,
        body: {
          userId: paidStudent._id,
          policy: 'free',
          freeAccessType: 'permanent',
          reason: 'Scholarship award + stop future billing',
          mandateHandling: 'cancel_auto_renewal',
        },
      } as any,
      resWithCancelChoice
    );
    assert.strictEqual(resWithCancelChoice.statusCode, 200);
    assert.strictEqual(cancelCalls.length, 1);
    assert.strictEqual(existingPaidSub.autoRenewEnabled, false);
    console.log('  ✓ Paid -> Free requires explicit Admin choice on existing recurring mandate and audits decision');

    // 8. Financial Report Purity + Admin Settings & Audit Log Integrity
    const resSettings = makeRes();
    await getAdminStudentSubscriptionSettings({ user: adminUser } as any, resSettings);
    assert.strictEqual(resSettings.statusCode, 200);
    assert(resSettings.body.policyAuditLogs.length >= 5, 'All admin policy changes audited with adminId & timestamps');
    assert(resSettings.body.policyAuditLogs.every((l: any) => l.adminId && l.previousPolicy && l.newPolicy && l.timestamp));

    const resOverview = makeRes();
    await getAdminSubscriptionsOverview({ user: adminUser } as any, resOverview);
    // Only the real ₹99 paid transaction counts as revenue — zero fake revenue from free students!
    assert.strictEqual(resOverview.body.metrics.totalSubscriptionRevenue, 99);
    console.log('  ✓ Audit logs & financial revenue purity verified (free access excluded from paid revenue)');
  } finally {
    razorpayService.cancelSubscription = origCancel;
  }
}
