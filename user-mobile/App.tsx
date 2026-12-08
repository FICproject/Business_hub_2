import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  StatusBar,
  Platform,
} from 'react-native';
import { api } from './src/services/api';
import { validateRegistrationField } from './src/utils/registrationValidation';
import { THEME as SHARED_THEME } from './src/theme';
import { ScreenName, RouteEntry } from './src/types/navigation';
import {
  LandingScreen,
  ForgotPasswordScreen,
  JobsScreen,
  JobDetailScreen,
  CommunityScreen,
  EventsScreen,
  InfoPageScreen,
} from './src/screens/PublicScreens';
import { DashboardModuleModal, DashboardModuleKey } from './src/screens/DashboardModules';
import { CourseDetailModal, ProfileEditModal, TuitionModal } from './src/screens/CoreFeatureModals';
import { UserSidebarDrawer } from './src/screens/UserSidebarDrawer';

// --- Design Tokens (Royal Violet & Soft Lavender Theme) ---
const THEME = {
  primary: '#5B21B6',
  primaryBright: '#6D28D9',
  primarySoft: '#F5F3FF',
  primaryMid: '#EDE9FE',
  primaryBorder: '#DDD6FE',
  screenBg: '#F7F8FC',
  cardBg: '#FFFFFF',
  cardBorder: '#ECEAF6',
  textDark: '#1E1B4B',
  textBody: '#374151',
  textMuted: '#6B7280',
  success: '#10B981',
  successSoft: '#ECFDF5',
  successText: '#047857',
  danger: '#EF4444',
  dangerSoft: '#FEF2F2',
  amber: '#F59E0B',
  amberSoft: '#FFFBEB',
  skySoft: '#EFF6FF',
  skyText: '#1D4ED8',
};

type UserRole = 'student' | 'teacher' | 'businessman' | 'entrepreneur' | 'business' | 'normal' | 'user';
type MainTab = 'home' | 'marketplace' | 'services' | 'education' | 'profile';

const ROLE_DISPLAY_NAMES: Record<string, string> = {
  student: 'Student',
  teacher: 'Teacher',
  businessman: 'Business',
  entrepreneur: 'Business',
  business: 'Business',
  normal: 'General User',
  user: 'General User',
};

const ROLE_OPTIONS: {
  key: 'normal' | 'student' | 'teacher' | 'business';
  label: string;
  subtitle: string;
  icon: string;
  tint: string;
}[] = [
    { key: 'normal', label: 'General User', subtitle: 'Shop, request services', icon: '👤', tint: '#FFF7ED' },
    { key: 'student', label: 'Student', subtitle: 'Courses, Jobs, Masterclasses', icon: '🎓', tint: '#EFF6FF' },
    { key: 'teacher', label: 'Teacher', subtitle: 'Host classes, track stipends', icon: '👨‍🏫', tint: '#ECFDF5' },
    { key: 'business', label: 'Business / Entrepreneur', subtitle: 'List products, bid, hire', icon: '💼', tint: '#F5F3FF' },
  ];

const MARKETPLACE_CATEGORIES = [
  { key: 'all', label: 'All', icon: '✨', bg: '#EDE9FE' },
  { key: 'electronics', label: 'Electronics', icon: '💻', bg: '#EEF2FF' },
  { key: 'hardware', label: 'Hardware', icon: '🛠️', bg: '#EFF6FF' },
  { key: 'office', label: 'Office & Desk', icon: '🪑', bg: '#FFF7ED' },
  { key: 'audio', label: 'Audio', icon: '🎧', bg: '#FDF2F8' },
];

const SERVICE_CATEGORIES = [
  { key: 'Cloud Migration', label: 'Cloud Migration', icon: '☁️' },
  { key: 'IoT Tracking', label: 'IoT Tracking', icon: '📡' },
  { key: 'Web Development', label: 'Web Development', icon: '</>' },
  { key: 'Furniture', label: 'Furniture', icon: '🪑' },
  { key: 'Hardware Supply', label: 'Hardware Supply', icon: '⚙️' },
  { key: 'Others', label: 'Others', icon: '•••' },
];

const BUDGET_RANGES = ['₹10k – ₹50k', '₹50k – ₹1L', '₹1L – ₹5L', 'Custom'];

const POPULAR_STUDENT_COURSES = [
  'B.Tech / B.E (Engineering)',
  'B.Sc (Computer Science)',
  'BCA (Applications)',
  'B.Com (Commerce)',
  'BBA (Management)',
  'MBA / PGDM',
  'MCA / M.Tech',
  'Diploma in Engineering',
];

const STUDENT_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year / Final Year',
  '5th Year (Dual/Integrated)',
  'Recent Graduate / Passed Out',
  'Postgraduate (1st Year)',
  'Postgraduate (2nd Year)',
];

