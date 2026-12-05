import mongoose from 'mongoose';

// Schema generator with string ID and timestamps
const createSchema = (fields = {}, options = {}) => {
  return new mongoose.Schema(
    {
      _id: { type: String, required: true },
      ...fields,
    },
    {
      strict: false,
      timestamps: true,
      ...options,
    }
  );
};

// 1. User Model
export const User = mongoose.models.User || mongoose.model('User', createSchema({
  email: { type: String, required: true, lowercase: true, index: true },
  mobile: { type: String, required: true, index: true },
  fullName: { type: String, required: true },
  password: { type: String, required: true },
  roles: [{ type: String }],
  status: { type: String, default: 'active' },
  verificationStatus: { type: String, default: 'approved' },
}));

// 2. Business Model
export const Business = mongoose.models.Business || mongoose.model('Business', createSchema({
  ownerId: { type: String, required: true, index: true },
  roleType: { type: String, index: true },
  businessName: { type: String, required: true },
  category: { type: String },
  subcategory: { type: String },
  businessType: { type: String },
  verificationStatus: { type: String, default: 'pending', index: true },
}));

// 3. Service Request Model
export const ServiceRequest = mongoose.models.ServiceRequest || mongoose.model('ServiceRequest', createSchema({
  title: { type: String, required: true },
  category: { type: String, index: true },
  userId: { type: String, required: true, index: true },
  assignedBusinessId: { type: String, index: true },
  status: { type: String, default: 'new', index: true },
}));

// 4. Business Connection Model
export const BusinessConnection = mongoose.models.BusinessConnection || mongoose.model('BusinessConnection', createSchema({
  requestId: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  businessId: { type: String, required: true, index: true },
  status: { type: String, default: 'pending_acceptance', index: true },
}));

// 5. Product Model
export const Product = mongoose.models.Product || mongoose.model('Product', createSchema({
  title: { type: String, required: true },
  category: { type: String, index: true },
  price: { type: Number, required: true },
  businessId: { type: String, index: true },
  active: { type: Boolean, default: true },
}));

// 6. Service Model
export const Service = mongoose.models.Service || mongoose.model('Service', createSchema({
  name: { type: String, required: true },
  category: { type: String, index: true },
  businessId: { type: String, index: true },
  active: { type: Boolean, default: true },
}));

// 7. Order Model
export const Order = mongoose.models.Order || mongoose.model('Order', createSchema({
  orderNumber: { type: String, index: true },
  userId: { type: String, required: true, index: true },
  sourceType: { type: String, default: 'marketplace', index: true }, // 'marketplace' | 'quotation'
  quotationRequestId: { type: String, sparse: true, index: true },
  quotationId: { type: String, sparse: true, index: true },
  connectionId: { type: String, index: true },
  orderStatus: { type: String, default: 'pending', index: true },
  deliveryResponsibility: { type: String, default: null, index: true }, // 'BUSINESS_HUB' | 'BUSINESSMAN'
  deliveryAssignmentStatus: { type: String, default: 'PENDING', index: true }, // 'PENDING' | 'ASSIGNED' | 'REASSIGNED'
  deliveryStatus: { type: String, default: 'PENDING_ADMIN_ASSIGNMENT', index: true },
  assignedBusinessProfileId: { type: String, index: true },
  assignedDeliveryPersonId: { type: String, index: true },
  assignedByAdminId: { type: String, index: true },
  acceptedQuotationAmount: { type: Number, default: 0 },
  deliveryCharges: { type: Number, default: 0 },
  trackingNumber: { type: String, index: true },
}));

// 8. Cart Model
export const Cart = mongoose.models.Cart || mongoose.model('Cart', createSchema({
  userId: { type: String, required: true, unique: true, index: true },
  items: [{ type: Object }],
}));

// 9. Course Model
export const Course = mongoose.models.Course || mongoose.model('Course', createSchema({
  title: { type: String, required: true },
  teacherId: { type: String, index: true },
}));

// 10. Enrollment Model
export const Enrollment = mongoose.models.Enrollment || mongoose.model('Enrollment', createSchema({
  studentId: { type: String, required: true, index: true },
  courseId: { type: String, required: true, index: true },
}));

// 11. Live Class Model
export const LiveClass = mongoose.models.LiveClass || mongoose.model('LiveClass', createSchema({
  title: { type: String, required: true },
  teacherId: { type: String, index: true },
}));

// 12. Study Material Model
export const StudyMaterial = mongoose.models.StudyMaterial || mongoose.model('StudyMaterial', createSchema({
  title: { type: String, required: true },
  teacherId: { type: String, index: true },
}));

// 13. Tuition Model
export const Tuition = mongoose.models.Tuition || mongoose.model('Tuition', createSchema({
  subject: { type: String, required: true },
  teacherId: { type: String, index: true },
}));

