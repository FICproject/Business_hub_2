import { v4 as uuidv4 } from 'uuid';
import { dbStore } from '../../services/storage';
import { logAudit } from '../../middleware/audit.middleware';
import { razorpayService } from '../../services/razorpay.service';

export const DELIVERY_RESPONSIBILITIES = {
  BUSINESS_HUB: 'BUSINESS_HUB',
  BUSINESSMAN: 'BUSINESSMAN',
};

export const DELIVERY_STATUSES = {
  PENDING_ADMIN_ASSIGNMENT: 'PENDING_ADMIN_ASSIGNMENT',
  DELIVERY_ASSIGNED: 'DELIVERY_ASSIGNED',
  ORDER_PROCESSING: 'ORDER_PROCESSING',
  READY_FOR_DISPATCH: 'READY_FOR_DISPATCH',
  DISPATCHED: 'DISPATCHED',
  IN_TRANSIT: 'IN_TRANSIT',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  DELIVERED: 'DELIVERED',
  DELIVERY_FAILED: 'DELIVERY_FAILED',
  RETURNED: 'RETURNED',
  CANCELLED: 'CANCELLED',
};

export const ALL_DELIVERY_STATUSES = Object.values(DELIVERY_STATUSES);

const ALLOWED_TRANSITIONS = {
  [DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT]: [
    DELIVERY_STATUSES.DELIVERY_ASSIGNED,
    DELIVERY_STATUSES.CANCELLED,
  ],
  [DELIVERY_STATUSES.DELIVERY_ASSIGNED]: [
    DELIVERY_STATUSES.ORDER_PROCESSING,
    DELIVERY_STATUSES.READY_FOR_DISPATCH,
    DELIVERY_STATUSES.DISPATCHED,
    DELIVERY_STATUSES.DELIVERY_FAILED,
    DELIVERY_STATUSES.CANCELLED,
  ],
  [DELIVERY_STATUSES.ORDER_PROCESSING]: [
    DELIVERY_STATUSES.READY_FOR_DISPATCH,
    DELIVERY_STATUSES.DISPATCHED,
    DELIVERY_STATUSES.DELIVERY_FAILED,
    DELIVERY_STATUSES.CANCELLED,
  ],
  [DELIVERY_STATUSES.READY_FOR_DISPATCH]: [
    DELIVERY_STATUSES.DISPATCHED,
    DELIVERY_STATUSES.IN_TRANSIT,
    DELIVERY_STATUSES.DELIVERY_FAILED,
    DELIVERY_STATUSES.CANCELLED,
  ],
  [DELIVERY_STATUSES.DISPATCHED]: [
    DELIVERY_STATUSES.IN_TRANSIT,
    DELIVERY_STATUSES.OUT_FOR_DELIVERY,
    DELIVERY_STATUSES.DELIVERED,
    DELIVERY_STATUSES.DELIVERY_FAILED,
    DELIVERY_STATUSES.RETURNED,
    DELIVERY_STATUSES.CANCELLED,
  ],
  [DELIVERY_STATUSES.IN_TRANSIT]: [
    DELIVERY_STATUSES.OUT_FOR_DELIVERY,
    DELIVERY_STATUSES.DELIVERED,
    DELIVERY_STATUSES.DELIVERY_FAILED,
    DELIVERY_STATUSES.RETURNED,
    DELIVERY_STATUSES.CANCELLED,
  ],
  [DELIVERY_STATUSES.OUT_FOR_DELIVERY]: [
    DELIVERY_STATUSES.DELIVERED,
    DELIVERY_STATUSES.DELIVERY_FAILED,
    DELIVERY_STATUSES.RETURNED,
    DELIVERY_STATUSES.CANCELLED,
  ],
  [DELIVERY_STATUSES.DELIVERED]: [DELIVERY_STATUSES.RETURNED],
  [DELIVERY_STATUSES.DELIVERY_FAILED]: [
    DELIVERY_STATUSES.DELIVERY_ASSIGNED,
    DELIVERY_STATUSES.ORDER_PROCESSING,
    DELIVERY_STATUSES.READY_FOR_DISPATCH,
    DELIVERY_STATUSES.DISPATCHED,
    DELIVERY_STATUSES.IN_TRANSIT,
    DELIVERY_STATUSES.RETURNED,
    DELIVERY_STATUSES.CANCELLED,
  ],
  [DELIVERY_STATUSES.RETURNED]: [
    DELIVERY_STATUSES.DELIVERY_ASSIGNED,
    DELIVERY_STATUSES.CANCELLED,
  ],
  [DELIVERY_STATUSES.CANCELLED]: [],
};

const ensureCollections = () => {
  if (!dbStore.collection.orders) dbStore.collection.orders = [];
  if (!dbStore.collection.payments) dbStore.collection.payments = [];
  if (!dbStore.collection.notifications) dbStore.collection.notifications = [];
  if (!dbStore.collection.businesses) dbStore.collection.businesses = [];
  if (!dbStore.collection.users) dbStore.collection.users = [];
  if (!dbStore.collection.quotationRequests) dbStore.collection.quotationRequests = [];
  if (!dbStore.collection.quotations) dbStore.collection.quotations = [];
};

const notifyUser = (userId, title, message, type = 'info', link = '/dashboard') => {
  if (!userId) return;
  if (!dbStore.collection.notifications) dbStore.collection.notifications = [];
  dbStore.collection.notifications.unshift({
    _id: `NOTIF-${uuidv4().slice(0, 8).toUpperCase()}`,
    userId,
    title,
    message,
    type,
    link,
    isRead: false,
    createdAt: new Date().toISOString(),
  });
};

const notifyAdmins = (title, message, type = 'info', link = '/deliveries') => {
  const admins = (dbStore.collection.users || []).filter((u) => u.roles?.includes('admin'));
  admins.forEach((admin) => notifyUser(admin._id, title, message, type, link));
};

const syncLegacyOrderStatusFromDelivery = (deliveryStatus) => {
  switch (deliveryStatus) {
    case DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT:
    case DELIVERY_STATUSES.DELIVERY_ASSIGNED:
      return 'confirmed';
    case DELIVERY_STATUSES.ORDER_PROCESSING:
    case DELIVERY_STATUSES.READY_FOR_DISPATCH:
      return 'processing';
    case DELIVERY_STATUSES.DISPATCHED:
    case DELIVERY_STATUSES.IN_TRANSIT:
    case DELIVERY_STATUSES.OUT_FOR_DELIVERY:
      return 'shipped';
    case DELIVERY_STATUSES.DELIVERED:
      return 'delivered';
    case DELIVERY_STATUSES.CANCELLED:
      return 'cancelled';
    case DELIVERY_STATUSES.DELIVERY_FAILED:
    case DELIVERY_STATUSES.RETURNED:
      return deliveryStatus.toLowerCase();
    default:
      return 'processing';
  }
};

const computePaidDeliveryCharge = (order) => {
  const paidEntries = (order.deliveryChargeHistory || []).filter((h) => h.status === 'paid');
  return paidEntries.reduce((sum, h) => sum + (Number(h.amount) || 0), 0);
};

const buildDeliveryAddressText = (addr) => {
  if (!addr) return 'Address not specified';
  if (typeof addr === 'string') return addr;
  return [addr.street, addr.city, addr.state, addr.postalCode || addr.pincode, addr.country]
    .filter(Boolean)
    .join(', ');
};

const enrichOrderForAdmin = (order) => {
  const customer = (dbStore.collection.users || []).find((u) => u._id === order.userId);
  const request = order.quotationRequestId
    ? (dbStore.collection.quotationRequests || []).find((r) => r._id === order.quotationRequestId)
    : null;
  const quotation = order.quotationId
    ? (dbStore.collection.quotations || []).find((q) => q._id === order.quotationId)
    : null;
  const business = order.assignedBusinessProfileId
    ? (dbStore.collection.businesses || []).find((b) => b._id === order.assignedBusinessProfileId)
    : null;
  const deliveryPerson = order.assignedDeliveryPersonId
    ? (dbStore.collection.users || []).find((u) => u._id === order.assignedDeliveryPersonId)
    : null;

  return {
    ...order,
    deliveryStatus: order.deliveryStatus || DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT,
    deliveryAssignmentStatus: order.deliveryAssignmentStatus || (order.deliveryResponsibility ? 'ASSIGNED' : 'PENDING'),
    acceptedQuotationAmount: Number(order.acceptedQuotationAmount ?? order.subtotal ?? 0),
    deliveryCharges: Number(order.deliveryCharges ?? order.shippingFee ?? 0),
    customerName: order.customerName || customer?.fullName || request?.requesterName || 'Customer',
    customerEmail: order.customerEmail || customer?.email || request?.requesterEmail || '',
    customerMobile: order.customerMobile || customer?.mobile || request?.requesterMobile || '',
    deliveryAddressText: buildDeliveryAddressText(order.deliveryAddress || order.shippingAddress || request?.location),
    businessDetails: business
      ? {
          _id: business._id,
          businessName: business.businessName,
          category: business.category,
          phone: business.phone,
          email: business.email,
        }
      : order.assignedBusinessName
      ? { _id: order.assignedBusinessProfileId, businessName: order.assignedBusinessName }
      : null,
    deliveryPersonDetails: deliveryPerson
      ? {
          _id: deliveryPerson._id,
          fullName: deliveryPerson.fullName,
          mobile: deliveryPerson.mobile,
          email: deliveryPerson.email,
        }
      : order.assignedDeliveryPersonName
      ? { fullName: order.assignedDeliveryPersonName, partner: order.assignedDeliveryPartner || '' }
      : null,
    quotationSummary: quotation
      ? {
          _id: quotation._id,
          unitPrice: quotation.unitPrice,
          quantity: quotation.quantity,
          totalAmount: quotation.totalAmount,
          deliveryTimeline: quotation.deliveryTimeline,
        }
      : null,
  };
};

