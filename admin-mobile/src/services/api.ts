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
}

export const adminApi = new AdminApiClient();
