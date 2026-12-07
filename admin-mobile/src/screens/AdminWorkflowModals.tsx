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

// 1. Document Review & Requirements Modal
export const AdminDocumentReviewModal: React.FC<{
  visible: boolean;
  onClose: () => void;
  initialUserId?: string | null;
}> = ({ visible, onClose, initialUserId }) => {
  const [tab, setTab] = useState<'queue' | 'rules'>('queue');
  const [loading, setLoading] = useState(false);
  const [applicants, setApplicants] = useState<any[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(initialUserId || null);
  const [docs, setDocs] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [newRuleRole, setNewRuleRole] = useState('business');
  const [newRuleName, setNewRuleName] = useState('');

  useEffect(() => {
    if (visible) {
      setSelectedUserId(initialUserId || null);
      loadData();
    }
  }, [visible, initialUserId]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [appRes, rulesRes] = await Promise.allSettled([
        adminApi.getPendingDocumentApplicants(),
        adminApi.getDocumentRequirements(),
      ]);
      if (appRes.status === 'fulfilled') {
        const list = appRes.value?.applicants || appRes.value?.data || appRes.value || [];
        setApplicants(Array.isArray(list) ? list : []);
      }
      if (rulesRes.status === 'fulfilled') {
        const rList = rulesRes.value?.requirements || rulesRes.value?.data || rulesRes.value || [];
        setRules(Array.isArray(rList) ? rList : []);
      }
      if (initialUserId) {
        await loadApplicantDocs(initialUserId);
      }
    } finally {
      setLoading(false);
    }
  };

  const loadApplicantDocs = async (userId: string) => {
    setSelectedUserId(userId);
    setLoading(true);
    try {
      const res = await adminApi.getApplicantDocuments(userId);
      const list = res?.documents || res?.data || res || [];
      setDocs(Array.isArray(list) ? list : []);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  };

  const handleReviewDoc = async (docId: string, status: 'verified' | 'rejected') => {
    try {
      await adminApi.reviewDocument(docId, { status });
      Alert.alert('Success', `Document marked as ${status}`);
      if (selectedUserId) loadApplicantDocs(selectedUserId);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to review document');
    }
  };

  const handleDecideApplicant = async (decision: 'approved' | 'rejected') => {
    if (!selectedUserId) return;
    try {
      await adminApi.decideApplicantApplication(selectedUserId, { decision });
      Alert.alert('Success', `Applicant ${decision}`);
      setSelectedUserId(null);
      loadData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to submit decision');
    }
  };

  const handleCreateRule = async () => {
    if (!newRuleName.trim()) {
      Alert.alert('Validation', 'Enter requirement name');
      return;
    }
    try {
      await adminApi.createDocumentRequirement({
        role: newRuleRole,
        name: newRuleName.trim(),
        required: true,
      });
      setNewRuleName('');
      loadData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to add rule');
    }
  };

  const handleDeleteRule = async (id: string) => {
    try {
      await adminApi.deleteDocumentRequirement(id);
      loadData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to delete rule');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={selectedUserId ? () => setSelectedUserId(null) : onClose} style={styles.backBtn}>
            <Text style={styles.backText}>{selectedUserId ? '← Queue' : '← Back'}</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Document Verification</Text>
          <View style={{ width: 60 }} />
        </View>

        {!selectedUserId && (
          <View style={styles.tabRow}>
            <TouchableOpacity onPress={() => setTab('queue')} style={[styles.tabBtn, tab === 'queue' && styles.tabBtnActive]}>
              <Text style={[styles.tabText, tab === 'queue' && styles.tabTextActive]}>Pending Queue ({applicants.length})</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setTab('rules')} style={[styles.tabBtn, tab === 'rules' && styles.tabBtnActive]}>
              <Text style={[styles.tabText, tab === 'rules' && styles.tabTextActive]}>Doc Rules ({rules.length})</Text>
            </TouchableOpacity>
          </View>
        )}

        <ScrollView contentContainerStyle={styles.body}>
          {loading && <ActivityIndicator size="small" color={ADMIN_THEME.accent} style={{ marginVertical: 16 }} />}

          {selectedUserId ? (
            <View>
              <Text style={styles.sectionTitle}>Applicant Documents</Text>
              {docs.length === 0 ? (
                <Text style={styles.emptyText}>No documents uploaded yet.</Text>
              ) : (
                docs.map((doc: any, idx: number) => (
                  <View key={doc._id || idx} style={styles.card}>
                    <Text style={styles.cardTitle}>{doc.type || doc.name || 'Document'}</Text>
                    <Text style={styles.cardSub}>Status: {doc.status || 'pending'}</Text>
                    {doc.fileUrl && <Text style={styles.cardMeta} numberOfLines={1}>{doc.fileUrl}</Text>}
                    <View style={styles.actionRow}>
                      <TouchableOpacity onPress={() => handleReviewDoc(doc._id, 'verified')} style={[styles.smallBtn, { backgroundColor: ADMIN_THEME.success }]}>
                        <Text style={styles.smallBtnText}>Verify</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleReviewDoc(doc._id, 'rejected')} style={[styles.smallBtn, { backgroundColor: ADMIN_THEME.danger }]}>
                        <Text style={styles.smallBtnText}>Reject</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
              <View style={[styles.actionRow, { marginTop: 16 }]}>
                <TouchableOpacity onPress={() => handleDecideApplicant('approved')} style={[styles.primaryBtn, { flex: 1, backgroundColor: ADMIN_THEME.success }]}>
                  <Text style={styles.primaryBtnText}>Approve Applicant</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDecideApplicant('rejected')} style={[styles.primaryBtn, { flex: 1, backgroundColor: ADMIN_THEME.danger }]}>
                  <Text style={styles.primaryBtnText}>Reject Applicant</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : tab === 'queue' ? (
            applicants.length === 0 ? (
              <Text style={styles.emptyText}>No pending document applicants.</Text>
            ) : (
              applicants.map((app: any, idx: number) => (
                <TouchableOpacity key={app._id || idx} style={styles.card} onPress={() => loadApplicantDocs(app._id || app.userId)}>
                  <Text style={styles.cardTitle}>{app.fullName || app.name || app.email}</Text>
                  <Text style={styles.cardSub}>Role: {app.role || 'user'} • Pending Docs: {app.pendingCount ?? '-'}</Text>
                  <Text style={styles.linkText}>Tap to inspect documents →</Text>
                </TouchableOpacity>
              ))
            )
          ) : (
            <View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Add Document Requirement</Text>
                <View style={styles.chipRow}>
                  {['business', 'teacher', 'student'].map((r) => (
                    <TouchableOpacity key={r} onPress={() => setNewRuleRole(r)} style={[styles.chip, newRuleRole === r && styles.chipActive]}>
                      <Text style={[styles.chipText, newRuleRole === r && styles.chipTextActive]}>{r}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={styles.input}
                  placeholder="Requirement name (e.g. GST Certificate)"
                  placeholderTextColor={ADMIN_THEME.textMuted}
                  value={newRuleName}
                  onChangeText={setNewRuleName}
                />
                <TouchableOpacity onPress={handleCreateRule} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>Add Rule</Text>
                </TouchableOpacity>
              </View>
              {rules.map((r: any, idx: number) => (
                <View key={r._id || idx} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{r.name}</Text>
                      <Text style={styles.cardSub}>Role: {r.role} • {r.required ? 'Mandatory' : 'Optional'}</Text>
                    </View>
                    <TouchableOpacity onPress={() => handleDeleteRule(r._id)} style={[styles.smallBtn, { backgroundColor: ADMIN_THEME.danger }]}>
                      <Text style={styles.smallBtnText}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

// 2. Quotation Detail & Coordination Modal
export const AdminQuotationDetailModal: React.FC<{
  visible: boolean;
  requestId: string | null;
  onClose: () => void;
  onUpdated?: () => void;
}> = ({ visible, requestId, onClose, onUpdated }) => {
  const [loading, setLoading] = useState(false);
  const [rfq, setRfq] = useState<any>(null);
  const [matches, setMatches] = useState<any[]>([]);
  const [allowSelection, setAllowSelection] = useState(false);
  const [adminNotes, setAdminNotes] = useState('');

  useEffect(() => {
    if (visible && requestId) {
      loadRfq();
    }
  }, [visible, requestId]);

  const loadRfq = async () => {
    if (!requestId) return;
    setLoading(true);
    try {
      const [rfqRes, matchRes] = await Promise.allSettled([
        adminApi.getQuotationRequestById(requestId),
        adminApi.matchCompanies(requestId),
      ]);
      if (rfqRes.status === 'fulfilled') {
        const data = rfqRes.value?.request || rfqRes.value?.data || rfqRes.value;
        setRfq(data);
        setAllowSelection(!!data?.allowRequesterSelection);
        setAdminNotes(data?.adminNotes || '');
      }
      if (matchRes.status === 'fulfilled') {
        const list = matchRes.value?.companies || matchRes.value?.data || matchRes.value || [];
        setMatches(Array.isArray(list) ? list : []);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleInviteAll = async () => {
    if (!requestId || matches.length === 0) return;
    try {
      const ids = matches.map((m) => m._id || m.id).filter(Boolean);
      await adminApi.inviteCompanies(requestId, ids);
      Alert.alert('Invited', `Invited ${ids.length} matching companies.`);
      loadRfq();
      onUpdated?.();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to invite companies');
    }
  };

  const handleSelectQuote = async (quotationId: string) => {
    if (!requestId) return;
    try {
      await adminApi.adminSelectQuotation(requestId, quotationId);
      Alert.alert('Selected', 'Quotation selected.');
      loadRfq();
      onUpdated?.();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to select quotation');
    }
  };

  const handleConfirmSelection = async () => {
    if (!requestId) return;
    try {
      await adminApi.confirmQuotationSelection(requestId);
      Alert.alert('Confirmed', 'Selection confirmed and connection created.');
      loadRfq();
      onUpdated?.();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to confirm selection');
    }
  };

  const handleToggleVisibility = async (val: boolean) => {
    if (!requestId) return;
    setAllowSelection(val);
    try {
      await adminApi.updateQuotationVisibility(requestId, val);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to update visibility');
    }
  };

  const handleSaveNotes = async (status?: string) => {
    if (!requestId) return;
    try {
      await adminApi.updateQuotationRequestStatus(requestId, {
        status: status || rfq?.status || 'under_review',
        adminNotes,
      });
      Alert.alert('Saved', 'RFQ status & notes updated.');
      loadRfq();
      onUpdated?.();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to update RFQ');
    }
  };

  const quotes = rfq?.quotations || rfq?.responses || [];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Quotation Coordination</Text>
          <View style={{ width: 60 }} />
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          {loading && <ActivityIndicator size="small" color={ADMIN_THEME.accent} style={{ marginVertical: 16 }} />}
          {rfq && (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{rfq.itemName || rfq.title || 'RFQ Request'}</Text>
                <Text style={styles.cardSub}>Status: {rfq.status} • Qty: {rfq.quantity || 1}</Text>
                {rfq.description && <Text style={styles.cardMeta}>{rfq.description}</Text>}
                <View style={[styles.rowBetween, { marginTop: 10 }]}>
                  <Text style={styles.cardSub}>Allow Requester Selection</Text>
                  <Switch value={allowSelection} onValueChange={handleToggleVisibility} trackColor={{ true: ADMIN_THEME.accent }} />
                </View>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Matching Companies ({matches.length})</Text>
                {matches.slice(0, 5).map((c: any, idx: number) => (
                  <Text key={c._id || idx} style={styles.cardSub}>• {c.companyName || c.businessName || c.name}</Text>
                ))}
                {matches.length > 0 && (
                  <TouchableOpacity onPress={handleInviteAll} style={[styles.primaryBtn, { marginTop: 10 }]}>
                    <Text style={styles.primaryBtnText}>Invite Matching Companies</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Received Quotations ({quotes.length})</Text>
                {quotes.length === 0 ? (
                  <Text style={styles.emptyText}>No quotations submitted yet.</Text>
                ) : (
                  quotes.map((q: any, idx: number) => (
                    <View key={q._id || idx} style={styles.subCard}>
                      <Text style={styles.cardTitle}>{q.companyName || q.businessName || `Quote #${idx + 1}`}</Text>
                      <Text style={styles.cardSub}>Price: ₹{q.price || q.amount} • Delivery: {q.deliveryDays || '-'} days</Text>
                      <TouchableOpacity onPress={() => handleSelectQuote(q._id)} style={[styles.smallBtn, { backgroundColor: ADMIN_THEME.accent, marginTop: 6 }]}>
                        <Text style={styles.smallBtnText}>Select Quote</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
                {quotes.length > 0 && (
                  <TouchableOpacity onPress={handleConfirmSelection} style={[styles.primaryBtn, { backgroundColor: ADMIN_THEME.success, marginTop: 10 }]}>
                    <Text style={styles.primaryBtnText}>Confirm Selection & Connect</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Admin Notes & Status</Text>
                <TextInput
                  style={[styles.input, { height: 70 }]}
                  multiline
                  placeholder="Admin notes..."
                  placeholderTextColor={ADMIN_THEME.textMuted}
                  value={adminNotes}
                  onChangeText={setAdminNotes}
                />
                <View style={styles.actionRow}>
                  <TouchableOpacity onPress={() => handleSaveNotes('under_review')} style={[styles.smallBtn, { backgroundColor: ADMIN_THEME.accent }]}>
                    <Text style={styles.smallBtnText}>Save / Under Review</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleSaveNotes('completed')} style={[styles.smallBtn, { backgroundColor: ADMIN_THEME.success }]}>
                    <Text style={styles.smallBtnText}>Mark Completed</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

// 3. Service Requests Modal
export const AdminServiceRequestsModal: React.FC<{
  visible: boolean;
  onClose: () => void;
}> = ({ visible, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [requests, setRequests] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [matches, setMatches] = useState<any[]>([]);

  useEffect(() => {
    if (visible) loadRequests();
  }, [visible]);

  const loadRequests = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getServiceRequests();
      const list = res?.requests || res?.data || res || [];
      setRequests(Array.isArray(list) ? list : []);
    } finally {
      setLoading(false);
    }
  };

  const openDetail = async (req: any) => {
    setSelected(req);
    try {
      const mRes = await adminApi.getMatchingBusinesses(req._id);
      const list = mRes?.businesses || mRes?.data || mRes || [];
      setMatches(Array.isArray(list) ? list : []);
    } catch {
      setMatches([]);
    }
  };

  const handleAssign = async (businessId: string) => {
    if (!selected) return;
    try {
      await adminApi.assignBusinessToRequest(selected._id, businessId);
      Alert.alert('Assigned', 'Business assigned to service request.');
      setSelected(null);
      loadRequests();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to assign business');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={selected ? () => setSelected(null) : onClose} style={styles.backBtn}>
            <Text style={styles.backText}>{selected ? '← List' : '← Back'}</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Service Requests</Text>
          <View style={{ width: 60 }} />
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          {loading && <ActivityIndicator size="small" color={ADMIN_THEME.accent} style={{ marginVertical: 16 }} />}
          {selected ? (
            <View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{selected.title || selected.serviceName || 'Service Request'}</Text>
                <Text style={styles.cardSub}>Status: {selected.status} • Type: {selected.type || 'service'}</Text>
                {selected.description && <Text style={styles.cardMeta}>{selected.description}</Text>}
              </View>
              <Text style={styles.sectionTitle}>Matching Businesses ({matches.length})</Text>
              {matches.map((b: any, idx: number) => (
                <View key={b._id || idx} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{b.companyName || b.businessName || b.name}</Text>
                    <TouchableOpacity onPress={() => handleAssign(b._id)} style={[styles.smallBtn, { backgroundColor: ADMIN_THEME.accent }]}>
                      <Text style={styles.smallBtnText}>Assign</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          ) : requests.length === 0 ? (
            <Text style={styles.emptyText}>No service requests found.</Text>
          ) : (
            requests.map((r: any, idx: number) => (
              <TouchableOpacity key={r._id || idx} style={styles.card} onPress={() => openDetail(r)}>
                <Text style={styles.cardTitle}>{r.title || r.serviceName || `Request #${idx + 1}`}</Text>
                <Text style={styles.cardSub}>Status: {r.status || 'pending'} • {r.userName || r.requesterName || ''}</Text>
                <Text style={styles.linkText}>Tap to view & assign →</Text>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ADMIN_THEME.screenBg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: ADMIN_THEME.navy,
  },
  backBtn: { paddingVertical: 4, paddingRight: 8 },
  backText: { color: ADMIN_THEME.cardBg, fontSize: 14, fontWeight: '600' },
  headerTitle: { color: ADMIN_THEME.cardBg, fontSize: 16, fontWeight: '700' },
  tabRow: { flexDirection: 'row', backgroundColor: ADMIN_THEME.cardBg, padding: 8, gap: 8, borderBottomWidth: 1, borderBottomColor: ADMIN_THEME.cardBorder },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', backgroundColor: ADMIN_THEME.screenBg },
  tabBtnActive: { backgroundColor: ADMIN_THEME.accent },
  tabText: { fontSize: 13, fontWeight: '600', color: ADMIN_THEME.textBody },
  tabTextActive: { color: ADMIN_THEME.cardBg },
  body: { padding: 16, paddingBottom: 40 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: ADMIN_THEME.navy, marginBottom: 10 },
  card: { backgroundColor: ADMIN_THEME.cardBg, borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: ADMIN_THEME.cardBorder },
  subCard: { backgroundColor: ADMIN_THEME.screenBg, borderRadius: 8, padding: 10, marginTop: 8 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: ADMIN_THEME.navy },
  cardSub: { fontSize: 12, color: ADMIN_THEME.textBody, marginTop: 4 },
  cardMeta: { fontSize: 12, color: ADMIN_THEME.textMuted, marginTop: 4 },
  linkText: { fontSize: 12, color: ADMIN_THEME.accent, fontWeight: '600', marginTop: 6 },
  emptyText: { textAlign: 'center', color: ADMIN_THEME.textMuted, marginTop: 24, fontSize: 13 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, alignSelf: 'flex-start' },
  smallBtnText: { color: ADMIN_THEME.cardBg, fontSize: 12, fontWeight: '600' },
  primaryBtn: { backgroundColor: ADMIN_THEME.accent, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  primaryBtnText: { color: ADMIN_THEME.cardBg, fontSize: 13, fontWeight: '700' },
  chipRow: { flexDirection: 'row', gap: 8, marginVertical: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, backgroundColor: ADMIN_THEME.screenBg, borderWidth: 1, borderColor: ADMIN_THEME.cardBorder },
  chipActive: { backgroundColor: ADMIN_THEME.accent, borderColor: ADMIN_THEME.accent },
  chipText: { fontSize: 12, color: ADMIN_THEME.textBody, fontWeight: '600' },
  chipTextActive: { color: ADMIN_THEME.cardBg },
  input: {
    borderWidth: 1,
    borderColor: ADMIN_THEME.cardBorder,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: ADMIN_THEME.navy,
    backgroundColor: ADMIN_THEME.cardBg,
    marginBottom: 10,
  },
});