// 14. Teacher Payment Model
export const TeacherPayment = mongoose.models.TeacherPayment || mongoose.model('TeacherPayment', createSchema({
  teacherId: { type: String, required: true, index: true },
  status: { type: String, default: 'pending', index: true },
}));

// 15. Job Model
export const Job = mongoose.models.Job || mongoose.model('Job', createSchema({
  title: { type: String, required: true },
  businessId: { type: String, index: true },
  status: { type: String, default: 'active', index: true },
}));

// 16. Job Application Model
export const JobApplication = mongoose.models.JobApplication || mongoose.model('JobApplication', createSchema({
  jobId: { type: String, required: true, index: true },
  applicantId: { type: String, required: true, index: true },
  status: { type: String, default: 'submitted', index: true },
}));

// 17. Notification Model
export const Notification = mongoose.models.Notification || mongoose.model('Notification', createSchema({
  userId: { type: String, required: true, index: true },
  isRead: { type: Boolean, default: false, index: true },
}));

// 18. Verification Document Model
export const VerificationDocument = mongoose.models.VerificationDocument || mongoose.model('VerificationDocument', createSchema({
  userId: { type: String, index: true },
  draftId: { type: String, index: true },
  requirementId: { type: String, index: true },
  status: { type: String, default: 'Uploaded', index: true },
}));

// 19. Document Requirement Model
export const DocumentRequirement = mongoose.models.DocumentRequirement || mongoose.model('DocumentRequirement', createSchema({
  role: { type: String, index: true },
  isMandatory: { type: Boolean, default: true },
}));

// 20. Registration Draft Model
export const RegistrationDraft = mongoose.models.RegistrationDraft || mongoose.model('RegistrationDraft', createSchema({
  draftId: { type: String, required: true, unique: true, index: true },
  email: { type: String, index: true },
  mobile: { type: String, index: true },
}));

// 21. Audit Log Model
export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', createSchema({
  userId: { type: String, index: true },
  action: { type: String, index: true },
}));

// 22. Saved Item Model
export const SavedItem = mongoose.models.SavedItem || mongoose.model('SavedItem', createSchema({
  userId: { type: String, required: true, index: true },
  itemId: { type: String, required: true, index: true },
}));

// 23. Shared Link Model
export const SharedLink = mongoose.models.SharedLink || mongoose.model('SharedLink', createSchema({
  code: { type: String, required: true, unique: true, index: true },
  ownerId: { type: String, index: true },
}));

// 24. Document Audit Log Model
export const DocumentAuditLog = mongoose.models.DocumentAuditLog || mongoose.model('DocumentAuditLog', createSchema({
  documentId: { type: String, index: true },
  userId: { type: String, index: true },
}));

// 25. OTP Code Model
export const OtpCode = mongoose.models.OtpCode || mongoose.model('OtpCode', createSchema({
  email: { type: String, index: true },
  mobile: { type: String, index: true },
  code: { type: String, required: true },
}));

// 26. Category Taxonomy Models
export const Category = mongoose.models.Category || mongoose.model('Category', createSchema({
  name: { type: String, required: true, index: true },
  role: { type: String, index: true },
}));

export const ServiceCategory = mongoose.models.ServiceCategory || mongoose.model('ServiceCategory', createSchema({
  name: { type: String, required: true },
}));

export const MaterialCategory = mongoose.models.MaterialCategory || mongoose.model('MaterialCategory', createSchema({
  name: { type: String, required: true },
}));

// 27. Platform Setting Model
export const PlatformSetting = mongoose.models.PlatformSetting || mongoose.model('PlatformSetting', createSchema({
  key: { type: String, default: 'default_settings', unique: true, index: true },
}));

// 28. Quotation Request Model
export const QuotationRequest = mongoose.models.QuotationRequest || mongoose.model('QuotationRequest', createSchema({
  requesterId: { type: String, required: true, index: true },
  listingId: { type: String, index: true },
  listingType: { type: String, index: true },
  category: { type: String, index: true },
  status: { type: String, default: 'new', index: true },
  selectionMode: { type: String, default: 'ADMIN' },
  requesterCanViewAllQuotations: { type: Boolean, default: false },
  requesterCanSelectQuotation: { type: Boolean, default: false },
  selectedQuotationId: { type: String, index: true },
  selectedBusinessId: { type: String, index: true },
}));

// 29. Quotation Invitation Model
export const QuotationInvitation = mongoose.models.QuotationInvitation || mongoose.model('QuotationInvitation', createSchema({
  requestId: { type: String, required: true, index: true },
  businessId: { type: String, required: true, index: true },
  ownerId: { type: String, index: true },
  status: { type: String, default: 'sent', index: true },
}));

