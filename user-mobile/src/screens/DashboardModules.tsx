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
  Share,
  ActivityIndicator,
} from 'react-native';
import { THEME } from '../theme';
import { api } from '../services/api';

export type DashboardModuleKey =
  | 'schedule'
  | 'attendance'
  | 'progress'
  | 'students'
  | 'payments'
  | 'verification'
  | 'connections'
  | 'saved'
  | 'notifications'
  | 'subscription'
  | 'referrals';

interface Props {
  visible: boolean;
  moduleKey: DashboardModuleKey | null;
  onClose: () => void;
  activeRole: string;
  currentUser: any;
}

const TITLES: Record<DashboardModuleKey, string> = {
  schedule: 'My Schedule',
  attendance: 'Attendance',
  progress: 'Learning Progress',
  students: 'My Students',
  payments: 'Teacher Payments & Stipends',
  verification: 'Verification Documents',
  connections: 'Business Connections',
  saved: 'Saved Items',
  notifications: 'Notifications',
  subscription: 'Subscription & Billing',
  referrals: 'Referral & Rewards',
};

export const DashboardModuleModal: React.FC<Props> = ({
  visible,
  moduleKey,
  onClose,
  activeRole,
  currentUser,
}) => {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    if (visible && moduleKey) {
      loadModuleData(moduleKey);
    }
  }, [visible, moduleKey]);

  const loadModuleData = async (key: DashboardModuleKey) => {
    setLoading(true);
    try {
      let res: any = null;
      if (key === 'schedule' || key === 'attendance') {
        res = await api.getLiveClasses();
      } else if (key === 'progress') {
        res = await api.getMyEnrollments();
      } else if (key === 'students') {
        res = await api.getTeacherStudents();
      } else if (key === 'payments') {
        res = await api.getTeacherPayments();
      } else if (key === 'verification') {
        res = await api.getMyDocumentChecklist();
      } else if (key === 'connections') {
        res = activeRole === 'business'
          ? await api.getMyBusinessConnections()
          : await api.getMyCustomerConnections();
      } else if (key === 'saved') {
        res = await api.getSavedItems();
      } else if (key === 'notifications') {
        res = await api.getMyNotifications();
      } else if (key === 'subscription') {
        res = await api.getMySubscription();
      } else if (key === 'referrals') {
        res = await (api as any).getReferralsSummary?.();
      }
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  if (!moduleKey) return null;

  const list = Array.isArray(data)
    ? data
    : data?.items || data?.data || data?.classes || data?.enrollments || data?.students || data?.payments || data?.checklist || data?.connections || data?.notifications || [];

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsAsRead();
      loadModuleData('notifications');
    } catch {}
  };

  const handleRemoveSaved = async (id: string) => {
    try {
      await api.removeSavedItem(id);
      loadModuleData('saved');
    } catch {}
  };

  const handleCancelSub = async () => {
    try {
      await api.cancelSubscription('User requested');
      Alert.alert('Cancelled', 'Subscription cancellation requested.');
      loadModuleData('subscription');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not cancel subscription');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{TITLES[moduleKey]}</Text>
          <View style={{ width: 50 }} />
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          {loading && <ActivityIndicator size="small" color={THEME.primary} style={{ marginVertical: 16 }} />}

          {moduleKey === 'notifications' && (
            <TouchableOpacity onPress={handleMarkAllRead} style={[styles.smallBtn, { marginBottom: 12 }]}>
              <Text style={styles.smallBtnText}>Mark All as Read</Text>
            </TouchableOpacity>
          )}

          {moduleKey === 'subscription' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Current Plan: {data?.planName || data?.status || 'Free'}</Text>
              <Text style={styles.cardSub}>Status: {data?.status || 'inactive'}</Text>
              {data?.expiresAt && <Text style={styles.cardSub}>Valid Until: {new Date(data.expiresAt).toLocaleDateString()}</Text>}
              {data?.status === 'active' && (
                <TouchableOpacity onPress={handleCancelSub} style={[styles.smallBtn, { backgroundColor: THEME.danger, marginTop: 10 }]}>
                  <Text style={styles.smallBtnText}>Cancel Subscription</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {moduleKey === 'referrals' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Your Referral Code: {currentUser?.referralCode || data?.referralCode || 'BH-USER'}</Text>
              <Text style={styles.cardSub}>Total Referrals: {data?.totalReferrals ?? 0}</Text>
              <Text style={styles.cardSub}>Available Points: {data?.availablePoints ?? currentUser?.availablePoints ?? 0}</Text>
              <TouchableOpacity
                onPress={() =>
                  Share.share({
                    message: `Join Business Hub using my referral code: ${currentUser?.referralCode || data?.referralCode || 'BH-USER'}`,
                  })
                }
                style={[styles.primaryBtn, { marginTop: 12 }]}
              >
                <Text style={styles.primaryBtnText}>Share Referral Code</Text>
              </TouchableOpacity>
            </View>
          )}

          {moduleKey !== 'subscription' && moduleKey !== 'referrals' && (
            list.length === 0 ? (
              <Text style={styles.empty}>No {TITLES[moduleKey].toLowerCase()} records found.</Text>
            ) : (
              list.map((item: any, idx: number) => (
                <View key={item._id || idx} style={styles.card}>
                  <Text style={styles.cardTitle}>
                    {item.title || item.name || item.fullName || item.courseTitle || item.subject || `Item #${idx + 1}`}
                  </Text>
                  <Text style={styles.cardSub}>
                    {item.message || item.status || item.email || item.scheduledAt || ''}
                  </Text>
                  {moduleKey === 'saved' && (
                    <TouchableOpacity onPress={() => handleRemoveSaved(item._id)} style={[styles.smallBtn, { backgroundColor: THEME.danger, marginTop: 8 }]}>
                      <Text style={styles.smallBtnText}>Remove</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))
            )
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.screenBg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: THEME.cardBg,
    borderBottomWidth: 1,
    borderBottomColor: THEME.cardBorder,
  },
  backBtn: { paddingVertical: 4 },
  backText: { color: THEME.primary, fontSize: 14, fontWeight: '600' },
  headerTitle: { color: THEME.textDark, fontSize: 16, fontWeight: '700' },
  body: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: THEME.cardBg,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
  },
  cardTitle: { fontSize: 14, fontWeight: '700', color: THEME.textDark },
  cardSub: { fontSize: 12, color: THEME.textBody, marginTop: 4 },
  empty: { textAlign: 'center', color: THEME.textMuted, marginTop: 24, fontSize: 13 },
  primaryBtn: { backgroundColor: THEME.primary, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  smallBtn: { backgroundColor: THEME.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, alignSelf: 'flex-start' },
  smallBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
});
