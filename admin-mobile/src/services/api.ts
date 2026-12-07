// Base API Configuration for Admin Mobile
// Connected to production backend on Render
export const API_BASE_URL = 'https://business-hub-2.onrender.com/api';

class AdminApiClient {
  private token: string | null = null;
  private baseUrl: string = API_BASE_URL;

  setToken(token: string | null) {
    this.token = token;
  }

  getToken(): string | null {
    return this.token;
  }

  setBaseUrl(url: string) {
    this.baseUrl = url;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  private async request(endpoint: string, options: RequestInit = {}) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const attemptFetch = async (): Promise<any> => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);
      try {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
          ...options,
          headers,
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.message || `Request failed with status ${response.status}`);
        }
        return data;
      } finally {
        clearTimeout(timeoutId);
      }
    };

    try {
      return await attemptFetch();
    } catch (error: any) {
      const msg = (error?.message || '').toLowerCase();
      if (msg.includes('network request failed') || msg.includes('aborted')) {
        await new Promise((r) => setTimeout(r, 2000));
        try {
          return await attemptFetch();
        } catch (retryError: any) {
          console.log(`Admin API Retry Error on ${endpoint}:`, retryError.message);
          throw retryError;
        }
      }
      console.log(`Admin API Error on ${endpoint}:`, error.message);
      throw error;
    }
  }

  // Admin Auth
  login(credentials: { email?: string; password?: string }) {
    return this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  }

  // Metrics & Reports
  getMetrics() {
    return this.request('/admin/metrics');
  }

  // User Management
  getUsers(params?: Record<string, any>) {
    const cleanParams: Record<string, string> = {};
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
          cleanParams[k] = String(v);
        }
      });
    }
    const qs = new URLSearchParams(cleanParams).toString();
    return this.request(`/users${qs ? `?${qs}` : ''}`);
  }

  updateUserStatus(id: string, status: string, reason?: string) {
    return this.request(`/users/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, reason }),
    });
  }

  // Business Moderation
  getBusinesses(params?: Record<string, any>) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/business${query}`);
  }

  reviewBusiness(id: string, status: 'approved' | 'rejected', rejectionReason?: string) {
    return this.request(`/business/${id}/review`, {
      method: 'PUT',
      body: JSON.stringify({ status, rejectionReason }),
    });
  }

  // Student Job Applications & Moderation
  getJobApplications(params?: Record<string, any>) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/jobs/applications/all${query}`);
  }

  getJobApplicationById(id: string) {
    return this.request(`/jobs/applications/${id}`);
  }

  getJobs(params?: Record<string, any>) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/jobs${query}`);
  }

  updateJobStatus(id: string, status: string) {
    return this.request(`/jobs/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }

  // Centralized Quotation Coordination
  getQuotationRequests(params?: Record<string, any>) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/quotations/admin/requests${query}`);
  }

  getQuotationRequestById(id: string) {
    return this.request(`/quotations/admin/requests/${id}`);
  }

  matchCompanies(id: string) {
    return this.request(`/quotations/admin/requests/${id}/match-companies`);
  }

  inviteCompanies(id: string, businessIds: string[]) {
    return this.request(`/quotations/admin/requests/${id}/invite`, {
      method: 'POST',
      body: JSON.stringify({ businessIds }),
    });
  }

  updateQuotationVisibility(id: string, allowRequesterSelection: boolean) {
    return this.request(`/quotations/admin/requests/${id}/visibility`, {
      method: 'PUT',
      body: JSON.stringify({ allowRequesterSelection }),
    });
  }

  confirmQuotationSelection(id: string, quotationId?: string) {
    return this.request(`/quotations/admin/requests/${id}/confirm-selection`, {
      method: 'POST',
      body: JSON.stringify({ quotationId }),
    });
  }

  // Education Moderation & Teacher Payments
  getCourses() {
    return this.request('/education/courses');
  }

  reviewCourse(id: string, data: { status: 'published' | 'rejected'; note?: string }) {
    return this.request(`/education/courses/${id}/review`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  getLiveClasses() {
    return this.request('/education/live-classes');
  }

  getClassRoster(id: string) {
    return this.request(`/education/live-classes/${id}/roster`);
  }

  getTeacherPayments() {
    return this.request('/education/teacher-payments');
  }

  approveTeacherPayment(data: { liveClassId: string; teacherId: string; amount: number; notes?: string }) {
    return this.request('/education/teacher-payments/approve', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  markTeacherPaymentPaid(id: string, transactionRef?: string) {
    return this.request(`/education/teacher-payments/${id}/pay`, {
      method: 'PUT',
      body: JSON.stringify({ transactionRef }),
    });
  }

  // Service Requests & Connections
  getServiceRequests() {
    return this.request('/requests');
  }

  getBusinessConnections() {
    return this.request('/requests/connections');
  }

  // Payments Audit (Razorpay)
  getPaymentConfig() {
    return this.request('/payments/config');
  }

  getAllPayments() {
    return this.request('/payments/admin/all');
  }

  // Delivery Management
  getDeliveriesOverview(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request(`/deliveries/admin/overview${query}`);
  }

  assignDelivery(orderId: string, data: any) {
    return this.request(`/deliveries/admin/orders/${orderId}/assign`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  updateAdminDeliveryStatus(orderId: string, data: any) {
    return this.request(`/deliveries/admin/orders/${orderId}/status`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  verifyDeliveryCompletion(orderId: string, data?: any) {
    return this.request(`/deliveries/admin/orders/${orderId}/verify`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    });
  }

  // Subscription Management & Student Controls
  getSubscriptionsOverview() {
    return this.request('/subscriptions/admin/overview');
  }

  updateSubscriptionPricing(data: any) {
    return this.request('/subscriptions/admin/pricing', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  getStudentSubscriptionSettings() {
    return this.request('/subscriptions/admin/student-policy');
  }

  updateGlobalStudentPolicy(data: any) {
    return this.request('/subscriptions/admin/student-policy/global', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  setStudentPolicyOverride(data: any) {
    return this.request('/subscriptions/admin/student-policy/override', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Categories Management
  getCategories(type?: 'service' | 'material') {
    const query = type ? `?type=${encodeURIComponent(type)}` : '';
    return this.request(`/categories${query}`);
  }

  createCategory(data: { name: string; type: 'service' | 'material'; description?: string; subcategories?: string[] }) {
    return this.request('/categories', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  deleteCategory(id: string) {
    return this.request(`/categories/${id}`, {
      method: 'DELETE',
    });
  }

  // Marketplace Products
  getProducts() {
    return this.request('/marketplace/products');
  }

  deleteProduct(id: string) {
    return this.request(`/marketplace/products/${id}`, {
      method: 'DELETE',
    });
  }

  // Audit Logs & Settings
  getAuditLogs(params?: Record<string, string>) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/admin/audit-logs${qs}`);
  }

  getSettings() {
    return this.request('/admin/settings');
  }

  updateSettings(data: any) {
    return this.request('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // User Roles & Document Verification
  updateUserRoles(id: string, roles: string[]) {
    return this.request(`/admin/users/${id}/roles`, {
      method: 'PUT',
      body: JSON.stringify({ roles }),
    });
  }

  getPendingDocumentApplicants() {
    return this.request('/admin/documents/pending');
  }

  getApplicantDocuments(userId: string) {
    return this.request(`/admin/documents/applicants/${userId}`);
  }

  reviewDocument(docId: string, data: { status: string; notes?: string }) {
    return this.request(`/admin/documents/${docId}/review`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  decideApplicantApplication(userId: string, data: { decision: string; notes?: string }) {
    return this.request(`/admin/documents/applicants/${userId}/decision`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getDocumentAccessToken(docId: string) {
    return this.request(`/documents/${docId}/access-token`);
  }

  getDocumentRequirements() {
    return this.request('/admin/document-requirements');
  }

  createDocumentRequirement(data: any) {
    return this.request('/admin/document-requirements', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  updateDocumentRequirement(id: string, data: any) {
    return this.request(`/admin/document-requirements/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  deleteDocumentRequirement(id: string) {
    return this.request(`/admin/document-requirements/${id}`, {
      method: 'DELETE',
    });
  }

  // Marketplace Orders
  getAllOrders(params?: Record<string, string>) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/marketplace/admin/orders${qs}`);
  }

  updateOrderStatus(orderId: string, status: string) {
    return this.request(`/marketplace/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  // Deliveries
  getPendingDeliveries() {
    return this.request('/deliveries/admin/pending');
  }

  getDeliveryHistory(orderId: string) {
    return this.request(`/deliveries/admin/orders/${orderId}/history`);
  }

  // Jobs
  deleteJob(id: string) {
    return this.request(`/jobs/${id}`, {
      method: 'DELETE',
    });
  }

  // Education Extended
  updateCourse(id: string, data: any) {
    return this.request(`/education/courses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  deleteCourse(id: string) {
    return this.request(`/education/courses/${id}`, {
      method: 'DELETE',
    });
  }

  deleteLiveClass(id: string) {
    return this.request(`/education/live-classes/${id}`, {
      method: 'DELETE',
    });
  }

  getMaterials() {
    return this.request('/education/materials');
  }

  deleteMaterial(id: string) {
    return this.request(`/education/materials/${id}`, {
      method: 'DELETE',
    });
  }

  getEducationCategories() {
    return this.request('/education/categories');
  }

  createEducationCategory(data: { name: string; description?: string }) {
    return this.request('/education/categories', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  updateEducationCategory(id: string, data: any) {
    return this.request(`/education/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  deleteEducationCategory(id: string) {
    return this.request(`/education/categories/${id}`, {
      method: 'DELETE',
    });
  }

  // Quotations Extended
  adminSelectQuotation(requestId: string, quotationId: string) {
    return this.request(`/quotations/admin/requests/${requestId}/select`, {
      method: 'POST',
      body: JSON.stringify({ quotationId }),
    });
  }

  reopenQuotationRequest(requestId: string, data?: any) {
    return this.request(`/quotations/admin/requests/${requestId}/reopen`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    });
  }

  updateQuotationRequestStatus(requestId: string, data: { status: string; adminNotes?: string }) {
    return this.request(`/quotations/admin/requests/${requestId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  // Service Requests & Connections
  getServiceRequestById(id: string) {
    return this.request(`/requests/${id}`);
  }

  updateRequestStatus(id: string, status: string, notes?: string) {
    return this.request(`/requests/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    });
  }

  getMatchingBusinesses(requestId: string) {
    return this.request(`/requests/${requestId}/matching-businesses`);
  }

  assignBusinessToRequest(requestId: string, businessId: string, notes?: string) {
    return this.request(`/requests/${requestId}/assign`, {
      method: 'POST',
      body: JSON.stringify({ businessId, notes }),
    });
  }

  updateConnectionStatus(connectionId: string, status: string) {
    return this.request(`/connections/${connectionId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  // Categories Update
  updateCategory(id: string, data: any) {
    return this.request(`/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // Subscriptions Extended
  runSubscriptionLifecycleSweep() {
    return this.request('/subscriptions/admin/lifecycle-sweep', {
      method: 'POST',
    });
  }

  revokeStudentPolicyOverride(userId: string) {
    return this.request(`/subscriptions/admin/student-policy/override/${userId}`, {
      method: 'DELETE',
    });
  }

  // Referrals & Sharing
  getAllSharedLinks() {
    return this.request('/sharing/admin/all');
  }

  getReferralsSummary() {
    return this.request('/admin/referrals/summary');
  }

  getReferrals() {
    return this.request('/admin/referrals');
  }

  getReferralSettings() {
    return this.request('/admin/referrals/settings');
  }

  updateReferralSettings(data: { rewardEnabled: boolean; rewardPoints: number }) {
    return this.request('/admin/referrals/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }
}

export const adminApi = new AdminApiClient();
