import React, { useState } from 'react';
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
} from 'react-native';
import { THEME } from '../theme';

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
  const [selectedPlan, setSelectedPlan] = useState<'free' | 'pro'>('free');

  if (!moduleKey) return null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{TITLES[moduleKey]}</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeText}>Done</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {moduleKey === 'schedule' && (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Today • Live React Native Session</Text>
                <Text style={styles.cardMeta}>5:00 PM – 6:30 PM • Instructor: Ananya S.</Text>
              </View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Tomorrow • Full-Stack Architecture</Text>
                <Text style={styles.cardMeta}>7:00 PM – 8:00 PM • Online Classroom</Text>
              </View>
            </>
          )}

          {moduleKey === 'attendance' && (
            <View style={styles.card}>
              <Text style={styles.statValue}>92%</Text>
              <Text style={styles.cardTitle}>Overall Attendance</Text>
              <Text style={styles.cardMeta}>23 of 25 sessions attended this month</Text>
            </View>
          )}

          {moduleKey === 'progress' && (
            <>
              <View style={styles.card}>
                <Text style={styles.statValue}>78%</Text>
                <Text style={styles.cardTitle}>Course Completion</Text>
                <Text style={styles.cardMeta}>3 active courses • 14 modules completed</Text>
              </View>
            </>
          )}

          {moduleKey === 'students' && (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Batch A • 28 Enrolled Students</Text>
                <Text style={styles.cardMeta}>Average attendance: 89% • Active this week</Text>
              </View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Batch B • 19 Enrolled Students</Text>
                <Text style={styles.cardMeta}>Average attendance: 94% • Active this week</Text>
              </View>
            </>
          )}

          {moduleKey === 'payments' && (
            <View style={styles.card}>
              <Text style={styles.statValue}>₹18,500</Text>
              <Text style={styles.cardTitle}>Total Stipends & Payouts</Text>
              <Text style={styles.cardMeta}>Next payout scheduled for 1st of next month</Text>
            </View>
          )}

          {moduleKey === 'verification' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Identity & Qualification Docs</Text>
              <Text style={styles.cardMeta}>Status: Verified ({currentUser?.email || activeRole})</Text>
              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 12 }]}
                onPress={() => Alert.alert('Upload', 'Document upload is synced with your web profile.')}
              >
                <Text style={styles.primaryBtnText}>Upload New Document</Text>
              </TouchableOpacity>
            </View>
          )}

          {moduleKey === 'connections' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Verified B2B Partners</Text>
              <Text style={styles.cardMeta}>Connect with suppliers, buyers, and service providers.</Text>
            </View>
          )}

          {moduleKey === 'saved' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Saved Products, Courses & Jobs</Text>
              <Text style={styles.cardMeta}>Items you bookmark in Marketplace, Education, or Jobs appear here.</Text>
            </View>
          )}

          {moduleKey === 'notifications' && (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Welcome to Business Hub</Text>
                <Text style={styles.cardMeta}>Your {activeRole} dashboard is synced with the web platform.</Text>
              </View>
            </>
          )}

          {moduleKey === 'referrals' && (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Your Referral Code</Text>
                <Text style={styles.statValue}>{currentUser?.referralCode || 'BH-USER01'}</Text>
                <Text style={styles.cardMeta}>
                  Earn 50 reward points for every friend who registers using your referral link!
                </Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, { marginTop: 12 }]}
                  onPress={() =>
                    Share.share({
                      message: `Join Business Hub using my referral code ${currentUser?.referralCode || 'BH-USER01'}: https://business-hub-2.vercel.app/register?ref=${currentUser?.referralCode || 'BH-USER01'}`,
                    })
                  }
                >
                  <Text style={styles.primaryBtnText}>Share Referral Link</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Reward Wallet</Text>
                <Text style={styles.cardMeta}>Available Points: {currentUser?.availablePoints ?? 0} pts</Text>
              </View>
            </>
          )}

          {moduleKey === 'subscription' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Current Plan: {selectedPlan === 'pro' ? 'Pro' : 'Free'}</Text>
              <Text style={styles.cardMeta}>Unlock priority listings, analytics, and unlimited live sessions.</Text>
              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 14 }]}
                onPress={() => {
                  setSelectedPlan(selectedPlan === 'free' ? 'pro' : 'free');
                  Alert.alert('Plan Updated', `Switched to ${selectedPlan === 'free' ? 'Pro' : 'Free'} plan.`);
                }}
              >
                <Text style={styles.primaryBtnText}>
                  {selectedPlan === 'free' ? 'Upgrade to Pro' : 'Switch to Free'}
                </Text>
              </TouchableOpacity>
            </View>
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
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: THEME.cardBg,
    borderBottomWidth: 1,
    borderBottomColor: THEME.cardBorder,
  },
  headerTitle: { color: THEME.textDark, fontSize: 17, fontWeight: '800' },
  closeBtn: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  closeText: { color: THEME.primary, fontWeight: '700', fontSize: 13 },
  content: { padding: 16 },
  card: {
    backgroundColor: THEME.cardBg,
    borderColor: THEME.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  statValue: { color: THEME.primary, fontSize: 26, fontWeight: '800', marginBottom: 4 },
  cardTitle: { color: THEME.textDark, fontSize: 15, fontWeight: '700', marginBottom: 4 },
  cardMeta: { color: THEME.textMuted, fontSize: 13, lineHeight: 19 },
  primaryBtn: {
    backgroundColor: THEME.primary,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