// 30. Quotation Model
export const Quotation = mongoose.models.Quotation || mongoose.model('Quotation', createSchema({
  requestId: { type: String, required: true, index: true },
  invitationId: { type: String, index: true },
  businessId: { type: String, required: true, index: true },
  ownerId: { type: String, index: true },
  status: { type: String, default: 'submitted', index: true },
  totalAmount: { type: Number },
}));

// 31. Live Class Registration Model
export const LiveClassRegistration = mongoose.models.LiveClassRegistration || mongoose.model('LiveClassRegistration', createSchema({
  liveClassId: { type: String, required: true, index: true },
  studentId: { type: String, required: true, index: true },
  status: { type: String, default: 'registered', index: true },
}));

// 32. Live Class Attendance Model
export const LiveClassAttendance = mongoose.models.LiveClassAttendance || mongoose.model('LiveClassAttendance', createSchema({
  liveClassId: { type: String, required: true, index: true },
  studentId: { type: String, required: true, index: true },
  status: { type: String, default: 'present', index: true },
}));

// 33. Lesson Progress Model
export const LessonProgress = mongoose.models.LessonProgress || mongoose.model('LessonProgress', createSchema({
  courseId: { type: String, required: true, index: true },
  lessonId: { type: String, required: true, index: true },
  studentId: { type: String, required: true, index: true },
  isCompleted: { type: Boolean, default: false, index: true },
}));

// 34. Education Category Model
export const EducationCategory = mongoose.models.EducationCategory || mongoose.model('EducationCategory', createSchema({
  name: { type: String, required: true, index: true },
  slug: { type: String, required: true, index: true },
  isActive: { type: Boolean, default: true, index: true },
}));

// 35. Payment Model
export const Payment = mongoose.models.Payment || mongoose.model('Payment', createSchema({
  userId: { type: String, index: true },
  razorpayOrderId: { type: String, index: true },
  razorpayPaymentId: { type: String, index: true },
  status: { type: String, default: 'paid', index: true },
}));

// 36. Subscription Plan & Pricing Config Model
export const SubscriptionPlan = mongoose.models.SubscriptionPlan || mongoose.model('SubscriptionPlan', createSchema({
  planName: { type: String, default: 'Business Hub Complete Membership' },
  planDescription: { type: String, default: '' },
  introductoryPrice: { type: Number, required: true, default: 99 },
  introductoryDurationMonths: { type: Number, required: true, default: 12 },
  monthlyRecurringPrice: { type: Number, required: true, default: 99 },
  recurringIntervalMonths: { type: Number, required: true, default: 1 },
  autoRecurringEnabled: { type: Boolean, default: true },
  currency: { type: String, default: 'INR' },
  isActive: { type: Boolean, default: true, index: true },
  effectiveDate: { type: String, index: true },
  promotionalPricing: { type: Object, default: null },
  razorpayPlanId: { type: String, default: null },
  version: { type: Number, default: 1 },
}));

export const SubscriptionConfig = mongoose.models.SubscriptionConfig || mongoose.model('SubscriptionConfig', createSchema({
  isActive: { type: Boolean, default: true, index: true },
  version: { type: Number, default: 1 },
  effectiveDate: { type: String },
}));

// 37. Subscription Pricing History Model
export const SubscriptionPricingHistory = mongoose.models.SubscriptionPricingHistory || mongoose.model('SubscriptionPricingHistory', createSchema({
  configId: { type: String, index: true },
  version: { type: Number },
  changedAt: { type: String },
}));

// 38. User Subscription Model (Unified per user across all roles)
export const Subscription = mongoose.models.Subscription || mongoose.model('Subscription', createSchema({
  userId: { type: String, required: true, index: true },
  status: { type: String, default: 'Pending', index: true },
  billingPhase: { type: String, default: 'introductory', index: true },
  autoRenewEnabled: { type: Boolean, default: false },
  'razorpay.subscriptionId': { type: String, index: true },
}));

// 39. Subscription Billing Transactions Model
export const SubscriptionTransaction = mongoose.models.SubscriptionTransaction || mongoose.model('SubscriptionTransaction', createSchema({
  subscriptionId: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  razorpayPaymentId: { type: String, index: true },
  status: { type: String, default: 'paid', index: true },
}));

// 40. Processed Webhook Events (Idempotency) Model
export const ProcessedWebhookEvent = mongoose.models.ProcessedWebhookEvent || mongoose.model('ProcessedWebhookEvent', createSchema({
  eventKey: { type: String, required: true, unique: true, index: true },
  event: { type: String, index: true },
}));

// 41. Student Subscription Policy Override Model (Access policy separate from payment state)
export const StudentSubscriptionOverride = mongoose.models.StudentSubscriptionOverride || mongoose.model('StudentSubscriptionOverride', createSchema({
  userId: { type: String, required: true, unique: true, index: true },
  policy: { type: String, default: 'free', index: true }, // 'free' | 'paid'
  freeAccessType: { type: String, default: 'permanent' }, // 'permanent' | 'temporary'
  expiresAt: { type: String, default: null },
  status: { type: String, default: 'active', index: true }, // 'active' | 'expired' | 'revoked'
}));

