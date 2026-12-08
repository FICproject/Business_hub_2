import React from 'react';
import {
  View,
  Text,
  Modal,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Pressable,
} from 'react-native';
import { THEME } from '../theme';
import { DashboardModuleKey } from './DashboardModules';

interface SidebarProps {
  visible: boolean;
  onClose: () => void;
  currentUser: any;
  activeRole: string;
  roleDisplayName: string;
  onSelectTab: (tab: 'home' | 'marketplace' | 'services' | 'education' | 'profile') => void;
  onOpenModule: (key: DashboardModuleKey) => void;
  onOpenTuition: () => void;
  onOpenProfileEdit: () => void;
  onNavigateScreen: (screen: string) => void;
  onLogout: () => void;
}

export const UserSidebarDrawer: React.FC<SidebarProps> = ({
  visible,
  onClose,
  currentUser,
  roleDisplayName,
  onSelectTab,
  onOpenModule,
  onOpenTuition,
  onOpenProfileEdit,
  onNavigateScreen,
  onLogout,
}) => {
  const navItems: { label: string; icon: string; action: () => void }[] = [
    { label: 'Dashboard', icon: '🏠', action: () => onSelectTab('home') },
    { label: 'Marketplace', icon: '🛍️', action: () => onSelectTab('marketplace') },
    { label: 'Services & Quotations', icon: '📋', action: () => onSelectTab('services') },
    { label: 'Education & Courses', icon: '🎓', action: () => onSelectTab('education') },
    { label: 'Tuition & Advisory', icon: '📖', action: onOpenTuition },
    { label: 'Jobs & Careers', icon: '💼', action: () => onNavigateScreen('jobs') },
    { label: 'Community', icon: '💬', action: () => onNavigateScreen('community') },
    { label: 'Events & Live', icon: '📅', action: () => onNavigateScreen('events') },
  ];

  const accountItems: { label: string; icon: string; action: () => void }[] = [
    { label: 'Notifications', icon: '🔔', action: () => onOpenModule('notifications') },
    { label: 'Saved Items', icon: '🔖', action: () => onOpenModule('saved') },
    { label: 'Verification Docs', icon: '🛡️', action: () => onOpenModule('verification') },
    { label: 'Business Connections', icon: '🤝', action: () => onOpenModule('connections') },
    { label: 'Subscription & Billing', icon: '💳', action: () => onOpenModule('subscription') },
    { label: 'Referrals & Rewards', icon: '🎁', action: () => onOpenModule('referrals') },
    { label: 'Edit Profile & Password', icon: '⚙️', action: onOpenProfileEdit },
  ];

  const handlePress = (fn: () => void) => {
    onClose();
    fn();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}>
        <SafeAreaView style={s.drawer}>
          <View style={s.drawerHeader}>
            <View style={s.avatar}>
              <Text style={s.avatarText}>
                {(currentUser?.fullName || currentUser?.email || 'U').charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.userName} numberOfLines={1}>
                {currentUser?.fullName || 'Business Hub User'}
              </Text>
              <Text style={s.userEmail} numberOfLines={1}>
                {currentUser?.email || ''}
              </Text>
              <View style={s.rolePill}>
                <Text style={s.rolePillText}>{roleDisplayName}</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={s.closeBtn}>
              <Text style={s.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={s.scrollBody}>
            <Text style={s.sectionLabel}>NAVIGATION</Text>
            {navItems.map((item) => (
              <TouchableOpacity
                key={item.label}
                style={s.menuRow}
                onPress={() => handlePress(item.action)}
              >
                <Text style={s.menuIcon}>{item.icon}</Text>
                <Text style={s.menuLabel}>{item.label}</Text>
              </TouchableOpacity>
            ))}

            <View style={s.divider} />
            <Text style={s.sectionLabel}>ACCOUNT & TOOLS</Text>
            {accountItems.map((item) => (
              <TouchableOpacity
                key={item.label}
                style={s.menuRow}
                onPress={() => handlePress(item.action)}
              >
                <Text style={s.menuIcon}>{item.icon}</Text>
                <Text style={s.menuLabel}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={s.footer}>
            <TouchableOpacity
              style={s.logoutBtn}
              onPress={() => handlePress(onLogout)}
            >
              <Text style={s.logoutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
        <Pressable style={s.backdrop} onPress={onClose} />
      </View>
    </Modal>
  );
};

const s = StyleSheet.create({
  overlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.45)' },
  backdrop: { flex: 1 },
  drawer: { width: 290, backgroundColor: THEME.cardBg, height: '100%' },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: THEME.primarySoft,
    borderBottomWidth: 1,
    borderBottomColor: THEME.primaryBorder,
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  userName: { fontSize: 15, fontWeight: '700', color: THEME.textDark },
  userEmail: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  rolePill: {
    alignSelf: 'flex-start',
    backgroundColor: THEME.primaryMid,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginTop: 4,
  },
  rolePillText: { fontSize: 11, fontWeight: '700', color: THEME.primary },
  closeBtn: { padding: 4 },
  closeText: { fontSize: 18, color: THEME.textMuted, fontWeight: '700' },
  scrollBody: { paddingVertical: 12, paddingHorizontal: 14 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.textMuted,
    marginBottom: 6,
    marginTop: 4,
    paddingHorizontal: 6,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
    gap: 12,
  },
  menuIcon: { fontSize: 16, width: 22, textAlign: 'center' },
  menuLabel: { fontSize: 14, fontWeight: '600', color: THEME.textDark },
  divider: { height: 1, backgroundColor: THEME.cardBorder, marginVertical: 10 },
  footer: { padding: 14, borderTopWidth: 1, borderTopColor: THEME.cardBorder },
  logoutBtn: {
    backgroundColor: THEME.dangerSoft,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  logoutText: { color: THEME.danger, fontSize: 14, fontWeight: '700' },
});
