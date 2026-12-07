import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, TextInput, Switch, Alert, StyleSheet, ActivityIndicator } from 'react-native';
import { ADMIN_THEME } from '../theme';
import { adminApi } from '../services/api';

export const AdminConnectionsModule: React.FC = () => {
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getBusinessConnections();
      const list = res?.connections || res?.data || res || [];
      setItems(Array.isArray(list) ? list : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = items.filter((c) => filter === 'all' || (c.status || '').toLowerCase() === filter);

  const updateStatus = async (id: string, status: string) => {
    try {
      await adminApi.updateConnectionStatus(id, status);
      Alert.alert('Updated', `Connection marked ${status}`);
      load();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to update');
    }
  };

  return (
    <View>
      <View style={s.chipRow}>
        {(['all', 'active', 'completed'] as const).map((f) => (
          <TouchableOpacity key={f} onPress={() => setFilter(f)} style={[s.chip, filter === f && s.chipActive]}>
            <Text style={[s.chipText, filter === f && s.chipTextActive]}>{f.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {loading && <ActivityIndicator size="small" color={ADMIN_THEME.accent} style={{ marginVertical: 12 }} />}
      {filtered.length === 0 ? (
        <Text style={s.empty}>No business connections found.</Text>
      ) : (
        filtered.map((c: any, i: number) => (
          <View key={c._id || i} style={s.card}>
            <Text style={s.title}>{c.title || c.requestTitle || `Connection #${i + 1}`}</Text>
            <Text style={s.sub}>Status: {c.status || 'active'} • {c.businessName || c.companyName || ''}</Text>
            <View style={s.row}>
              <TouchableOpacity onPress={() => updateStatus(c._id, 'completed')} style={[s.btn, { backgroundColor: ADMIN_THEME.success }]}>
                <Text style={s.btnText}>Complete</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}
    </View>
  );
};

export const AdminDeliveryAndOrdersModule: React.FC<{ mode: 'delivery' | 'order-tracking' }> = ({ mode }) => {
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [delRes, ordRes] = await Promise.allSettled([
        adminApi.getDeliveriesOverview(),
        adminApi.getAllOrders(),
      ]);
      if (delRes.status === 'fulfilled') {
        const d = delRes.value?.deliveries || delRes.value?.orders || delRes.value?.data || [];
        setDeliveries(Array.isArray(d) ? d : []);
      }
      if (ordRes.status === 'fulfilled') {
        const o = ordRes.value?.orders || ordRes.value?.data || ordRes.value || [];
        setOrders(Array.isArray(o) ? o : []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleOrderStatus = async (orderId: string, status: string) => {
    try {
      await adminApi.updateOrderStatus(orderId, status);
      Alert.alert('Updated', `Order status -> ${status}`);
      load();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to update order');
    }
  };

  const handleVerifyDelivery = async (orderId: string) => {
    try {
      await adminApi.verifyDeliveryCompletion(orderId);
      Alert.alert('Verified', 'Delivery completion verified.');
      load();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to verify');
    }
  };

  return (
    <View>
      {loading && <ActivityIndicator size="small" color={ADMIN_THEME.accent} style={{ marginVertical: 12 }} />}
      {mode === 'delivery' ? (
        deliveries.length === 0 ? (
          <Text style={s.empty}>No deliveries found.</Text>
        ) : (
          deliveries.map((d: any, i: number) => (
            <View key={d._id || i} style={s.card}>
              <Text style={s.title}>Order #{d.orderNumber || d._id?.slice(-6) || i + 1}</Text>
              <Text style={s.sub}>Status: {d.deliveryStatus || d.status || 'pending'} • Courier: {d.courierName || 'Unassigned'}</Text>
              <View style={s.row}>
                <TouchableOpacity onPress={() => handleVerifyDelivery(d._id)} style={[s.btn, { backgroundColor: ADMIN_THEME.success }]}>
                  <Text style={s.btnText}>Verify Completion</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )
      ) : orders.length === 0 ? (
        <Text style={s.empty}>No marketplace orders found.</Text>
      ) : (
        orders.map((o: any, i: number) => (
          <View key={o._id || i} style={s.card}>
            <Text style={s.title}>Order #{o.orderNumber || o._id?.slice(-6) || i + 1} • ₹{o.totalAmount || 0}</Text>
            <Text style={s.sub}>Status: {o.status || 'pending'}</Text>
            <View style={s.row}>
              {['confirmed', 'shipped', 'delivered'].map((st) => (
                <TouchableOpacity key={st} onPress={() => handleOrderStatus(o._id, st)} style={[s.btn, { backgroundColor: ADMIN_THEME.accent }]}>
                  <Text style={s.btnText}>{st}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))
      )}
    </View>
  );
};

export const AdminSubscriptionsModule: React.FC = () => {
  const [overview, setOverview] = useState<any>(null);
  const [studentPolicy, setStudentPolicy] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [ov, sp] = await Promise.allSettled([
        adminApi.getSubscriptionsOverview(),
        adminApi.getStudentSubscriptionSettings(),
      ]);
      if (ov.status === 'fulfilled') setOverview(ov.value);
      if (sp.status === 'fulfilled') setStudentPolicy(sp.value);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSweep = async () => {
    try {
      await adminApi.runSubscriptionLifecycleSweep();
      Alert.alert('Sweep Complete', 'Subscription lifecycle sweep executed.');
      load();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Sweep failed');
    }
  };

  const toggleGlobalStudentFree = async (val: boolean) => {
    try {
      await adminApi.updateGlobalStudentPolicy({ freeAccessEnabled: val });
      load();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to update student policy');
    }
  };

  return (
    <View>
      {loading && <ActivityIndicator size="small" color={ADMIN_THEME.accent} style={{ marginVertical: 12 }} />}
      <View style={s.card}>
        <Text style={s.title}>Subscriptions Overview</Text>
        <Text style={s.sub}>Active Subscribers: {overview?.activeCount ?? overview?.totalActive ?? 0}</Text>
        <Text style={s.sub}>Monthly Revenue: ₹{overview?.monthlyRevenue ?? overview?.totalRevenue ?? 0}</Text>
        <TouchableOpacity onPress={handleSweep} style={[s.btn, { backgroundColor: ADMIN_THEME.accent, marginTop: 10 }]}>
          <Text style={s.btnText}>Run Lifecycle Sweep</Text>
        </TouchableOpacity>
      </View>
      <View style={s.card}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>Global Student Free Access</Text>
            <Text style={s.sub}>Allow all students free access to courses</Text>
          </View>
          <Switch
            value={!!studentPolicy?.freeAccessEnabled}
            onValueChange={toggleGlobalStudentFree}
            trackColor={{ true: ADMIN_THEME.accent }}
          />
        </View>
      </View>
    </View>
  );
};

export const AdminReferralsModule: React.FC = () => {
  const [summary, setSummary] = useState<any>(null);
  const [rewardEnabled, setRewardEnabled] = useState(true);
  const [rewardPoints, setRewardPoints] = useState('50');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [sumRes, setRes] = await Promise.allSettled([
        adminApi.getReferralsSummary(),
        adminApi.getReferralSettings(),
      ]);
      if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
      if (setRes.status === 'fulfilled' && setRes.value) {
        setRewardEnabled(!!setRes.value.rewardEnabled);
        setRewardPoints(String(setRes.value.rewardPoints ?? 50));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const saveSettings = async () => {
    try {
      await adminApi.updateReferralSettings({
        rewardEnabled,
        rewardPoints: Number(rewardPoints) || 50,
      });
      Alert.alert('Saved', 'Referral settings updated.');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to save');
    }
  };

  return (
    <View>
      {loading && <ActivityIndicator size="small" color={ADMIN_THEME.accent} style={{ marginVertical: 12 }} />}
      <View style={s.card}>
        <Text style={s.title}>Referral Summary</Text>
        <Text style={s.sub}>Total Referrals: {summary?.totalReferrals ?? 0}</Text>
        <Text style={s.sub}>Points Awarded: {summary?.totalPointsAwarded ?? 0}</Text>
      </View>
      <View style={s.card}>
        <Text style={s.title}>Reward Settings</Text>
        <View style={[s.rowBetween, { marginVertical: 8 }]}>
          <Text style={s.sub}>Rewards Enabled</Text>
          <Switch value={rewardEnabled} onValueChange={setRewardEnabled} trackColor={{ true: ADMIN_THEME.accent }} />
        </View>
        <TextInput
          style={s.input}
          keyboardType="numeric"
          value={rewardPoints}
          onChangeText={setRewardPoints}
          placeholder="Points per referral"
          placeholderTextColor={ADMIN_THEME.textMuted}
        />
        <TouchableOpacity onPress={saveSettings} style={[s.btn, { backgroundColor: ADMIN_THEME.accent }]}>
          <Text style={s.btnText}>Save Referral Settings</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export const AdminAuditLogsModule: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await adminApi.getAuditLogs();
        const list = res?.logs || res?.data || res || [];
        setLogs(Array.isArray(list) ? list : []);
      } catch {
        setLogs([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = logs.filter((l) =>
    !search.trim() ||
    (l.action || '').toLowerCase().includes(search.toLowerCase()) ||
    (l.actorEmail || l.actorName || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <View>
      <TextInput
        style={s.input}
        placeholder="Search audit logs..."
        placeholderTextColor={ADMIN_THEME.textMuted}
        value={search}
        onChangeText={setSearch}
      />
      {loading && <ActivityIndicator size="small" color={ADMIN_THEME.accent} style={{ marginVertical: 12 }} />}
      {filtered.length === 0 ? (
        <Text style={s.empty}>No audit logs found.</Text>
      ) : (
        filtered.slice(0, 40).map((l: any, i: number) => (
          <View key={l._id || i} style={s.card}>
            <Text style={s.title}>{l.action || 'Action'}</Text>
            <Text style={s.sub}>Actor: {l.actorEmail || l.actorName || 'System'}</Text>
            <Text style={s.meta}>{l.createdAt ? new Date(l.createdAt).toLocaleString() : ''}</Text>
          </View>
        ))
      )}
    </View>
  );
};

export const AdminSettingsModule: React.FC = () => {
  const [siteName, setSiteName] = useState('Business Hub');
  const [contactEmail, setContactEmail] = useState('');
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [allowNewRegistrations, setAllowNewRegistrations] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await adminApi.getSettings();
        const cfg = res?.settings || res?.data || res;
        if (cfg) {
          if (cfg.siteName) setSiteName(cfg.siteName);
          if (cfg.contactEmail) setContactEmail(cfg.contactEmail);
          setMaintenanceMode(!!cfg.maintenanceMode);
          if (cfg.allowNewRegistrations !== undefined) setAllowNewRegistrations(!!cfg.allowNewRegistrations);
        }
      } catch {} finally {
        setLoading(false);
      }
    })();
  }, []);

  const save = async () => {
    try {
      await adminApi.updateSettings({
        siteName,
        contactEmail,
        maintenanceMode,
        allowNewRegistrations,
      });
      Alert.alert('Saved', 'Platform settings updated.');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to save settings');
    }
  };

  return (
    <View>
      {loading && <ActivityIndicator size="small" color={ADMIN_THEME.accent} style={{ marginVertical: 12 }} />}
      <View style={s.card}>
        <Text style={s.title}>Platform Configuration</Text>
        <TextInput style={[s.input, { marginTop: 8 }]} value={siteName} onChangeText={setSiteName} placeholder="Site Name" placeholderTextColor={ADMIN_THEME.textMuted} />
        <TextInput style={s.input} value={contactEmail} onChangeText={setContactEmail} placeholder="Contact Email" placeholderTextColor={ADMIN_THEME.textMuted} />
        <View style={[s.rowBetween, { marginVertical: 6 }]}>
          <Text style={s.sub}>Maintenance Mode</Text>
          <Switch value={maintenanceMode} onValueChange={setMaintenanceMode} trackColor={{ true: ADMIN_THEME.accent }} />
        </View>
        <View style={[s.rowBetween, { marginVertical: 6 }]}>
          <Text style={s.sub}>Allow New Registrations</Text>
          <Switch value={allowNewRegistrations} onValueChange={setAllowNewRegistrations} trackColor={{ true: ADMIN_THEME.accent }} />
        </View>
        <TouchableOpacity onPress={save} style={[s.btn, { backgroundColor: ADMIN_THEME.accent, marginTop: 10 }]}>
          <Text style={s.btnText}>Save Configuration</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  card: { backgroundColor: ADMIN_THEME.cardBg, borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: ADMIN_THEME.cardBorder },
  title: { fontSize: 14, fontWeight: '700', color: ADMIN_THEME.navy },
  sub: { fontSize: 12, color: ADMIN_THEME.textBody, marginTop: 3 },
  meta: { fontSize: 11, color: ADMIN_THEME.textMuted, marginTop: 3 },
  empty: { textAlign: 'center', color: ADMIN_THEME.textMuted, marginTop: 20, fontSize: 13 },
  row: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  btn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 6, alignSelf: 'flex-start' },
  btnText: { color: ADMIN_THEME.cardBg, fontSize: 12, fontWeight: '600' },
  chipRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: ADMIN_THEME.cardBg, borderWidth: 1, borderColor: ADMIN_THEME.cardBorder },
  chipActive: { backgroundColor: ADMIN_THEME.accent, borderColor: ADMIN_THEME.accent },
  chipText: { fontSize: 12, color: ADMIN_THEME.textBody, fontWeight: '600' },
  chipTextActive: { color: ADMIN_THEME.cardBg },
  input: { borderWidth: 1, borderColor: ADMIN_THEME.cardBorder, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, color: ADMIN_THEME.navy, backgroundColor: ADMIN_THEME.cardBg, marginBottom: 10 },
});
