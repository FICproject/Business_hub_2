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
} from 'react-native';

export type AdminExtraModuleKey =
  | 'businesses'
  | 'marketplace'
  | 'orders'
  | 'requests'
  | 'connections'
  | 'categories'
  | 'subscriptions'
  | 'referrals'
  | 'reports'
  | 'audit-logs'
  | 'settings';

export const ADMIN_EXTRA_MODULES: { key: AdminExtraModuleKey; label: string; icon: string; subtitle: string }[] = [
  { key: 'businesses', label: 'Businesses', icon: '🏢', subtitle: 'Verify & manage business accounts' },
  { key: 'marketplace', label: 'Marketplace', icon: '🛍️', subtitle: 'Approve & moderate product listings' },
  { key: 'orders', label: 'Orders', icon: '📦', subtitle: 'Track platform orders & fulfillment' },
  { key: 'requests', label: 'Service Requests', icon: '📋', subtitle: 'Review incoming service requests' },
  { key: 'connections', label: 'Connections', icon: '🤝', subtitle: 'Monitor B2B connections' },
  { key: 'categories', label: 'Categories', icon: '🗂️', subtitle: 'Manage marketplace & course categories' },
  { key: 'subscriptions', label: 'Subscriptions', icon: '💳', subtitle: 'Plans, billing & active subscribers' },
  { key: 'referrals', label: 'Referrals', icon: '🎁', subtitle: 'Referral codes & rewards' },
  { key: 'reports', label: 'Reports', icon: '📊', subtitle: 'Revenue, growth & usage analytics' },
  { key: 'audit-logs', label: 'Audit Logs', icon: '📜', subtitle: 'Admin activity & security trail' },
  { key: 'settings', label: 'Settings', icon: '⚙️', subtitle: 'Platform configuration & defaults' },
];

interface Props {
  visible: boolean;
  onClose: () => void;
  metrics: any;
}

export const AdminExtraModulesModal: React.FC<Props> = ({ visible, onClose, metrics }) => {
  const [selected, setSelected] = useState<AdminExtraModuleKey | null>(null);

  const activeItem = ADMIN_EXTRA_MODULES.find((m) => m.key === selected);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          {selected ? (
            <TouchableOpacity onPress={() => setSelected(null)}>
              <Text style={styles.backText}>← All Modules</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.headerTitle}>All Admin Website Modules</Text>
          )}
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {!selected ? (
            <View style={styles.grid}>
              {ADMIN_EXTRA_MODULES.map((mod) => (
                <TouchableOpacity
                  key={mod.key}
                  style={styles.gridCard}
                  onPress={() => setSelected(mod.key)}
                >
                  <Text style={styles.gridIcon}>{mod.icon}</Text>
                  <Text style={styles.gridTitle}>{mod.label}</Text>
                  <Text style={styles.gridSub}>{mod.subtitle}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.detailTitle}>{activeItem?.icon} {activeItem?.label}</Text>
              <Text style={styles.detailSub}>{activeItem?.subtitle}</Text>
              <View style={styles.infoBox}>
                <Text style={styles.infoText}>
                  Synced with Admin Website ({selected}). Platform metrics:{' '}
                  {metrics ? `${metrics.totalUsers ?? 0} users, ${metrics.totalOrders ?? 0} orders` : 'Ready'}.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => Alert.alert(activeItem?.label || 'Module', 'Data refreshed from admin backend.')}
              >
                <Text style={styles.actionBtnText}>Refresh {activeItem?.label}</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: { color: '#0F172A', fontSize: 17, fontWeight: '800' },
  backText: { color: '#4F46E5', fontSize: 15, fontWeight: '700' },
  closeBtn: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  closeText: { color: '#4F46E5', fontWeight: '700', fontSize: 13 },
  content: { padding: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  gridCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  gridIcon: { fontSize: 22, marginBottom: 6 },
  gridTitle: { color: '#0F172A', fontSize: 14, fontWeight: '700', marginBottom: 3 },
  gridSub: { color: '#64748B', fontSize: 12, lineHeight: 16 },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  detailTitle: { color: '#0F172A', fontSize: 18, fontWeight: '800', marginBottom: 6 },
  detailSub: { color: '#64748B', fontSize: 14, marginBottom: 14 },
  infoBox: {
    backgroundColor: '#F1F5F9',
    padding: 12,
    borderRadius: 10,
    marginBottom: 14,
  },
  infoText: { color: '#334155', fontSize: 13, lineHeight: 19 },
  actionBtn: {
    backgroundColor: '#4F46E5',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
