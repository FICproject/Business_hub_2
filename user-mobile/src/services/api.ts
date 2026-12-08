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

  initiateFinalPayment(orderId: string) {
    return this.request(`/deliveries/customer/orders/${orderId}/initiate-final-payment`, {
      method: 'POST',
    });
  }

  verifyFinalPayment(orderId: string, data: any) {
    return this.request(`/deliveries/customer/orders/${orderId}/verify-final-payment`, {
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

  // Auth Extended
  initRegistration(data: any) {
    return this.request('/auth/register/init', { method: 'POST', body: JSON.stringify(data) });
  }

  sendOtp(data: { email?: string; mobile?: string }) {
    return this.request('/auth/otp/send', { method: 'POST', body: JSON.stringify(data) });
  }

  verifyOtp(data: { email?: string; mobile?: string; otp: string }) {
    return this.request('/auth/otp/verify', { method: 'POST', body: JSON.stringify(data) });
  }

  forgotPassword(email: string) {
    return this.request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
  }

  resetPassword(data: { token: string; newPassword: string }) {
    return this.request('/auth/reset-password', { method: 'POST', body: JSON.stringify(data) });
  }

  // Marketplace Extended
  getProductById(id: string) {
    return this.request(`/marketplace/products/${id}`);
  }

  getBusinessProducts() {
    return this.request('/marketplace/business/products');
  }

  updateProduct(id: string, data: any) {
    return this.request(`/marketplace/products/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }

  deleteProduct(id: string) {
    return this.request(`/marketplace/products/${id}`, { method: 'DELETE' });
  }

  toggleProductStatus(id: string) {
    return this.request(`/marketplace/products/${id}/toggle-status`, { method: 'PATCH' });
  }

  getBusinessServices() {
    return this.request('/marketplace/business/services');
  }

  updateService(id: string, data: any) {
    return this.request(`/marketplace/services/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }

  deleteService(id: string) {
    return this.request(`/marketplace/services/${id}`, { method: 'DELETE' });
  }

  toggleServiceStatus(id: string) {
    return this.request(`/marketplace/services/${id}/toggle-status`, { method: 'PATCH' });
  }

  updateCartItem(itemId: string, quantity: number) {
    return this.request(`/marketplace/cart/${itemId}`, { method: 'PUT', body: JSON.stringify({ quantity }) });
  }

  getBusinessOrders() {
    return this.request('/marketplace/business/orders');
  }

  updateOrderStatus(orderId: string, status: string) {
    return this.request(`/marketplace/business/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
  }

  // Education Extended
  getMyTeacherCourses() {
    return this.request('/education/teacher/courses');
  }

  getTeacherStudents() {
    return this.request('/education/teacher/students');
  }

  endLiveClass(id: string) {
    return this.request(`/education/live-classes/${id}/end`, { method: 'POST' });
  }

  getClassRoster(id: string) {
    return this.request(`/education/live-classes/${id}/roster`);
  }

  getMyTeacherMaterials() {
    return this.request('/education/teacher/materials');
  }

  uploadMaterial(data: any) {
    return this.request('/education/materials', { method: 'POST', body: JSON.stringify(data) });
  }

  recordMaterialAccess(id: string) {
    return this.request(`/education/materials/${id}/access`, { method: 'POST' });
  }

  getEducationCategories() {
    return this.request('/education/categories');
  }

  getTuitions() {
    return this.request('/education/tuitions');
  }

  createTuition(data: any) {
    return this.request('/education/tuitions', { method: 'POST', body: JSON.stringify(data) });
  }

  getTeacherPayments() {
    return this.request('/education/teacher/payments');
  }

  // Jobs Extended
  createJob(data: any) {
    return this.request('/jobs', { method: 'POST', body: JSON.stringify(data) });
  }

  getBusinessApplications() {
    return this.request('/jobs/business/applications');
  }

  updateApplicationStatus(appId: string, status: string) {
    return this.request(`/jobs/applications/${appId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
  }

  // Business Verification
  submitVerification(data: any) {
    return this.request('/business/verify', { method: 'POST', body: JSON.stringify(data) });
  }

  // Service Requests
  createRequest(data: any) {
    return this.request('/requests', { method: 'POST', body: JSON.stringify(data) });
  }

  getMyRequests() {
    return this.request('/requests/my');
  }

  getRequestById(id: string) {
    return this.request(`/requests/${id}`);
  }

  respondToRequest(id: string, data: any) {
    return this.request(`/requests/${id}/respond`, { method: 'POST', body: JSON.stringify(data) });
  }

  updateRequestProgress(id: string, data: any) {
    return this.request(`/requests/${id}/progress`, { method: 'PATCH', body: JSON.stringify(data) });
  }

  // Quotations Extended
  getVisibleQuotations(requestId: string) {
    return this.request(`/quotations/requests/${requestId}/visible`);
  }

  submitDecision(requestId: string, data: any) {
    return this.request(`/quotations/requests/${requestId}/decision`, { method: 'POST', body: JSON.stringify(data) });
  }

  cancelRequest(requestId: string) {
    return this.request(`/quotations/requests/${requestId}/cancel`, { method: 'POST' });
  }

  getInvitations() {
    return this.request('/quotations/business/invitations');
  }

  submitQuotation(requestId: string, data: any) {
    return this.request(`/quotations/business/requests/${requestId}/submit`, { method: 'POST', body: JSON.stringify(data) });
  }

  getMySubmittedQuotations() {
    return this.request('/quotations/business/submitted');
  }

  // Users Profile, Saved Items & Global Search
  updateProfile(data: any) {
    return this.request('/users/profile', { method: 'PUT', body: JSON.stringify(data) });
  }

  changePassword(data: { currentPassword: string; newPassword: string }) {
    return this.request('/users/change-password', { method: 'PUT', body: JSON.stringify(data) });
  }

  getSavedItems() {
    return this.request('/users/saved');
  }

  addSavedItem(data: { itemType: string; itemId: string }) {
    return this.request('/users/saved', { method: 'POST', body: JSON.stringify(data) });
  }

  removeSavedItem(itemId: string) {
    return this.request(`/users/saved/${itemId}`, { method: 'DELETE' });
  }

  globalSearch(query: string) {
    return this.request(`/users/search?q=${encodeURIComponent(query)}`);
  }

  // Documents
  getDocumentRequirements(role?: string) {
    const qs = role ? `?role=${encodeURIComponent(role)}` : '';
    return this.request(`/documents/requirements${qs}`);
  }

  getMyDocumentChecklist() {
    return this.request('/documents/my-checklist');
  }

  updateDocumentContext(data: any) {
    return this.request('/documents/context', { method: 'PUT', body: JSON.stringify(data) });
  }

  uploadDocument(data: any) {
    return this.request('/documents/upload', { method: 'POST', body: JSON.stringify(data) });
  }

  removeDocument(docId: string) {
    return this.request(`/documents/${docId}`, { method: 'DELETE' });
  }

  getDocumentAccessToken(docId: string) {
    return this.request(`/documents/${docId}/access-token`);
  }

  // Notifications
  getMyNotifications() {
    return this.request('/notifications');
  }

  markNotificationAsRead(id: string) {
    return this.request(`/notifications/${id}/read`, { method: 'PATCH' });
  }

  markAllNotificationsAsRead() {
    return this.request('/notifications/read-all', { method: 'PATCH' });
  }

  // Sharing
  createShareLink(data: { targetType: string; targetId: string }) {
    return this.request('/sharing', { method: 'POST', body: JSON.stringify(data) });
  }

  resolveShareLink(code: string) {
    return this.request(`/sharing/${code}`);
  }

  getMySharedLinks() {
    return this.request('/sharing/my');
  }

  // Subscriptions Extended
  initiateReactivation() {
    return this.request('/subscriptions/reactivate/initiate', { method: 'POST' });
  }

  verifyReactivation(data: any) {
    return this.request('/subscriptions/reactivate/verify', { method: 'POST', body: JSON.stringify(data) });
  }

  initiatePriceConsent() {
    return this.request('/subscriptions/price-consent/initiate', { method: 'POST' });
  }

  verifyPriceConsent(data: any) {
    return this.request('/subscriptions/price-consent/verify', { method: 'POST', body: JSON.stringify(data) });
  }

  // Deliveries Extended
  uploadBusinessProof(orderId: string, data: any) {
    return this.request(`/deliveries/business/orders/${orderId}/proof`, { method: 'POST', body: JSON.stringify(data) });
  }

  getCustomerOrderDetails(orderId: string) {
    return this.request(`/deliveries/customer/orders/${orderId}`);
  }

  initiateDeliveryChargePayment(orderId: string) {
    return this.request(`/deliveries/customer/orders/${orderId}/initiate-delivery-charge`, { method: 'POST' });
  }

  verifyDeliveryChargePayment(orderId: string, data: any) {
    return this.request(`/deliveries/customer/orders/${orderId}/verify-delivery-charge`, { method: 'POST', body: JSON.stringify(data) });
  }
}

export const api = new ApiClient();