export default function App() {
  // --- Global App State ---
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [justSignedIn, setJustSignedIn] = useState(false);

  useEffect(() => {
    if (!justSignedIn) return;
    const timer = setTimeout(() => {
      setJustSignedIn(false);
      setActiveTab('home');
    }, 3000);
    return () => clearTimeout(timer);
  }, [justSignedIn]);
  const [activeRole, setActiveRole] = useState<UserRole>('student');
  const [selectedSwitchRole, setSelectedSwitchRole] = useState<'normal' | 'student' | 'teacher' | 'business'>('student');
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [activeDashboardModule, setActiveDashboardModule] = useState<DashboardModuleKey | null>(null);
  const [navStack, setNavStack] = useState<RouteEntry[]>([{ screen: 'landing' }]);
  const currentRoute = navStack[navStack.length - 1];

  const navigate = (screen: ScreenName, params?: Record<string, any>) => {
    setNavStack((prev) => [...prev, { screen, params }]);
    if (screen === 'login') setAuthMode('login');
    if (screen === 'register') setAuthMode('register');
    if (screen === 'marketplace') setActiveTab('marketplace');
    if (screen === 'education' || screen === 'live-classes' || screen === 'study-materials' || screen === 'tuition') setActiveTab('education');
    if (screen === 'profile') setActiveTab('profile');
    if (screen === 'dashboard-student' || screen === 'dashboard-teacher' || screen === 'dashboard-business' || screen === 'dashboard-user') {
      setActiveTab('home');
    }
  };

  const goBack = () => {
    setNavStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : [{ screen: 'landing' }]));
  };

  // Auth screen state ('login' | 'register')
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authLoading, setAuthLoading] = useState(false);

  // Login Form State
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Registration Form State
  const [regRole, setRegRole] = useState<'student' | 'teacher' | 'business' | 'normal'>('student');
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regDob, setRegDob] = useState('2000-01-01');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regTerms, setRegTerms] = useState(false);

  // Student-specific Registration Fields
  const [studentCourse, setStudentCourse] = useState('');
  const [studentYear, setStudentYear] = useState('2026');
  const [studentInstitution, setStudentInstitution] = useState('');
  const [studentSpecialization, setStudentSpecialization] = useState('');

  // Business-specific Registration Fields
  const [bizName, setBizName] = useState('');
  const [bizCategory, setBizCategory] = useState('Software & Technology Services');
  const [bizType] = useState('Supplier');
  const [bizDescription, setBizDescription] = useState('');

  // --- Marketplace & Cart State ---
  const [products, setProducts] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [catalogType, setCatalogType] = useState<'products' | 'services'>('products');
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [marketSearch, setMarketSearch] = useState('');
  const [selectedMarketCat, setSelectedMarketCat] = useState('all');
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [productDetailQty, setProductDetailQty] = useState(1);
  const [cartItems, setCartItems] = useState<any[]>([]);
  const [cartModalOpen, setCartModalOpen] = useState(false);
  const [myOrders, setMyOrders] = useState<any[]>([]);
  const [ordersModalOpen, setOrdersModalOpen] = useState(false);

  // --- Quotations & Services Wizard State ---
  const [servicesSubTab, setServicesSubTab] = useState<'rfq' | 'myQuotes' | 'jobs'>('rfq');
  const [rfqWizardStep, setRfqWizardStep] = useState<1 | 2 | 3>(1);
  const [rfqCategory, setRfqCategory] = useState('Cloud Migration');
  const [rfqBudgetRange, setRfqBudgetRange] = useState('₹50k – ₹1L');
  const [rfqProjectTitle, setRfqProjectTitle] = useState('');
  const [rfqModalListing, setRfqModalListing] = useState<any>(null);
  const [rfqQuantity, setRfqQuantity] = useState('10');
  const [rfqSpecs, setRfqSpecs] = useState('');
  const [rfqDeliveryDate, setRfqDeliveryDate] = useState('2026-12-15');
  const [rfqAddress, setRfqAddress] = useState('');
  const [myQuotationsModal, setMyQuotationsModal] = useState(false);
  const [myQuotationRequests, setMyQuotationRequests] = useState<any[]>([]);

  // --- Education State ---
  const [educationSubTab, setEducationSubTab] = useState<'courses' | 'live' | 'materials'>('courses');
  const [courseFilter, setCourseFilter] = useState<'all' | 'enrolled' | 'completed'>('all');
  const [courses, setCourses] = useState<any[]>([]);
  const [liveClasses, setLiveClasses] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [myEnrollments, setMyEnrollments] = useState<any[]>([]);
  const [eduLoading, setEduLoading] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<any>(null);
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [tuitionModalOpen, setTuitionModalOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showMarketSearch, setShowMarketSearch] = useState(false);

  // --- Jobs State ---
  const [jobs, setJobs] = useState<any[]>([]);
  const [myApplications, setMyApplications] = useState<any[]>([]);
  const [jobsSubTab, setJobsSubTab] = useState<'listings' | 'applications'>('listings');
  const [jobSearch, setJobSearch] = useState('');
  const [jobTypeFilter, setJobTypeFilter] = useState<'all' | 'full_time' | 'remote' | 'internship'>('all');
  const [jobsLoading, setJobsLoading] = useState(false);
  const [applyModalJob, setApplyModalJob] = useState<any>(null);
  const [applyStep, setApplyStep] = useState(1);
  const [selectedAppDossier, setSelectedAppDossier] = useState<any>(null);

  // Job Application Form Fields
  const [appFullName, setAppFullName] = useState('');
  const [appEmail, setAppEmail] = useState('');
  const [appMobile, setAppMobile] = useState('');
  const [appCity, setAppCity] = useState('');
  const [appState] = useState('');
  const [appPincode] = useState('');
  const [appQualification, setAppQualification] = useState('B.Tech');
  const [appDegree, setAppDegree] = useState('Computer Science & Engineering');
  const [appCollege, setAppCollege] = useState('');
  const [appGradYear] = useState('2026');
  const [appCgpa] = useState('8.5');
  const [appIsFresher] = useState(true);
  const [appExperienceYears] = useState('0');
  const [appTechSkills, setAppTechSkills] = useState('React Native, TypeScript, Node.js');
  const [appResumeUrl, setAppResumeUrl] = useState('');
  const [appLinkedin, setAppLinkedin] = useState('');
  const [appCoverLetter, setAppCoverLetter] = useState('');

  // --- Business Dashboard Modals ---
  const [addProductModal, setAddProductModal] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('999');
  const [newProdCategory] = useState('Software & IT');
  const [newProdDescription, setNewProdDescription] = useState('');
  const [newProdMoq, setNewProdMoq] = useState('1');

  // --- Teacher Modals ---
  const [addCourseModal, setAddCourseModal] = useState(false);
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseCat, setNewCourseCat] = useState('Computer Science');
  const [newCourseDesc, setNewCourseDesc] = useState('');

  // ---------------------------------------------------------------------------
  // Load initial public content
  // ---------------------------------------------------------------------------
  useEffect(() => {
    loadCatalog();
    loadEducation();
    loadJobs();
  }, []);

  const loadCatalog = async () => {
    setCatalogLoading(true);
    try {
      const [prodRes, servRes] = await Promise.allSettled([
        api.getProducts({ limit: 20 }),
        api.getServices({ limit: 20 }),
      ]);
      if (prodRes.status === 'fulfilled' && prodRes.value?.data) {
        setProducts(prodRes.value.data || []);
      }
      if (servRes.status === 'fulfilled' && servRes.value?.data) {
        setServices(servRes.value.data || []);
      }
      if (api.getToken()) {
        const [cartRes, ordersRes] = await Promise.allSettled([
          api.getCart(),
          api.getMyOrders(),
        ]);
        if (cartRes.status === 'fulfilled' && cartRes.value?.data?.items) {
          setCartItems(cartRes.value.data.items);
        }
        if (ordersRes.status === 'fulfilled' && ordersRes.value?.data) {
          setMyOrders(ordersRes.value.data);
        }
      }
    } catch (e) {
      console.log('Failed to load marketplace data:', e);
    } finally {
      setCatalogLoading(false);
    }
  };

  const loadEducation = async () => {
    setEduLoading(true);
    try {
      const [crsRes, liveRes, matRes] = await Promise.allSettled([
        api.getCourses({ limit: 20 }),
        api.getLiveClasses({ limit: 20 }),
        api.getMaterials({ limit: 20 }),
      ]);
      if (crsRes.status === 'fulfilled' && crsRes.value?.data) {
        setCourses(crsRes.value.data || []);
      }
      if (liveRes.status === 'fulfilled' && liveRes.value?.data) {
        setLiveClasses(liveRes.value.data || []);
      }
      if (matRes.status === 'fulfilled' && matRes.value?.data) {
        setMaterials(matRes.value.data || []);
      }
      if (api.getToken()) {
        const enrollRes = await api.getMyEnrollments().catch(() => ({ data: [] }));
        setMyEnrollments(enrollRes.data || []);
      }
    } catch (e) {
      console.log('Failed to load education data:', e);
    } finally {
      setEduLoading(false);
    }
  };

  const loadJobs = async () => {
    setJobsLoading(true);
    try {
      const jobsRes = await api.getJobs({ limit: 20 }).catch(() => ({ data: [] }));
      setJobs(jobsRes.data || []);
      if (api.getToken()) {
        const myAppsRes = await api.getMyApplications().catch(() => ({ data: [] }));
        setMyApplications(myAppsRes.data || []);
      }
    } catch (e) {
      console.log('Failed to load jobs data:', e);
    } finally {
      setJobsLoading(false);
    }
  };

  const loadQuotations = async () => {
    if (!api.getToken()) return;
    try {
      const res = await api.getMyQuotationRequests();
      setMyQuotationRequests(res.data || []);
    } catch (e) {
      console.log('Failed to load quotations:', e);
    }
  };

  // ---------------------------------------------------------------------------
  // Authentication Handlers
  // ---------------------------------------------------------------------------
  const handleLogin = async () => {
    if (!loginIdentifier || !loginPassword) {
      Alert.alert('Required', 'Please enter your email/mobile and password.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await api.login({
        email: loginIdentifier,
        mobile: loginIdentifier,
        password: loginPassword,
      });
      if (res.success && res.token) {
        api.setToken(res.token);
        setCurrentUser(res.user);
        setJustSignedIn(true);
        const roles = res.user.roles || [];
        let resolvedRole: 'normal' | 'student' | 'teacher' | 'business' = 'student';
        if (roles.includes('businessman') || roles.includes('entrepreneur')) {
          resolvedRole = 'business';
        } else if (roles.includes('teacher')) {
          resolvedRole = 'teacher';
        } else if (roles.includes('normal') || roles.includes('user')) {
          resolvedRole = 'normal';
        }
        setActiveRole(resolvedRole);
        setSelectedSwitchRole(resolvedRole);
        loadCatalog();
        loadEducation();
        loadJobs();
        loadQuotations();
      }
    } catch (err: any) {
      Alert.alert('Authentication Failed', err.message || 'Please check your credentials.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async () => {
    const checks: [string, any, any?][] = [
      ['fullName', regFullName],
      ['email', regEmail],
      ['mobile', regMobile, { countryCode: '+91' }],
      ['dob', regDob],
      ['password', regPassword],
      ['confirmPassword', regConfirmPassword, { password: regPassword }],
    ];
    for (const [f, v, ctx] of checks) {
      const err = validateRegistrationField(f, v, ctx || {});
      if (err) {
        Alert.alert('Validation Error', err);
        return;
      }
    }
    if (!regTerms) {
      Alert.alert('Terms of Service', 'You must accept the Terms of Service and certify 18+ legal age.');
      return;
    }

    if (regRole === 'student' && (!studentCourse.trim() || !studentInstitution.trim())) {
      Alert.alert('Academic Details Required', 'Please provide your Academic Stream and College / University.');
      return;
    }

    if (regRole === 'business' && !bizName.trim()) {
      Alert.alert('Enterprise Details Required', 'Please enter your business or startup name.');
      return;
    }

    setAuthLoading(true);
    try {
      const effectiveRoles =
        regRole === 'business'
          ? ['businessman', 'entrepreneur']
          : [regRole];

      const studentDetails =
        regRole === 'student'
          ? {
            course: studentCourse.trim(),
            currentCourse: studentCourse.trim(),
            year: studentYear,
            currentYear: studentYear,
            institution: studentInstitution.trim(),
            specialization: studentSpecialization.trim() || undefined,
          }
          : undefined;

      const businessmanProfile =
        regRole === 'business'
          ? {
            businessName: bizName.trim(),
            category: bizCategory,
            businessType: bizType,
            businessDescription: bizDescription.trim(),
          }
          : undefined;

      const res = await api.register({
        fullName: regFullName,
        email: regEmail,
        mobile: regMobile,
        dob: regDob,
        password: regPassword,
        roles: effectiveRoles,
        termsAccepted: true,
        studentDetails,
        education: studentCourse ? `${studentCourse} (${studentYear}) • ${studentInstitution}` : undefined,
        businessmanProfile,
        entrepreneurProfile: businessmanProfile ? { ...businessmanProfile, startupName: bizName } : undefined,
      });

      if (res.success) {
        Alert.alert('Account Ready!', 'Account created successfully! Please sign in to continue.');
        setAuthMode('login');
        setLoginIdentifier(regEmail);
        setLoginPassword(regPassword);
      }
    } catch (err: any) {
      Alert.alert('Registration Failed', err.message || 'Please verify your information.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    api.setToken(null);
    setCurrentUser(null);
    setJustSignedIn(false);
    setActiveRole('student');
    setActiveTab('home');
    Alert.alert('Signed Out', 'You have been signed out.');
  };

  // ---------------------------------------------------------------------------
  // Marketplace, Cart & Order Handlers
  // ---------------------------------------------------------------------------
  const handleAddToCart = async (product: any, qty: number = 1) => {
    try {
      await api.addToCart({ productId: product._id, quantity: qty });
      setCartItems((prev) => {
        const existing = prev.find((i) => (i.productId?._id || i.productId) === product._id);
        if (existing) {
          return prev.map((i) =>
            (i.productId?._id || i.productId) === product._id
              ? { ...i, quantity: (i.quantity || 1) + qty }
              : i
          );
        }
        return [...prev, { productId: product, name: product.name, price: product.price || 0, quantity: qty }];
      });
      setSelectedProduct(null);
      Alert.alert('Added to Cart', `${qty} × ${product.name} added to your cart.`);
    } catch (err: any) {
      // Fallback local cart update if endpoint varies
      setCartItems((prev) => [...prev, { productId: product, name: product.name, price: product.price || 0, quantity: qty }]);
      setSelectedProduct(null);
      Alert.alert('Added to Cart', `${product.name} added.`);
    }
  };

  const handleCheckoutCart = async () => {
    if (cartItems.length === 0) return;
    try {
      const total = cartItems.reduce((sum, item) => sum + (item.price || item.productId?.price || 0) * (item.quantity || 1), 0);
      const res = await api.createOrder({
        items: cartItems.map((i) => ({
          productId: i.productId?._id || i.productId,
          quantity: i.quantity || 1,
          price: i.price || i.productId?.price || 0,
        })),
        totalAmount: total,
        shippingAddress: rfqAddress || 'Default Address on File',
      });
      if (res.success || res.data) {
        setCartItems([]);
        setCartModalOpen(false);
        loadCatalog();
        Alert.alert('Order Confirmed!', `Your order has been placed successfully (₹${total.toLocaleString()}).`);
      }
    } catch (err: any) {
      Alert.alert('Checkout Notice', err.message || 'Could not complete order.');
    }
  };

  // ---------------------------------------------------------------------------
  // Quotation Request Flow
  // ---------------------------------------------------------------------------
  const handleOpenRfqModal = (listing: any, type: 'product' | 'service') => {
    if (!currentUser) {
      Alert.alert('Sign In Required', 'Please sign in or create an account to request quotations.');
      return;
    }
    setRfqModalListing({ ...listing, itemType: type });
    setRfqSpecs('');
    setRfqAddress(currentUser.personalAddress ? `${currentUser.personalAddress.street || ''}, ${currentUser.personalAddress.city || ''}` : '');
  };

  const handleSubmitRfq = async () => {
    if (!rfqModalListing) return;
    try {
      const res = await api.createQuotationRequest({
        listingId: rfqModalListing._id,
        listingType: rfqModalListing.itemType,
        requiredQuantity: parseInt(rfqQuantity, 10) || 1,
        specifications: rfqSpecs || undefined,
        targetDeliveryDate: rfqDeliveryDate,
        deliveryAddress: rfqAddress || 'Delivery Address Provided On File',
      });
      if (res.success) {
        Alert.alert(
          'Quotation Requested!',
          `Your request (ID: ${res.data?.requestId || 'QREQ-2026'}) has been sent to Business Hub Admin. Admin will coordinate competitive quotes from verified partners.`
        );
        setRfqModalListing(null);
        loadQuotations();
      }
    } catch (err: any) {
      Alert.alert('Request Failed', err.message || 'Could not submit quotation request.');
    }
  };

  const handleSubmitWizardRfq = async () => {
    const matchedListing = services[0] || products[0];
    if (!matchedListing) {
      Alert.alert('Quotation Logged', `Custom ${rfqCategory} request (${rfqBudgetRange}) submitted for "${rfqProjectTitle || rfqCategory}".`);
      setRfqWizardStep(1);
      setServicesSubTab('myQuotes');
      return;
    }
    try {
      const res = await api.createQuotationRequest({
        listingId: matchedListing._id,
        listingType: services[0] ? 'service' : 'product',
        requiredQuantity: 1,
        specifications: `[${rfqCategory}] ${rfqProjectTitle || 'Custom Service Request'} | Budget: ${rfqBudgetRange} | ${rfqSpecs}`,
        targetDeliveryDate: rfqDeliveryDate,
        deliveryAddress: rfqAddress || 'Delivery Address Provided On File',
      });
      if (res.success) {
        Alert.alert(
          'Quotation Submitted!',
          `Request ${res.data?.requestId || ''} sent. Verified providers will submit bids shortly.`
        );
        setRfqWizardStep(1);
        setRfqProjectTitle('');
        setRfqSpecs('');
        await loadQuotations();
        setServicesSubTab('myQuotes');
      }
    } catch (err: any) {
      Alert.alert('Request Failed', err.message || 'Could not submit custom quotation.');
    }
  };

  const handleOpenMyQuotations = async () => {
    if (!currentUser) return;
    try {
      const res = await api.getMyQuotationRequests();
      setMyQuotationRequests(res.data || []);
      setMyQuotationsModal(true);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not load your quotation requests.');
    }
  };

  // ---------------------------------------------------------------------------
  // Education Handlers (100% Free for Students)
  // ---------------------------------------------------------------------------
  const handleEnrollCourse = async (courseId: string) => {
    if (!currentUser) {
      Alert.alert('Sign In Required', 'Sign in as a student to access 100% free courses.');
      return;
    }
    try {
      await api.enrollCourse(courseId);
      Alert.alert('Enrolled!', '100% Free Lifetime Access granted to this course.');
      loadEducation();
      if (selectedCourse) setSelectedCourse(null);
    } catch (err: any) {
      Alert.alert('Enrollment Notice', err.message || 'You are already enrolled.');
    }
  };

  const handleRegisterLiveClass = async (classId: string) => {
    if (!currentUser) {
      Alert.alert('Sign In Required', 'Sign in to register for free live masterclasses.');
      return;
    }
    try {
      await api.registerForLiveClass(classId);
      Alert.alert('Registered!', 'You are registered for this live session. WebRTC access link confirmed.');
      loadEducation();
    } catch (err: any) {
      Alert.alert('Registration Notice', err.message || 'Already registered.');
    }
  };

  // ---------------------------------------------------------------------------
  // Job Application Handlers
  // ---------------------------------------------------------------------------
  const handleOpenApplyModal = (job: any) => {
    if (!currentUser) {
      Alert.alert('Sign In Required', 'Please sign in to apply for career opportunities.');
      return;
    }
    setApplyModalJob(job);
    setApplyStep(1);
    setAppFullName(currentUser.fullName || '');
    setAppEmail(currentUser.email || '');
    setAppMobile(currentUser.mobile || '');
    if (currentUser.studentDetails) {
      setAppDegree(currentUser.studentDetails.course || '');
      setAppCollege(currentUser.studentDetails.institution || '');
    }
  };

  const handleSubmitJobApplication = async () => {
    if (!applyModalJob) return;
    if (!appFullName || !appEmail || !appMobile) {
      Alert.alert('Required', 'Please complete personal contact information.');
      return;
    }
    if (!appResumeUrl.trim()) {
      Alert.alert('Resume Required', 'Please provide a valid resume URL or document link (.pdf, .doc, .docx).');
      return;
    }

    try {
      const applicationData = {
        personalInfo: {
          fullName: appFullName,
          email: appEmail,
          mobile: appMobile,
          city: appCity || 'Mumbai',
          state: appState || 'Maharashtra',
          pincode: appPincode || '400001',
          address: `${appCity || 'City'}, ${appState || 'State'}`,
        },
        educationalDetails: {
          highestQualification: appQualification,
          courseDegree: appDegree,
          specialization: 'Information Technology',
          collegeUniversity: appCollege || 'National Institute',
          graduationYear: appGradYear,
          percentageCgpa: appCgpa,
        },
        professionalDetails: {
          isFresher: appIsFresher,
          totalExperience: appIsFresher ? 0 : parseFloat(appExperienceYears) || 1,
          technicalSkills: appTechSkills.split(',').map((s) => s.trim()).filter(Boolean),
        },
        documents: {
          resumeUrl: appResumeUrl.trim(),
        },
        additionalInfo: {
          linkedinUrl: appLinkedin.trim() || undefined,
          coverLetter: appCoverLetter.trim() || undefined,
        },
      };

      const res = await api.applyForJob(applyModalJob._id, applicationData);
      if (res.success) {
        Alert.alert(
          'Application Submitted!',
          `Application ID: ${res.data?.applicationId || 'APP-2026'}\nStatus: SUBMITTED.\n\nYour application dossier has been securely delivered to Business Hub Admin.`
        );
        setApplyModalJob(null);
        loadJobs();
        setJobsSubTab('applications');
      }
    } catch (err: any) {
      Alert.alert('Submission Failed', err.message || 'Could not submit application.');
    }
  };

  // ---------------------------------------------------------------------------
  // Business & Teacher Creation Handlers
  // ---------------------------------------------------------------------------
  const handleCreateBusinessProduct = async () => {
    if (!newProdName.trim() || !newProdPrice) {
      Alert.alert('Required', 'Product Name and Price are mandatory.');
      return;
    }
    try {
      const res = await api.createProduct({
        name: newProdName.trim(),
        price: parseFloat(newProdPrice) || 0,
        category: newProdCategory,
        description: newProdDescription.trim() || 'Verified enterprise product listing.',
        minOrderQuantity: parseInt(newProdMoq, 10) || 1,
        priceType: 'fixed',
        status: 'approved',
      });
      if (res.success) {
        Alert.alert('Published!', 'Product has been published to the Business Hub Marketplace.');
        setAddProductModal(false);
        setNewProdName('');
        loadCatalog();
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not create product.');
    }
  };

  const handleCreateTeacherCourse = async () => {
    if (!newCourseTitle.trim()) {
      Alert.alert('Required', 'Course Title is required.');
      return;
    }
    try {
      const res = await api.createCourse({
        title: newCourseTitle.trim(),
        category: newCourseCat,
        description: newCourseDesc.trim() || 'Comprehensive 100% free curriculum for students.',
        level: 'beginner',
        chapters: [
          {
            title: 'Chapter 1: Foundations & Architecture',
            lessons: [{ title: 'Lesson 1.1: Getting Started' }, { title: 'Lesson 1.2: Core Fundamentals' }],
          },
        ],
      });
      if (res.success) {
        Alert.alert('Course Submitted!', 'Course has been submitted for Admin publication review.');
        setAddCourseModal(false);
        setNewCourseTitle('');
        loadEducation();
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not create course.');
    }
  };

  // Filtered Lists
  const filteredProducts = products.filter((p) => {
    const matchesSearch = !marketSearch.trim() || (p.name || '').toLowerCase().includes(marketSearch.toLowerCase());
    const matchesCat =
      selectedMarketCat === 'all' ||
      (p.category || '').toLowerCase().includes(selectedMarketCat.toLowerCase());
    return matchesSearch && matchesCat;
  });

  const filteredServices = services.filter((s) => {
    const matchesSearch = !marketSearch.trim() || (s.name || '').toLowerCase().includes(marketSearch.toLowerCase());
    return matchesSearch;
  });

  const filteredJobs = jobs.filter((j) => {
    const matchesSearch =
      !jobSearch.trim() ||
      (j.title || '').toLowerCase().includes(jobSearch.toLowerCase()) ||
      (j.businessName || '').toLowerCase().includes(jobSearch.toLowerCase());
    if (jobTypeFilter === 'all') return matchesSearch;
    const jType = (j.jobType || j.location || '').toLowerCase();
    if (jobTypeFilter === 'remote') return matchesSearch && jType.includes('remote');
    if (jobTypeFilter === 'internship') return matchesSearch && jType.includes('intern');
    return matchesSearch && !jType.includes('intern');
  });

  // ---------------------------------------------------------------------------
  // RENDER 1: Public Website Flow & Authentication (Royal Violet & Lavender Style)
  // ---------------------------------------------------------------------------
  if (!currentUser && currentRoute.screen !== 'login' && currentRoute.screen !== 'register') {
    const showBack = navStack.length > 1;
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={THEME.primarySoft} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: THEME.cardBg, borderBottomWidth: 1, borderBottomColor: THEME.cardBorder }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {showBack && (
              <TouchableOpacity onPress={goBack} style={{ paddingRight: 6 }}>
                <Text style={{ color: THEME.primary, fontWeight: '700', fontSize: 15 }}>←</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => setNavStack([{ screen: 'landing' }])}>
              <Text style={{ color: THEME.textDark, fontWeight: '800', fontSize: 17 }}>Business Hub</Text>
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity onPress={() => navigate('register')} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: THEME.primary }}>
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Join</Text>
            </TouchableOpacity>
          </View>
        </View>

        {currentRoute.screen === 'landing' && (
          <LandingScreen
            navigate={navigate}
            goBack={goBack}
            currentUser={currentUser}
            productsCount={products.length}
            coursesCount={courses.length}
            jobsCount={jobs.length}
          />
        )}
        {currentRoute.screen === 'forgot-password' && (
          <ForgotPasswordScreen navigate={navigate} goBack={goBack} currentUser={currentUser} />
        )}
        {currentRoute.screen === 'jobs' && (
          <JobsScreen navigate={navigate} goBack={goBack} currentUser={currentUser} jobs={jobs} />
        )}
        {currentRoute.screen === 'job-detail' && (
          <JobDetailScreen navigate={navigate} goBack={goBack} currentUser={currentUser} job={currentRoute.params?.job} />
        )}
        {currentRoute.screen === 'community' && (
          <CommunityScreen navigate={navigate} goBack={goBack} currentUser={currentUser} />
        )}
        {currentRoute.screen === 'events' && (
          <EventsScreen navigate={navigate} goBack={goBack} currentUser={currentUser} />
        )}
        {currentRoute.screen === 'business-info' && (
          <InfoPageScreen
            navigate={navigate}
            goBack={goBack}
            currentUser={currentUser}
            title="For Businesses & Suppliers"
            body="List your products in the Marketplace, receive B2B quotation requests, manage orders, and post job openings."
            ctaLabel="Register as Business"
            ctaScreen="register"
          />
        )}
        {currentRoute.screen === 'teacher-info' && (
          <InfoPageScreen
            navigate={navigate}
            goBack={goBack}
            currentUser={currentUser}
            title="For Teachers & Mentors"
            body="Host live classes, upload study materials, mentor students, and track your stipends and earnings."
            ctaLabel="Register as Teacher"
            ctaScreen="register"
          />
        )}
        {currentRoute.screen === 'about' && (
          <InfoPageScreen
            navigate={navigate}
            goBack={goBack}
            currentUser={currentUser}
            title="About Business Hub"
            body="Business Hub connects students, teachers, businesses, and general users in one unified ecosystem for learning, commerce, and careers."
          />
        )}
        {currentRoute.screen === 'contact' && (
          <InfoPageScreen
            navigate={navigate}
            goBack={goBack}
            currentUser={currentUser}
            title="Contact Us"
            body="Need help? Reach out to our support team at support@businesshub.local."
          />
        )}
        {currentRoute.screen === 'terms' && (
          <InfoPageScreen
            navigate={navigate}
            goBack={goBack}
            currentUser={currentUser}
            title="Terms of Service"
            body="By using Business Hub, you agree to abide by our community, marketplace, and academic integrity guidelines."
          />
        )}
        {currentRoute.screen === 'privacy-policy' && (
          <InfoPageScreen
            navigate={navigate}
            goBack={goBack}
            currentUser={currentUser}
            title="Privacy Policy"
            body="We respect your privacy and protect your personal, academic, and business data."
          />
        )}
        {(currentRoute.screen === 'marketplace' ||
          currentRoute.screen === 'product-detail' ||
          currentRoute.screen === 'cart' ||
          currentRoute.screen === 'checkout' ||
          currentRoute.screen === 'education' ||
          currentRoute.screen === 'course-detail' ||
          currentRoute.screen === 'live-classes' ||
          currentRoute.screen === 'study-materials' ||
          currentRoute.screen === 'tuition') && (
            <InfoPageScreen
              navigate={navigate}
              goBack={goBack}
              currentUser={currentUser}
              title={currentRoute.screen.replace('-', ' ').toUpperCase()}
              body="Sign in to browse full interactive listings, add items to cart, enroll in courses, and track your activity."
              ctaLabel="Sign In to Continue"
              ctaScreen="login"
            />
          )}
      </SafeAreaView>
    );
  }

  if (!currentUser) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={THEME.primarySoft} />
        <ScrollView contentContainerStyle={styles.authContainer} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => setNavStack([{ screen: 'landing' }])} style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
            <Text style={{ color: THEME.primary, fontWeight: '700', fontSize: 13 }}>← Back to Home</Text>
          </TouchableOpacity>
          {/* Decorative Soft Lavender Header Glow */}
          <View style={styles.authTopAccent}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>B</Text>
            </View>
            <Text style={styles.brandTitle}>Business Hub</Text>
            <Text style={styles.brandTagline}>Learn • Shop • Grow</Text>
          </View>

          {/* Segmented Mode Pill */}
          <View style={styles.authTabRow}>
            <TouchableOpacity
              onPress={() => setAuthMode('login')}
              style={[styles.authTab, authMode === 'login' && styles.authTabActive]}
            >
              <Text style={[styles.authTabText, authMode === 'login' && styles.authTabTextActive]}>
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setAuthMode('register')}
              style={[styles.authTab, authMode === 'register' && styles.authTabActive]}
            >
              <Text style={[styles.authTabText, authMode === 'register' && styles.authTabTextActive]}>
                Create Account
              </Text>
            </TouchableOpacity>
          </View>

          {authMode === 'login' ? (
            <View style={styles.authCard}>
              <Text style={styles.authHeading}>Welcome Back</Text>
              <Text style={styles.authSubHeading}>Sign in to access your Business Hub workspace</Text>

              <Text style={styles.inputLabel}>Email or Mobile Number</Text>
              <TextInput
                style={styles.input}
                placeholder="name@businesshub.com or +91 98765 43210"
                placeholderTextColor="#9CA3AF"
                value={loginIdentifier}
                onChangeText={setLoginIdentifier}
                autoCapitalize="none"
              />

              <Text style={styles.inputLabel}>Password</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="••••••••"
                  placeholderTextColor="#9CA3AF"
                  secureTextEntry={!showLoginPassword}
                  value={loginPassword}
                  onChangeText={setLoginPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowLoginPassword(!showLoginPassword)}
                  style={styles.eyeButton}
                >
                  <Text style={styles.eyeIcon}>{showLoginPassword ? '👁️' : '🔒'}</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={handleLogin}
                disabled={authLoading}
                style={styles.primaryButton}
              >
                {authLoading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>Sign In →</Text>
                )}
              </TouchableOpacity>

              <View style={styles.switchAuthPrompt}>
                <Text style={styles.promptText}>Don't have an account yet? </Text>
                <TouchableOpacity onPress={() => setAuthMode('register')}>
                  <Text style={styles.promptLink}>Create an Account</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.authCard}>
              <Text style={styles.authHeading}>Choose Your Role</Text>
              <Text style={styles.authSubHeading}>Get a personalized experience across the platform</Text>

              {/* Radio List Role Selector matching Mockup */}
              <View style={styles.roleRadioList}>
                {ROLE_OPTIONS.map((r) => {
                  const isSel = regRole === r.key;
                  return (
                    <TouchableOpacity
                      key={r.key}
                      onPress={() => setRegRole(r.key)}
                      style={[styles.roleRadioCard, isSel && styles.roleRadioCardActive]}
                    >
                      <View style={[styles.roleIconCircle, { backgroundColor: r.tint }]}>
                        <Text style={styles.roleCircleEmoji}>{r.icon}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.roleRadioTitle, isSel && styles.roleRadioTitleActive]}>{r.label}</Text>
                        <Text style={styles.roleRadioSub}>{r.subtitle}</Text>
                      </View>
                      <View style={[styles.radioOuter, isSel && styles.radioOuterActive]}>
                        {isSel && <View style={styles.radioInner} />}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>Full Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Ramesh Sharma"
                placeholderTextColor="#9CA3AF"
                value={regFullName}
                onChangeText={setRegFullName}
              />

              <Text style={styles.inputLabel}>Email Address *</Text>
              <TextInput
                style={styles.input}
                placeholder="ramesh@example.com"
                placeholderTextColor="#9CA3AF"
                keyboardType="email-address"
                autoCapitalize="none"
                value={regEmail}
                onChangeText={setRegEmail}
              />

              <Text style={styles.inputLabel}>Mobile Number *</Text>
              <TextInput
                style={styles.input}
                placeholder="+91 98765 43210"
                placeholderTextColor="#9CA3AF"
                keyboardType="phone-pad"
                value={regMobile}
                onChangeText={setRegMobile}
              />

              <Text style={styles.inputLabel}>Date of Birth (18+ Mandatory)</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD (e.g. 2000-01-01)"
                placeholderTextColor="#9CA3AF"
                value={regDob}
                onChangeText={setRegDob}
              />

              {/* Student Profile Academic Card */}
              {regRole === 'student' && (
                <View style={styles.roleSpecificBox}>
                  <Text style={styles.roleBoxHeading}>Student Profile</Text>
                  <Text style={styles.roleBoxSub}>Tell us about your academic background</Text>

                  <Text style={styles.inputLabel}>Academic Stream *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Computer Science, B.Tech, MBA"
                    placeholderTextColor="#9CA3AF"
                    value={studentCourse}
                    onChangeText={setStudentCourse}
                  />

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                    {POPULAR_STUDENT_COURSES.map((c) => (
                      <TouchableOpacity
                        key={c}
                        onPress={() => setStudentCourse(c)}
                        style={[styles.chip, studentCourse === c && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, studentCourse === c && styles.chipTextActive]}>{c}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  <Text style={styles.inputLabel}>College / University *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. XYZ College / Anna University"
                    placeholderTextColor="#9CA3AF"
                    value={studentInstitution}
                    onChangeText={setStudentInstitution}
                  />

                  <Text style={styles.inputLabel}>Passing Year *</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                    {['2025', '2026', '2027', '2028', ...STUDENT_YEARS].map((yr) => (
                      <TouchableOpacity
                        key={yr}
                        onPress={() => setStudentYear(yr)}
                        style={[styles.chip, studentYear === yr && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, studentYear === yr && styles.chipTextActive]}>{yr}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  <Text style={styles.inputLabel}>Specialization (Optional)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Artificial Intelligence"
                    placeholderTextColor="#9CA3AF"
                    value={studentSpecialization}
                    onChangeText={setStudentSpecialization}
                  />

                  {studentCourse.trim().length > 0 && studentInstitution.trim().length > 0 && (
                    <View style={styles.verifiedSoftBanner}>
                      <Text style={styles.verifiedSoftIcon}>✓</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.verifiedSoftTitle}>Academic Details Ready</Text>
                        <Text style={styles.verifiedSoftSub}>You can access free courses, live classes &amp; jobs</Text>
                      </View>
                    </View>
                  )}
                </View>
              )}

              {/* Business Profile Card */}
              {regRole === 'business' && (
                <View style={styles.roleSpecificBox}>
                  <Text style={styles.roleBoxHeading}>Business / Startup Profile</Text>
                  <Text style={styles.roleBoxSub}>List products, submit bids, and hire verified talent</Text>

                  <Text style={styles.inputLabel}>Business / Startup Name *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Apex Engineering Solutions"
                    placeholderTextColor="#9CA3AF"
                    value={bizName}
                    onChangeText={setBizName}
                  />

                  <Text style={styles.inputLabel}>Industry Category</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Software & Technology Services"
                    placeholderTextColor="#9CA3AF"
                    value={bizCategory}
                    onChangeText={setBizCategory}
                  />

                  <Text style={styles.inputLabel}>Brief Description</Text>
                  <TextInput
                    style={[styles.input, { height: 70 }]}
                    placeholder="Describe your products, services or capabilities"
                    placeholderTextColor="#9CA3AF"
                    multiline
                    value={bizDescription}
                    onChangeText={setBizDescription}
                  />
                </View>
              )}

              <Text style={styles.inputLabel}>Password *</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Min 8 characters"
                  placeholderTextColor="#9CA3AF"
                  secureTextEntry={!showRegPassword}
                  value={regPassword}
                  onChangeText={setRegPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowRegPassword(!showRegPassword)}
                  style={styles.eyeButton}
                >
                  <Text style={styles.eyeIcon}>{showRegPassword ? '👁️' : '🔒'}</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Confirm Password *</Text>
              <TextInput
                style={styles.input}
                placeholder="Re-enter password"
                placeholderTextColor="#9CA3AF"
                secureTextEntry={!showRegPassword}
                value={regConfirmPassword}
                onChangeText={setRegConfirmPassword}
              />

              <TouchableOpacity onPress={() => setRegTerms(!regTerms)} style={styles.checkboxRow}>
                <View style={[styles.checkbox, regTerms && styles.checkboxChecked]}>
                  {regTerms && <Text style={styles.checkboxMark}>✓</Text>}
                </View>
                <Text style={styles.checkboxLabel}>
                  I accept the Terms of Service &amp; Privacy Policy and certify I am 18+ years of age.
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleRegister}
                disabled={authLoading}
                style={styles.primaryButton}
              >
                {authLoading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>Continue →</Text>
                )}
              </TouchableOpacity>

              <View style={styles.switchAuthPrompt}>
                <Text style={styles.promptText}>Already registered? </Text>
                <TouchableOpacity onPress={() => setAuthMode('login')}>
                  <Text style={styles.promptLink}>Sign In</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------------------------
  // RENDER 2: Session Persistence Confirmation ("Welcome Back!" Screen)
  // ---------------------------------------------------------------------------
  if (justSignedIn) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: '#FFFFFF' }]}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.welcomeGateContainer}>
          <View style={styles.welcomeCheckOuter}>
            <View style={styles.welcomeCheckInner}>
              <Text style={styles.welcomeCheckMark}>✓</Text>
            </View>
          </View>
          <Text style={styles.welcomeTitle}>Welcome Back!</Text>
          <Text style={styles.welcomeSub}>You are securely logged in as {currentUser.fullName}</Text>

          <TouchableOpacity
            onPress={() => {
              setJustSignedIn(false);
              setActiveTab('home');
            }}
            style={[styles.primaryButton, { width: '100%', marginTop: 20 }]}
          >
            <Text style={styles.primaryButtonText}>Continue</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------------------------
  // RENDER 3: Authenticated Main App (5-Tab Royal Violet & Lavender Layout)
  // ---------------------------------------------------------------------------
  const isWebsiteScreen = [
    'landing',
    'jobs',
    'job-detail',
    'community',
    'events',
    'business-info',
    'teacher-info',
    'about',
    'contact',
    'terms',
    'privacy-policy',
  ].includes(currentRoute.screen) && navStack.length > 1;

  if (isWebsiteScreen) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.appHeader}>
          <View style={styles.headerBrandRow}>
            <TouchableOpacity onPress={goBack} style={{ paddingRight: 8 }}>
              <Text style={{ color: THEME.primary, fontWeight: '700', fontSize: 16 }}>←</Text>
            </TouchableOpacity>
            <View style={styles.headerLogoBadge}>
              <Text style={styles.headerLogoText}>B</Text>
            </View>
            <Text style={styles.appTitle}>Business Hub</Text>
          </View>
          <TouchableOpacity
            onPress={() => setNavStack([{ screen: 'dashboard-student' }])}
            style={styles.roleBadge}
          >
            <Text style={styles.roleBadgeText}>Dashboard</Text>
          </TouchableOpacity>
        </View>
        {currentRoute.screen === 'landing' && (
          <LandingScreen
            navigate={navigate}
            goBack={goBack}
            currentUser={currentUser}
            productsCount={products.length}
            coursesCount={courses.length}
            jobsCount={jobs.length}
          />
        )}
        {currentRoute.screen === 'jobs' && (
          <JobsScreen navigate={navigate} goBack={goBack} currentUser={currentUser} jobs={jobs} />
        )}
        {currentRoute.screen === 'job-detail' && (
          <JobDetailScreen navigate={navigate} goBack={goBack} currentUser={currentUser} job={currentRoute.params?.job} />
        )}
        {currentRoute.screen === 'community' && (
          <CommunityScreen navigate={navigate} goBack={goBack} currentUser={currentUser} />
        )}
        {currentRoute.screen === 'events' && (
          <EventsScreen navigate={navigate} goBack={goBack} currentUser={currentUser} />
        )}
        {currentRoute.screen === 'about' && (
          <InfoPageScreen navigate={navigate} goBack={goBack} currentUser={currentUser} title="About Business Hub" body="Business Hub connects students, teachers, businesses, and general users in one unified ecosystem." />
        )}
        {currentRoute.screen === 'contact' && (
          <InfoPageScreen navigate={navigate} goBack={goBack} currentUser={currentUser} title="Contact Us" body="Need help? Reach out to support@businesshub.local." />
        )}
        {currentRoute.screen === 'terms' && (
          <InfoPageScreen navigate={navigate} goBack={goBack} currentUser={currentUser} title="Terms of Service" body="By using Business Hub, you agree to abide by our community, marketplace, and academic integrity guidelines." />
        )}
        {currentRoute.screen === 'privacy-policy' && (
          <InfoPageScreen navigate={navigate} goBack={goBack} currentUser={currentUser} title="Privacy Policy" body="We respect your privacy and protect your personal, academic, and business data." />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Crisp Top App Bar */}
      <View style={styles.appHeader}>
        <View style={styles.headerBrandRow}>
          <TouchableOpacity onPress={() => setSidebarOpen(true)} style={{ paddingRight: 10, paddingVertical: 4 }}>
            <Text style={{ fontSize: 22, color: THEME.textDark, fontWeight: '700' }}>☰</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigate('landing')} style={styles.headerBrandRow}>
            <View style={styles.headerLogoBadge}>
              <Text style={styles.headerLogoText}>B</Text>
            </View>
            <Text style={styles.appTitle}>Business Hub</Text>
          </TouchableOpacity>
        </View>

      <UserSidebarDrawer
        visible={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        currentUser={currentUser}
        activeRole={activeRole}
        roleDisplayName={ROLE_DISPLAY_NAMES[activeRole] || 'Member'}
        onSelectTab={(tab) => setActiveTab(tab)}
        onOpenModule={(key) => setActiveDashboardModule(key)}
        onOpenTuition={() => setTuitionModalOpen(true)}
        onOpenProfileEdit={() => setProfileEditOpen(true)}
        onNavigateScreen={(screen) => navigate(screen as any)}
        onLogout={handleLogout}
      />

        <View style={styles.headerRight}>
          <TouchableOpacity onPress={() => setActiveTab('profile')} style={styles.roleBadge}>
            <Text style={styles.roleBadgeText}>{ROLE_DISPLAY_NAMES[activeRole] || 'Member'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              if (activeTab !== 'marketplace') {
                setActiveTab('marketplace');
                setShowMarketSearch(true);
              } else {
                setShowMarketSearch((prev) => !prev);
              }
            }}
            style={styles.cartHeaderBtn}
          >
            <Text style={{ fontSize: 17 }}>🔍</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setCartModalOpen(true)} style={styles.cartHeaderBtn}>
            <Text style={{ fontSize: 18 }}>🛒</Text>
            {cartItems.length > 0 && (
              <View style={styles.cartCountDot}>
                <Text style={styles.cartCountText}>{cartItems.length}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Content Area */}
      <View style={styles.tabContentArea}>
        {/* ================================================================ */}
        {/* TAB 1: HOME (Customer Dashboard & Quick Access)                  */}
        {/* ================================================================ */}
        {activeTab === 'home' && (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            {/* Soft Lavender Hero Greeting Card */}
            <View style={styles.helloCard}>
              <View style={styles.helloIconBox}>
                <Text style={{ fontSize: 22 }}>
                  {activeRole === 'business' ? '💼' : activeRole === 'teacher' ? '👨‍🏫' : activeRole === 'normal' ? '🛍️' : '🎓'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.helloTitle}>
                  Hello, {currentUser.fullName?.split(' ')[0] || ROLE_DISPLAY_NAMES[activeRole]}!
                </Text>
                <Text style={styles.helloSub}>
                  {activeRole === 'business'
                    ? 'Manage listings, quotes & hiring'
                    : activeRole === 'teacher'
                      ? 'Host masterclasses & free courses'
                      : 'Explore more opportunities today'}
                </Text>
              </View>
            </View>

            {/* Overview Stats (matching user-website StatCard layout) */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
              {(activeRole === 'teacher'
                ? [
                    { label: 'Courses', value: String(courses.length || 2) },
                    { label: 'Students', value: '47' },
                    { label: 'Stipend', value: '₹18.5k' },
                  ]
                : activeRole === 'business' || activeRole === 'businessman' || activeRole === 'entrepreneur'
                ? [
                    { label: 'Products', value: String(products.length || 0) },
                    { label: 'Quotations', value: String(myQuotationRequests.length || 0) },
                    { label: 'Orders', value: String(myOrders.length || 0) },
                  ]
                : [
                    { label: 'Courses', value: String(courses.length || 0) },
                    { label: 'Orders', value: String(myOrders.length || 0) },
                    { label: 'Jobs', value: String(jobs.length || 0) },
                  ]
              ).map((stat) => (
                <View
                  key={stat.label}
                  style={{
                    flex: 1,
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.cardBorder,
                    borderWidth: 1,
                    borderRadius: 12,
                    padding: 12,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: THEME.primary, fontSize: 18, fontWeight: '800' }}>{stat.value}</Text>
                  <Text style={{ color: THEME.textMuted, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{stat.label}</Text>
                </View>
              ))}
            </View>

            {/* Quick Access 3-Tile Row */}
            <Text style={styles.sectionHeader}>Quick Access</Text>
            <View style={styles.quickAccessRow}>
              <TouchableOpacity
                onPress={() => {
                  loadCatalog();
                  setOrdersModalOpen(true);
                }}
                style={styles.quickTile}
              >
                <View style={[styles.quickTileIcon, { backgroundColor: '#EFF6FF' }]}>
                  <Text style={{ fontSize: 20 }}>🛒</Text>
                </View>
                <Text style={styles.quickTileLabel}>My Orders</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  loadQuotations();
                  setServicesSubTab('myQuotes');
                  setActiveTab('services');
                }}
                style={styles.quickTile}
              >
                <View style={[styles.quickTileIcon, { backgroundColor: THEME.primarySoft }]}>
                  <Text style={{ fontSize: 20 }}>📋</Text>
                </View>
                <Text style={styles.quickTileLabel}>My Quotations</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setServicesSubTab('jobs');
                  setActiveTab('services');
                }}
                style={styles.quickTile}
              >
                <View style={[styles.quickTileIcon, { backgroundColor: '#FFF7ED' }]}>
                  <Text style={{ fontSize: 20 }}>💼</Text>
                </View>
                <Text style={styles.quickTileLabel}>My Jobs</Text>
              </TouchableOpacity>
            </View>

            {/* Business Quick Tools */}
            {activeRole === 'business' && (
              <View style={styles.dashSection}>
                <Text style={styles.sectionHeader}>Enterprise Management</Text>
                <View style={styles.buttonRow}>
                  <TouchableOpacity onPress={() => setAddProductModal(true)} style={styles.actionTile}>
                    <Text style={styles.actionTileIcon}>📦</Text>
                    <Text style={styles.actionTileLabel}>Publish Product</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setServicesSubTab('rfq');
                      setActiveTab('services');
                    }}
                    style={styles.actionTile}
                  >
                    <Text style={styles.actionTileIcon}>🛠️</Text>
                    <Text style={styles.actionTileLabel}>Quotations</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Teacher Quick Tools */}
            {activeRole === 'teacher' && (
              <View style={styles.dashSection}>
                <Text style={styles.sectionHeader}>Teaching Tools</Text>
                <View style={styles.buttonRow}>
                  <TouchableOpacity onPress={() => setAddCourseModal(true)} style={styles.actionTile}>
                    <Text style={styles.actionTileIcon}>📚</Text>
                    <Text style={styles.actionTileLabel}>Create Course</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setEducationSubTab('live');
                      setActiveTab('education');
                    }}
                    style={styles.actionTile}
                  >
                    <Text style={styles.actionTileIcon}>🎥</Text>
                    <Text style={styles.actionTileLabel}>Live Classes</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Student Academic Card */}
            {activeRole === 'student' && currentUser.studentDetails && (
              <View style={styles.studentInfoCard}>
                <View style={styles.studentCardBadgeRow}>
                  <Text style={styles.studentCardTitle}>🎓 Academic Track</Text>
                  <View style={styles.greenPill}>
                    <Text style={styles.greenPillText}>Active</Text>
                  </View>
                </View>
                <Text style={styles.studentCardDetail}>
                  Stream: {currentUser.studentDetails.course} ({currentUser.studentDetails.year})
                </Text>
                <Text style={styles.studentCardDetail}>
                  Institution: {currentUser.studentDetails.institution}
                </Text>
              </View>
            )}

            {/* Recent Activity Section */}
            <View style={styles.sectionRowBetween}>
              <Text style={styles.sectionHeader}>Recent Activity</Text>
              <TouchableOpacity onPress={() => setActiveTab('marketplace')}>
                <Text style={styles.seeAllLink}>Explore All →</Text>
              </TouchableOpacity>
            </View>

            {myOrders.slice(0, 2).map((ord, idx) => (
              <View key={ord._id || idx} style={styles.activityCard}>
                <View style={[styles.quickTileIcon, { backgroundColor: THEME.primarySoft }]}>
                  <Text style={{ fontSize: 18 }}>📦</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.activityTitle}>Order #{ord.orderNumber || ord._id?.slice(-6) || 'BH1024'}</Text>
                  <Text style={styles.activitySub}>
                    {ord.orderStatus || 'Confirmed'} • ₹{(ord.totalAmount || 0).toLocaleString()}
                  </Text>
                </View>
                <Text style={styles.chevronText}>›</Text>
              </View>
            ))}

            {myQuotationRequests.slice(0, 2).map((q, idx) => (
              <TouchableOpacity
                key={q._id || idx}
                onPress={() => {
                  setServicesSubTab('myQuotes');
                  setActiveTab('services');
                }}
                style={styles.activityCard}
              >
                <View style={[styles.quickTileIcon, { backgroundColor: THEME.successSoft }]}>
                  <Text style={{ fontSize: 18 }}>💬</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.activityTitle}>{q.listingSnapshot?.name || 'Quotation Request'}</Text>
                  <Text style={styles.activitySub}>
                    Status: {(q.status || 'Open').toUpperCase()} • {q.quotationsCount || 0} bids
                  </Text>
                </View>
                <Text style={styles.chevronText}>›</Text>
              </TouchableOpacity>
            ))}

            {myOrders.length === 0 && myQuotationRequests.length === 0 && (
              <View style={styles.activityCard}>
                <View style={[styles.quickTileIcon, { backgroundColor: THEME.primarySoft }]}>
                  <Text style={{ fontSize: 18 }}>🚀</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.activityTitle}>Ready to Explore Business Hub</Text>
                  <Text style={styles.activitySub}>
                    Browse {products.length} products, {courses.length} free courses, and {jobs.length} jobs.
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>
        )}

        {/* ================================================================ */}
        {/* TAB 2: MARKETPLACE (E-Commerce & Product Details)                */}
        {/* ================================================================ */}
        {activeTab === 'marketplace' && (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            {/* Pill Search Bar (toggled from header 🔍 icon) */}
            {showMarketSearch && (
              <View style={styles.searchBarPill}>
                <Text style={styles.searchIcon}>🔍</Text>
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search products..."
                  placeholderTextColor="#9CA3AF"
                  value={marketSearch}
                  onChangeText={setMarketSearch}
                  autoFocus
                />
              </View>
            )}

            {/* Indigo Promo Banner */}
            <View style={styles.promoBanner}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.promoTitle}>Smart Deals{'\n'}Better Tomorrow</Text>
                <View style={styles.promoChip}>
                  <Text style={styles.promoChipText}>Verified Sellers • B2B &amp; B2C</Text>
                </View>
              </View>
              <View style={styles.promoArtBadge}>
                <Text style={{ fontSize: 34 }}>🎧</Text>
              </View>
            </View>

            {/* Horizontal Categories Circles */}
            <View style={styles.sectionRowBetween}>
              <Text style={styles.sectionHeader}>Categories</Text>
              <TouchableOpacity onPress={() => setSelectedMarketCat('all')}>
                <Text style={styles.seeAllLink}>See All →</Text>
              </TouchableOpacity>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
              <View style={styles.categoriesCircleRow}>
                {MARKETPLACE_CATEGORIES.map((cat) => {
                  const isSel = selectedMarketCat === cat.key;
                  return (
                    <TouchableOpacity
                      key={cat.key}
                      onPress={() => setSelectedMarketCat(cat.key)}
                      style={styles.categoryCircleWrap}
                    >
                      <View
                        style={[
                          styles.categoryCircle,
                          { backgroundColor: cat.bg },
                          isSel && styles.categoryCircleActive,
                        ]}
                      >
                        <Text style={{ fontSize: 22 }}>{cat.icon}</Text>
                      </View>
                      <Text style={[styles.categoryCircleLabel, isSel && { color: THEME.primary, fontWeight: '800' }]}>
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            {/* Products / Services Switcher */}
            <View style={styles.segmentedControl}>
              <TouchableOpacity
                onPress={() => setCatalogType('products')}
                style={[styles.segmentBtn, catalogType === 'products' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, catalogType === 'products' && styles.segmentTextActive]}>
                  Trending Products ({filteredProducts.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setCatalogType('services')}
                style={[styles.segmentBtn, catalogType === 'services' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, catalogType === 'services' && styles.segmentTextActive]}>
                  Services ({filteredServices.length})
                </Text>
              </TouchableOpacity>
            </View>

            {catalogLoading ? (
              <ActivityIndicator size="large" color={THEME.primary} style={{ marginTop: 32 }} />
            ) : catalogType === 'products' ? (
              filteredProducts.length === 0 ? (
                <Text style={styles.emptyText}>No matching products published yet.</Text>
              ) : (
                <View style={styles.productGrid}>
                  {filteredProducts.map((p) => (
                    <TouchableOpacity
                      key={p._id}
                      onPress={() => {
                        setSelectedProduct(p);
                        setProductDetailQty(1);
                      }}
                      style={styles.productGridCard}
                    >
                      <View style={styles.productImagePlaceholder}>
                        <Text style={{ fontSize: 32 }}>📦</Text>
                        <View style={styles.productRatingTag}>
                          <Text style={styles.productRatingText}>★ {p.rating || '4.8'}</Text>
                        </View>
                      </View>
                      <Text style={styles.productGridTitle} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text style={styles.productGridCat} numberOfLines={1}>
                        {p.category || 'Marketplace'}
                      </Text>
                      <View style={styles.productGridFooter}>
                        <Text style={styles.productGridPrice}>
                          {p.price ? `₹${Number(p.price).toLocaleString()}` : 'RFQ'}
                        </Text>
                        <Text style={styles.viewMiniText}>View →</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )
            ) : filteredServices.length === 0 ? (
              <Text style={styles.emptyText}>No services currently available.</Text>
            ) : (
              filteredServices.map((s) => (
                <View key={s._id} style={styles.catalogCard}>
                  <View style={styles.catalogCardHeader}>
                    <Text style={styles.catalogItemTitle}>{s.name}</Text>
                    <Text style={styles.catalogItemPrice}>
                      {s.pricingType === 'request_for_quotation' ? 'RFQ' : `₹${s.price || '0'}`}
                    </Text>
                  </View>
                  <Text style={styles.catalogItemCategory}>Category: {s.category}</Text>
                  <Text style={styles.catalogItemDesc} numberOfLines={2}>
                    {s.description}
                  </Text>
                  <TouchableOpacity
                    onPress={() => handleOpenRfqModal(s, 'service')}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>Request Service Quote</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
        )}

        {/* ================================================================ */}
        {/* TAB 3: SERVICES (Quotation Wizard, Quote Tracking & Jobs/Hiring) */}
        {/* ================================================================ */}
        {activeTab === 'services' && (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <View style={styles.segmentedControl}>
              <TouchableOpacity
                onPress={() => setServicesSubTab('rfq')}
                style={[styles.segmentBtn, servicesSubTab === 'rfq' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, servicesSubTab === 'rfq' && styles.segmentTextActive]}>
                  Request Quote
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  loadQuotations();
                  setServicesSubTab('myQuotes');
                }}
                style={[styles.segmentBtn, servicesSubTab === 'myQuotes' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, servicesSubTab === 'myQuotes' && styles.segmentTextActive]}>
                  Quotes ({myQuotationRequests.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setServicesSubTab('jobs')}
                style={[styles.segmentBtn, servicesSubTab === 'jobs' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, servicesSubTab === 'jobs' && styles.segmentTextActive]}>
                  Jobs ({jobs.length})
                </Text>
              </TouchableOpacity>
            </View>

            {/* SUB-TAB A: 3-Step Request Custom Quotation Wizard */}
            {servicesSubTab === 'rfq' && (
              <View style={styles.whiteCard}>
                <Text style={styles.cardSectionTitle}>Request Custom Quotation</Text>

                {/* Step Progress Indicator (1 Category -> 2 Details -> 3 Review) */}
                <View style={styles.stepperRow}>
                  {[
                    { num: 1, label: 'Category' },
                    { num: 2, label: 'Details' },
                    { num: 3, label: 'Review' },
                  ].map((st, idx) => {
                    const isActive = rfqWizardStep >= st.num;
                    return (
                      <React.Fragment key={st.num}>
                        <View style={styles.stepItem}>
                          <View style={[styles.stepCircle, isActive && styles.stepCircleActive]}>
                            <Text style={[styles.stepCircleText, isActive && styles.stepCircleTextActive]}>
                              {st.num}
                            </Text>
                          </View>
                          <Text style={[styles.stepLabel, isActive && styles.stepLabelActive]}>{st.label}</Text>
                        </View>
                        {idx < 2 && <View style={[styles.stepLine, rfqWizardStep > st.num && styles.stepLineActive]} />}
                      </React.Fragment>
                    );
                  })}
                </View>

                {rfqWizardStep === 1 && (
                  <View style={{ gap: 12 }}>
                    <Text style={styles.inputLabel}>Select Service Category</Text>
                    <View style={styles.serviceCatGrid}>
                      {SERVICE_CATEGORIES.map((sc) => {
                        const isSel = rfqCategory === sc.key;
                        return (
                          <TouchableOpacity
                            key={sc.key}
                            onPress={() => setRfqCategory(sc.key)}
                            style={[styles.serviceCatTile, isSel && styles.serviceCatTileActive]}
                          >
                            {isSel && (
                              <View style={styles.tileCheckBadge}>
                                <Text style={styles.tileCheckText}>✓</Text>
                              </View>
                            )}
                            <Text style={{ fontSize: 22 }}>{sc.icon}</Text>
                            <Text style={[styles.serviceCatLabel, isSel && { color: THEME.primary }]}>
                              {sc.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <TouchableOpacity
                      onPress={() => setRfqWizardStep(2)}
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>Next →</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {rfqWizardStep === 2 && (
                  <View style={{ gap: 10 }}>
                    <Text style={styles.inputLabel}>Budget Range</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        {BUDGET_RANGES.map((b) => (
                          <TouchableOpacity
                            key={b}
                            onPress={() => setRfqBudgetRange(b)}
                            style={[styles.chip, rfqBudgetRange === b && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, rfqBudgetRange === b && styles.chipTextActive]}>{b}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </ScrollView>

                    <Text style={styles.inputLabel}>Project Title *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. Website Redesign or Office Setup"
                      placeholderTextColor="#9CA3AF"
                      value={rfqProjectTitle}
                      onChangeText={setRfqProjectTitle}
                    />

                    <Text style={styles.inputLabel}>Technical Specifications</Text>
                    <TextInput
                      style={[styles.input, { height: 86, textAlignVertical: 'top' }]}
                      placeholder="Describe project deliverables, timeline, and requirements..."
                      placeholderTextColor="#9CA3AF"
                      multiline
                      value={rfqSpecs}
                      onChangeText={setRfqSpecs}
                    />

                    <View style={styles.modalActions}>
                      <TouchableOpacity
                        onPress={() => setRfqWizardStep(1)}
                        style={[styles.secondaryButton, { flex: 1 }]}
                      >
                        <Text style={styles.secondaryButtonText}>← Back</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setRfqWizardStep(3)}
                        style={[styles.primaryButton, { flex: 1.4 }]}
                      >
                        <Text style={styles.primaryButtonText}>Review →</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {rfqWizardStep === 3 && (
                  <View style={{ gap: 10 }}>
                    <View style={styles.reviewBox}>
                      <Text style={styles.reviewRowLabel}>Category</Text>
                      <Text style={styles.reviewRowValue}>{rfqCategory}</Text>
                      <Text style={styles.reviewRowLabel}>Budget Range</Text>
                      <Text style={styles.reviewRowValue}>{rfqBudgetRange}</Text>
                      <Text style={styles.reviewRowLabel}>Project Title</Text>
                      <Text style={styles.reviewRowValue}>{rfqProjectTitle || `${rfqCategory} Inquiry`}</Text>
                      <Text style={styles.reviewRowLabel}>Specifications</Text>
                      <Text style={styles.reviewRowValue}>{rfqSpecs || 'Standard verified specifications'}</Text>
                    </View>

                    <View style={styles.modalActions}>
                      <TouchableOpacity
                        onPress={() => setRfqWizardStep(2)}
                        style={[styles.secondaryButton, { flex: 1 }]}
                      >
                        <Text style={styles.secondaryButtonText}>Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={handleSubmitWizardRfq}
                        style={[styles.primaryButton, { flex: 1.5 }]}
                      >
                        <Text style={styles.primaryButtonText}>Submit Request</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* SUB-TAB B: Bidding & Tracking ("My Quotation Requests") */}
            {servicesSubTab === 'myQuotes' && (
              <View style={{ gap: 12 }}>
                <View style={styles.sectionRowBetween}>
                  <Text style={styles.sectionHeader}>My Quotation Requests</Text>
                  <TouchableOpacity onPress={handleOpenMyQuotations}>
                    <Text style={styles.seeAllLink}>Refresh ↻</Text>
                  </TouchableOpacity>
                </View>

                {myQuotationRequests.length === 0 ? (
                  <View style={styles.whiteCard}>
                    <Text style={styles.emptyText}>No quotation requests submitted yet.</Text>
                    <TouchableOpacity onPress={() => setServicesSubTab('rfq')} style={styles.primaryButton}>
                      <Text style={styles.primaryButtonText}>Create New Request</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  myQuotationRequests.map((q) => (
                    <View key={q._id} style={styles.whiteCard}>
                      <View style={styles.appCardHeader}>
                        <Text style={styles.cardSectionTitle}>{q.listingSnapshot?.name || 'Custom Inquiry'}</Text>
                        <View style={styles.greenPill}>
                          <Text style={styles.greenPillText}>{(q.status || 'Open').toUpperCase()}</Text>
                        </View>
                      </View>
                      <Text style={styles.roleRadioSub}>ID: {q.requestId || q._id}</Text>
                      <Text style={styles.biddingCountText}>{q.quotationsCount || 0} Bids Received</Text>
                      <TouchableOpacity onPress={handleOpenMyQuotations} style={styles.primaryButton}>
                        <Text style={styles.primaryButtonText}>View Details</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* SUB-TAB C: Jobs & Hiring + Application Status Timeline */}
            {servicesSubTab === 'jobs' && (
              <View style={{ gap: 12 }}>
                <View style={styles.segmentedControl}>
                  <TouchableOpacity
                    onPress={() => setJobsSubTab('listings')}
                    style={[styles.segmentBtn, jobsSubTab === 'listings' && styles.segmentBtnActive]}
                  >
                    <Text style={[styles.segmentText, jobsSubTab === 'listings' && styles.segmentTextActive]}>
                      Job Search ({filteredJobs.length})
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setJobsSubTab('applications')}
                    style={[styles.segmentBtn, jobsSubTab === 'applications' && styles.segmentBtnActive]}
                  >
                    <Text style={[styles.segmentText, jobsSubTab === 'applications' && styles.segmentTextActive]}>
                      Status ({myApplications.length})
                    </Text>
                  </TouchableOpacity>
                </View>

                {jobsSubTab === 'listings' ? (
                  <>
                    <View style={styles.searchBarPill}>
                      <Text style={styles.searchIcon}>🔍</Text>
                      <TextInput
                        style={styles.searchInput}
                        placeholder="Search jobs..."
                        placeholderTextColor="#9CA3AF"
                        value={jobSearch}
                        onChangeText={setJobSearch}
                      />
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        {[
                          { key: 'all', label: 'All' },
                          { key: 'full_time', label: 'Full-Time' },
                          { key: 'remote', label: 'Remote' },
                          { key: 'internship', label: 'Internships' },
                        ].map((f) => (
                          <TouchableOpacity
                            key={f.key}
                            onPress={() => setJobTypeFilter(f.key as any)}
                            style={[styles.chip, jobTypeFilter === f.key && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, jobTypeFilter === f.key && styles.chipTextActive]}>
                              {f.label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </ScrollView>

                    {jobsLoading ? (
                      <ActivityIndicator size="large" color={THEME.primary} style={{ marginTop: 24 }} />
                    ) : filteredJobs.length === 0 ? (
                      <Text style={styles.emptyText}>No matching job openings right now.</Text>
                    ) : (
                      filteredJobs.map((j) => (
                        <View key={j._id} style={styles.whiteCard}>
                          <Text style={styles.cardSectionTitle}>{j.title}</Text>
                          <Text style={styles.roleRadioSub}>
                            {j.businessName || 'Business Hub Partner'} • {j.location || 'Remote'}
                          </Text>
                          <View style={styles.jobFooterRow}>
                            <Text style={styles.jobSalaryViolet}>
                              ₹{j.salaryMin?.toLocaleString() || '0'} – ₹{j.salaryMax?.toLocaleString() || '0'}
                            </Text>
                            <TouchableOpacity
                              onPress={() => handleOpenApplyModal(j)}
                              style={styles.applyPillBtn}
                            >
                              <Text style={styles.applyPillText}>Apply</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      ))
                    )}
                  </>
                ) : myApplications.length === 0 ? (
                  <Text style={styles.emptyText}>You haven't submitted any job applications yet.</Text>
                ) : (
                  myApplications.map((app) => {
                    const st = (app.status || 'Submitted').toLowerCase();
                    const stepDone = {
                      submitted: true,
                      viewed: st === 'viewed' || st === 'shortlisted' || st === 'accepted',
                      shortlisted: st === 'shortlisted' || st === 'accepted',
                      accepted: st === 'accepted',
                    };
                    return (
                      <TouchableOpacity
                        key={app._id}
                        onPress={() => setSelectedAppDossier(app)}
                        style={styles.whiteCard}
                      >
                        <View style={styles.appCardHeader}>
                          <Text style={styles.appIdText}>{app.applicationId || app._id}</Text>
                          <View style={styles.greenPill}>
                            <Text style={styles.greenPillText}>{(app.status || 'SUBMITTED').toUpperCase()}</Text>
                          </View>
                        </View>
                        <Text style={styles.cardSectionTitle}>{app.jobTitle || 'Career Position'}</Text>

                        {/* 4-Stage Visual Application Status Timeline */}
                        <View style={styles.timelineList}>
                          {[
                            { label: 'Submitted', active: stepDone.submitted, icon: '✓', color: THEME.success },
                            { label: 'Viewed', active: stepDone.viewed, icon: '👁️', color: '#2563EB' },
                            { label: 'Shortlisted', active: stepDone.shortlisted, icon: '★', color: THEME.primary },
                            { label: 'Accepted', active: stepDone.accepted, icon: '●', color: '#9CA3AF' },
                          ].map((stage, i) => (
                            <View key={stage.label} style={styles.timelineRow}>
                              <View
                                style={[
                                  styles.timelineDot,
                                  { backgroundColor: stage.active ? stage.color : '#E5E7EB' },
                                ]}
                              >
                                <Text style={styles.timelineDotText}>{stage.icon}</Text>
                              </View>
                              <Text style={[styles.timelineText, stage.active && { color: THEME.textDark, fontWeight: '700' }]}>
                                {stage.label}
                              </Text>
                              {i === 0 && (
                                <Text style={styles.timelineDate}>
                                  {app.createdAt ? new Date(app.createdAt).toLocaleDateString() : 'Recent'}
                                </Text>
                              )}
                            </View>
                          ))}
                        </View>
                        <Text style={styles.inspectHint}>Tap to view full dossier →</Text>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}
          </ScrollView>
        )}

        {/* ================================================================ */}
        {/* TAB 4: EDUCATION (Free Courses, Live Masterclass, Study Notes)   */}
        {/* ================================================================ */}
        {activeTab === 'education' && (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={styles.pageTitleCenter}>Education &amp; Learning</Text>
              <TouchableOpacity
                onPress={() => setTuitionModalOpen(true)}
                style={{ backgroundColor: THEME.primarySoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: THEME.primaryBorder }}
              >
                <Text style={{ color: THEME.primary, fontSize: 12, fontWeight: '700' }}>Tuition</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.segmentedControl}>
              <TouchableOpacity
                onPress={() => setEducationSubTab('courses')}
                style={[styles.segmentBtn, educationSubTab === 'courses' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, educationSubTab === 'courses' && styles.segmentTextActive]}>
                  Courses ({courses.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setEducationSubTab('live')}
                style={[styles.segmentBtn, educationSubTab === 'live' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, educationSubTab === 'live' && styles.segmentTextActive]}>
                  Live ({liveClasses.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setEducationSubTab('materials')}
                style={[styles.segmentBtn, educationSubTab === 'materials' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, educationSubTab === 'materials' && styles.segmentTextActive]}>
                  Notes ({materials.length})
                </Text>
              </TouchableOpacity>
            </View>

            {educationSubTab === 'courses' && (
              <View style={styles.filterPillsRow}>
                {[
                  { key: 'all', label: 'All Courses' },
                  { key: 'enrolled', label: 'Enrolled' },
                  { key: 'completed', label: 'Completed' },
                ].map((cf) => (
                  <TouchableOpacity
                    key={cf.key}
                    onPress={() => setCourseFilter(cf.key as any)}
                    style={[styles.chip, courseFilter === cf.key && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, courseFilter === cf.key && styles.chipTextActive]}>{cf.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {eduLoading ? (
              <ActivityIndicator size="large" color={THEME.primary} style={{ marginTop: 32 }} />
            ) : educationSubTab === 'courses' ? (
              courses
                .filter((c) => {
                  const isEnr = myEnrollments.some((e) => e.courseId === c._id);
                  if (courseFilter === 'enrolled') return isEnr;
                  if (courseFilter === 'completed') return false;
                  return true;
                })
                .map((c) => {
                  const isEnrolled = myEnrollments.some((e) => e.courseId === c._id);
                  return (
                    <TouchableOpacity key={c._id} style={styles.eduVisualCard} activeOpacity={0.85} onPress={() => setSelectedCourse(c)}>
                      <View style={styles.eduDarkThumb}>
                        <Text style={styles.eduThumbCode}>{'</>'}</Text>
                        <View style={styles.freeTagOverlay}>
                          <Text style={styles.freeTagText}>100% Free</Text>
                        </View>
                      </View>
                      <View style={styles.eduVisualBody}>
                        <Text style={styles.eduTitle}>{c.title}</Text>
                        <Text style={styles.eduSub}>
                          {c.category} • {c.chapters?.length || 1} modules
                        </Text>
                        <View style={styles.eduFooterRow}>
                          <Text style={styles.ratingAmberText}>★ {c.rating || '4.8'}</Text>
                          <TouchableOpacity
                            onPress={() => handleEnrollCourse(c._id)}
                            style={[styles.enrollVioletBtn, isEnrolled && styles.enrolledGreenBtn]}
                          >
                            <Text style={styles.enrollVioletText}>
                              {isEnrolled ? '✓ Enrolled' : 'Enroll'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })
            ) : educationSubTab === 'live' ? (
              liveClasses.map((l) => (
                <View key={l._id} style={styles.whiteCard}>
                  <View style={styles.liveBannerBox}>
                    <View style={styles.liveRedPill}>
                      <Text style={styles.liveRedText}>● LIVE</Text>
                    </View>
                    <Text style={{ fontSize: 34 }}>🎥</Text>
                  </View>
                  <Text style={styles.eduTitle}>{l.title}</Text>
                  <Text style={styles.eduSub}>
                    {l.teacherName || 'Accredited Tutor'} • {l.startTime ? new Date(l.startTime).toLocaleString() : 'Today'}
                  </Text>
                  <TouchableOpacity
                    onPress={() => handleRegisterLiveClass(l._id)}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>Join Live</Text>
                  </TouchableOpacity>
                </View>
              ))
            ) : (
              materials.map((m) => (
                <View key={m._id} style={styles.activityCard}>
                  <View style={[styles.quickTileIcon, { backgroundColor: THEME.primarySoft }]}>
                    <Text style={{ fontSize: 20 }}>📄</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.eduTitle}>{m.title}</Text>
                    <Text style={styles.eduSub}>
                      {m.fileType?.toUpperCase() || 'PDF'} • {m.category}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => Alert.alert('Study Material', `Material URL: ${m.fileUrl || 'Included in module'}`)}
                    style={styles.applyPillBtn}
                  >
                    <Text style={styles.applyPillText}>Open</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
        )}

        {/* ================================================================ */}
        {/* TAB 5: PROFILE & ROLE SWITCHING                                  */}
        {/* ================================================================ */}
        {activeTab === 'profile' && (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <View style={styles.profileCard}>
              <View style={styles.profileAvatar}>
                <Text style={styles.profileAvatarText}>{currentUser.fullName?.charAt(0) || 'U'}</Text>
              </View>
              <Text style={styles.profileName}>{currentUser.fullName}</Text>
              <Text style={styles.profileEmail}>{currentUser.email}</Text>
              <Text style={styles.profileMobile}>{currentUser.mobile}</Text>

              <View style={styles.profileRolesRow}>
                {(currentUser.roles || []).map((r: string) => (
                  <View key={r} style={styles.profileRoleTag}>
                    <Text style={styles.profileRoleTagText}>{ROLE_DISPLAY_NAMES[r] || r}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Role-Specific Dashboard Features (matching user-website) */}
            <Text style={styles.sectionHeader}>Dashboard Features</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
              {(activeRole === 'teacher'
                ? [
                    { key: 'students', label: 'My Students', icon: '👥' },
                    { key: 'attendance', label: 'Attendance', icon: '✅' },
                    { key: 'payments', label: 'Teacher Payments', icon: '💰' },
                    { key: 'verification', label: 'Verification Docs', icon: '🛡️' },
                  ]
                : activeRole === 'business' || activeRole === 'businessman' || activeRole === 'entrepreneur'
                ? [
                    { key: 'connections', label: 'Connections', icon: '🤝' },
                    { key: 'verification', label: 'Verification Docs', icon: '🛡️' },
                  ]
                : [
                    { key: 'schedule', label: 'My Schedule', icon: '📅' },
                    { key: 'attendance', label: 'Attendance', icon: '✅' },
                    { key: 'progress', label: 'Progress', icon: '🏆' },
                    { key: 'saved', label: 'Saved Items', icon: '🔖' },
                  ]
              )
                .concat([
                  { key: 'notifications', label: 'Notifications', icon: '🔔' },
                  { key: 'subscription', label: 'Subscription', icon: '💳' },
                  { key: 'referrals', label: 'Referrals & Rewards', icon: '🎁' },
                ])
                .map((feat) => (
                  <TouchableOpacity
                    key={feat.key}
                    onPress={() => setActiveDashboardModule(feat.key as DashboardModuleKey)}
                    style={{
                      width: '48%',
                      backgroundColor: THEME.cardBg,
                      borderColor: THEME.cardBorder,
                      borderWidth: 1,
                      borderRadius: 12,
                      padding: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Text style={{ fontSize: 16 }}>{feat.icon}</Text>
                    <Text style={{ color: THEME.textDark, fontWeight: '600', fontSize: 13 }}>{feat.label}</Text>
                  </TouchableOpacity>
                ))}
            </View>

            <DashboardModuleModal
              visible={!!activeDashboardModule}
              moduleKey={activeDashboardModule}
              onClose={() => setActiveDashboardModule(null)}
              activeRole={activeRole}
              currentUser={currentUser}
            />

            <CourseDetailModal
              visible={!!selectedCourse}
              course={selectedCourse}
              onClose={() => setSelectedCourse(null)}
            />

            <ProfileEditModal
              visible={profileEditOpen}
              currentUser={currentUser}
              onClose={() => setProfileEditOpen(false)}
              onUpdated={(u) => setCurrentUser(u)}
            />

            <TuitionModal
              visible={tuitionModalOpen}
              onClose={() => setTuitionModalOpen(false)}
            />

            <TouchableOpacity onPress={() => setProfileEditOpen(true)} style={[styles.logoutButton, { backgroundColor: THEME.primary, marginBottom: 10 }]}>
              <Text style={styles.logoutButtonText}>Edit Profile & Password</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
              <Text style={styles.logoutButtonText}>Sign Out of Business Hub</Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </View>

      {/* 5-Tab Bottom Navigation Bar */}
      <View style={styles.bottomTabBar}>
        {[
          { key: 'home', label: 'Home', icon: '🏠' },
          { key: 'marketplace', label: 'Marketplace', icon: '🛍️' },
          { key: 'services', label: 'Services', icon: '📋' },
          { key: 'education', label: 'Education', icon: '🎓' },
          { key: 'profile', label: 'Profile', icon: '👤' },
        ].map((tab) => {
          const isAct = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key as MainTab)}
              style={styles.tabBarItem}
            >
              <View style={[styles.tabIconWrap, isAct && styles.tabIconWrapActive]}>
                <Text style={styles.tabBarIcon}>{tab.icon}</Text>
              </View>
              <Text style={[styles.tabBarLabel, isAct && styles.tabBarLabelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* --- MODALS --- */}

      {/* Product Details Modal matching Mockup Screen 5 */}
      {selectedProduct && (
        <Modal visible transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalBox}>
              <View style={styles.modalTopBar}>
                <TouchableOpacity onPress={() => setSelectedProduct(null)}>
                  <Text style={styles.modalBackText}>← Back</Text>
                </TouchableOpacity>
                <Text style={styles.modalTopHeart}>💜</Text>
              </View>

              <View style={styles.productDetailHero}>
                <Text style={{ fontSize: 54 }}>📦</Text>
              </View>

              <Text style={styles.modalHeading}>{selectedProduct.name}</Text>
              <Text style={styles.ratingAmberText}>
                ★ {selectedProduct.rating || '4.6'} <Text style={styles.roleRadioSub}>({selectedProduct.category})</Text>
              </Text>

              <View style={styles.priceBadgeRow}>
                <Text style={styles.detailPriceLarge}>
                  {selectedProduct.price ? `₹${Number(selectedProduct.price).toLocaleString()}` : 'RFQ Pricing'}
                </Text>
                <View style={styles.greenPill}>
                  <Text style={styles.greenPillText}>● In Stock</Text>
                </View>
              </View>

              <Text style={styles.catalogItemDesc}>{selectedProduct.description}</Text>

              {/* Quantity Stepper */}
              <View style={styles.qtyStepperRow}>
                <TouchableOpacity
                  onPress={() => setProductDetailQty((q) => Math.max(1, q - 1))}
                  style={styles.qtyStepBtn}
                >
                  <Text style={styles.qtyStepText}>−</Text>
                </TouchableOpacity>
                <Text style={styles.qtyValueText}>{productDetailQty}</Text>
                <TouchableOpacity
                  onPress={() => setProductDetailQty((q) => q + 1)}
                  style={styles.qtyStepBtn}
                >
                  <Text style={styles.qtyStepText}>+</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={() => handleAddToCart(selectedProduct, productDetailQty)}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Add to Cart</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  const prod = selectedProduct;
                  setSelectedProduct(null);
                  handleOpenRfqModal(prod, 'product');
                }}
                style={styles.outlinePrimaryButton}
              >
                <Text style={styles.outlinePrimaryButtonText}>Request Bulk Quotation</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Cart & Checkout Modal */}
      {cartModalOpen && (
        <Modal visible transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalBox, { maxHeight: '80%' }]}>
              <Text style={styles.modalHeading}>Your Shopping Cart</Text>
              <ScrollView style={{ marginVertical: 10 }}>
                {cartItems.length === 0 ? (
                  <Text style={styles.emptyText}>Your cart is empty. Browse Marketplace to add products.</Text>
                ) : (
                  cartItems.map((item, idx) => (
                    <View key={idx} style={styles.quotationItemCard}>
                      <Text style={styles.itemTitle}>{item.name || item.productId?.name || 'Product'}</Text>
                      <Text style={styles.appSub}>
                        Qty: {item.quantity || 1} × ₹{(item.price || item.productId?.price || 0).toLocaleString()}
                      </Text>
                    </View>
                  ))
                )}
              </ScrollView>
              <View style={styles.modalActions}>
                <TouchableOpacity onPress={() => setCartModalOpen(false)} style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Close</Text>
                </TouchableOpacity>
                {cartItems.length > 0 && (
                  <TouchableOpacity onPress={handleCheckoutCart} style={styles.primaryButton}>
                    <Text style={styles.primaryButtonText}>Place Order</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* My Orders Modal */}
      {ordersModalOpen && (
        <Modal visible transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalBox, { maxHeight: '80%' }]}>
              <Text style={styles.modalHeading}>My Orders</Text>
              <ScrollView style={{ marginVertical: 10 }}>
                {myOrders.length === 0 ? (
                  <Text style={styles.emptyText}>No orders placed yet.</Text>
                ) : (
                  myOrders.map((o, idx) => (
                    <View key={o._id || idx} style={styles.quotationItemCard}>
                      <Text style={styles.appIdText}>{o.orderNumber || o._id}</Text>
                      <Text style={styles.itemTitle}>₹{(o.totalAmount || 0).toLocaleString()}</Text>
                      <Text style={styles.appSub}>Status: {o.orderStatus || 'Confirmed'}</Text>
                    </View>
                  ))
                )}
              </ScrollView>
              <TouchableOpacity onPress={() => setOrdersModalOpen(false)} style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Request for Quotation (RFQ) Modal */}
      {rfqModalListing && (
        <Modal visible transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalBox}>
              <Text style={styles.modalHeading}>Request Quotation</Text>
              <Text style={styles.modalSub}>
                Item: {rfqModalListing.name} ({rfqModalListing.itemType?.toUpperCase()})
              </Text>

              <Text style={styles.inputLabel}>Required Quantity *</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={rfqQuantity}
                onChangeText={setRfqQuantity}
              />

              <Text style={styles.inputLabel}>Target Delivery Date</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                value={rfqDeliveryDate}
                onChangeText={setRfqDeliveryDate}
              />

              <Text style={styles.inputLabel}>Delivery Address</Text>
              <TextInput
                style={styles.input}
                placeholder="City, State, Pincode"
                value={rfqAddress}
                onChangeText={setRfqAddress}
              />

              <Text style={styles.inputLabel}>Custom Requirements / Specs</Text>
              <TextInput
                style={[styles.input, { height: 60 }]}
                placeholder="Add special requirements for vendors..."
                multiline
                value={rfqSpecs}
                onChangeText={setRfqSpecs}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity onPress={() => setRfqModalListing(null)} style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSubmitRfq} style={styles.primaryButton}>
                  <Text style={styles.primaryButtonText}>Submit Request</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* My Quotations Tracker Modal */}
      {myQuotationsModal && (
        <Modal visible transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalBox, { maxHeight: '80%' }]}>
              <Text style={styles.modalHeading}>My Quotation Requests</Text>
              <ScrollView style={{ marginVertical: 10 }}>
                {myQuotationRequests.length === 0 ? (
                  <Text style={styles.emptyText}>No requests submitted yet.</Text>
                ) : (
                  myQuotationRequests.map((q) => (
                    <View key={q._id} style={styles.quotationItemCard}>
                      <Text style={styles.appIdText}>{q.requestId || q._id}</Text>
                      <Text style={styles.itemTitle}>{q.listingSnapshot?.name || 'Inquiry'}</Text>
                      <Text style={styles.appSub}>Status: {q.status?.toUpperCase()}</Text>
                      <Text style={styles.appSub}>Quotes Received: {q.quotationsCount || 0}</Text>
                    </View>
                  ))
                )}
              </ScrollView>
              <TouchableOpacity onPress={() => setMyQuotationsModal(false)} style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Student Job Application Wizard Modal */}
      {applyModalJob && (
        <Modal visible transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <ScrollView contentContainerStyle={styles.modalBox}>
              <Text style={styles.modalHeading}>Job Application</Text>
              <Text style={styles.modalSub}>Position: {applyModalJob.title}</Text>
              <Text style={styles.stepBadge}>Step {applyStep} of 3</Text>

              {applyStep === 1 ? (
                <View style={styles.wizardSection}>
                  <Text style={styles.sectionMiniTitle}>Personal &amp; Contact Details</Text>
                  <Text style={styles.inputLabel}>Full Name *</Text>
                  <TextInput style={styles.input} value={appFullName} onChangeText={setAppFullName} />
                  <Text style={styles.inputLabel}>Email Address *</Text>
                  <TextInput style={styles.input} value={appEmail} onChangeText={setAppEmail} />
                  <Text style={styles.inputLabel}>Mobile *</Text>
                  <TextInput style={styles.input} value={appMobile} onChangeText={setAppMobile} />
                  <Text style={styles.inputLabel}>City &amp; State</Text>
                  <TextInput style={styles.input} placeholder="Mumbai, Maharashtra" value={appCity} onChangeText={setAppCity} />
                </View>
              ) : applyStep === 2 ? (
                <View style={styles.wizardSection}>
                  <Text style={styles.sectionMiniTitle}>Education &amp; Skills</Text>
                  <Text style={styles.inputLabel}>Highest Qualification</Text>
                  <TextInput style={styles.input} value={appQualification} onChangeText={setAppQualification} />
                  <Text style={styles.inputLabel}>Course / Degree</Text>
                  <TextInput style={styles.input} value={appDegree} onChangeText={setAppDegree} />
                  <Text style={styles.inputLabel}>College / University</Text>
                  <TextInput style={styles.input} value={appCollege} onChangeText={setAppCollege} />
                  <Text style={styles.inputLabel}>Technical Skills *</Text>
                  <TextInput style={styles.input} value={appTechSkills} onChangeText={setAppTechSkills} />
                </View>
              ) : (
                <View style={styles.wizardSection}>
                  <Text style={styles.sectionMiniTitle}>Resume &amp; Profiles</Text>
                  <Text style={styles.inputLabel}>Resume / CV Link *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="https://drive.google.com/your-resume.pdf"
                    value={appResumeUrl}
                    onChangeText={setAppResumeUrl}
                  />
                  <Text style={styles.inputLabel}>LinkedIn Profile</Text>
                  <TextInput style={styles.input} placeholder="https://linkedin.com/in/..." value={appLinkedin} onChangeText={setAppLinkedin} />
                  <Text style={styles.inputLabel}>Cover Letter</Text>
                  <TextInput
                    style={[styles.input, { height: 70 }]}
                    placeholder="Briefly state your motivation..."
                    multiline
                    value={appCoverLetter}
                    onChangeText={setAppCoverLetter}
                  />
                </View>
              )}

              <View style={styles.modalActions}>
                {applyStep > 1 ? (
                  <TouchableOpacity onPress={() => setApplyStep(applyStep - 1)} style={styles.secondaryButton}>
                    <Text style={styles.secondaryButtonText}>Back</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity onPress={() => setApplyModalJob(null)} style={styles.secondaryButton}>
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                  </TouchableOpacity>
                )}

                {applyStep < 3 ? (
                  <TouchableOpacity onPress={() => setApplyStep(applyStep + 1)} style={styles.primaryButton}>
                    <Text style={styles.primaryButtonText}>Next →</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity onPress={handleSubmitJobApplication} style={styles.primaryButton}>
                    <Text style={styles.primaryButtonText}>Submit Application</Text>
                  </TouchableOpacity>
                )}
              </View>
            </ScrollView>
          </View>
        </Modal>
      )}

      {/* Application Dossier Inspection Modal */}
      {selectedAppDossier && (
        <Modal visible transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <ScrollView contentContainerStyle={styles.modalBox}>
              <Text style={styles.modalHeading}>Application Record</Text>
              <Text style={styles.appIdText}>{selectedAppDossier.applicationId || selectedAppDossier._id}</Text>
              <Text style={styles.modalSub}>Position: {selectedAppDossier.jobTitle}</Text>

              <View style={styles.dossierRow}>
                <Text style={styles.dossierLabel}>Record Status:</Text>
                <Text style={styles.dossierValue}>{selectedAppDossier.status}</Text>
              </View>
              <View style={styles.dossierRow}>
                <Text style={styles.dossierLabel}>Applicant:</Text>
                <Text style={styles.dossierValue}>
                  {selectedAppDossier.personalInfo?.fullName || selectedAppDossier.studentName}
                </Text>
              </View>
              <View style={styles.dossierRow}>
                <Text style={styles.dossierLabel}>Email:</Text>
                <Text style={styles.dossierValue}>
                  {selectedAppDossier.personalInfo?.email || selectedAppDossier.studentEmail}
                </Text>
              </View>
              <View style={styles.dossierRow}>
                <Text style={styles.dossierLabel}>Degree:</Text>
                <Text style={styles.dossierValue}>
                  {selectedAppDossier.educationalDetails?.courseDegree || 'N/A'}
                </Text>
              </View>
              <View style={styles.dossierRow}>
                <Text style={styles.dossierLabel}>Resume:</Text>
                <Text style={[styles.dossierValue, { color: THEME.primary }]}>
                  {selectedAppDossier.documents?.resumeUrl || 'Uploaded'}
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setSelectedAppDossier(null)}
                style={[styles.primaryButton, { marginTop: 16 }]}
              >
                <Text style={styles.primaryButtonText}>Close Dossier</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </Modal>
      )}

      {/* Business Add Product Modal */}
      {addProductModal && (
        <Modal visible transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalBox}>
              <Text style={styles.modalHeading}>Publish Enterprise Product</Text>
              <Text style={styles.inputLabel}>Product Name *</Text>
              <TextInput style={styles.input} value={newProdName} onChangeText={setNewProdName} />
              <Text style={styles.inputLabel}>Price (₹) *</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={newProdPrice} onChangeText={setNewProdPrice} />
              <Text style={styles.inputLabel}>Minimum Order Quantity</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={newProdMoq} onChangeText={setNewProdMoq} />
              <Text style={styles.inputLabel}>Description</Text>
              <TextInput style={[styles.input, { height: 60 }]} multiline value={newProdDescription} onChangeText={setNewProdDescription} />

              <View style={styles.modalActions}>
                <TouchableOpacity onPress={() => setAddProductModal(false)} style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleCreateBusinessProduct} style={styles.primaryButton}>
                  <Text style={styles.primaryButtonText}>Publish</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* Teacher Add Course Modal */}
      {addCourseModal && (
        <Modal visible transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalBox}>
              <Text style={styles.modalHeading}>Create 100% Free Course</Text>
              <Text style={styles.inputLabel}>Course Title *</Text>
              <TextInput style={styles.input} value={newCourseTitle} onChangeText={setNewCourseTitle} />
              <Text style={styles.inputLabel}>Category</Text>
              <TextInput style={styles.input} value={newCourseCat} onChangeText={setNewCourseCat} />
              <Text style={styles.inputLabel}>Description</Text>
              <TextInput style={[styles.input, { height: 60 }]} multiline value={newCourseDesc} onChangeText={setNewCourseDesc} />

              <View style={styles.modalActions}>
                <TouchableOpacity onPress={() => setAddCourseModal(false)} style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleCreateTeacherCourse} style={styles.primaryButton}>
                  <Text style={styles.primaryButtonText}>Submit Course</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}

// -----------------------------------------------------------------------------
// STYLES (Royal Violet & Soft Lavender Design System)
// -----------------------------------------------------------------------------
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.screenBg,
  },
  authContainer: {
    padding: 20,
    paddingBottom: 40,
    backgroundColor: THEME.screenBg,
  },
  authTopAccent: {
    alignItems: 'center',
    backgroundColor: THEME.primarySoft,
    borderRadius: 28,
    paddingVertical: 24,
    paddingHorizontal: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: THEME.primaryBorder,
  },
  brandIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    elevation: 4,
    shadowColor: THEME.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  brandIconText: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: THEME.textDark,
  },
  brandTagline: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.primary,
    marginTop: 4,
  },
  authTabRow: {
    flexDirection: 'row',
    backgroundColor: THEME.primaryMid,
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  authTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 11,
  },
  authTabActive: {
    backgroundColor: THEME.cardBg,
    elevation: 2,
    shadowColor: THEME.primary,
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  authTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.textMuted,
  },
  authTabTextActive: {
    color: THEME.primary,
  },
  authCard: {
    backgroundColor: THEME.cardBg,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    elevation: 2,
    shadowColor: THEME.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    gap: 10,
  },
  authHeading: {
    fontSize: 20,
    fontWeight: '900',
    color: THEME.textDark,
  },
  authSubHeading: {
    fontSize: 12,
    color: THEME.textMuted,
    marginBottom: 4,
  },
  roleRadioList: {
    gap: 10,
    marginVertical: 4,
  },
  roleRadioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    padding: 12,
  },
  roleRadioCardActive: {
    borderColor: THEME.primary,
    backgroundColor: THEME.primarySoft,
  },
  roleIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: THEME.primaryMid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleCircleEmoji: {
    fontSize: 20,
  },
  roleRadioTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: THEME.textDark,
  },
  roleRadioTitleActive: {
    color: THEME.primary,
  },
  roleRadioSub: {
    fontSize: 11,
    color: THEME.textMuted,
    marginTop: 1,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: THEME.primary,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: THEME.primary,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.textBody,
    marginTop: 4,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: THEME.textDark,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  eyeButton: {
    padding: 11,
    backgroundColor: THEME.primarySoft,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.primaryBorder,
  },
  eyeIcon: {
    fontSize: 16,
  },
  primaryButton: {
    backgroundColor: THEME.primary,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    elevation: 2,
    shadowColor: THEME.primary,
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  outlinePrimaryButton: {
    borderWidth: 1.5,
    borderColor: THEME.primary,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
  },
  outlinePrimaryButtonText: {
    color: THEME.primary,
    fontWeight: '800',
    fontSize: 14,
  },
  secondaryButton: {
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: THEME.primaryBorder,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: THEME.primary,
    fontWeight: '700',
    fontSize: 13,
  },
  switchAuthPrompt: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 8,
  },
  promptText: {
    fontSize: 12,
    color: THEME.textMuted,
  },
  promptLink: {
    fontSize: 12,
    fontWeight: '800',
    color: THEME.primary,
  },
  roleSpecificBox: {
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: THEME.primaryBorder,
    borderRadius: 18,
    padding: 14,
    marginTop: 6,
    gap: 8,
  },
  roleBoxHeading: {
    fontSize: 15,
    fontWeight: '900',
    color: THEME.textDark,
  },
  roleBoxSub: {
    fontSize: 11,
    color: THEME.textMuted,
    marginBottom: 4,
  },
  verifiedSoftBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: THEME.primaryBorder,
    marginTop: 4,
  },
  verifiedSoftIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: THEME.primary,
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 24,
    fontWeight: '900',
    fontSize: 13,
  },
  verifiedSoftTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: THEME.textDark,
  },
  verifiedSoftSub: {
    fontSize: 11,
    color: THEME.textMuted,
  },
  chipRow: {
    marginVertical: 4,
  },
  chip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textBody,
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: THEME.primary,
  },
  checkboxMark: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  checkboxLabel: {
    fontSize: 11,
    color: THEME.textBody,
    flex: 1,
    lineHeight: 16,
  },

  // Welcome Persistence Screen
  welcomeGateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 12,
  },
  welcomeCheckOuter: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: THEME.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  welcomeCheckInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: THEME.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeCheckMark: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '900',
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: THEME.textDark,
  },
  welcomeSub: {
    fontSize: 13,
    color: THEME.textMuted,
    textAlign: 'center',
    marginBottom: 10,
  },
  welcomeRolePillCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: THEME.primaryBorder,
    borderRadius: 18,
    padding: 14,
  },
  welcomeRoleTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: THEME.textDark,
  },
  welcomeRoleSub: {
    fontSize: 12,
    color: THEME.textMuted,
  },

  // App Header & Layout
  appHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: THEME.cardBorder,
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerLogoBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLogoText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 16,
  },
  appTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: THEME.textDark,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  roleBadge: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.primaryBorder,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: THEME.primary,
  },
  cartHeaderBtn: {
    position: 'relative',
    padding: 4,
  },
  cartCountDot: {
    position: 'absolute',
    top: -2,
    right: -4,
    backgroundColor: THEME.danger,
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartCountText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  tabContentArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  pageTitleCenter: {
    fontSize: 18,
    fontWeight: '900',
    color: THEME.textDark,
    textAlign: 'center',
  },

  // Home Dashboard
  helloCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: THEME.primarySoft,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.primaryBorder,
  },
  helloIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helloTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: THEME.textDark,
  },
  helloSub: {
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 2,
  },
  switchMiniPill: {
    backgroundColor: THEME.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  switchMiniPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  sectionHeader: {
    fontSize: 15,
    fontWeight: '900',
    color: THEME.textDark,
  },
  sectionRowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seeAllLink: {
    fontSize: 12,
    fontWeight: '800',
    color: THEME.primary,
  },
  quickAccessRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    elevation: 1,
  },
  quickTileIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTileLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: THEME.textDark,
    textAlign: 'center',
  },
  activityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
  },
  activityTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: THEME.textDark,
  },
  activitySub: {
    fontSize: 11,
    color: THEME.textMuted,
    marginTop: 2,
  },
  chevronText: {
    fontSize: 22,
    color: THEME.primary,
    fontWeight: '700',
  },

  // Marketplace
  searchBarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    gap: 8,
  },
  searchIcon: {
    fontSize: 15,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: THEME.textDark,
    paddingVertical: 8,
  },
  promoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4338CA',
    borderRadius: 20,
    padding: 18,
    gap: 12,
  },
  promoTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
    lineHeight: 23,
  },
  promoChip: {
    alignSelf: 'flex-start',
    backgroundColor: '#0EA5E9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginTop: 4,
  },
  promoChipText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  promoArtBadge: {
    width: 66,
    height: 66,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoriesCircleRow: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 4,
  },
  categoryCircleWrap: {
    alignItems: 'center',
    gap: 6,
    width: 68,
  },
  categoryCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  categoryCircleActive: {
    borderColor: THEME.primary,
  },
  categoryCircleLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.textBody,
    textAlign: 'center',
  },
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  productGridCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    gap: 6,
  },
  productImagePlaceholder: {
    height: 104,
    backgroundColor: THEME.primarySoft,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  productRatingTag: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  productRatingText: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.amber,
  },
  productGridTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: THEME.textDark,
  },
  productGridCat: {
    fontSize: 11,
    color: THEME.textMuted,
  },
  productGridFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  productGridPrice: {
    fontSize: 14,
    fontWeight: '900',
    color: THEME.primary,
  },
  viewMiniText: {
    fontSize: 11,
    fontWeight: '800',
    color: THEME.primary,
  },

  // Segmented Control
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: THEME.primaryMid,
    borderRadius: 14,
    padding: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 10,
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    elevation: 1,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.textMuted,
  },
  segmentTextActive: {
    color: THEME.primary,
    fontWeight: '800',
  },
  catalogCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    gap: 6,
  },
  catalogCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catalogItemTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: THEME.textDark,
    flex: 1,
  },
  catalogItemPrice: {
    fontSize: 14,
    fontWeight: '900',
    color: THEME.primary,
  },
  catalogItemCategory: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.primary,
  },
  catalogItemDesc: {
    fontSize: 12,
    color: THEME.textMuted,
    lineHeight: 18,
  },

  // Services / Quotations Stepper
  whiteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    gap: 10,
  },
  cardSectionTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: THEME.textDark,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 6,
  },
  stepItem: {
    alignItems: 'center',
    gap: 4,
  },
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: THEME.primary,
  },
  stepCircleText: {
    fontSize: 12,
    fontWeight: '800',
    color: THEME.textMuted,
  },
  stepCircleTextActive: {
    color: '#FFFFFF',
  },
  stepLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  stepLabelActive: {
    color: THEME.primary,
    fontWeight: '800',
  },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#E5E7EB',
    marginBottom: 14,
    marginHorizontal: 4,
  },
  stepLineActive: {
    backgroundColor: THEME.primary,
  },
  serviceCatGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  serviceCatTile: {
    width: '31%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 6,
    position: 'relative',
  },
  serviceCatTileActive: {
    borderColor: THEME.primary,
    backgroundColor: THEME.primarySoft,
  },
  tileCheckBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileCheckText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  serviceCatLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.textDark,
    textAlign: 'center',
  },
  reviewBox: {
    backgroundColor: THEME.primarySoft,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  reviewRowLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.textMuted,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  reviewRowValue: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.textDark,
  },
  biddingCountText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.primary,
  },

  // Jobs & Timeline
  jobFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  jobSalaryViolet: {
    fontSize: 14,
    fontWeight: '900',
    color: THEME.textDark,
  },
  applyPillBtn: {
    backgroundColor: THEME.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  applyPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  appCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  appIdText: {
    fontSize: 11,
    fontWeight: '800',
    color: THEME.primary,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  greenPill: {
    backgroundColor: THEME.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  greenPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.successText,
  },
  appSub: {
    fontSize: 11,
    color: THEME.textMuted,
  },
  timelineList: {
    gap: 8,
    marginTop: 6,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timelineDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineDotText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  timelineText: {
    fontSize: 12,
    color: THEME.textMuted,
    flex: 1,
  },
  timelineDate: {
    fontSize: 10,
    color: THEME.textMuted,
  },
  inspectHint: {
    fontSize: 11,
    fontWeight: '800',
    color: THEME.primary,
    marginTop: 4,
  },

  // Education Visual Cards
  filterPillsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  eduVisualCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: THEME.cardBorder,
  },
  eduDarkThumb: {
    height: 92,
    backgroundColor: '#1E1B4B',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  eduThumbCode: {
    color: '#A78BFA',
    fontSize: 28,
    fontWeight: '900',
  },
  freeTagOverlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: THEME.success,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  freeTagText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  eduVisualBody: {
    padding: 14,
    gap: 4,
  },
  eduTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: THEME.textDark,
  },
  eduSub: {
    fontSize: 12,
    color: THEME.textMuted,
  },
  eduFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  ratingAmberText: {
    fontSize: 13,
    fontWeight: '800',
    color: THEME.amber,
  },
  enrollVioletBtn: {
    backgroundColor: THEME.primary,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 12,
  },
  enrolledGreenBtn: {
    backgroundColor: THEME.success,
  },
  enrollVioletText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  liveBannerBox: {
    height: 110,
    backgroundColor: '#312E81',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  liveRedPill: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: THEME.danger,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  liveRedText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },

  // Role Dashboards & Profile
  dashSection: {
    gap: 10,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 16,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
  },
  actionTileIcon: {
    fontSize: 22,
  },
  actionTileLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: THEME.textDark,
  },
  studentInfoCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME.primaryBorder,
    gap: 4,
  },
  studentCardBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  studentCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: THEME.textDark,
  },
  studentCardDetail: {
    fontSize: 12,
    color: THEME.textBody,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
  },
  profileAvatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  profileAvatarText: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '900',
  },
  profileName: {
    fontSize: 19,
    fontWeight: '900',
    color: THEME.textDark,
  },
  profileEmail: {
    fontSize: 13,
    color: THEME.textMuted,
  },
  profileMobile: {
    fontSize: 12,
    color: THEME.textMuted,
  },
  profileRolesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  profileRoleTag: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: THEME.primaryBorder,
  },
  profileRoleTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.primary,
  },
  logoutButton: {
    backgroundColor: THEME.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  logoutButtonText: {
    color: '#DC2626',
    fontWeight: '800',
    fontSize: 13,
  },

  // Bottom Tab Bar
  bottomTabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: THEME.cardBorder,
    paddingVertical: 6,
  },
  tabBarItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  tabIconWrap: {
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 12,
  },
  tabIconWrapActive: {
    backgroundColor: THEME.primarySoft,
  },
  tabBarIcon: {
    fontSize: 17,
  },
  tabBarLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  tabBarLabelActive: {
    color: THEME.primary,
    fontWeight: '800',
  },

  // Modals & Product Detail
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(30, 27, 75, 0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  modalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    gap: 10,
    maxHeight: '92%',
  },
  modalTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalBackText: {
    fontSize: 14,
    fontWeight: '800',
    color: THEME.textDark,
  },
  modalTopHeart: {
    fontSize: 18,
  },
  productDetailHero: {
    height: 150,
    backgroundColor: THEME.primarySoft,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priceBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailPriceLarge: {
    fontSize: 22,
    fontWeight: '900',
    color: THEME.textDark,
  },
  qtyStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 20,
    marginVertical: 4,
  },
  qtyStepBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: THEME.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyStepText: {
    fontSize: 18,
    fontWeight: '900',
    color: THEME.primary,
  },
  qtyValueText: {
    fontSize: 16,
    fontWeight: '900',
    color: THEME.textDark,
  },
  modalHeading: {
    fontSize: 18,
    fontWeight: '900',
    color: THEME.textDark,
  },
  modalSub: {
    fontSize: 12,
    color: THEME.textMuted,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 8,
  },
  quotationItemCard: {
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    gap: 3,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: THEME.textDark,
  },
  wizardSection: {
    gap: 8,
  },
  sectionMiniTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: THEME.primary,
    textTransform: 'uppercase',
  },
  stepBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: THEME.textMuted,
  },
  dossierRow: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 2,
  },
  dossierLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.textMuted,
    width: 100,
  },
  dossierValue: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textDark,
    flex: 1,
  },
  emptyText: {
    fontSize: 13,
    color: THEME.textMuted,
    textAlign: 'center',
    marginVertical: 20,
  },
});