// 42. Student Subscription Policy Audit Log Model
export const StudentPolicyAuditLog = mongoose.models.StudentPolicyAuditLog || mongoose.model('StudentPolicyAuditLog', createSchema({
  adminId: { type: String, required: true, index: true },
  targetUserId: { type: String, index: true },
  scope: { type: String, index: true }, // 'global' | 'individual'
  previousPolicy: { type: String },
  newPolicy: { type: String },
  timestamp: { type: String, index: true },
}));

// Referral & Rewards Models
export const Referral = mongoose.models.Referral || mongoose.model('Referral', createSchema({
  referrerUserId: { type: String, required: true, index: true },
  referredUserId: { type: String, required: true, unique: true, index: true },
  referralCode: { type: String, required: true, index: true },
  referralStatus: { type: String, enum: ['pending', 'successful', 'rejected'], default: 'successful', index: true },
  rewardPoints: { type: Number, default: 50 },
  rewardCredited: { type: Boolean, default: false },
  rewardTransactionId: { type: String, index: true },
  registeredAt: { type: Date, default: Date.now },
  creditedAt: { type: Date },
}));

export const RewardWallet = mongoose.models.RewardWallet || mongoose.model('RewardWallet', createSchema({
  userId: { type: String, required: true, unique: true, index: true },
  availablePoints: { type: Number, default: 0, min: 0 },
  lifetimeEarnedPoints: { type: Number, default: 0, min: 0 },
  lifetimeRedeemedPoints: { type: Number, default: 0, min: 0 },
}));

export const RewardTransaction = mongoose.models.RewardTransaction || mongoose.model('RewardTransaction', createSchema({
  userId: { type: String, required: true, index: true },
  transactionType: { type: String, enum: ['CREDIT', 'DEBIT', 'REDEMPTION', 'ADJUSTMENT'], required: true, index: true },
  points: { type: Number, required: true },
  referenceType: { type: String, index: true },
  referenceId: { type: String, index: true },
  description: { type: String },
  balanceBefore: { type: Number, required: true },
  balanceAfter: { type: Number, required: true },
  createdBy: { type: String },
}));

export const ReferralSetting = mongoose.models.ReferralSetting || mongoose.model('ReferralSetting', createSchema({
  rewardEnabled: { type: Boolean, default: true },
  rewardPoints: { type: Number, default: 50, min: 0 },
  rewardTrigger: { type: String, default: 'successful_registration' },
  rewardType: { type: String, default: 'internal_points' },
  effectiveFrom: { type: Date, default: Date.now },
  updatedBy: { type: String },
}));

// Model Registry Dictionary
export const modelsMap = {
  users: User,
  businesses: Business,
  serviceRequests: ServiceRequest,
  businessConnections: BusinessConnection,
  quotationRequests: QuotationRequest,
  quotationInvitations: QuotationInvitation,
  quotations: Quotation,
  products: Product,
  services: Service,
  orders: Order,
  carts: Cart,
  payments: Payment,
  subscriptionPlans: SubscriptionPlan,
  subscriptionConfigs: SubscriptionConfig,
  subscriptionPricingHistory: SubscriptionPricingHistory,
  subscriptions: Subscription,
  subscriptionTransactions: SubscriptionTransaction,
  processedWebhookEvents: ProcessedWebhookEvent,
  studentSubscriptionOverrides: StudentSubscriptionOverride,
  studentPolicyAuditLogs: StudentPolicyAuditLog,
  courses: Course,
  enrollments: Enrollment,
  liveClasses: LiveClass,
  attendances: LiveClassAttendance,
  liveClassRegistrations: LiveClassRegistration,
  lessonProgress: LessonProgress,
  materials: StudyMaterial,
  tuitions: Tuition,
  teacherPayments: TeacherPayment,
  jobs: Job,
  jobApplications: JobApplication,
  notifications: Notification,
  verificationDocuments: VerificationDocument,
  documentRequirements: DocumentRequirement,
  registrationDrafts: RegistrationDraft,
  auditLogs: AuditLog,
  savedItems: SavedItem,
  sharedLinks: SharedLink,
  documentAuditLogs: DocumentAuditLog,
  otpCodes: OtpCode,
  categories: Category,
  serviceCategories: ServiceCategory,
  materialCategories: MaterialCategory,
  educationCategories: EducationCategory,
  platformSettings: PlatformSetting,
  referrals: Referral,
  rewardWallets: RewardWallet,
  rewardTransactions: RewardTransaction,
  referralSettings: ReferralSetting,
};
