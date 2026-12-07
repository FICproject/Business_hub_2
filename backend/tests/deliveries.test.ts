import assert from 'assert';
import crypto from 'crypto';
import { dbStore } from '../src/services/storage';
import { config } from '../src/config';
import { razorpayService } from '../src/services/razorpay.service';
import {
  requesterDecisionOnSelectedQuotation,
  adminConfirmSelection,
} from '../src/modules/quotations/quotations.controller';
import {
  getAdminDeliveriesOverview,
  getAdminPendingDeliveries,
  assignOrReassignDelivery,
  updateDeliveryByAdminOrHub,
  verifyAdminDeliveryCompletion,
  getHubAssignedDeliveries,
  getBusinessmanDeliveries,
  updateBusinessmanDelivery,
  getCustomerOrdersAndDeliveries,
  rejectCustomerDeliveryChange,
  confirmCustomerDeliveryReceipt,
  initiateAdvancePayment,
  verifyAdvancePayment,
  initiateDeliveryChargePayment,
  verifyDeliveryChargePayment,
  DELIVERY_RESPONSIBILITIES,
  DELIVERY_STATUSES,
} from '../src/modules/deliveries/deliveries.controller';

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

export async function runDeliveryManagementTests() {
  console.log('\n▶ Test 18: Admin-Controlled Delivery Management System');

  const origUsers = [...(dbStore.collection.users || [])];
  const origBusinesses = [...(dbStore.collection.businesses || [])];
  const origRequests = [...(dbStore.collection.quotationRequests || [])];
  const origInvitations = [...(dbStore.collection.quotationInvitations || [])];
  const origQuotations = [...(dbStore.collection.quotations || [])];
  const origOrders = [...(dbStore.collection.orders || [])];
  const origConnections = [...(dbStore.collection.businessConnections || [])];
  const origPayments = [...(dbStore.collection.payments || [])];
  const origNotifs = [...(dbStore.collection.notifications || [])];
  const origAudit = [...(dbStore.collection.auditLogs || [])];
  const origCreateOrder = razorpayService.createOrder;
  const origVerifyPay = razorpayService.verifyPaymentSignature;
  const origRzpSecret = config.razorpay.keySecret;

  try {
    config.razorpay.keySecret = 'rzp_secret_delivery_test_2026';
    razorpayService.createOrder = async ({ amount, currency }) => ({
      orderId: `order_dlv_${Math.round(amount)}`,
      amount: Math.round(amount * 100),
      currency: currency || 'INR',
      keyId: 'rzp_test_key',
      isMock: true,
    });
    razorpayService.verifyPaymentSignature = origVerifyPay;

    dbStore.collection.orders = [];
    dbStore.collection.quotationRequests = [];
    dbStore.collection.quotationInvitations = [];
    dbStore.collection.quotations = [];
    dbStore.collection.businessConnections = [];
    dbStore.collection.payments = [];
    dbStore.collection.notifications = [];
    dbStore.collection.auditLogs = [];

    const adminUser = { _id: 'dlv-admin-1', fullName: 'Central Admin', email: 'admin@bh.test', roles: ['admin'] };
    const hubStaff = { _id: 'dlv-staff-1', fullName: 'Ramesh Fleet', email: 'fleet@bh.test', mobile: '+919911001100', roles: ['delivery_personnel'] };
    const customer = { _id: 'dlv-cust-1', fullName: 'Priya Buyer', email: 'priya@bh.test', mobile: '+919922002200', roles: ['normal'] };
    const bizOwnerA = { _id: 'dlv-bizowner-a', fullName: 'Arjun Seller A', email: 'a@bh.test', roles: ['businessman'] };
    const bizOwnerB = { _id: 'dlv-bizowner-b', fullName: 'Kiran Seller B', email: 'b@bh.test', roles: ['businessman'] };

    dbStore.collection.users = [adminUser, hubStaff, customer, bizOwnerA, bizOwnerB];

    const bizA = {
      _id: 'dlv-biz-a',
      ownerId: bizOwnerA._id,
      roleType: 'businessman',
      businessName: 'Apex Tech Supplies',
      category: 'IT & Technology',
      verificationStatus: 'approved',
    };
    const bizB = {
      _id: 'dlv-biz-b',
      ownerId: bizOwnerB._id,
      roleType: 'businessman',
      businessName: 'BuildPro Infra',
      category: 'Construction & Building Materials',
      verificationStatus: 'approved',
    };
    dbStore.collection.businesses = [bizA, bizB];

    // Setup Request 1 (Customer Mode A acceptance -> Business Hub Delivery)
    const req1 = {
      _id: 'QREQ-DLV-001',
      requesterId: customer._id,
      requesterName: customer.fullName,
      requesterEmail: customer.email,
      requesterMobile: customer.mobile,
      title: 'Enterprise Workstations',
      category: 'IT & Technology',
      quantity: 5,
      unit: 'Units',
      location: 'Indiranagar, Bengaluru',
      pincode: '560038',
      status: 'pending_selection',
      selectedQuotationId: 'QUOT-DLV-001',
      selectedBusinessId: bizA._id,
      selectedBusinessName: bizA.businessName,
      timeline: [],
    };
    const quot1 = {
      _id: 'QUOT-DLV-001',
      requestId: req1._id,
      invitationId: 'QINV-DLV-001',
      businessId: bizA._id,
      businessName: bizA.businessName,
      ownerId: bizOwnerA._id,
      roleType: 'businessman',
      unitPrice: 50000,
      quantity: 5,
      subtotal: 250000,
      taxAmount: 0,
      totalAmount: 250000,
      status: 'submitted',
    };
    dbStore.collection.quotationRequests.push(req1);
    dbStore.collection.quotations.push(quot1);

    // 1. Customer accepts quotation -> creates 1 Order (PENDING_ADMIN_ASSIGNMENT), prevents duplicates
    const acceptRes = makeRes();
    await requesterDecisionOnSelectedQuotation(
      { params: { id: req1._id }, user: customer, body: { decision: 'accept' } } as any,
      acceptRes
    );
    assert.strictEqual(acceptRes.statusCode, 200);
    const hubOrder = acceptRes.body.order;
    assert(hubOrder?._id, 'Accepted quotation must create Order');
    assert.strictEqual(hubOrder.deliveryStatus, DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT);
    assert.strictEqual(hubOrder.acceptedQuotationAmount, 250000);

    // Calling accept again must NOT create duplicate order
    await requesterDecisionOnSelectedQuotation(
      { params: { id: req1._id }, user: customer, body: { decision: 'accept' } } as any,
      makeRes()
    );
    assert.strictEqual(dbStore.collection.orders.length, 1, 'Duplicate orders must never be created');

    const pendingRes = makeRes();
    await getAdminPendingDeliveries({ user: adminUser } as any, pendingRes);
    assert.strictEqual(pendingRes.body.data.length, 1);

    // 2. Security: Customer & Businessman cannot assign or change delivery responsibility
    const custForbidden = makeRes();
    await rejectCustomerDeliveryChange({ user: customer, params: { id: hubOrder._id } } as any, custForbidden);
    assert.strictEqual(custForbidden.statusCode, 403);

    // 2b. Customer pays 30% advance (₹75,000 of ₹2,50,000) before Admin can assign delivery
    const initAdvRes = makeRes();
    await initiateAdvancePayment({ user: customer, params: { id: hubOrder._id } } as any, initAdvRes);
    assert.strictEqual(initAdvRes.statusCode, 200);
    assert.strictEqual(initAdvRes.body.advanceAmount, 75000);
    assert.strictEqual(initAdvRes.body.remainingBalance, 175000);

    const verAdvRes = makeRes();
    await verifyAdvancePayment(
      {
        user: customer,
        params: { id: hubOrder._id },
        body: {
          razorpay_order_id: initAdvRes.body.razorpayOrder.id,
          razorpay_payment_id: 'pay_adv_test_001',
          razorpay_signature: 'sig_test_adv_001',
        },
      } as any,
      verAdvRes
    );
    assert.strictEqual(verAdvRes.statusCode, 200);
    assert.strictEqual(hubOrder.paymentStatus, 'ADVANCE_PAID');
    assert.strictEqual(hubOrder.orderStatus, 'confirmed');

    // 3. Admin assigns BUSINESS_HUB delivery with ₹500 additional Razorpay delivery charge
    const hubAssignRes = makeRes();
    await assignOrReassignDelivery(
      {
        params: { id: hubOrder._id },
        user: adminUser,
        body: {
          deliveryResponsibility: DELIVERY_RESPONSIBILITIES.BUSINESS_HUB,
          assignedDeliveryPersonId: hubStaff._id,
          deliveryCharges: 500,
          deliveryChargePaymentRequired: true,
          expectedDeliveryDate: '2026-12-10',
          confirmAssignment: true,
        },
      } as any,
      hubAssignRes
    );
    assert.strictEqual(hubAssignRes.statusCode, 200);
    assert.strictEqual(hubOrder.deliveryResponsibility, DELIVERY_RESPONSIBILITIES.BUSINESS_HUB);
    assert.strictEqual(hubOrder.deliveryStatus, DELIVERY_STATUSES.DELIVERY_ASSIGNED);
    assert.strictEqual(hubOrder.acceptedQuotationAmount, 250000, 'Accepted quotation price stays immutable');
    assert.strictEqual(hubOrder.deliveryCharges, 500);
    assert.strictEqual(hubOrder.totalAmount, 250500);

    // Verify Hub order does NOT appear in Businessman Delivery Orders
    const bizADelivCheck = makeRes();
    await getBusinessmanDeliveries({ user: bizOwnerA, query: {} } as any, bizADelivCheck);
    assert.strictEqual(bizADelivCheck.body.data.length, 0, 'Business Hub orders must not appear in Businessman delivery list');

    // Verify assigned Hub staff sees order, updates progress, tracking, proof, and completes delivery
    const hubStaffList = makeRes();
    await getHubAssignedDeliveries({ user: hubStaff } as any, hubStaffList);
    assert.strictEqual(hubStaffList.body.data.length, 1);

    for (const step of [
      { deliveryStatus: DELIVERY_STATUSES.ORDER_PROCESSING },
      { deliveryStatus: DELIVERY_STATUSES.READY_FOR_DISPATCH },
      { deliveryStatus: DELIVERY_STATUSES.DISPATCHED, courierName: 'BusinessHub Express', trackingNumber: 'BHUB-9901' },
      { deliveryStatus: DELIVERY_STATUSES.IN_TRANSIT },
      { deliveryStatus: DELIVERY_STATUSES.DELIVERED, proofOfDelivery: { url: '/uploads/pod-hub.jpg', notes: 'Signed POD' } },
    ]) {
      const updRes = makeRes();
      await updateDeliveryByAdminOrHub(
        { params: { id: hubOrder._id }, user: hubStaff, body: step } as any,
        updRes
      );
      assert.strictEqual(updRes.statusCode, 200, `Hub personnel failed transition to ${step.deliveryStatus}`);
    }

    const verifyRes = makeRes();
    await verifyAdminDeliveryCompletion(
      { params: { id: hubOrder._id }, user: adminUser, body: { notes: 'POD verified' } } as any,
      verifyRes
    );
    assert.strictEqual(verifyRes.statusCode, 200);
    assert.strictEqual(hubOrder.adminVerifiedDelivery, true);
    assert.strictEqual(hubOrder.deliveryStatus, DELIVERY_STATUSES.DELIVERED);
    console.log('  ✓ Business Hub Delivery workflow, delivery charge separation, & Hub personnel isolation verified');

    // 4. Test Customer paying additional ₹500 Delivery Charge via Razorpay (real HMAC verification + no duplicates)
    const payInitRes = makeRes();
    await initiateDeliveryChargePayment({ params: { id: hubOrder._id }, user: customer } as any, payInitRes);
    assert.strictEqual(payInitRes.statusCode, 200);
    assert.strictEqual(payInitRes.body.amountDue, 500);

    const payId = 'pay_dlv_hmac_001';
    const sig = crypto
      .createHmac('sha256', config.razorpay.keySecret)
      .update(`${payInitRes.body.orderId}|${payId}`)
      .digest('hex');

    const payVerRes = makeRes();
    await verifyDeliveryChargePayment(
      {
        params: { id: hubOrder._id },
        user: customer,
        body: { razorpayOrderId: payInitRes.body.orderId, razorpayPaymentId: payId, razorpaySignature: sig },
      } as any,
      payVerRes
    );
    assert.strictEqual(payVerRes.statusCode, 200);
    assert.strictEqual(hubOrder.deliveryChargePaymentStatus, 'paid');

    // 5. Setup Request 2 (Admin Confirm Selection -> Businessman Delivery workflow)
    const req2 = {
      _id: 'QREQ-DLV-002',
      requesterId: customer._id,
      requesterName: customer.fullName,
      requesterEmail: customer.email,
      requesterMobile: customer.mobile,
      title: 'Structural Steel Batch',
      category: 'Construction & Building Materials',
      quantity: 10,
      unit: 'Tonnes',
      location: 'Whitefield, Bengaluru',
      pincode: '560066',
      status: 'pending_selection',
      selectedQuotationId: 'QUOT-DLV-002',
      selectedBusinessId: bizB._id,
      selectedBusinessName: bizB.businessName,
      timeline: [],
    };
    const quot2 = {
      _id: 'QUOT-DLV-002',
      requestId: req2._id,
      invitationId: 'QINV-DLV-002',
      businessId: bizB._id,
      businessName: bizB.businessName,
      ownerId: bizOwnerB._id,
      roleType: 'businessman',
      unitPrice: 55000,
      quantity: 10,
      subtotal: 550000,
      totalAmount: 550000,
      status: 'submitted',
    };
    dbStore.collection.quotationRequests.push(req2);
    dbStore.collection.quotations.push(quot2);

    const confirmRes = makeRes();
    await adminConfirmSelection({ params: { id: req2._id }, user: adminUser } as any, confirmRes);
    assert.strictEqual(confirmRes.statusCode, 200);
    const bizOrder = confirmRes.body.order;
    assert.strictEqual(bizOrder.deliveryStatus, DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT);

    const initBizAdv = makeRes();
    await initiateAdvancePayment({ user: customer, params: { id: bizOrder._id } } as any, initBizAdv);
    assert.strictEqual(initBizAdv.statusCode, 200);
    const verBizAdv = makeRes();
    await verifyAdvancePayment(
      {
        user: customer,
        params: { id: bizOrder._id },
        body: {
          razorpay_order_id: initBizAdv.body.razorpayOrder.id,
          razorpay_payment_id: 'pay_adv_test_002',
          razorpay_signature: 'sig_test_adv_002',
        },
      } as any,
      verBizAdv
    );
    assert.strictEqual(verBizAdv.statusCode, 200);

    // Admin assigns Businessman Delivery to bizB (₹0 delivery charges)
    const bizAssignRes = makeRes();
    await assignOrReassignDelivery(
      {
        params: { id: bizOrder._id },
        user: adminUser,
        body: {
          deliveryResponsibility: DELIVERY_RESPONSIBILITIES.BUSINESSMAN,
          assignedBusinessProfileId: bizB._id,
          deliveryCharges: 0,
          expectedDeliveryDate: '2026-12-15',
          confirmAssignment: true,
        },
      } as any,
      bizAssignRes
    );
    assert.strictEqual(bizAssignRes.statusCode, 200);

    // Unrelated bizOwnerA must receive 403 on bizOrder
    const hijackedUpdate = makeRes();
    await updateBusinessmanDelivery(
      {
        params: { id: bizOrder._id },
        user: bizOwnerA,
        body: { deliveryStatus: DELIVERY_STATUSES.ORDER_PROCESSING },
      } as any,
      hijackedUpdate
    );
    assert.strictEqual(hijackedUpdate.statusCode, 403);

    // bizOwnerB cannot change deliveryResponsibility
    const tamperResp = makeRes();
    await updateBusinessmanDelivery(
      {
        params: { id: bizOrder._id },
        user: bizOwnerB,
        body: { deliveryResponsibility: DELIVERY_RESPONSIBILITIES.BUSINESS_HUB },
      } as any,
      tamperResp
    );
    assert.strictEqual(tamperResp.statusCode, 403);

    // bizOwnerB cannot report failure without a reason
    const noReasonFail = makeRes();
    await updateBusinessmanDelivery(
      {
        params: { id: bizOrder._id },
        user: bizOwnerB,
        body: { deliveryStatus: DELIVERY_STATUSES.DELIVERY_FAILED, reason: '' },
      } as any,
      noReasonFail
    );
    assert.strictEqual(noReasonFail.statusCode, 400);

    // bizOwnerB updates full lifecycle + failure recovery + customer receipt confirmation
    for (const step of [
      { deliveryStatus: DELIVERY_STATUSES.ORDER_PROCESSING },
      { deliveryStatus: DELIVERY_STATUSES.READY_FOR_DISPATCH },
      { deliveryStatus: DELIVERY_STATUSES.DISPATCHED, courierName: 'SafeCargo', trackingNumber: 'SC-7788' },
      { deliveryStatus: DELIVERY_STATUSES.DELIVERY_FAILED, reason: 'Highway transit delay' },
      { deliveryStatus: DELIVERY_STATUSES.IN_TRANSIT },
      { deliveryStatus: DELIVERY_STATUSES.OUT_FOR_DELIVERY },
    ]) {
      const r = makeRes();
      await updateBusinessmanDelivery({ params: { id: bizOrder._id }, user: bizOwnerB, body: step } as any, r);
      assert.strictEqual(r.statusCode, 200, `Businessman failed step ${step.deliveryStatus}`);
    }

    const custConfirmRes = makeRes();
    await confirmCustomerDeliveryReceipt({ params: { id: bizOrder._id }, user: customer } as any, custConfirmRes);
    assert.strictEqual(custConfirmRes.statusCode, 200);
    assert.strictEqual(bizOrder.deliveryStatus, DELIVERY_STATUSES.DELIVERED);
    assert.strictEqual(bizOrder.customerConfirmedReceipt, true);

    // Overview KPI metrics & Customer view check
    const overviewRes = makeRes();
    await getAdminDeliveriesOverview({ user: adminUser, query: {} } as any, overviewRes);
    assert.strictEqual(overviewRes.statusCode, 200);
    assert.strictEqual(overviewRes.body.metrics.totalDeliveries, 2);
    assert.strictEqual(overviewRes.body.metrics.delivered, 2);

    const custListRes = makeRes();
    await getCustomerOrdersAndDeliveries({ user: customer } as any, custListRes);
    assert.strictEqual(custListRes.statusCode, 200);
    assert.strictEqual(custListRes.body.data.length, 2);
    assert(custListRes.body.data[0].deliveryStatusHistory.length >= 3);

    console.log('  ✓ Businessman Delivery workflow, failure/reason guards, Admin metrics & Customer receipt verified');
  } finally {
    dbStore.collection.users = origUsers;
    dbStore.collection.businesses = origBusinesses;
    dbStore.collection.quotationRequests = origRequests;
    dbStore.collection.quotationInvitations = origInvitations;
    dbStore.collection.quotations = origQuotations;
    dbStore.collection.orders = origOrders;
    dbStore.collection.businessConnections = origConnections;
    dbStore.collection.payments = origPayments;
    dbStore.collection.notifications = origNotifs;
    dbStore.collection.auditLogs = origAudit;
    razorpayService.createOrder = origCreateOrder;
    razorpayService.verifyPaymentSignature = origVerifyPay;
    config.razorpay.keySecret = origRzpSecret;
  }
}