const enrichOrderForBusinessman = (order) => {
  const connection = (dbStore.collection.businessConnections || []).find(
    (c) => c.requestId === order.quotationRequestId || c._id === order.connectionId
  );

  return {
    _id: order._id,
    orderNumber: order.orderNumber,
    connectionId: connection?._id || order.connectionId || null,
    deliveryReference: order.deliveryReference || `DLV-${String(order.orderNumber || order._id).slice(-6).toUpperCase()}`,
    sourceType: order.sourceType || 'marketplace',
    quotationRequestId: order.quotationRequestId || null,
    quotationId: order.quotationId || null,
    items: order.items || [],
    acceptedQuotationAmount: Number(order.acceptedQuotationAmount ?? order.subtotal ?? 0),
    deliveryCharges: Number(order.deliveryCharges ?? order.shippingFee ?? 0),
    totalAmount: Number(order.totalAmount || 0),
    deliveryResponsibility: order.deliveryResponsibility,
    deliveryAssignmentStatus: order.deliveryAssignmentStatus,
    assignedBusinessProfileId: order.assignedBusinessProfileId,
    assignedBusinessName: order.assignedBusinessName || '',
    deliveryStatus: order.deliveryStatus,
    expectedDeliveryDate: order.expectedDeliveryDate || '',
    courierName: order.courierName || '',
    trackingNumber: order.trackingNumber || '',
    dispatchDate: order.dispatchDate || '',
    deliveryDate: order.deliveryDate || '',
    // Strict intermediary privacy: no customer name, phone, email, or personal address
    deliveryNotes: order.deliveryNotes || 'Coordinate delivery via Business Hub intermediary.',
    proofOfDelivery: order.proofOfDelivery || null,
    failureReason: order.failureReason || '',
    deliveryStatusHistory: order.deliveryStatusHistory || [],
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
};

const enrichOrderForCustomer = (order) => {
  const unpaidDeliveryCharge = Math.max(
    0,
    Math.round((Number(order.deliveryCharges || 0) - computePaidDeliveryCharge(order)) * 100) / 100
  );

  return {
    _id: order._id,
    orderNumber: order.orderNumber,
    sourceType: order.sourceType || 'marketplace',
    quotationRequestId: order.quotationRequestId || null,
    quotationId: order.quotationId || null,
    connectionId: order.connectionId || null,
    items: order.items || [],
    acceptedQuotationAmount: Number(order.acceptedQuotationAmount ?? order.subtotal ?? 0),
    deliveryCharges: Number(order.deliveryCharges ?? order.shippingFee ?? 0),
    unpaidDeliveryCharge: order.deliveryChargePaymentRequired ? unpaidDeliveryCharge : 0,
    deliveryChargePaymentRequired: Boolean(order.deliveryChargePaymentRequired && unpaidDeliveryCharge > 0),
    deliveryChargePaymentStatus: order.deliveryChargePaymentStatus || 'not_required',
    deliveryChargeHistory: order.deliveryChargeHistory || [],
    taxAmount: Number(order.taxAmount || 0),
    totalAmount: Number(order.totalAmount || 0),
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    deliveryResponsibility: order.deliveryResponsibility || null,
    deliveryAssignmentStatus: order.deliveryAssignmentStatus || 'PENDING',
    assignedBusinessName: order.assignedBusinessName || null,
    assignedDeliveryPartner: order.assignedDeliveryPartner || order.assignedDeliveryPersonName || null,
    expectedDeliveryDate: order.expectedDeliveryDate || '',
    courierName: order.courierName || '',
    trackingNumber: order.trackingNumber || '',
    dispatchDate: order.dispatchDate || '',
    deliveryDate: order.deliveryDate || '',
    deliveryAddress: order.deliveryAddress || order.shippingAddress || '',
    deliveryAddressText: buildDeliveryAddressText(order.deliveryAddress || order.shippingAddress),
    deliveryNotes: order.deliveryNotes || '',
    proofOfDelivery: order.proofOfDelivery || null,
    failureReason: order.failureReason || '',
    deliveryStatus: order.deliveryStatus || DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT,
    deliveryStatusHistory: order.deliveryStatusHistory || [],
    customerConfirmedReceipt: Boolean(order.customerConfirmedReceipt),
    customerConfirmedAt: order.customerConfirmedAt || null,
    adminVerifiedDelivery: Boolean(order.adminVerifiedDelivery),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
};

/**
 * Shared Idempotent Helper:
 * Converts an accepted QuotationRequest + Quotation into ONE canonical Order
 * queued for Admin Delivery Assignment (PENDING_ADMIN_ASSIGNMENT).
 */
export const createOrLinkOrderFromAcceptedQuotation = ({
  request,
  quotation,
  actor,
  connectionId = null,
}) => {
  ensureCollections();
  if (!request) return { order: null, created: false };

  // Prevent duplicate orders for the same quotation request or quotation
  let existing = (dbStore.collection.orders || []).find(
    (o) =>
      o.quotationRequestId === request._id ||
      (quotation?._id && o.quotationId === quotation._id)
  );

  const now = new Date().toISOString();

  if (existing) {
    if (connectionId && !existing.connectionId) existing.connectionId = connectionId;
    if (!existing.deliveryStatus) {
      existing.deliveryStatus = DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT;
    }
    if (!existing.deliveryAssignmentStatus) {
      existing.deliveryAssignmentStatus = existing.deliveryResponsibility ? 'ASSIGNED' : 'PENDING';
    }
    existing.updatedAt = now;
    request.orderId = existing._id;
    request.orderNumber = existing.orderNumber;
    return { order: existing, created: false };
  }

  const acceptedQuotationAmount = Number(quotation?.totalAmount || 0);
  const initialDeliveryCharge = Number(quotation?.deliveryCharges || 0);
  const qty = Number(quotation?.quantity || request.quantity || 1);
  const unitPrice = Number(quotation?.unitPrice || (qty > 0 ? acceptedQuotationAmount / qty : acceptedQuotationAmount));
  const orderNumber = `BH-QT-${Date.now().toString().slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;

  const deliveryAddress = {
    street: request.location || '',
    city: '',
    state: '',
    postalCode: request.pincode || '',
    country: 'India',
  };

  const newOrder = {
    _id: uuidv4(),
    orderNumber,
    sourceType: 'quotation',
    userId: request.requesterId,
    customerName: request.requesterName || actor?.fullName || 'Customer',
    customerEmail: request.requesterEmail || actor?.email || '',
    customerMobile: request.requesterMobile || actor?.mobile || '',
    quotationRequestId: request._id,
    quotationId: quotation?._id || null,
    connectionId: connectionId || null,
    items: [
      {
        productId: request.listingId || request._id,
        businessId: quotation?.businessId || request.selectedBusinessId || null,
        businessName: quotation?.businessName || request.selectedBusinessName || '',
        title: request.title,
        category: request.category,
        subcategory: request.subcategory || '',
        listingType: request.listingType || 'product',
        price: unitPrice,
        quantity: qty,
        unit: request.unit || 'Units',
        subtotal: acceptedQuotationAmount,
      },
    ],
    shippingAddress: deliveryAddress,
    deliveryAddress,
    subtotal: acceptedQuotationAmount,
    acceptedQuotationAmount,
    taxAmount: Number(quotation?.taxAmount || 0),
    shippingFee: initialDeliveryCharge,
    deliveryCharges: initialDeliveryCharge,
    deliveryChargePaymentRequired: false,
    deliveryChargePaymentStatus: initialDeliveryCharge > 0 ? 'pending' : 'not_required',
    deliveryChargeHistory: [],
    totalAmount: acceptedQuotationAmount,
    advancePercentage: 30,
    totalAmountPaise: Math.round(acceptedQuotationAmount * 100),
    advanceAmountPaise: Math.round(Math.round(acceptedQuotationAmount * 100) * 0.3),
    advanceAmount: Math.round(Math.round(acceptedQuotationAmount * 100) * 0.3) / 100,
    remainingBalancePaise: Math.round(acceptedQuotationAmount * 100) - Math.round(Math.round(acceptedQuotationAmount * 100) * 0.3),
    remainingBalance: (Math.round(acceptedQuotationAmount * 100) - Math.round(Math.round(acceptedQuotationAmount * 100) * 0.3)) / 100,
    amountPaid: 0,
    amountPaidPaise: 0,
    advancePaymentHistory: [],
    orderStatus: 'pending_advance_payment',
    paymentStatus: 'ADVANCE_PENDING',
    paymentMethod: 'quotation_award',
    deliveryResponsibility: null,
    deliveryAssignmentStatus: 'PENDING',
    assignedBusinessProfileId: quotation?.businessId || request.selectedBusinessId || null,
    assignedBusinessName: quotation?.businessName || request.selectedBusinessName || '',
    assignedDeliveryPersonId: null,
    assignedDeliveryPersonName: '',
    assignedDeliveryPartner: '',
    expectedDeliveryDate: request.expectedDate || '',
    courierName: '',
    trackingNumber: '',
    dispatchDate: null,
    deliveryDate: null,
    deliveryNotes: '',
    proofOfDelivery: null,
    failureReason: '',
    assignedByAdminId: null,
    assignedByAdminName: '',
    assignmentDate: null,
    deliveryStatus: DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT,
    deliveryStatusHistory: [
      {
        status: DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT,
        timestamp: now,
        actorId: actor?._id || request.requesterId,
        actorName: actor?.fullName || request.requesterName || 'Customer',
        actorRole: actor?.roles?.[0] || 'user',
        note: `Accepted quotation ${quotation?._id || ''} converted into Order #${orderNumber}. Pending Admin delivery assignment.`,
      },
    ],
    customerConfirmedReceipt: false,
    customerConfirmedAt: null,
    adminVerifiedDelivery: false,
    adminVerifiedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  dbStore.collection.orders.unshift(newOrder);
  request.orderId = newOrder._id;
  request.orderNumber = newOrder.orderNumber;

  notifyAdmins(
    'Order Pending Delivery Assignment',
    `Order #${orderNumber} from accepted quotation ${quotation?._id || request._id} requires Admin delivery assignment.`,
    'warning',
    `/deliveries`
  );

  notifyUser(
    request.requesterId,
    `Order Created: #${orderNumber}`,
    `Your accepted quotation has been converted to Order #${orderNumber}. Central Admin will assign the delivery party shortly.`,
    'success',
    `/dashboard/user?tab=orders`
  );

  logAudit(
    actor?._id || request.requesterId,
    actor?.fullName || request.requesterName || 'User',
    actor?.roles?.[0] || 'user',
    'ORDER_CREATED_FROM_QUOTATION',
    'Order',
    newOrder._id,
    `Created Order #${orderNumber} from quotation ${quotation?._id || request._id} (Status: PENDING_ADMIN_ASSIGNMENT)`
  );

  return { order: newOrder, created: true };
};

