import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Switch,
  TextInput,
} from 'react-native';
import { ADMIN_THEME } from '../theme';
import { adminApi } from '../services/api';

export type AdminDetailScreen =
  | 'connections'
  | 'delivery'
  | 'order-tracking'
  | 'courses'
  | 'approvals'
  | 'subscriptions'
  | 'reports'
  | 'teachers-payments'
  | 'jobs'
  | 'referrals'
  | 'security-audit'
  | 'settings'
  | 'support'
  | 'categories'
  | 'marketplace';

interface Props {
  visible: boolean;
  screen: AdminDetailScreen | null;
  onClose: () => void;
  courses?: any[];
  users?: any[];
  metrics?: any;
  quotationRequests?: any[];
}

export const AdminDetailModal: React.FC<Props> = ({
  visible,
  screen,
  onClose,
  courses = [],
  users = [],
  metrics = null,
  quotationRequests = [],
}) => {
  const [connFilter, setConnFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [delFilter, setDelFilter] = useState<'all' | 'transit' | 'delivered'>('all');
  const [courseFilter, setCourseFilter] = useState<'all' | 'published' | 'draft'>('all');

  const [loading, setLoading] = useState(false);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [catTab, setCatTab] = useState<'service' | 'material'>('service');
  const [catSearch, setCatSearch] = useState('');
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatSub, setNewCatSub] = useState('');
  const [products, setProducts] = useState<any[]>([]);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [autoApproveCourses, setAutoApproveCourses] = useState(false);
  const [emailAlerts, setEmailAlerts] = useState(true);

  useEffect(() => {
    if (!visible || !screen) return;
    const loadData = async () => {
      setLoading(true);
      try {
        if (screen === 'approvals') {
          const res = await adminApi.getBusinesses();
          if (res.success && res.data) {
            setBusinesses(res.data.businesses || (Array.isArray(res.data) ? res.data : []));
          }
        } else if (screen === 'connections') {
          const res = await adminApi.getBusinessConnections();
          if (res.success && res.data) {
            setConnections(res.data.connections || (Array.isArray(res.data) ? res.data : []));
          }
        } else if (screen === 'delivery' || screen === 'order-tracking') {
          const res = await adminApi.getDeliveriesOverview();
          if (res.success && res.data) {
            setDeliveries(res.data.orders || res.data.deliveries || (Array.isArray(res.data) ? res.data : []));
          }
        } else if (screen === 'subscriptions') {
          const res = await adminApi.getAllPayments();
          if (res.success && res.data) {
            setPayments(res.data.payments || (Array.isArray(res.data) ? res.data : []));
          }
        } else if (screen === 'categories') {
          const res = await adminApi.getCategories();
          if (res.success && res.data) {
            setCategories(res.data.categories || (Array.isArray(res.data) ? res.data : []));
          }
        } else if (screen === 'marketplace') {
          const res = await adminApi.getProducts();
          if (res.success && res.data) {
            setProducts(res.data.products || (Array.isArray(res.data) ? res.data : []));
          }
        }
      } catch {
        // ignore network errors and keep fallback UI
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [visible, screen]);

  const handleReviewBusiness = async (id: string, status: 'approved' | 'rejected') => {
    try {
      const res = await adminApi.reviewBusiness(id, status);
      if (res.success) {
        setBusinesses((prev) => prev.map((b) => (b._id === id ? { ...b, status } : b)));
        Alert.alert('Success', `Business ${status}`);
      } else {
        Alert.alert('Error', res.message || 'Failed to update business');
      }
    } catch {
      Alert.alert('Error', 'Network error updating business');
    }
  };

  const handleUpdateDelivery = async (orderId: string, deliveryStatus: string) => {
    try {
      const res = await adminApi.updateAdminDeliveryStatus(orderId, { deliveryStatus });
      if (res.success) {
        setDeliveries((prev) => prev.map((d) => (d._id === orderId ? { ...d, deliveryStatus } : d)));
        Alert.alert('Updated', `Delivery marked as ${deliveryStatus}`);
      } else {
        Alert.alert('Error', res.message || 'Failed to update delivery');
      }
    } catch {
      Alert.alert('Error', 'Network error updating delivery');
    }
  };

  if (!screen) return null;

  const titles: Record<AdminDetailScreen, string> = {
    connections: 'Business Connections',
    delivery: 'Delivery Management',
    'order-tracking': 'Order Tracking',
    courses: 'Course Management',
    approvals: 'Business Approvals',
    subscriptions: 'Subscription & Pricing',
    reports: 'Reports & Analytics',
    'teachers-payments': 'Teachers & Payments',
    jobs: 'Jobs Management',
    referrals: 'Referrals',
    'security-audit': 'Security & Audit',
    settings: 'Settings',
    support: 'Need Help? Contact Support',
    categories: 'Categories & Subcategories',
    marketplace: 'Marketplace Products',
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.navyHeader}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn}>
            <Text style={styles.backText}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{titles[screen]}</Text>
          <View style={{ width: 32 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {screen === 'connections' && (
            <>
              <View style={styles.pillRow}>
                {[
                  { key: 'all', label: 'All (24)' },
                  { key: 'active', label: 'Active (12)' },
                  { key: 'completed', label: 'Completed (8)' },
                ].map((p) => (
                  <TouchableOpacity
                    key={p.key}
                    onPress={() => setConnFilter(p.key as any)}
                    style={[styles.pill, connFilter === p.key && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, connFilter === p.key && styles.pillTextActive]}>{p.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {[
                { id: 'CONN-536625', service: 'Home Construction', desc: 'Looking for civil engineer for home construction project.', status: 'Active', date: '2 Dec 2026 • 10:30 AM', tint: ADMIN_THEME.accentSoft, badgeBg: ADMIN_THEME.successSoft, badgeText: ADMIN_THEME.successText },
                { id: 'CONN-536624', service: 'Electrical Work', desc: 'Need electrical installation for office space.', status: 'Pending', date: '1 Dec 2026 • 4:20 PM', tint: ADMIN_THEME.purpleSoft, badgeBg: ADMIN_THEME.warningSoft, badgeText: ADMIN_THEME.warningText },
                { id: 'CONN-536623', service: 'Plumbing', desc: 'Fix water leakage in bathroom.', status: 'Resolved', date: '30 Nov 2026 • 1:15 PM', tint: ADMIN_THEME.successSoft, badgeBg: ADMIN_THEME.successSoft, badgeText: ADMIN_THEME.successText },
              ].map((c) => (
                <View key={c.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{c.id}</Text>
                    <View style={[styles.badge, { backgroundColor: c.badgeBg }]}>
                      <Text style={[styles.badgeText, { color: c.badgeText }]}>{c.status}</Text>
                    </View>
                  </View>
                  <Text style={styles.subLabel}>Service: {c.service}</Text>
                  <Text style={styles.bodyText}>{c.desc}</Text>
                  <View style={[styles.rowBetween, { marginTop: 10 }]}>
                    <Text style={styles.metaText}>{c.date}</Text>
                    <TouchableOpacity onPress={() => Alert.alert(c.id, c.desc)}>
                      <Text style={styles.linkText}>View Details →</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </>
          )}

          {screen === 'delivery' && (
            <>
              <View style={styles.pillRow}>
                {[
                  { key: 'all', label: 'All' },
                  { key: 'transit', label: 'In Transit' },
                  { key: 'delivered', label: 'Delivered (8)' },
                ].map((p) => (
                  <TouchableOpacity
                    key={p.key}
                    onPress={() => setDelFilter(p.key as any)}
                    style={[styles.pill, delFilter === p.key && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, delFilter === p.key && styles.pillTextActive]}>{p.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.statRow}>
                <View style={[styles.statBox, { backgroundColor: ADMIN_THEME.accentSoft }]}>
                  <Text style={styles.statNum}>18</Text>
                  <Text style={styles.statLbl}>Total</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: ADMIN_THEME.successSoft }]}>
                  <Text style={styles.statNum}>12</Text>
                  <Text style={styles.statLbl}>Delivered</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: ADMIN_THEME.warningSoft }]}>
                  <Text style={styles.statNum}>4</Text>
                  <Text style={styles.statLbl}>In Transit</Text>
                </View>
              </View>
              <View style={styles.card}>
                {[
                  { title: 'Order Dispatched', time: '2 Dec 2026 • 12:30 PM', done: true },
                  { title: 'In Transit', time: '2 Dec 2026 • 10:15 AM', done: true },
                  { title: 'Out for Delivery', time: '2 Dec 2026 • 09:00 AM', done: true },
                  { title: 'Delivered', time: 'Pending', done: false },
                ].map((step, i) => (
                  <View key={i} style={styles.timelineRow}>
                    <View style={[styles.dot, { backgroundColor: step.done ? ADMIN_THEME.success : '#CBD5E1' }]} />
                    <View>
                      <Text style={styles.cardTitle}>{step.title}</Text>
                      <Text style={styles.metaText}>{step.time}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </>
          )}

          {screen === 'order-tracking' && (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Order #ORD-1025</Text>
                <View style={[styles.badge, { backgroundColor: ADMIN_THEME.successSoft }]}>
                  <Text style={[styles.badgeText, { color: ADMIN_THEME.successText }]}>In Transit</Text>
                </View>
              </View>
              <Text style={styles.metaText}>Placed on 2 Dec 2026 • 11:20 AM</Text>
              <View style={styles.stepRow}>
                {['Ordered', 'Processed', 'Dispatched', 'In Transit'].map((s, idx) => (
                  <View key={s} style={{ alignItems: 'center', flex: 1 }}>
                    <View style={[styles.stepCircle, { backgroundColor: idx < 3 ? ADMIN_THEME.success : ADMIN_THEME.accent }]}>
                      <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '700' }}>{idx < 3 ? '✓' : '🚚'}</Text>
                    </View>
                    <Text style={styles.stepLabel}>{s}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.infoBox}>
                <Text style={styles.subLabel}>Delivery Details</Text>
                <Text style={styles.bodyText}>Delivery Type: Businessman Delivery</Text>
                <Text style={styles.bodyText}>Delivery Reference: DEL-784521</Text>
                <Text style={styles.bodyText}>Estimated Delivery: 3 Dec 2026</Text>
              </View>
            </View>
          )}

          {screen === 'courses' && (
            <>
              <View style={styles.pillRow}>
                {[
                  { key: 'all', label: `All (${courses.length || 12})` },
                  { key: 'published', label: 'Published' },
                  { key: 'draft', label: 'Draft' },
                ].map((p) => (
                  <TouchableOpacity
                    key={p.key}
                    onPress={() => setCourseFilter(p.key as any)}
                    style={[styles.pill, courseFilter === p.key && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, courseFilter === p.key && styles.pillTextActive]}>{p.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {(courses.length > 0
                ? courses
                : [
                    { title: 'React for Beginners', instructorName: 'Priya Patel', videos: 120, resources: 24, students: '5.2k' },
                    { title: 'Python Basics', instructorName: 'Amit Kumar', videos: 95, resources: 18, students: '3.8k' },
                  ]
              ).map((c: any, idx: number) => (
                <View key={c.id || idx} style={styles.card}>
                  <Text style={styles.cardTitle}>{c.title}</Text>
                  <Text style={styles.metaText}>By {c.instructorName || c.teacherName || 'Instructor'}</Text>
                  <View style={[styles.badge, { backgroundColor: ADMIN_THEME.successSoft, alignSelf: 'flex-start', marginVertical: 8 }]}>
                    <Text style={[styles.badgeText, { color: ADMIN_THEME.successText }]}>Published</Text>
                  </View>
                  <View style={styles.statRow}>
                    <View style={styles.miniStat}><Text style={styles.miniNum}>{c.videos || 48}</Text><Text style={styles.metaText}>Videos</Text></View>
                    <View style={styles.miniStat}><Text style={styles.miniNum}>{c.resources || 12}</Text><Text style={styles.metaText}>Resources</Text></View>
                    <View style={styles.miniStat}><Text style={styles.miniNum}>{c.students || '1.2k'}</Text><Text style={styles.metaText}>Students</Text></View>
                  </View>
                </View>
              ))}
            </>
          )}

          {screen === 'approvals' && (
            <>
              {loading ? (
                <ActivityIndicator size="large" color={ADMIN_THEME.accent} style={{ marginTop: 32 }} />
              ) : (() => {
                const list = businesses.length > 0
                  ? businesses
                  : users.filter((u: any) => (u.roles || [u.role]).some((r: string) => ['business', 'businessman', 'entrepreneur'].includes((r || '').toLowerCase())));
                if (list.length === 0) {
                  return (
                    <View style={styles.card}>
                      <Text style={styles.cardTitle}>No Business Accounts Found</Text>
                      <Text style={styles.bodyText}>Registered business accounts will appear here for approval.</Text>
                    </View>
                  );
                }
                return list.map((b: any, idx: number) => (
                  <View key={b.id || b._id || idx} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{b.businessName || b.fullName || b.email}</Text>
                      <View style={[styles.badge, { backgroundColor: b.status === 'approved' || b.status === 'active' ? ADMIN_THEME.successSoft : ADMIN_THEME.warningSoft }]}>
                        <Text style={[styles.badgeText, { color: b.status === 'approved' || b.status === 'active' ? ADMIN_THEME.successText : ADMIN_THEME.warningText }]}>
                          {(b.status || 'pending').toUpperCase()}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.metaText}>{b.email || b.ownerEmail || 'No email'} • {b.mobile || b.phone || 'No phone'}</Text>
                    {b._id && (
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                        {b.status !== 'approved' && b.status !== 'active' && (
                          <TouchableOpacity
                            onPress={() => handleReviewBusiness(b._id, 'approved')}
                            style={{ flex: 1, backgroundColor: ADMIN_THEME.successSoft, paddingVertical: 8, borderRadius: 8, alignItems: 'center' }}
                          >
                            <Text style={{ color: ADMIN_THEME.successText, fontWeight: '700', fontSize: 12 }}>Approve</Text>
                          </TouchableOpacity>
                        )}
                        {b.status !== 'rejected' && (
                          <TouchableOpacity
                            onPress={() => handleReviewBusiness(b._id, 'rejected')}
                            style={{ flex: 1, backgroundColor: '#FEE2E2', paddingVertical: 8, borderRadius: 8, alignItems: 'center' }}
                          >
                            <Text style={{ color: '#B91C1C', fontWeight: '700', fontSize: 12 }}>
                              {b.status === 'approved' || b.status === 'active' ? 'Suspend / Reject' : 'Reject'}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                ));
              })()}
            </>
          )}

          {screen === 'categories' && (
            <>
              <View style={[styles.card, { marginBottom: 12 }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ fontSize: 10, fontWeight: '800', color: ADMIN_THEME.successText, letterSpacing: 0.6 }}>DATABASE-DRIVEN • DYNAMIC</Text>
                    <Text style={[styles.cardTitle, { marginTop: 2 }]}>Categories & Subcategories</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setShowAddCat(!showAddCat)}
                    style={{ backgroundColor: ADMIN_THEME.accent, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 }}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>
                      {showAddCat ? 'Close' : '+ Add New'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {showAddCat && (
                  <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: ADMIN_THEME.cardBorder }}>
                    <TextInput
                      value={newCatName}
                      onChangeText={setNewCatName}
                      placeholder="Category Name (e.g. Cloud Services)"
                      placeholderTextColor={ADMIN_THEME.textMuted}
                      style={{ backgroundColor: ADMIN_THEME.screenBg, borderColor: ADMIN_THEME.cardBorder, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, color: ADMIN_THEME.textDark, fontSize: 13, marginBottom: 8 }}
                    />
                    <TextInput
                      value={newCatSub}
                      onChangeText={setNewCatSub}
                      placeholder="Subcategories (comma separated)"
                      placeholderTextColor={ADMIN_THEME.textMuted}
                      style={{ backgroundColor: ADMIN_THEME.screenBg, borderColor: ADMIN_THEME.cardBorder, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, color: ADMIN_THEME.textDark, fontSize: 13, marginBottom: 10 }}
                    />
                    <TouchableOpacity
                      onPress={async () => {
                        if (!newCatName.trim()) {
                          Alert.alert('Validation', 'Please enter a category name');
                          return;
                        }
                        const subs = newCatSub.split(',').map((s) => s.trim()).filter(Boolean);
                        const res = await adminApi.createCategory({ name: newCatName.trim(), type: catTab, subcategories: subs });
                        if (res.success) {
                          setNewCatName('');
                          setNewCatSub('');
                          setShowAddCat(false);
                          const refreshed = await adminApi.getCategories();
                          if (refreshed.success && refreshed.data) {
                            setCategories(refreshed.data.categories || (Array.isArray(refreshed.data) ? refreshed.data : []));
                          }
                          Alert.alert('Success', 'Category created');
                        } else {
                          Alert.alert('Error', res.message || 'Failed to create category');
                        }
                      }}
                      style={{ backgroundColor: ADMIN_THEME.accent, paddingVertical: 10, borderRadius: 10, alignItems: 'center' }}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Save {catTab === 'service' ? 'Service' : 'Material'} Category</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              <View style={styles.pillRow}>
                {[
                  { key: 'service', label: `Service Categories (${categories.filter((c) => (c.type || 'service') === 'service').length})` },
                  { key: 'material', label: `Material Categories (${categories.filter((c) => c.type === 'material').length})` },
                ].map((t) => (
                  <TouchableOpacity
                    key={t.key}
                    onPress={() => setCatTab(t.key as any)}
                    style={[styles.pill, catTab === t.key && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, catTab === t.key && styles.pillTextActive]}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                <TextInput
                  value={catSearch}
                  onChangeText={setCatSearch}
                  placeholder={`Search ${catTab} categories...`}
                  placeholderTextColor={ADMIN_THEME.textMuted}
                  style={{ flex: 1, backgroundColor: ADMIN_THEME.cardBg, borderColor: ADMIN_THEME.cardBorder, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, color: ADMIN_THEME.textDark, fontSize: 13 }}
                />
                <TouchableOpacity
                  onPress={async () => {
                    setLoading(true);
                    const res = await adminApi.getCategories();
                    if (res.success && res.data) {
                      setCategories(res.data.categories || (Array.isArray(res.data) ? res.data : []));
                    }
                    setLoading(false);
                  }}
                  style={{ backgroundColor: ADMIN_THEME.cardBg, borderColor: ADMIN_THEME.cardBorder, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, justifyContent: 'center' }}
                >
                  <Text style={{ color: ADMIN_THEME.accent, fontWeight: '700', fontSize: 12 }}>Refresh</Text>
                </TouchableOpacity>
              </View>

              {loading ? (
                <ActivityIndicator size="large" color={ADMIN_THEME.accent} style={{ marginTop: 24 }} />
              ) : (() => {
                const q = catSearch.trim().toLowerCase();
                const filtered = categories.filter((c) => {
                  const typeMatch = (c.type || 'service') === catTab;
                  if (!typeMatch) return false;
                  if (q && !(c.name || '').toLowerCase().includes(q)) return false;
                  return true;
                });
                if (filtered.length === 0) {
                  return (
                    <View style={styles.card}>
                      <Text style={styles.cardTitle}>No {catTab} categories found</Text>
                      <Text style={styles.bodyText}>Tap "+ Add New" above to create one.</Text>
                    </View>
                  );
                }
                return filtered.map((c: any, idx: number) => (
                  <View key={c._id || idx} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{c.name}</Text>
                      <View style={[styles.badge, { backgroundColor: c.isActive !== false ? ADMIN_THEME.successSoft : ADMIN_THEME.warningSoft }]}>
                        <Text style={[styles.badgeText, { color: c.isActive !== false ? ADMIN_THEME.successText : ADMIN_THEME.warningText }]}>
                          {c.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                        </Text>
                      </View>
                    </View>
                    {Array.isArray(c.subcategories) && c.subcategories.length > 0 && (
                      <Text style={styles.bodyText}>Subcategories: {c.subcategories.join(', ')}</Text>
                    )}
                    {c._id && (
                      <TouchableOpacity
                        onPress={async () => {
                          const res = await adminApi.deleteCategory(c._id);
                          if (res.success) {
                            setCategories((prev) => prev.filter((item) => item._id !== c._id));
                          } else {
                            Alert.alert('Error', res.message || 'Failed to delete');
                          }
                        }}
                        style={{ marginTop: 10, alignSelf: 'flex-start', backgroundColor: '#FEE2E2', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}
                      >
                        <Text style={{ color: '#B91C1C', fontWeight: '700', fontSize: 11 }}>Delete</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ));
              })()}
            </>
          )}

          {screen === 'marketplace' && (
            <>
              {loading ? (
                <ActivityIndicator size="large" color={ADMIN_THEME.accent} style={{ marginTop: 24 }} />
              ) : products.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>No Marketplace Products</Text>
                  <Text style={styles.bodyText}>Products listed by businesses will appear here.</Text>
                </View>
              ) : (
                products.map((p: any, idx: number) => (
                  <View key={p._id || idx} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{p.name || p.title}</Text>
                      <Text style={{ color: ADMIN_THEME.accent, fontWeight: '800', fontSize: 13 }}>
                        {p.price != null ? `₹${p.price}` : '—'}
                      </Text>
                    </View>
                    <Text style={styles.metaText}>{p.category || 'General'} • Stock: {p.stock ?? 'N/A'}</Text>
                    {p._id && (
                      <TouchableOpacity
                        onPress={async () => {
                          const res = await adminApi.deleteProduct(p._id);
                          if (res.success) {
                            setProducts((prev) => prev.filter((item) => item._id !== p._id));
                          } else {
                            Alert.alert('Error', res.message || 'Failed to remove product');
                          }
                        }}
                        style={{ marginTop: 10, alignSelf: 'flex-start', backgroundColor: '#FEE2E2', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}
                      >
                        <Text style={{ color: '#B91C1C', fontWeight: '700', fontSize: 11 }}>Remove Product</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ))
              )}
            </>
          )}

          {screen === 'subscriptions' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Subscription & Pricing</Text>
              <Text style={styles.bodyText}>Active Platform Users: {metrics?.totalUsers ?? users.length}</Text>
              <Text style={styles.bodyText}>Verified Businesses: {metrics?.totalBusinesses ?? 0}</Text>
              <Text style={styles.bodyText}>Teachers & Tutors: {metrics?.totalTeachers ?? 0}</Text>
            </View>
          )}

          {screen === 'reports' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Reports & Analytics</Text>
              <Text style={styles.bodyText}>Total Users: {metrics?.totalUsers ?? users.length}</Text>
              <Text style={styles.bodyText}>Total Businesses: {metrics?.totalBusinesses ?? 0}</Text>
              <Text style={styles.bodyText}>Total Students: {metrics?.totalStudents ?? 0}</Text>
              <Text style={styles.bodyText}>Total Teachers: {metrics?.totalTeachers ?? 0}</Text>
              <Text style={styles.bodyText}>Quotation Requests: {quotationRequests.length}</Text>
              <Text style={styles.bodyText}>Published Courses: {courses.length}</Text>
            </View>
          )}

          {screen === 'referrals' && (
            <>
              <View style={styles.statRow}>
                <View style={[styles.statBox, { backgroundColor: ADMIN_THEME.accentSoft }]}>
                  <Text style={styles.statNum}>{metrics?.totalReferrals ?? 0}</Text>
                  <Text style={styles.statLbl}>Referrals</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: ADMIN_THEME.successSoft }]}>
                  <Text style={styles.statNum}>{metrics?.successfulReferrals ?? 0}</Text>
                  <Text style={styles.statLbl}>Successful</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: ADMIN_THEME.purpleSoft }]}>
                  <Text style={styles.statNum}>{metrics?.totalPointsDistributed ?? 0}</Text>
                  <Text style={styles.statLbl}>Points</Text>
                </View>
              </View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Reward Settings</Text>
                <Text style={styles.bodyText}>Reward per Referral: 50 Points</Text>
                <Text style={styles.bodyText}>Trigger: Successful Registration</Text>
                <Text style={styles.bodyText}>Status: Enabled</Text>
              </View>
            </>
          )}

          {(screen === 'teachers-payments' ||
            screen === 'jobs' ||
            screen === 'security-audit' ||
            screen === 'settings' ||
            screen === 'support') && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{titles[screen]}</Text>
              <Text style={styles.bodyText}>
                {screen === 'support'
                  ? 'Contact Admin Support at support@businesshub.com for assistance.'
                  : `Synced with Admin Website (${titles[screen]}).`}
              </Text>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ADMIN_THEME.screenBg },
  navyHeader: {
    backgroundColor: ADMIN_THEME.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  backBtn: { padding: 4 },
  backText: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  headerTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  content: { padding: 16 },
  pillRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  pill: {
    backgroundColor: '#FFFFFF',
    borderColor: ADMIN_THEME.cardBorder,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  pillActive: { backgroundColor: ADMIN_THEME.navy, borderColor: ADMIN_THEME.navy },
  pillText: { color: ADMIN_THEME.textMuted, fontWeight: '600', fontSize: 13 },
  pillTextActive: { color: '#FFFFFF' },
  card: {
    backgroundColor: ADMIN_THEME.cardBg,
    borderColor: ADMIN_THEME.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { color: ADMIN_THEME.textDark, fontSize: 15, fontWeight: '800' },
  subLabel: { color: ADMIN_THEME.textDark, fontSize: 13, fontWeight: '700', marginTop: 4 },
  bodyText: { color: ADMIN_THEME.textBody, fontSize: 13, marginTop: 4, lineHeight: 19 },
  metaText: { color: ADMIN_THEME.textMuted, fontSize: 12 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  linkText: { color: ADMIN_THEME.accent, fontWeight: '700', fontSize: 13 },
  statRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  statBox: { flex: 1, borderRadius: 12, padding: 14, alignItems: 'center' },
  statNum: { color: ADMIN_THEME.textDark, fontSize: 20, fontWeight: '800' },
  statLbl: { color: ADMIN_THEME.textMuted, fontSize: 12, marginTop: 2 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  stepRow: { flexDirection: 'row', marginVertical: 18 },
  stepCircle: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stepLabel: { color: ADMIN_THEME.textMuted, fontSize: 11, marginTop: 6 },
  infoBox: { backgroundColor: ADMIN_THEME.screenBg, padding: 12, borderRadius: 10 },
  miniStat: { flex: 1, alignItems: 'center', paddingTop: 6 },
  miniNum: { color: ADMIN_THEME.textDark, fontSize: 15, fontWeight: '800' },
});
