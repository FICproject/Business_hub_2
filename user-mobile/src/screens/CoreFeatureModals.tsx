import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { THEME } from '../theme';
import { api } from '../services/api';

// 1. Course Detail & Lesson Progress Modal
export const CourseDetailModal: React.FC<{
  visible: boolean;
  course: any;
  onClose: () => void;
  onEnrolled?: () => void;
}> = ({ visible, course, onClose, onEnrolled }) => {
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<any>(null);

  useEffect(() => {
    if (visible && course?._id) {
      (async () => {
        setLoading(true);
        try {
          const res = await api.getCourseById(course._id);
          setDetail(res?.course || res?.data || res || course);
        } catch {
          setDetail(course);
        } finally {
          setLoading(false);
        }
      })();
    }
  }, [visible, course]);

  if (!course) return null;
  const activeCourse = detail || course;
  const lessons = activeCourse.lessons || activeCourse.modules || activeCourse.curriculum || [];

  const handleMarkComplete = async (lessonId: string) => {
    try {
      await api.updateProgress(activeCourse._id, lessonId);
      Alert.alert('Progress Saved', 'Lesson marked as completed.');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not update progress');
    }
  };

  const handleEnroll = async () => {
    try {
      await api.enrollCourse(activeCourse._id);
      Alert.alert('Enrolled', 'You are now enrolled in this course!');
      onEnrolled?.();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Enrollment failed');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity onPress={onClose}><Text style={s.back}>← Back</Text></TouchableOpacity>
          <Text style={s.headerTitle} numberOfLines={1}>{activeCourse.title}</Text>
          <View style={{ width: 50 }} />
        </View>
        <ScrollView contentContainerStyle={s.body}>
          {loading && <ActivityIndicator size="small" color={THEME.primary} style={{ marginVertical: 12 }} />}
          <View style={s.card}>
            <Text style={s.title}>{activeCourse.title}</Text>
            <Text style={s.sub}>Instructor: {activeCourse.teacherName || activeCourse.instructorName || 'Faculty'}</Text>
            <Text style={s.sub}>Price: {activeCourse.price ? `₹${activeCourse.price}` : 'Free'}</Text>
            {activeCourse.description && <Text style={s.desc}>{activeCourse.description}</Text>}
            <TouchableOpacity onPress={handleEnroll} style={[s.primaryBtn, { marginTop: 12 }]}>
              <Text style={s.primaryBtnText}>Enroll Now</Text>
            </TouchableOpacity>
          </View>

          <Text style={s.sectionTitle}>Curriculum ({lessons.length})</Text>
          {lessons.length === 0 ? (
            <Text style={s.empty}>No lessons listed yet.</Text>
          ) : (
            lessons.map((l: any, i: number) => (
              <View key={l._id || i} style={s.card}>
                <Text style={s.title}>{i + 1}. {l.title || l.name || `Lesson ${i + 1}`}</Text>
                {l.duration && <Text style={s.sub}>Duration: {l.duration}</Text>}
                <TouchableOpacity onPress={() => handleMarkComplete(l._id || String(i))} style={[s.smallBtn, { marginTop: 8 }]}>
                  <Text style={s.smallBtnText}>Mark Completed</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

// 2. Profile Edit & Password Change Modal
export const ProfileEditModal: React.FC<{
  visible: boolean;
  currentUser: any;
  onClose: () => void;
  onUpdated: (user: any) => void;
}> = ({ visible, currentUser, onClose, onUpdated }) => {
  const [fullName, setFullName] = useState(currentUser?.fullName || '');
  const [mobile, setMobile] = useState(currentUser?.mobile || '');
  const [location, setLocation] = useState(currentUser?.location || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible && currentUser) {
      setFullName(currentUser.fullName || '');
      setMobile(currentUser.mobile || '');
      setLocation(currentUser.location || '');
      setBio(currentUser.bio || '');
    }
  }, [visible, currentUser]);

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      const res = await api.updateProfile({ fullName, mobile, location, bio });
      const updated = res?.user || res?.data || { ...currentUser, fullName, mobile, location, bio };
      onUpdated(updated);
      Alert.alert('Saved', 'Profile updated successfully.');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) {
      Alert.alert('Required', 'Enter both current and new password.');
      return;
    }
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      Alert.alert('Success', 'Password changed.');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to change password');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity onPress={onClose}><Text style={s.back}>← Back</Text></TouchableOpacity>
          <Text style={s.headerTitle}>Edit Profile</Text>
          <View style={{ width: 50 }} />
        </View>
        <ScrollView contentContainerStyle={s.body}>
          <View style={s.card}>
            <Text style={s.sectionTitle}>Personal Details</Text>
            <TextInput style={s.input} value={fullName} onChangeText={setFullName} placeholder="Full Name" placeholderTextColor={THEME.textMuted} />
            <TextInput style={s.input} value={mobile} onChangeText={setMobile} placeholder="Mobile Number" placeholderTextColor={THEME.textMuted} keyboardType="phone-pad" />
            <TextInput style={s.input} value={location} onChangeText={setLocation} placeholder="City / Location" placeholderTextColor={THEME.textMuted} />
            <TextInput style={[s.input, { height: 70 }]} multiline value={bio} onChangeText={setBio} placeholder="Short Bio" placeholderTextColor={THEME.textMuted} />
            <TouchableOpacity onPress={handleSaveProfile} disabled={saving} style={s.primaryBtn}>
              <Text style={s.primaryBtnText}>{saving ? 'Saving...' : 'Save Profile'}</Text>
            </TouchableOpacity>
          </View>

          <View style={s.card}>
            <Text style={s.sectionTitle}>Change Password</Text>
            <TextInput style={s.input} secureTextEntry value={currentPassword} onChangeText={setCurrentPassword} placeholder="Current Password" placeholderTextColor={THEME.textMuted} />
            <TextInput style={s.input} secureTextEntry value={newPassword} onChangeText={setNewPassword} placeholder="New Password" placeholderTextColor={THEME.textMuted} />
            <TouchableOpacity onPress={handleChangePassword} style={[s.primaryBtn, { backgroundColor: THEME.primaryBright }]}>
              <Text style={s.primaryBtnText}>Update Password</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

// 3. Tuition & Advisory Modal
export const TuitionModal: React.FC<{
  visible: boolean;
  onClose: () => void;
}> = ({ visible, onClose }) => {
  const [tuitions, setTuitions] = useState<any[]>([]);
  const [subject, setSubject] = useState('');
  const [grade, setGrade] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getTuitions();
      const list = res?.tuitions || res?.data || res || [];
      setTuitions(Array.isArray(list) ? list : []);
    } catch {
      setTuitions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) load();
  }, [visible]);

  const handleCreate = async () => {
    if (!subject.trim()) {
      Alert.alert('Required', 'Enter subject name.');
      return;
    }
    try {
      await api.createTuition({ subject: subject.trim(), grade: grade.trim() });
      setSubject('');
      setGrade('');
      Alert.alert('Submitted', 'Tuition request posted.');
      load();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to post tuition');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity onPress={onClose}><Text style={s.back}>← Back</Text></TouchableOpacity>
          <Text style={s.headerTitle}>Tuition & Advisory</Text>
          <View style={{ width: 50 }} />
        </View>
        <ScrollView contentContainerStyle={s.body}>
          <View style={s.card}>
            <Text style={s.sectionTitle}>Request Tuition</Text>
            <TextInput style={s.input} value={subject} onChangeText={setSubject} placeholder="Subject (e.g. Mathematics)" placeholderTextColor={THEME.textMuted} />
            <TextInput style={s.input} value={grade} onChangeText={setGrade} placeholder="Grade / Level" placeholderTextColor={THEME.textMuted} />
            <TouchableOpacity onPress={handleCreate} style={s.primaryBtn}>
              <Text style={s.primaryBtnText}>Post Tuition Request</Text>
            </TouchableOpacity>
          </View>
          {loading && <ActivityIndicator size="small" color={THEME.primary} style={{ marginVertical: 12 }} />}
          {tuitions.map((t: any, i: number) => (
            <View key={t._id || i} style={s.card}>
              <Text style={s.title}>{t.subject || 'Tuition'}</Text>
              <Text style={s.sub}>Level: {t.grade || 'All'} • Status: {t.status || 'open'}</Text>
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.screenBg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, backgroundColor: THEME.cardBg, borderBottomWidth: 1, borderBottomColor: THEME.cardBorder },
  back: { color: THEME.primary, fontSize: 14, fontWeight: '600' },
  headerTitle: { color: THEME.textDark, fontSize: 16, fontWeight: '700', flex: 1, textAlign: 'center' },
  body: { padding: 16, paddingBottom: 40 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: THEME.textDark, marginBottom: 10 },
  card: { backgroundColor: THEME.cardBg, borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: THEME.cardBorder },
  title: { fontSize: 14, fontWeight: '700', color: THEME.textDark },
  sub: { fontSize: 12, color: THEME.textBody, marginTop: 4 },
  desc: { fontSize: 13, color: THEME.textBody, marginTop: 8, lineHeight: 19 },
  empty: { textAlign: 'center', color: THEME.textMuted, marginTop: 20, fontSize: 13 },
  primaryBtn: { backgroundColor: THEME.primary, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  smallBtn: { backgroundColor: THEME.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, alignSelf: 'flex-start' },
  smallBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: THEME.cardBorder, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, color: THEME.textDark, backgroundColor: THEME.cardBg, marginBottom: 10 },
});
