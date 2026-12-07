// Base API Configuration for User Mobile
// Connected to production backend on Render
export const API_BASE_URL = 'https://business-hub-2.onrender.com/api';

class ApiClient {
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

    const config: RequestInit = {
      ...options,
      headers,
    };

    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, config);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || `Request failed with status ${response.status}`);
      }
      return data;
    } catch (error: any) {
      console.log(`API Error on ${endpoint}:`, error.message);
      throw error;
    }
  }

  // Auth APIs
  login(credentials: { email?: string; mobile?: string; password?: string }) {
    return this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  }

  register(data: any) {
    return this.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getMe() {
    return this.request('/auth/me');
  }

  // Marketplace & Catalog APIs
  getProducts(params?: Record<string, any>) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/marketplace/products${query}`);
  }

  getServices(params?: Record<string, any>) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/marketplace/services${query}`);
  }

  createProduct(data: any) {
    return this.request('/marketplace/products', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  createService(data: any) {
    return this.request('/marketplace/services', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getCart() {
    return this.request('/marketplace/cart');
  }

  addToCart(item: { productId: string; quantity: number }) {
    return this.request('/marketplace/cart/items', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  }

  removeFromCart(productId: string) {
    return this.request(`/marketplace/cart/items/${productId}`, {
      method: 'DELETE',
    });
  }

  createOrder(data: any) {
    return this.request('/marketplace/orders', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getMyOrders() {
    return this.request('/marketplace/orders/my-orders');
  }

  // Centralized Quotation System APIs
  createQuotationRequest(data: {
    listingId: string;
    listingType: 'product' | 'service';
    requiredQuantity?: number;
    specifications?: string;
    targetDeliveryDate?: string;
    deliveryAddress?: string;
    notes?: string;
  }) {
    return this.request('/quotations/requests', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getMyQuotationRequests(params?: Record<string, any>) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/quotations/my-requests${query}`);
  }

  getQuotationRequestById(id: string) {
    return this.request(`/quotations/requests/${id}`);
  }

  selectQuotation(requestId: string, quotationId: string) {
    return this.request(`/quotations/requests/${requestId}/select`, {
      method: 'POST',
      body: JSON.stringify({ quotationId }),
    });
  }

  // Business Received Quotation Requests & Responses
  getBusinessQuotationRequests() {
    return this.request('/quotations/business/requests');
  }

  submitQuotationResponse(invitationId: string, data: any) {
    return this.request(`/quotations/invitations/${invitationId}/respond`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Education APIs (100% Free for Students)
  getCourses(params?: Record<string, any>) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/education/courses${query}`);
  }

  getCourseById(id: string) {
    return this.request(`/education/courses/${id}`);
  }

  createCourse(data: any) {
    return this.request('/education/courses', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  enrollCourse(courseId: string) {
    return this.request(`/education/courses/${courseId}/enroll`, {
      method: 'POST',
    });
  }

  getMyEnrollments() {
    return this.request('/education/enrollments/my');
  }

  updateProgress(courseId: string, lessonId: string) {
    return this.request(`/education/courses/${courseId}/progress`, {
      method: 'PUT',
      body: JSON.stringify({ lessonId }),
    });
  }

  getLiveClasses(params?: Record<string, any>) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/education/live-classes${query}`);
  }

  createLiveClass(data: any) {
    return this.request('/education/live-classes', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  registerForLiveClass(id: string) {
    return this.request(`/education/live-classes/${id}/register`, {
      method: 'POST',
    });
  }

  joinLiveClass(id: string) {
    return this.request(`/education/live-classes/${id}/join`, {
      method: 'POST',
    });
  }

  getMaterials(params?: Record<string, any>) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/education/materials${query}`);
  }

  // Jobs & Applications APIs
  getJobs(params?: Record<string, any>) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/jobs${query}`);
  }

  getJobById(id: string) {
    return this.request(`/jobs/${id}`);
  }

  applyForJob(jobId: string, applicationData: any) {
    return this.request(`/jobs/${jobId}/apply`, {
      method: 'POST',
      body: JSON.stringify(applicationData),
    });
  }

  getMyApplications() {
    return this.request('/jobs/applications/my');
  }

  // Business Management
  getMyBusiness() {
    return this.request('/business/me');
  }

  saveBusiness(data: any) {
    return this.request('/business', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getBusinessConnections() {
    return this.request('/requests/connections');
  }

  getBusinessRequests() {
    return this.request('/requests/my-business');
  }

  // Payments (Razorpay SaaS Gateway)
  getPaymentConfig() {
    return this.request('/payments/config');
  }

  createPaymentOrder(data: { amount: number; currency?: string; purpose?: string; metadata?: any }) {
    return this.request('/payments/create-order', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  verifyPayment(data: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string;
    amount?: number;
    purpose?: string;
    metadata?: any;
  }) {
    return this.request('/payments/verify', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getMyPayments() {
    return this.request('/payments/my');
  }

  // Categories
  getCategories(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request(`/categories${query}`);
  }

  // Subscriptions & Billing
  getSubscriptionPricing() {
    return this.request('/subscriptions/pricing');
  }

  getMySubscription() {
    return this.request('/subscriptions/me');
  }

  initiateSubscription(data: any) {
    return this.request('/subscriptions/initiate', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  verifySubscription(data: any) {
    return this.request('/subscriptions/verify', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  cancelSubscription(data: any) {
    return this.request('/subscriptions/cancel', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Deliveries (Business & Customer)
  getBusinessDeliveries() {
    return this.request('/deliveries/business/orders');
  }

  updateBusinessDeliveryStatus(orderId: string, data: any) {
    return this.request(`/deliveries/business/orders/${orderId}/status`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  updateBusinessCourier(orderId: string, data: any) {
    return this.request(`/deliveries/business/orders/${orderId}/courier`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  reportBusinessDeliveryFailure(orderId: string, data: any) {
    return this.request(`/deliveries/business/orders/${orderId}/report-failure`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getCustomerDeliveries() {
    return this.request('/deliveries/customer/orders');
  }

  confirmDeliveryReceipt(orderId: string) {
    return this.request(`/deliveries/customer/orders/${orderId}/confirm-receipt`, {
      method: 'POST',
    });
  }

  initiateAdvancePayment(orderId: string) {
    return this.request(`/deliveries/customer/orders/${orderId}/initiate-advance`, {
      method: 'POST',
    });
  }

  verifyAdvancePayment(orderId: string, data: any) {
    return this.request(`/deliveries/customer/orders/${orderId}/verify-advance`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Education Course Update
  updateCourse(courseId: string, data: any) {
    return this.request(`/education/courses/${courseId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // Mediated Business Connections
  getMyBusinessConnections() {
    return this.request('/requests/my-connections');
  }

  getMyCustomerConnections() {
    return this.request('/requests/my-customer-connections');
  }

  sendConnectionMessage(connectionId: string, message: string) {
    return this.request(`/requests/connections/${connectionId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  }
}

export const api = new ApiClient();