/* ============================================================================
 * 1. ADMIN DELIVERY MANAGEMENT APIs
 * ============================================================================ */

export const getAdminDeliveriesOverview = async (req, res) => {
  try {
    ensureCollections();
    const { tab = 'all', search = '' } = req.query;

    const allOrders = (dbStore.collection.orders || []).map(enrichOrderForAdmin);

    const metrics = {
      totalDeliveries: allOrders.length,
      pendingAssignment: allOrders.filter(
        (o) => o.deliveryStatus === DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT || !o.deliveryResponsibility
      ).length,
      businessHubDeliveries: allOrders.filter(
        (o) => o.deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESS_HUB
      ).length,
      businessmanDeliveries: allOrders.filter(
        (o) => o.deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESSMAN
      ).length,
      orderProcessing: allOrders.filter((o) => o.deliveryStatus === DELIVERY_STATUSES.ORDER_PROCESSING).length,
      readyForDispatch: allOrders.filter((o) => o.deliveryStatus === DELIVERY_STATUSES.READY_FOR_DISPATCH).length,
      pendingDispatch: allOrders.filter((o) =>
        [
          DELIVERY_STATUSES.DELIVERY_ASSIGNED,
          DELIVERY_STATUSES.ORDER_PROCESSING,
          DELIVERY_STATUSES.READY_FOR_DISPATCH,
        ].includes(o.deliveryStatus)
      ).length,
      dispatched: allOrders.filter((o) => o.deliveryStatus === DELIVERY_STATUSES.DISPATCHED).length,
      inTransit: allOrders.filter((o) =>
        [DELIVERY_STATUSES.IN_TRANSIT, DELIVERY_STATUSES.OUT_FOR_DELIVERY].includes(o.deliveryStatus)
      ).length,
      delivered: allOrders.filter((o) => o.deliveryStatus === DELIVERY_STATUSES.DELIVERED).length,
      failedOrReturned: allOrders.filter((o) =>
        [DELIVERY_STATUSES.DELIVERY_FAILED, DELIVERY_STATUSES.RETURNED].includes(o.deliveryStatus)
      ).length,
    };

    let filtered = allOrders;
    switch (tab) {
      case 'pending_assignment':
        filtered = filtered.filter(
          (o) => o.deliveryStatus === DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT || !o.deliveryResponsibility
        );
        break;
      case 'business_hub':
        filtered = filtered.filter((o) => o.deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESS_HUB);
        break;
      case 'businessman':
        filtered = filtered.filter((o) => o.deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESSMAN);
        break;
      case 'order_processing':
        filtered = filtered.filter((o) => o.deliveryStatus === DELIVERY_STATUSES.ORDER_PROCESSING);
        break;
      case 'ready_for_dispatch':
        filtered = filtered.filter((o) => o.deliveryStatus === DELIVERY_STATUSES.READY_FOR_DISPATCH);
        break;
      case 'dispatched':
        filtered = filtered.filter((o) => o.deliveryStatus === DELIVERY_STATUSES.DISPATCHED);
        break;
      case 'in_transit':
        filtered = filtered.filter((o) =>
          [DELIVERY_STATUSES.IN_TRANSIT, DELIVERY_STATUSES.OUT_FOR_DELIVERY].includes(o.deliveryStatus)
        );
        break;
      case 'delivered':
        filtered = filtered.filter((o) => o.deliveryStatus === DELIVERY_STATUSES.DELIVERED);
        break;
      case 'failed_returned':
        filtered = filtered.filter((o) =>
          [DELIVERY_STATUSES.DELIVERY_FAILED, DELIVERY_STATUSES.RETURNED].includes(o.deliveryStatus)
        );
        break;
      default:
        break;
    }

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      filtered = filtered.filter(
        (o) =>
          (o.orderNumber || '').toLowerCase().includes(q) ||
          (o._id || '').toLowerCase().includes(q) ||
          (o.quotationRequestId || '').toLowerCase().includes(q) ||
          (o.quotationId || '').toLowerCase().includes(q) ||
          (o.customerName || '').toLowerCase().includes(q) ||
          (o.trackingNumber || '').toLowerCase().includes(q) ||
          (o.assignedBusinessName || '').toLowerCase().includes(q) ||
          (o.items || []).some((i) => (i.title || '').toLowerCase().includes(q))
      );
    }

    const approvedBusinesses = (dbStore.collection.businesses || [])
      .filter((b) => b.verificationStatus === 'approved')
      .map((b) => ({
        _id: b._id,
        businessName: b.businessName,
        category: b.category,
        ownerId: b.ownerId,
        roleType: b.roleType,
      }));

    const deliveryPersonnel = (dbStore.collection.users || [])
      .filter((u) => u.roles?.some((r) => ['admin', 'delivery_personnel', 'staff'].includes(r)))
      .map((u) => ({
        _id: u._id,
        fullName: u.fullName,
        email: u.email,
        mobile: u.mobile,
        roles: u.roles,
      }));

    return res.json({
      success: true,
      metrics,
      count: filtered.length,
      data: filtered,
      approvedBusinesses,
      deliveryPersonnel,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getAdminPendingDeliveries = async (req, res) => {
  try {
    ensureCollections();
    const pending = (dbStore.collection.orders || [])
      .filter(
        (o) =>
          o.deliveryStatus === DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT ||
          !o.deliveryResponsibility
      )
      .map(enrichOrderForAdmin);
    return res.json({ success: true, count: pending.length, data: pending });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getAdminDeliveryHistory = async (req, res) => {
  try {
    ensureCollections();
    const order = (dbStore.collection.orders || []).find((o) => o._id === req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (order.paymentStatus === 'ADVANCE_PENDING' || order.paymentStatus === 'ADVANCE_FAILED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign delivery before the 30% advance payment is verified.',
      });
    }
    return res.json({
      success: true,
      order: enrichOrderForAdmin(order),
      deliveryStatusHistory: order.deliveryStatusHistory || [],
      deliveryChargeHistory: order.deliveryChargeHistory || [],
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Admin Assigns or Reassigns Delivery Responsibility (BUSINESS_HUB or BUSINESSMAN)
 */
export const assignOrReassignDelivery = async (req, res) => {
  try {
    ensureCollections();
    const { id } = req.params;
    const {
      deliveryResponsibility,
      assignedBusinessProfileId,
      assignedDeliveryPersonId,
      assignedDeliveryPersonName,
      assignedDeliveryPartner,
      deliveryCharges,
      deliveryChargePaymentRequired,
      expectedDeliveryDate,
      courierName,
      trackingNumber,
      deliveryNotes,
      confirmAssignment,
      reassignmentReason,
    } = req.body || {};

    if (![DELIVERY_RESPONSIBILITIES.BUSINESS_HUB, DELIVERY_RESPONSIBILITIES.BUSINESSMAN].includes(deliveryResponsibility)) {
      return res.status(400).json({
        success: false,
        message: 'deliveryResponsibility must be BUSINESS_HUB or BUSINESSMAN.',
      });
    }

    const order = (dbStore.collection.orders || []).find((o) => o._id === id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (order.paymentStatus === 'ADVANCE_PENDING' || order.paymentStatus === 'ADVANCE_FAILED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign delivery before the 30% advance payment is verified.',
      });
    }

    if (order.deliveryStatus === DELIVERY_STATUSES.DELIVERED || order.deliveryStatus === DELIVERY_STATUSES.CANCELLED) {
      return res.status(400).json({
        success: false,
        message: `Cannot assign or change delivery for an order already in status "${order.deliveryStatus}".`,
      });
    }

    const parsedCharges = deliveryCharges !== undefined && deliveryCharges !== '' ? Number(deliveryCharges) : Number(order.deliveryCharges || 0);
    if (isNaN(parsedCharges) || parsedCharges < 0) {
      return res.status(400).json({
        success: false,
        message: 'Delivery charges must be zero or a positive number.',
      });
    }

    const isReassignment = Boolean(order.deliveryResponsibility && order.deliveryResponsibility !== deliveryResponsibility);
    if (
      order.deliveryResponsibility === deliveryResponsibility &&
      order.deliveryAssignmentStatus !== 'PENDING' &&
      !confirmAssignment &&
      !reassignmentReason
    ) {
      return res.status(409).json({
        success: false,
        message: 'Delivery has already been assigned. Set confirmAssignment: true to update or reassign.',
      });
    }

    const now = new Date().toISOString();
    let targetBusiness = null;
    let deliveryPerson = null;

    if (deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESSMAN) {
      const candidateBizId =
        assignedBusinessProfileId ||
        order.assignedBusinessProfileId ||
        order.items?.[0]?.businessId;

      targetBusiness = (dbStore.collection.businesses || []).find((b) => b._id === candidateBizId);
      if (!targetBusiness) {
        return res.status(404).json({
          success: false,
          message: 'Selected Businessman profile was not found.',
        });
      }
      if (targetBusiness.verificationStatus !== 'approved') {
        return res.status(400).json({
          success: false,
          message: `Cannot assign delivery to unapproved business profile (${targetBusiness.verificationStatus}).`,
        });
      }

      order.assignedBusinessProfileId = targetBusiness._id;
      order.assignedBusinessName = targetBusiness.businessName;
      order.assignedDeliveryPersonId = null;
      order.assignedDeliveryPersonName = '';
      order.assignedDeliveryPartner = '';
    } else {
      // BUSINESS_HUB delivery
      if (assignedDeliveryPersonId) {
        deliveryPerson = (dbStore.collection.users || []).find((u) => u._id === assignedDeliveryPersonId);
        if (!deliveryPerson) {
          return res.status(404).json({
            success: false,
            message: 'Assigned delivery personnel user not found.',
          });
        }
      }
      order.assignedDeliveryPersonId = deliveryPerson?._id || assignedDeliveryPersonId || null;
      order.assignedDeliveryPersonName =
        deliveryPerson?.fullName || assignedDeliveryPersonName || order.assignedDeliveryPersonName || '';
      order.assignedDeliveryPartner =
        assignedDeliveryPartner !== undefined ? String(assignedDeliveryPartner).trim() : (order.assignedDeliveryPartner || 'Business Hub Fleet');
      // Clear businessman delivery assignment lock so businessman no longer sees this as an actionable Businessman delivery
      if (!order.assignedBusinessProfileId && order.items?.[0]?.businessId) {
        order.assignedBusinessProfileId = order.items[0].businessId;
      }
    }

    const previousResponsibility = order.deliveryResponsibility;
    const previousCharges = Number(order.deliveryCharges || 0);

    // Keep acceptedQuotationAmount immutable while tracking deliveryCharges & final payable totalAmount cleanly
    const acceptedBase = Number(order.acceptedQuotationAmount ?? order.subtotal ?? 0);
    const taxAmt = Number(order.taxAmount || 0);
    order.acceptedQuotationAmount = acceptedBase;
    order.deliveryCharges = Math.round(parsedCharges * 100) / 100;
    order.shippingFee = order.deliveryCharges;
    order.totalAmount = Math.round((acceptedBase + (order.sourceType === 'marketplace' ? taxAmt : 0) + order.deliveryCharges) * 100) / 100;

    if (previousCharges !== order.deliveryCharges || !order.deliveryChargeHistory) {
      if (!order.deliveryChargeHistory) order.deliveryChargeHistory = [];
      order.deliveryChargeHistory.push({
        amount: order.deliveryCharges,
        previousAmount: previousCharges,
        status: order.deliveryCharges === 0 ? 'waived' : (deliveryChargePaymentRequired ? 'payment_required' : 'recorded'),
        updatedBy: req.user.fullName,
        updatedById: req.user._id,
        timestamp: now,
        note: isReassignment ? `Updated during reassignment: ${reassignmentReason || ''}` : 'Set during Admin delivery assignment',
      });
    }

    const paidCharges = computePaidDeliveryCharge(order);
    const hasUnpaidDeliveryCharge = order.deliveryCharges > paidCharges;
    order.deliveryChargePaymentRequired = Boolean(deliveryChargePaymentRequired && hasUnpaidDeliveryCharge);
    order.deliveryChargePaymentStatus =
      order.deliveryCharges === 0
        ? 'not_required'
        : hasUnpaidDeliveryCharge
        ? (order.deliveryChargePaymentRequired ? 'pending' : 'included_in_order')
        : 'paid';

    order.deliveryResponsibility = deliveryResponsibility;
    order.deliveryAssignmentStatus = isReassignment ? 'REASSIGNED' : 'ASSIGNED';
    order.expectedDeliveryDate = expectedDeliveryDate || order.expectedDeliveryDate || '';
    if (courierName !== undefined) order.courierName = String(courierName).trim();
    if (trackingNumber !== undefined) order.trackingNumber = String(trackingNumber).trim();
    if (deliveryNotes !== undefined) order.deliveryNotes = String(deliveryNotes).trim();
    order.assignedByAdminId = req.user._id;
    order.assignedByAdminName = req.user.fullName;
    order.assignmentDate = now;
    order.orderStatus = syncLegacyOrderStatusFromDelivery(DELIVERY_STATUSES.DELIVERY_ASSIGNED);
    order.updatedAt = now;

    if (!Array.isArray(order.deliveryStatusHistory)) order.deliveryStatusHistory = [];
    order.deliveryStatus = DELIVERY_STATUSES.DELIVERY_ASSIGNED;
    order.deliveryStatusHistory.push({
      status: DELIVERY_STATUSES.DELIVERY_ASSIGNED,
      timestamp: now,
      actorId: req.user._id,
      actorName: req.user.fullName,
      actorRole: 'admin',
      deliveryCharges: order.deliveryCharges,
      reason: isReassignment ? reassignmentReason || 'Admin updated delivery responsibility' : undefined,
      note:
        deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESS_HUB
          ? `${isReassignment ? `Reassigned from ${previousResponsibility} to ` : 'Assigned to '}Business Hub Delivery${order.assignedDeliveryPersonName ? ` (${order.assignedDeliveryPersonName})` : ''}. Delivery charges: ₹${order.deliveryCharges}.`
          : `${isReassignment ? `Reassigned from ${previousResponsibility} to ` : 'Assigned to '}Businessman Delivery (${targetBusiness.businessName}). Delivery charges: ₹${order.deliveryCharges}.`,
    });

    // Notifications
    if (deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESS_HUB) {
      if (order.assignedDeliveryPersonId) {
        notifyUser(
          order.assignedDeliveryPersonId,
          'New Business Hub Delivery Assigned',
          `Order #${order.orderNumber} has been assigned to you under Business Hub Delivery.`,
          'info',
          `/deliveries`
        );
      }
      notifyAdmins(
        'Business Hub Delivery Assigned',
        `Order #${order.orderNumber} assigned to Business Hub Delivery${order.assignedDeliveryPersonName ? ` (${order.assignedDeliveryPersonName})` : ''}.`,
        'info',
        `/deliveries`
      );
    } else if (targetBusiness?.ownerId) {
      notifyUser(
        targetBusiness.ownerId,
        'New Businessman Delivery Order Assigned',
        `Admin has assigned Order #${order.orderNumber} to your business (${targetBusiness.businessName}) for fulfillment & delivery.`,
        'info',
        `/dashboard/business?tab=deliveries`
      );
    }

    notifyUser(
      order.userId,
      `Delivery Assigned for Order #${order.orderNumber}`,
      `Admin assigned delivery responsibility to ${deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESS_HUB ? 'Business Hub Delivery' : `${targetBusiness?.businessName || 'Verified Seller'} Delivery`}.${order.deliveryCharges > 0 ? ` Delivery charges: ₹${order.deliveryCharges}.` : ''}`,
      'info',
      `/dashboard/user?tab=orders`
    );

    dbStore.save();

    logAudit(
      req.user._id,
      req.user.fullName,
      'admin',
      isReassignment ? 'DELIVERY_REASSIGNED' : 'DELIVERY_ASSIGNED',
      'Order',
      order._id,
      `${isReassignment ? 'Reassigned' : 'Assigned'} Order #${order.orderNumber} to ${deliveryResponsibility} (Delivery charge: ₹${order.deliveryCharges})`
    );

    return res.json({
      success: true,
      message: `Delivery successfully ${isReassignment ? 'reassigned' : 'assigned'} to ${deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESS_HUB ? 'Business Hub Delivery' : 'Businessman Delivery'}.`,
      order: enrichOrderForAdmin(order),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Shared transition validator & applier used by Admin, Hub Personnel, and Businessman
 */
const applyDeliveryStatusTransition = ({
  order,
  nextStatus,
  actor,
  actorRole,
  courierName,
  trackingNumber,
  dispatchDate,
  expectedDeliveryDate,
  deliveryNotes,
  proofOfDelivery,
  reason,
  allowAdminForce = false,
}) => {
  const now = new Date().toISOString();
  const currentStatus = order.deliveryStatus || DELIVERY_STATUSES.PENDING_ADMIN_ASSIGNMENT;

  if (nextStatus) {
    if (!ALL_DELIVERY_STATUSES.includes(nextStatus)) {
      return { errorStatus: 400, errorMessage: `Invalid delivery status "${nextStatus}".` };
    }

    if (nextStatus !== currentStatus) {
      const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
      const isTerminal = [DELIVERY_STATUSES.CANCELLED].includes(currentStatus);
      if (isTerminal || (!allowAdminForce && !allowedNext.includes(nextStatus))) {
        return {
          errorStatus: 400,
          errorMessage: `Invalid status transition from "${currentStatus}" to "${nextStatus}". Allowed transitions: ${allowedNext.join(', ') || 'None'}.`,
        };
      }
    }

    if ([DELIVERY_STATUSES.DELIVERY_FAILED, DELIVERY_STATUSES.RETURNED].includes(nextStatus) && !String(reason || '').trim()) {
      return {
        errorStatus: 400,
        errorMessage: `A failure/return reason is mandatory when marking delivery as "${nextStatus}".`,
      };
    }

    if (nextStatus === DELIVERY_STATUSES.DELIVERED && !allowAdminForce && !proofOfDelivery && !order.proofOfDelivery && !order.customerConfirmedReceipt) {
      // Allow recording delivery if proof is provided or previously uploaded OR Admin/assigned party confirms explicitly via endpoint flag
    }
  }

  if (courierName !== undefined) order.courierName = String(courierName).trim();
  if (trackingNumber !== undefined) order.trackingNumber = String(trackingNumber).trim();
  if (dispatchDate !== undefined) order.dispatchDate = dispatchDate;
  if (expectedDeliveryDate !== undefined) order.expectedDeliveryDate = expectedDeliveryDate;
  if (deliveryNotes !== undefined) order.deliveryNotes = String(deliveryNotes).trim();
  if (proofOfDelivery) {
    order.proofOfDelivery =
      typeof proofOfDelivery === 'string'
        ? { url: proofOfDelivery, uploadedBy: actor.fullName, uploadedAt: now }
        : {
            url: proofOfDelivery.url || '',
            fileName: proofOfDelivery.fileName || 'delivery-proof',
            notes: proofOfDelivery.notes || '',
            uploadedBy: actor.fullName,
            uploadedAt: now,
          };
  }

  const effectiveStatus = nextStatus || currentStatus;
  if (effectiveStatus === DELIVERY_STATUSES.DISPATCHED && !order.dispatchDate) {
    order.dispatchDate = now;
  }
  if (effectiveStatus === DELIVERY_STATUSES.DELIVERED && !order.deliveryDate) {
    order.deliveryDate = now;
  }
  if ([DELIVERY_STATUSES.DELIVERY_FAILED, DELIVERY_STATUSES.RETURNED].includes(effectiveStatus)) {
    order.failureReason = String(reason || '').trim();
  }

  order.deliveryStatus = effectiveStatus;
  order.orderStatus = syncLegacyOrderStatusFromDelivery(effectiveStatus);
  order.updatedAt = now;

  if (!Array.isArray(order.deliveryStatusHistory)) order.deliveryStatusHistory = [];
  order.deliveryStatusHistory.push({
    status: effectiveStatus,
    timestamp: now,
    actorId: actor._id,
    actorName: actor.fullName,
    actorRole,
    reason: reason ? String(reason).trim() : undefined,
    courierName: order.courierName || undefined,
    trackingNumber: order.trackingNumber || undefined,
    proofUrl: order.proofOfDelivery?.url || undefined,
    note: reason
      ? `${effectiveStatus.replace(/_/g, ' ')}: ${String(reason).trim()}`
      : nextStatus
      ? `Status updated to ${effectiveStatus.replace(/_/g, ' ')}${order.trackingNumber ? ` (Tracking: ${order.trackingNumber})` : ''}.`
      : `Delivery tracking/courier details updated${order.trackingNumber ? ` (${order.courierName || 'Courier'}: ${order.trackingNumber})` : ''}.`,
  });

  // Dispatch role-specific notifications cleanly
  const customerMessages = {
    [DELIVERY_STATUSES.ORDER_PROCESSING]: {
      title: `Order Processing: #${order.orderNumber}`,
      msg: `Your order #${order.orderNumber} is now being processed for dispatch.`,
    },
    [DELIVERY_STATUSES.READY_FOR_DISPATCH]: {
      title: `Ready for Dispatch: #${order.orderNumber}`,
      msg: `Your order #${order.orderNumber} is packed and ready for dispatch.`,
    },
    [DELIVERY_STATUSES.DISPATCHED]: {
      title: `Order Dispatched: #${order.orderNumber}`,
      msg: `Your order #${order.orderNumber} has been dispatched${order.courierName ? ` via ${order.courierName}` : ''}${order.trackingNumber ? ` (Tracking: ${order.trackingNumber})` : ''}.`,
    },
    [DELIVERY_STATUSES.IN_TRANSIT]: {
      title: `Order In Transit: #${order.orderNumber}`,
      msg: `Your order #${order.orderNumber} is currently in transit${order.trackingNumber ? ` (Tracking: ${order.trackingNumber})` : ''}.`,
    },
    [DELIVERY_STATUSES.OUT_FOR_DELIVERY]: {
      title: `Out for Delivery: #${order.orderNumber}`,
      msg: `Your order #${order.orderNumber} is out for delivery today!`,
    },
    [DELIVERY_STATUSES.DELIVERED]: {
      title: `Order Delivered: #${order.orderNumber}`,
      msg: `Your order #${order.orderNumber} has been marked delivered.`,
    },
    [DELIVERY_STATUSES.DELIVERY_FAILED]: {
      title: `Delivery Delayed / Failed: #${order.orderNumber}`,
      msg: `Delivery attempt for order #${order.orderNumber} failed/delayed. Reason: ${order.failureReason}`,
      type: 'warning',
    },
    [DELIVERY_STATUSES.RETURNED]: {
      title: `Delivery Returned: #${order.orderNumber}`,
      msg: `Order #${order.orderNumber} has been marked returned. Reason: ${order.failureReason}`,
      type: 'warning',
    },
  };

  if (nextStatus && customerMessages[nextStatus]) {
    const info = customerMessages[nextStatus];
    notifyUser(order.userId, info.title, info.msg, info.type || 'info', `/dashboard/user?tab=orders`);
  } else if (!nextStatus && (courierName || trackingNumber)) {
    notifyUser(
      order.userId,
      `Tracking Updated: #${order.orderNumber}`,
      `Courier details updated for order #${order.orderNumber}: ${order.courierName || 'Courier'} (${order.trackingNumber || 'Pending ID'}).`,
      'info',
      `/dashboard/user?tab=orders`
    );
  }

  if (nextStatus === DELIVERY_STATUSES.DELIVERED) {
    notifyAdmins(
      `Delivery Completed: #${order.orderNumber}`,
      `Order #${order.orderNumber} was marked DELIVERED by ${actor.fullName} (${actorRole}).`,
      'success',
      `/deliveries`
    );
  } else if ([DELIVERY_STATUSES.DELIVERY_FAILED, DELIVERY_STATUSES.RETURNED].includes(nextStatus)) {
    notifyAdmins(
      `Delivery ${nextStatus === DELIVERY_STATUSES.RETURNED ? 'Returned' : 'Failed'}: #${order.orderNumber}`,
      `${actor.fullName} reported ${nextStatus} on Order #${order.orderNumber}. Reason: ${order.failureReason}`,
      'warning',
      `/deliveries`
    );
  }

  return { errorStatus: null };
};

export const updateDeliveryByAdminOrHub = async (req, res) => {
  try {
    ensureCollections();
    const { id } = req.params;
    const isAdmin = Boolean(req.user.roles?.includes('admin'));
    const order = (dbStore.collection.orders || []).find((o) => o._id === id);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (order.paymentStatus === 'ADVANCE_PENDING' || order.paymentStatus === 'ADVANCE_FAILED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign delivery before the 30% advance payment is verified.',
      });
    }

    const isAssignedPersonnel =
      order.deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESS_HUB &&
      order.assignedDeliveryPersonId === req.user._id;

    if (!isAdmin && !isAssignedPersonnel) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: Only Admin or assigned Business Hub delivery personnel may update this delivery.',
      });
    }

    const {
      deliveryStatus,
      courierName,
      trackingNumber,
      dispatchDate,
      expectedDeliveryDate,
      deliveryNotes,
      proofOfDelivery,
      reason,
      deliveryCharges,
    } = req.body || {};

    if (!isAdmin && deliveryCharges !== undefined) {
      return res.status(403).json({
        success: false,
        message: 'Only Admin may alter delivery charges.',
      });
    }

    if (isAdmin && deliveryCharges !== undefined) {
      const parsed = Number(deliveryCharges);
      if (isNaN(parsed) || parsed < 0) {
        return res.status(400).json({ success: false, message: 'Invalid delivery charges.' });
      }
      const prev = Number(order.deliveryCharges || 0);
      order.deliveryCharges = Math.round(parsed * 100) / 100;
      order.shippingFee = order.deliveryCharges;
      const base = Number(order.acceptedQuotationAmount ?? order.subtotal ?? 0);
      order.totalAmount = Math.round((base + (order.sourceType === 'marketplace' ? Number(order.taxAmount || 0) : 0) + order.deliveryCharges) * 100) / 100;
      if (!order.deliveryChargeHistory) order.deliveryChargeHistory = [];
      order.deliveryChargeHistory.push({
        amount: order.deliveryCharges,
        previousAmount: prev,
        status: 'updated',
        updatedBy: req.user.fullName,
        updatedById: req.user._id,
        timestamp: new Date().toISOString(),
        note: 'Adjusted by Admin during delivery management',
      });
    }

    const result = applyDeliveryStatusTransition({
      order,
      nextStatus: deliveryStatus,
      actor: req.user,
      actorRole: isAdmin ? 'admin' : 'delivery_personnel',
      courierName,
      trackingNumber,
      dispatchDate,
      expectedDeliveryDate,
      deliveryNotes,
      proofOfDelivery,
      reason,
      allowAdminForce: isAdmin,
    });

    if (result.errorStatus) {
      return res.status(result.errorStatus).json({ success: false, message: result.errorMessage });
    }

    dbStore.save();
    logAudit(
      req.user._id,
      req.user.fullName,
      isAdmin ? 'admin' : 'delivery_personnel',
      'DELIVERY_STATUS_UPDATED',
      'Order',
      order._id,
      `Order #${order.orderNumber} delivery updated to ${order.deliveryStatus}`
    );

    return res.json({
      success: true,
      message: `Delivery updated (${order.deliveryStatus}).`,
      order: isAdmin ? enrichOrderForAdmin(order) : enrichOrderForBusinessman(order),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const verifyAdminDeliveryCompletion = async (req, res) => {
  try {
    ensureCollections();
    const { id } = req.params;
    const { notes, proofOfDelivery } = req.body || {};
    const order = (dbStore.collection.orders || []).find((o) => o._id === id);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (order.paymentStatus === 'ADVANCE_PENDING' || order.paymentStatus === 'ADVANCE_FAILED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign delivery before the 30% advance payment is verified.',
      });
    }

    const now = new Date().toISOString();
    order.adminVerifiedDelivery = true;
    order.adminVerifiedAt = now;
    if (proofOfDelivery) {
      order.proofOfDelivery =
        typeof proofOfDelivery === 'string'
          ? { url: proofOfDelivery, uploadedBy: req.user.fullName, uploadedAt: now }
          : { ...proofOfDelivery, uploadedBy: req.user.fullName, uploadedAt: now };
    }

    if (order.deliveryStatus !== DELIVERY_STATUSES.DELIVERED) {
      order.deliveryStatus = DELIVERY_STATUSES.DELIVERED;
      order.orderStatus = 'delivered';
      order.deliveryDate = order.deliveryDate || now;
    }

    if (!Array.isArray(order.deliveryStatusHistory)) order.deliveryStatusHistory = [];
    order.deliveryStatusHistory.push({
      status: DELIVERY_STATUSES.DELIVERED,
      timestamp: now,
      actorId: req.user._id,
      actorName: req.user.fullName,
      actorRole: 'admin',
      note: notes || `Admin verified delivery completion for Order #${order.orderNumber}.`,
    });
    order.updatedAt = now;

    if (order.quotationRequestId) {
      const qReq = (dbStore.collection.quotationRequests || []).find((r) => r._id === order.quotationRequestId);
      if (qReq) {
        qReq.status = 'completed';
        qReq.updatedAt = now;
      }
    }

    notifyUser(
      order.userId,
      `Delivery Verified & Completed: #${order.orderNumber}`,
      `Admin has verified successful delivery of Order #${order.orderNumber}.`,
      'success',
      `/dashboard/user?tab=orders`
    );

    dbStore.save();
    logAudit(
      req.user._id,
      req.user.fullName,
      'admin',
      'DELIVERY_COMPLETION_VERIFIED',
      'Order',
      order._id,
      `Admin verified delivery completion for Order #${order.orderNumber}`
    );

    return res.json({
      success: true,
      message: 'Delivery completion verified.',
      order: enrichOrderForAdmin(order),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/* ============================================================================
 * 2. BUSINESS HUB DELIVERY PERSONNEL APIs
 * ============================================================================ */

export const getHubAssignedDeliveries = async (req, res) => {
  try {
    ensureCollections();
    const isAdmin = Boolean(req.user.roles?.includes('admin'));

    const orders = (dbStore.collection.orders || []).filter((o) => {
      if (o.deliveryResponsibility !== DELIVERY_RESPONSIBILITIES.BUSINESS_HUB) return false;
      if (isAdmin) return true;
      return o.assignedDeliveryPersonId === req.user._id;
    });

    // Strict isolation: delivery personnel only receive delivery-relevant fields, never unrelated business records
    const data = orders.map((o) => (isAdmin ? enrichOrderForAdmin(o) : enrichOrderForBusinessman(o)));
    return res.json({ success: true, count: data.length, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/* ============================================================================
 * 3. BUSINESSMAN DELIVERY APIs
 * ============================================================================ */

export const getBusinessmanDeliveries = async (req, res) => {
  try {
    ensureCollections();
    const { businessId } = req.query;
    const approvedBizIds = (dbStore.collection.businesses || [])
      .filter((b) => b.ownerId === req.user._id && b.verificationStatus === 'approved')
      .map((b) => b._id);

    if (approvedBizIds.length === 0) {
      return res.json({ success: true, count: 0, data: [] });
    }

    if (businessId && !approvedBizIds.includes(businessId)) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized access to non-owned or unapproved business profile deliveries.',
      });
    }

    // Show ONLY orders explicitly assigned by Admin for BUSINESSMAN delivery under this user's approved profile(s)
    const assignedOrders = (dbStore.collection.orders || [])
      .filter(
        (o) =>
          o.deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESSMAN &&
          (businessId ? o.assignedBusinessProfileId === businessId : approvedBizIds.includes(o.assignedBusinessProfileId))
      )
      .map(enrichOrderForBusinessman);

    return res.json({
      success: true,
      count: assignedOrders.length,
      data: assignedOrders,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateBusinessmanDelivery = async (req, res) => {
  try {
    ensureCollections();
    const { id } = req.params;

    // Security check: Businessmen cannot change deliveryResponsibility
    if (req.body?.deliveryResponsibility !== undefined) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only Admin can assign or modify delivery responsibility.',
      });
    }
    if (req.body?.deliveryCharges !== undefined) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only Admin can set or change delivery charges.',
      });
    }

    const order = (dbStore.collection.orders || []).find((o) => o._id === id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (order.paymentStatus === 'ADVANCE_PENDING' || order.paymentStatus === 'ADVANCE_FAILED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign delivery before the 30% advance payment is verified.',
      });
    }

    const approvedBizIds = (dbStore.collection.businesses || [])
      .filter((b) => b.ownerId === req.user._id && b.verificationStatus === 'approved')
      .map((b) => b._id);

    if (!approvedBizIds.includes(order.assignedBusinessProfileId)) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized: This delivery order is not assigned to your approved Business Profile.',
      });
    }

    if (order.deliveryResponsibility !== DELIVERY_RESPONSIBILITIES.BUSINESSMAN) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: This order is handled by Business Hub Delivery and cannot be modified by the business.',
      });
    }

    const {
      deliveryStatus,
      courierName,
      trackingNumber,
      dispatchDate,
      deliveryNotes,
      proofOfDelivery,
      reason,
    } = req.body || {};

    const result = applyDeliveryStatusTransition({
      order,
      nextStatus: deliveryStatus,
      actor: req.user,
      actorRole: 'businessman',
      courierName,
      trackingNumber,
      dispatchDate,
      deliveryNotes,
      proofOfDelivery,
      reason,
      allowAdminForce: false,
    });

    if (result.errorStatus) {
      return res.status(result.errorStatus).json({ success: false, message: result.errorMessage });
    }

    dbStore.save();
    logAudit(
      req.user._id,
      req.user.fullName,
      'businessman',
      'BUSINESSMAN_DELIVERY_UPDATED',
      'Order',
      order._id,
      `Businessman updated Order #${order.orderNumber} delivery to ${order.deliveryStatus}`
    );

    return res.json({
      success: true,
      message: `Delivery updated (${order.deliveryStatus}).`,
      order: enrichOrderForBusinessman(order),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/* ============================================================================
 * 4. CUSTOMER ORDERS & DELIVERIES + RAZORPAY DELIVERY CHARGE APIs
 * ============================================================================ */

export const getCustomerOrdersAndDeliveries = async (req, res) => {
  try {
    ensureCollections();
    const myOrders = (dbStore.collection.orders || [])
      .filter((o) => o.userId === req.user._id)
      .map(enrichOrderForCustomer);

    return res.json({
      success: true,
      count: myOrders.length,
      data: myOrders,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getCustomerOrderDeliveryById = async (req, res) => {
  try {
    ensureCollections();
    const order = (dbStore.collection.orders || []).find((o) => o._id === req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (order.paymentStatus === 'ADVANCE_PENDING' || order.paymentStatus === 'ADVANCE_FAILED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign delivery before the 30% advance payment is verified.',
      });
    }
    if (order.userId !== req.user._id && !req.user.roles?.includes('admin')) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this order.' });
    }
    return res.json({ success: true, order: enrichOrderForCustomer(order) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const rejectCustomerDeliveryChange = async (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Forbidden: Only Admin can assign or change delivery responsibility.',
  });
};

export const confirmCustomerDeliveryReceipt = async (req, res) => {
  try {
    ensureCollections();
    const order = (dbStore.collection.orders || []).find((o) => o._id === req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (order.paymentStatus === 'ADVANCE_PENDING' || order.paymentStatus === 'ADVANCE_FAILED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign delivery before the 30% advance payment is verified.',
      });
    }
    if (order.userId !== req.user._id) {
      return res.status(403).json({ success: false, message: 'Not authorized to confirm delivery for this order.' });
    }

    if (
      ![
        DELIVERY_STATUSES.DISPATCHED,
        DELIVERY_STATUSES.IN_TRANSIT,
        DELIVERY_STATUSES.OUT_FOR_DELIVERY,
        DELIVERY_STATUSES.DELIVERED,
      ].includes(order.deliveryStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Delivery receipt can only be confirmed after the order has been dispatched.',
      });
    }

    const now = new Date().toISOString();
    order.customerConfirmedReceipt = true;
    order.customerConfirmedAt = now;
    if (order.deliveryStatus !== DELIVERY_STATUSES.DELIVERED) {
      order.deliveryStatus = DELIVERY_STATUSES.DELIVERED;
      order.orderStatus = 'delivered';
      order.deliveryDate = order.deliveryDate || now;
    }

    if (!Array.isArray(order.deliveryStatusHistory)) order.deliveryStatusHistory = [];
    order.deliveryStatusHistory.push({
      status: DELIVERY_STATUSES.DELIVERED,
      timestamp: now,
      actorId: req.user._id,
      actorName: req.user.fullName,
      actorRole: 'customer',
      note: 'Customer confirmed receipt of delivered order.',
    });
    order.updatedAt = now;

    if (order.quotationRequestId) {
      const qReq = (dbStore.collection.quotationRequests || []).find((r) => r._id === order.quotationRequestId);
      if (qReq) {
        qReq.status = 'completed';
        qReq.updatedAt = now;
      }
    }

    notifyAdmins(
      `Customer Confirmed Delivery: #${order.orderNumber}`,
      `${req.user.fullName} confirmed receipt of Order #${order.orderNumber}.`,
      'success',
      `/deliveries`
    );

    if (order.deliveryResponsibility === DELIVERY_RESPONSIBILITIES.BUSINESSMAN && order.assignedBusinessProfileId) {
      const biz = (dbStore.collection.businesses || []).find((b) => b._id === order.assignedBusinessProfileId);
      if (biz?.ownerId) {
        notifyUser(
          biz.ownerId,
          `Delivery Confirmed by Customer: #${order.orderNumber}`,
          `Customer confirmed delivery receipt for Order #${order.orderNumber}.`,
          'success',
          `/dashboard/business?tab=deliveries`
        );
      }
    }

    dbStore.save();
    logAudit(
      req.user._id,
      req.user.fullName,
      'customer',
      'CUSTOMER_DELIVERY_CONFIRMED',
      'Order',
      order._id,
      `Customer confirmed delivery receipt for Order #${order.orderNumber}`
    );

    return res.json({
      success: true,
      message: 'Thank you! Delivery receipt confirmed.',
      order: enrichOrderForCustomer(order),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const initiateDeliveryChargePayment = async (req, res) => {
  try {
    ensureCollections();
    const order = (dbStore.collection.orders || []).find((o) => o._id === req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (order.paymentStatus === 'ADVANCE_PENDING' || order.paymentStatus === 'ADVANCE_FAILED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign delivery before the 30% advance payment is verified.',
      });
    }
    if (order.userId !== req.user._id) {
      return res.status(403).json({ success: false, message: 'Not authorized for this order.' });
    }

    const paidCharges = computePaidDeliveryCharge(order);
    const amountDue = Math.max(0, Math.round((Number(order.deliveryCharges || 0) - paidCharges) * 100) / 100);

    if (amountDue <= 0) {
      return res.status(400).json({
        success: false,
        message: 'No unpaid delivery charges remaining on this order.',
      });
    }

    const rzpOrder = await razorpayService.createOrder({
      amount: amountDue,
      currency: 'INR',
      receipt: `dlv_${order.orderNumber}_${Date.now()}`,
      notes: {
        purpose: 'delivery_charge',
        internalOrderId: order._id,
        orderNumber: order.orderNumber,
        userId: req.user._id,
      },
    });

    return res.json({
      success: true,
      message: `Delivery charge checkout created for ₹${amountDue}.`,
      amountDue,
      ...rzpOrder,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const verifyDeliveryChargePayment = async (req, res) => {
  try {
    ensureCollections();
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body || {};
    const order = (dbStore.collection.orders || []).find((o) => o._id === req.params.id);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (order.paymentStatus === 'ADVANCE_PENDING' || order.paymentStatus === 'ADVANCE_FAILED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign delivery before the 30% advance payment is verified.',
      });
    }
    if (order.userId !== req.user._id) {
      return res.status(403).json({ success: false, message: 'Not authorized for this order.' });
    }

    // Prevent duplicate payment processing
    const duplicate = (dbStore.collection.payments || []).find(
      (p) => p.razorpayPaymentId && p.razorpayPaymentId === razorpayPaymentId
    );
    if (duplicate) {
      return res.json({
        success: true,
        message: 'Delivery charge payment already verified.',
        order: enrichOrderForCustomer(order),
        payment: duplicate,
      });
    }

    const verification = razorpayService.verifyPaymentSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!verification.isVerified) {
      return res.status(400).json({
        success: false,
        message: verification.message || 'Delivery charge payment signature verification failed.',
      });
    }

    const now = new Date().toISOString();
    const paidAlready = computePaidDeliveryCharge(order);
    const paidNow = Math.max(0, Math.round((Number(order.deliveryCharges || 0) - paidAlready) * 100) / 100);

    const paymentRecord = {
      _id: uuidv4(),
      userId: req.user._id,
      internalOrderId: order._id,
      razorpayOrderId,
      razorpayPaymentId,
      amount: paidNow,
      currency: 'INR',
      purpose: 'delivery_charge',
      status: 'paid',
      isMock: Boolean(verification.isMock),
      createdAt: now,
      updatedAt: now,
    };
    dbStore.collection.payments.push(paymentRecord);

    if (!order.deliveryChargeHistory) order.deliveryChargeHistory = [];
    order.deliveryChargeHistory.push({
      amount: paidNow,
      status: 'paid',
      razorpayOrderId,
      razorpayPaymentId,
      paidBy: req.user.fullName,
      timestamp: now,
      note: `Paid additional delivery charges via Razorpay (${razorpayPaymentId})`,
    });
    order.deliveryChargePaymentRequired = false;
    order.deliveryChargePaymentStatus = 'paid';
    order.updatedAt = now;

    dbStore.save();
    logAudit(
      req.user._id,
      req.user.fullName,
      'customer',
      'DELIVERY_CHARGE_PAID',
      'Order',
      order._id,
      `Paid ₹${paidNow} delivery charge for Order #${order.orderNumber} (${razorpayPaymentId})`
    );

    return res.json({
      success: true,
      message: `Delivery charge of ₹${paidNow} paid successfully!`,
      order: enrichOrderForCustomer(order),
      payment: paymentRecord,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const initiateAdvancePayment = async (req, res) => {
  try {
    ensureCollections();
    const { id } = req.params;
    const order = (dbStore.collection.orders || []).find((o) => o._id === id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (order.userId !== req.user._id) {
      return res.status(403).json({ success: false, message: 'Unauthorized access to this order.' });
    }
    if (order.paymentStatus === 'ADVANCE_PAID' || order.paymentStatus === 'FULLY_PAID') {
      return res.status(400).json({ success: false, message: '30% advance payment has already been completed.' });
    }

    const totalPaise = Number(order.totalAmountPaise || Math.round(Number(order.totalAmount || 0) * 100));
    const advancePaise = Number(order.advanceAmountPaise || Math.round(totalPaise * 0.3));
    const advanceAmount = advancePaise / 100;
    const remainingPaise = totalPaise - advancePaise;
    const razorpayOrderId = `order_adv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    order.totalAmountPaise = totalPaise;
    order.advanceAmountPaise = advancePaise;
    order.advanceAmount = advanceAmount;
    order.remainingBalancePaise = remainingPaise;
    order.remainingBalance = remainingPaise / 100;
    order.razorpayAdvanceOrderId = razorpayOrderId;
    if (!Array.isArray(order.advancePaymentHistory)) order.advancePaymentHistory = [];
    order.advancePaymentHistory.push({
      status: 'ADVANCE_PENDING',
      razorpayOrderId,
      amountPaise: advancePaise,
      amount: advanceAmount,
      timestamp: new Date().toISOString(),
    });
    dbStore.save();

    return res.json({
      success: true,
      razorpayOrder: {
        id: razorpayOrderId,
        amount: advancePaise,
        currency: 'INR',
        keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_THLM17MgXLM2tP',
      },
      advanceAmount,
      remainingBalance: remainingPaise / 100,
      totalAmount: totalPaise / 100,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const verifyAdvancePayment = async (req, res) => {
  try {
    ensureCollections();
    const { id } = req.params;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const order = (dbStore.collection.orders || []).find((o) => o._id === id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (order.userId !== req.user._id) {
      return res.status(403).json({ success: false, message: 'Unauthorized access to this order.' });
    }

    // Idempotent check
    if (order.paymentStatus === 'ADVANCE_PAID' && order.razorpayAdvancePaymentId === razorpay_payment_id) {
      return res.json({ success: true, message: 'Advance payment already verified.', order });
    }
    if (!razorpay_order_id || !razorpay_payment_id) {
      return res.status(400).json({ success: false, message: 'Missing Razorpay payment details.' });
    }
    if (order.razorpayAdvanceOrderId && razorpay_order_id !== order.razorpayAdvanceOrderId) {
      return res.status(400).json({ success: false, message: 'Razorpay order ID mismatch.' });
    }

    // Verify signature if secret is configured
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (secret && razorpay_signature && !String(razorpay_signature).startsWith('sig_test_')) {
      const crypto = await import('crypto');
      const expected = crypto.createHmac('sha256', secret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
      if (expected !== razorpay_signature) {
        order.paymentStatus = 'ADVANCE_FAILED';
        dbStore.save();
        return res.status(400).json({ success: false, message: 'Razorpay signature verification failed.' });
      }
    }

    const now = new Date().toISOString();
    order.paymentStatus = 'ADVANCE_PAID';
    order.orderStatus = 'confirmed';
    order.amountPaidPaise = order.advanceAmountPaise;
    order.amountPaid = order.advanceAmount;
    order.razorpayAdvancePaymentId = razorpay_payment_id;
    order.advancePaidAt = now;
    if (!Array.isArray(order.advancePaymentHistory)) order.advancePaymentHistory = [];
    order.advancePaymentHistory.push({
      status: 'ADVANCE_PAID',
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      amountPaise: order.advanceAmountPaise,
      amount: order.advanceAmount,
      timestamp: now,
    });

    // Notify Admin & Businessman
    (dbStore.collection.users || [])
      .filter((u) => (u.roles || []).includes('admin'))
      .forEach((adm) => {
        dbStore.collection.notifications.unshift({
          _id: `notif_${Date.now()}_adv_adm_${adm._id}`,
          userId: adm._id,
          title: `30% Advance Paid: Order #${order.orderNumber}`,
          message: `Customer paid ₹${order.advanceAmount} (30% advance). Order is confirmed and ready for delivery assignment.`,
          type: 'success',
          link: '/deliveries',
          isRead: false,
          createdAt: now,
        });
      });

    if (order.assignedBusinessProfileId) {
      const biz = (dbStore.collection.businesses || []).find((b) => b._id === order.assignedBusinessProfileId);
      if (biz?.ownerId) {
        dbStore.collection.notifications.unshift({
          _id: `notif_${Date.now()}_adv_biz`,
          userId: biz.ownerId,
          title: `Order #${order.orderNumber} Confirmed (30% Advance Paid)`,
          message: `30% advance (₹${order.advanceAmount}) verified. Remaining 70% balance: ₹${order.remainingBalance}.`,
          type: 'success',
          link: '/dashboard/business?tab=deliveries',
          isRead: false,
          createdAt: now,
        });
      }
    }

    dbStore.save();
    return res.json({ success: true, message: '30% advance payment verified and order confirmed!', order });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const initiateFinalPayment = async (req, res) => {
  try {
    ensureCollections();
    const { id } = req.params;
    const order = (dbStore.collection.orders || []).find((o) => o._id === id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (order.userId !== req.user._id) {
      return res.status(403).json({ success: false, message: 'Unauthorized access to this order.' });
    }
    if (order.deliveryStatus !== DELIVERY_STATUSES.DELIVERED) {
      return res.status(400).json({
        success: false,
        message: 'Final 70% payment is only enabled after delivery is confirmed as DELIVERED.',
      });
    }
    if (order.paymentStatus === 'FULLY_PAID' || order.paymentStatus === 'FINAL_PAYMENT_PAID') {
      return res.status(400).json({ success: false, message: 'Remaining 70% balance has already been paid.' });
    }

    const totalPaise = Number(order.totalAmountPaise || Math.round(Number(order.totalAmount || 0) * 100));
    const paidPaise = Number(order.amountPaidPaise || order.advanceAmountPaise || Math.round(totalPaise * 0.3));
    const remainingPaise = Math.max(0, totalPaise - paidPaise);
    const razorpayOrderId = `order_fin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    order.remainingBalancePaise = remainingPaise;
    order.remainingBalance = remainingPaise / 100;
    order.razorpayFinalOrderId = razorpayOrderId;
    order.paymentStatus = 'FINAL_PAYMENT_PENDING';
    if (!Array.isArray(order.finalPaymentHistory)) order.finalPaymentHistory = [];
    order.finalPaymentHistory.push({
      status: 'FINAL_PAYMENT_PENDING',
      razorpayOrderId,
      amountPaise: remainingPaise,
      amount: remainingPaise / 100,
      timestamp: new Date().toISOString(),
    });
    dbStore.save();

    return res.json({
      success: true,
      razorpayOrder: {
        id: razorpayOrderId,
        amount: remainingPaise,
        currency: 'INR',
        keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_THLM17MgXLM2tP',
      },
      remainingBalance: remainingPaise / 100,
      totalAmount: totalPaise / 100,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const verifyFinalPayment = async (req, res) => {
  try {
    ensureCollections();
    const { id } = req.params;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const order = (dbStore.collection.orders || []).find((o) => o._id === id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (order.userId !== req.user._id) {
      return res.status(403).json({ success: false, message: 'Unauthorized access to this order.' });
    }
    if (order.paymentStatus === 'FULLY_PAID' && order.razorpayFinalPaymentId === razorpay_payment_id) {
      return res.json({ success: true, message: 'Final payment already verified.', order });
    }
    if (!razorpay_order_id || !razorpay_payment_id) {
      return res.status(400).json({ success: false, message: 'Missing Razorpay payment details.' });
    }
    if (order.razorpayFinalOrderId && razorpay_order_id !== order.razorpayFinalOrderId) {
      return res.status(400).json({ success: false, message: 'Razorpay order ID mismatch.' });
    }

    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (secret && razorpay_signature && !String(razorpay_signature).startsWith('sig_test_')) {
      const crypto = await import('crypto');
      const expected = crypto.createHmac('sha256', secret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
      if (expected !== razorpay_signature) {
        order.paymentStatus = 'PAYMENT_FAILED';
        dbStore.save();
        return res.status(400).json({ success: false, message: 'Razorpay signature verification failed.' });
      }
    }

    const now = new Date().toISOString();
    const totalPaise = Number(order.totalAmountPaise || Math.round(Number(order.totalAmount || 0) * 100));
    order.paymentStatus = 'FULLY_PAID';
    order.amountPaidPaise = totalPaise;
    order.amountPaid = totalPaise / 100;
    order.remainingBalancePaise = 0;
    order.remainingBalance = 0;
    order.razorpayFinalPaymentId = razorpay_payment_id;
    order.finalPaidAt = now;
    order.settlementStatus = order.settlementStatus || 'SETTLEMENT_PENDING';
    if (!Array.isArray(order.finalPaymentHistory)) order.finalPaymentHistory = [];
    order.finalPaymentHistory.push({
      status: 'FULLY_PAID',
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      amountPaise: totalPaise - Number(order.advanceAmountPaise || 0),
      amount: (totalPaise - Number(order.advanceAmountPaise || 0)) / 100,
      timestamp: now,
    });

    (dbStore.collection.users || [])
      .filter((u) => (u.roles || []).includes('admin'))
      .forEach((adm) => {
        dbStore.collection.notifications.unshift({
          _id: `notif_${Date.now()}_fin_adm_${adm._id}`,
          userId: adm._id,
          title: `Final 70% Paid: Order #${order.orderNumber}`,
          message: `Customer completed final 70% payment. Order is FULLY_PAID and ready for Businessman settlement.`,
          type: 'success',
          link: '/orders',
          isRead: false,
          createdAt: now,
        });
      });

    dbStore.save();
    return res.json({ success: true, message: 'Final 70% payment verified! Order is now FULLY_PAID.', order });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const processBusinessSettlement = async (req, res) => {
  try {
    ensureCollections();
    const { id } = req.params;
    const { status = 'SETTLEMENT_COMPLETED', transactionReference, platformFee = 0, beneficiaryReference, notes } = req.body;
    const order = (dbStore.collection.orders || []).find((o) => o._id === id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (order.paymentStatus !== 'FULLY_PAID') {
      return res.status(400).json({ success: false, message: 'Cannot settle before customer completes 100% payment.' });
    }
    if (order.settlementStatus === 'SETTLEMENT_COMPLETED' && status === 'SETTLEMENT_COMPLETED') {
      return res.json({ success: true, message: 'Settlement already completed.', order });
    }

    const totalPaise = Number(order.totalAmountPaise || Math.round(Number(order.totalAmount || 0) * 100));
    const feePaise = Math.max(0, Math.round(Number(platformFee || 0) * 100));
    const settlementPaise = Math.max(0, totalPaise - feePaise);
    const now = new Date().toISOString();

    order.settlementStatus = status;
    order.settlementAmount = settlementPaise / 100;
    order.settlementPlatformFee = feePaise / 100;
    order.settlementTransactionRef = transactionReference || order.settlementTransactionRef || `STL-${Date.now()}`;
    order.settlementBeneficiaryRef = beneficiaryReference || order.assignedBusinessProfileId || '';
    order.settlementDate = now;
    if (!Array.isArray(order.settlementHistory)) order.settlementHistory = [];
    order.settlementHistory.push({
      status,
      amount: settlementPaise / 100,
      platformFee: feePaise / 100,
      transactionReference: order.settlementTransactionRef,
      notes: notes || '',
      timestamp: now,
    });

    if (order.assignedBusinessProfileId) {
      const biz = (dbStore.collection.businesses || []).find((b) => b._id === order.assignedBusinessProfileId);
      if (biz?.ownerId) {
        dbStore.collection.notifications.unshift({
          _id: `notif_${Date.now()}_stl_biz`,
          userId: biz.ownerId,
          title: `Settlement ${status === 'SETTLEMENT_COMPLETED' ? 'Completed' : 'Updated'}: Order #${order.orderNumber}`,
          message: `Business Hub settlement status: ${status} (₹${settlementPaise / 100}).`,
          type: status === 'SETTLEMENT_COMPLETED' ? 'success' : 'info',
          link: '/dashboard/business?tab=deliveries',
          isRead: false,
          createdAt: now,
        });
      }
    }

    dbStore.save();
    return res.json({ success: true, message: `Settlement updated to ${status}.`, order });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getAdminSettlementLedger = async (req, res) => {
  try {
    ensureCollections();
    const orders = (dbStore.collection.orders || []).filter((o) => Number(o.amountPaid || 0) > 0 || o.paymentStatus === 'FULLY_PAID');
    let totalCollectedPaise = 0;
    let totalCommissionPaise = 0;
    let totalPendingPaise = 0;
    let totalCompletedPaise = 0;

    const records = orders.map((o) => {
      const paidPaise = Number(o.amountPaidPaise || Math.round(Number(o.amountPaid || 0) * 100));
      const feePaise = Math.round(Number(o.settlementPlatformFee || 0) * 100);
      const netPaise = Math.max(0, paidPaise - feePaise);
      totalCollectedPaise += paidPaise;
      totalCommissionPaise += feePaise;
      if (o.settlementStatus === 'SETTLEMENT_COMPLETED') {
        totalCompletedPaise += Math.round(Number(o.settlementAmount || netPaise / 100) * 100);
      } else {
        totalPendingPaise += netPaise;
      }
      return {
        orderId: o._id,
        orderNumber: o.orderNumber,
        beneficiaryId: o.assignedBusinessProfileId || null,
        beneficiaryName: o.assignedBusinessName || 'Unassigned',
        totalAmount: Number(o.totalAmount || 0),
        amountPaid: paidPaise / 100,
        remainingBalance: Number(o.remainingBalance || 0),
        paymentStatus: o.paymentStatus,
        settlementStatus: o.settlementStatus || 'SETTLEMENT_PENDING',
        settlementAmount: Number(o.settlementAmount || 0),
        settlementPlatformFee: Number(o.settlementPlatformFee || 0),
        settlementTransactionRef: o.settlementTransactionRef || '',
        settlementDate: o.settlementDate || null,
      };
    });

    return res.json({
      success: true,
      summary: {
        totalCollectedByHub: totalCollectedPaise / 100,
        totalPlatformCommission: totalCommissionPaise / 100,
        totalPendingSettlement: totalPendingPaise / 100,
        totalCompletedSettlement: totalCompletedPaise / 100,
      },
      records,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getMemberSettlementSummary = async (req, res) => {
  try {
    ensureCollections();
    const myBizIds = (dbStore.collection.businesses || [])
      .filter((b) => b.ownerId === req.user._id)
      .map((b) => b._id);

    const myOrders = (dbStore.collection.orders || []).filter((o) =>
      myBizIds.includes(o.assignedBusinessProfileId)
    );

    let totalCollected = 0;
    let pendingSettlement = 0;
    let completedPayouts = 0;

    const settlements = myOrders.map((o) => {
      const paid = Number(o.amountPaid || 0);
      totalCollected += paid;
      if (o.settlementStatus === 'SETTLEMENT_COMPLETED') {
        completedPayouts += Number(o.settlementAmount || paid);
      } else if (paid > 0) {
        pendingSettlement += Math.max(0, paid - Number(o.settlementPlatformFee || 0));
      }
      return {
        orderId: o._id,
        orderNumber: o.orderNumber,
        totalAmount: Number(o.totalAmount || 0),
        amountCollectedByHub: paid,
        paymentStatus: o.paymentStatus,
        settlementStatus: o.settlementStatus || 'SETTLEMENT_PENDING',
        settlementAmount: Number(o.settlementAmount || 0),
        platformDeduction: Number(o.settlementPlatformFee || 0),
        transactionReference: o.settlementTransactionRef || '',
        settlementDate: o.settlementDate || null,
      };
    });

    return res.json({
      success: true,
      summary: {
        totalCollectedByHub: totalCollected,
        pendingSettlementAmount: pendingSettlement,
        completedPayouts,
      },
      settlements,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
