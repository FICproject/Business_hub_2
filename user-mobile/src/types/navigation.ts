export type UserRole = 'student' | 'teacher' | 'businessman' | 'entrepreneur' | 'business' | 'normal' | 'user';

export type ScreenName =
  // Public Routes (matching user-website/src/routes/AppRoutes.jsx)
  | 'landing'
  | 'login'
  | 'register'
  | 'forgot-password'
  | 'marketplace'
  | 'product-detail'
  | 'cart'
  | 'checkout'
  | 'education'
  | 'course-detail'
  | 'live-classes'
  | 'study-materials'
  | 'tuition'
  | 'jobs'
  | 'job-detail'
  | 'business-info'
  | 'teacher-info'
  | 'community'
  | 'events'
  | 'about'
  | 'contact'
  | 'terms'
  | 'privacy-policy'
  // Dashboard Routes
  | 'dashboard-student'
  | 'dashboard-teacher'
  | 'dashboard-business'
  | 'dashboard-user'
  | 'profile'
  | 'subscription'
  | 'saved';

export interface RouteEntry {
  screen: ScreenName;
  params?: Record<string, any>;
}
