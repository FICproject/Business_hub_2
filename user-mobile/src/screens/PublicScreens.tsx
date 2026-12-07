import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
} from 'react-native';
import { THEME } from '../theme';
import { ScreenName } from '../types/navigation';
import { api } from '../services/api';

interface NavProps {
  navigate: (screen: ScreenName, params?: Record<string, any>) => void;
  goBack: () => void;
  currentUser: any;
}

export const LandingScreen: React.FC<NavProps & { productsCount: number; coursesCount: number; jobsCount: number }> = ({
  navigate,
  currentUser,
  productsCount,
  coursesCount,
  jobsCount,
}) => {
  const quickLinks: { title: string; subtitle: string; icon: string; screen: ScreenName; badge?: string }[] = [
    { title: 'Marketplace', subtitle: 'Shop products & B2B supplies', icon: '🛍️', screen: 'marketplace', badge: `${productsCount || '100+'}` },
    { title: 'Education', subtitle: 'Courses, live classes & tuition', icon: '🎓', screen: 'education', badge: `${coursesCount || '25+'}` },
    { title: 'Jobs & Internships', subtitle: 'Find roles or hire talent', icon: '💼', screen: 'jobs', badge: `${jobsCount || '40+'}` },
    { title: 'Community', subtitle: 'Discussions & peer network', icon: '💬', screen: 'community' },
    { title: 'Events', subtitle: 'Workshops & webinars', icon: '📅', screen: 'events' },
    { title: 'For Business', subtitle: 'Sell products & quote requests', icon: '🏢', screen: 'business-info' },
    { title: 'For Teachers', subtitle: 'Host classes & earn stipends', icon: '👨‍🏫', screen: 'teacher-info' },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Hero Banner */}
      <View style={styles.heroCard}>
        <Text style={styles.heroBadge}>BUSINESS HUB ECOSYSTEM</Text>
        <Text style={styles.heroTitle}>Learn, Trade, Hire & Grow in One Hub</Text>
        <Text style={styles.heroSubtitle}>
          Explore the marketplace, enroll in live courses, apply for jobs, and connect with verified businesses.
        </Text>
        <View style={styles.heroActions}>
          {currentUser ? (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                const r = (currentUser.role || 'student').toLowerCase();
                if (r === 'teacher') navigate('dashboard-teacher');
                else if (['business', 'businessman', 'entrepreneur'].includes(r)) navigate('dashboard-business');
                else if (['normal', 'user'].includes(r)) navigate('dashboard-user');
                else navigate('dashboard-student');
              }}
            >
              <Text style={styles.primaryBtnText}>Go to Dashboard</Text>
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity style={styles.primaryBtn} onPress={() => navigate('login')}>
                <Text style={styles.primaryBtnText}>Sign In</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => navigate('register')}>
                <Text style={styles.secondaryBtnText}>Create Account</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      {/* Explore Sections */}
      <Text style={styles.sectionTitle}>Explore Platform</Text>
      <View style={styles.grid}>
        {quickLinks.map((item) => (
          <TouchableOpacity
            key={item.screen}
            style={styles.gridCard}
            onPress={() => navigate(item.screen)}
          >
            <View style={styles.gridHeader}>
              <Text style={styles.gridIcon}>{item.icon}</Text>
              {item.badge && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{item.badge}</Text>
                </View>
              )}
            </View>
            <Text style={styles.gridTitle}>{item.title}</Text>
            <Text style={styles.gridSubtitle}>{item.subtitle}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Footer Links */}
      <View style={styles.footerCard}>
        <Text style={styles.footerTitle}>More Information</Text>
        <View style={styles.footerLinks}>
          <TouchableOpacity onPress={() => navigate('about')}><Text style={styles.footerLink}>About Us</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => navigate('contact')}><Text style={styles.footerLink}>Contact</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => navigate('terms')}><Text style={styles.footerLink}>Terms</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => navigate('privacy-policy')}><Text style={styles.footerLink}>Privacy Policy</Text></TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
};

export const ForgotPasswordScreen: React.FC<NavProps> = ({ navigate }) => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  const handleReset = async () => {
    if (!email.trim()) {
      Alert.alert('Required', 'Please enter your registered email or mobile number.');
      return;
    }
    try {
      await api.forgotPassword(email.trim());
      setSent(true);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to send reset link');
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.pageTitle}>Reset Password</Text>
        <Text style={styles.pageSubtitle}>
          Enter your registered email address and we will send you a password reset link.
        </Text>
        {sent ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>
              Reset instructions have been sent to {email}. Check your inbox.
            </Text>
            <TouchableOpacity style={[styles.primaryBtn, { marginTop: 16 }]} onPress={() => navigate('login')}>
              <Text style={styles.primaryBtnText}>Back to Sign In</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <Text style={styles.label}>Email or Mobile</Text>
            <TextInput
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor={THEME.textMuted}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleReset}>
              <Text style={styles.primaryBtnText}>Send Reset Link</Text>
            </TouchableOpacity>
            <TouchableOpacity style={{ marginTop: 14, alignItems: 'center' }} onPress={() => navigate('login')}>
              <Text style={styles.linkText}>Back to Sign In</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </ScrollView>
  );
};

export const JobsScreen: React.FC<NavProps & { jobs: any[] }> = ({ navigate, jobs }) => {
  const [query, setQuery] = useState('');
  const filtered = jobs.filter((j) =>
    (j.title || '').toLowerCase().includes(query.toLowerCase()) ||
    (j.company || '').toLowerCase().includes(query.toLowerCase())
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Jobs & Internships</Text>
      <TextInput
        style={styles.input}
        placeholder="Search jobs by title or company..."
        placeholderTextColor={THEME.textMuted}
        value={query}
        onChangeText={setQuery}
      />
      {filtered.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.emptyText}>No jobs match your search right now.</Text>
        </View>
      ) : (
        filtered.map((job, idx) => (
          <TouchableOpacity
            key={job.id || idx}
            style={styles.card}
            onPress={() => navigate('job-detail', { job })}
          >
            <Text style={styles.cardTitle}>{job.title || 'Software / Business Role'}</Text>
            <Text style={styles.cardMeta}>
              {job.company || 'Verified Partner'} • {job.location || 'Remote / Hybrid'}
            </Text>
            <View style={styles.tagRow}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{job.type || 'Full-time'}</Text>
              </View>
              {job.salary && <Text style={styles.salaryText}>{job.salary}</Text>}
            </View>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
};

export const JobDetailScreen: React.FC<NavProps & { job?: any }> = ({ navigate, goBack, currentUser, job }) => {
  const item = job || {
    title: 'Frontend / Full-Stack Developer',
    company: 'Business Hub Partner',
    location: 'Remote',
    type: 'Full-time',
    description: 'Join our growing team to build modern web and mobile experiences.',
  };

  const handleApply = () => {
    if (!currentUser) {
      Alert.alert('Sign In Required', 'Please sign in to apply for this job.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign In', onPress: () => navigate('login') },
      ]);
      return;
    }
    Alert.alert('Application Submitted', `Your application for ${item.title} has been submitted!`);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <TouchableOpacity onPress={goBack} style={styles.backBtn}>
        <Text style={styles.linkText}>← Back to Jobs</Text>
      </TouchableOpacity>
      <View style={styles.card}>
        <Text style={styles.pageTitle}>{item.title}</Text>
        <Text style={styles.cardMeta}>{item.company} • {item.location}</Text>
        <View style={[styles.badge, { alignSelf: 'flex-start', marginVertical: 10 }]}>
          <Text style={styles.badgeText}>{item.type || 'Full-time'}</Text>
        </View>
        <Text style={styles.bodyText}>{item.description || 'No description provided.'}</Text>
        <TouchableOpacity style={[styles.primaryBtn, { marginTop: 20 }]} onPress={handleApply}>
          <Text style={styles.primaryBtnText}>Apply Now</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

export const CommunityScreen: React.FC<NavProps> = ({ currentUser, navigate }) => {
  const [posts, setPosts] = useState([
    { id: '1', author: 'Ananya S.', role: 'Student', title: 'Best resources for React Native?', likes: 12 },
    { id: '2', author: 'Vikram M.', role: 'Business', title: 'Looking for reliable packaging suppliers', likes: 8 },
  ]);
  const [newPost, setNewPost] = useState('');

  const handlePost = () => {
    if (!currentUser) {
      navigate('login');
      return;
    }
    if (!newPost.trim()) return;
    setPosts([{ id: String(Date.now()), author: currentUser.fullName || 'You', role: currentUser.role || 'Member', title: newPost.trim(), likes: 0 }, ...posts]);
    setNewPost('');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Community</Text>
      <View style={styles.card}>
        <TextInput
          style={styles.input}
          placeholder={currentUser ? 'Share a question or update...' : 'Sign in to post in the community'}
          placeholderTextColor={THEME.textMuted}
          value={newPost}
          onChangeText={setNewPost}
        />
        <TouchableOpacity style={styles.primaryBtn} onPress={handlePost}>
          <Text style={styles.primaryBtnText}>{currentUser ? 'Post Update' : 'Sign In to Post'}</Text>
        </TouchableOpacity>
      </View>
      {posts.map((p) => (
        <View key={p.id} style={styles.card}>
          <Text style={styles.cardTitle}>{p.title}</Text>
          <Text style={styles.cardMeta}>{p.author} • {p.role} • {p.likes} likes</Text>
        </View>
      ))}
    </ScrollView>
  );
};

export const EventsScreen: React.FC<NavProps> = ({ currentUser, navigate }) => {
  const events = [
    { id: '1', title: 'Startup & B2B Networking Meetup', date: 'Next Saturday, 5:00 PM', mode: 'Online' },
    { id: '2', title: 'Full-Stack Career Workshop', date: 'Wednesday, 7:00 PM', mode: 'Live Webinar' },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Upcoming Events</Text>
      {events.map((ev) => (
        <View key={ev.id} style={styles.card}>
          <Text style={styles.cardTitle}>{ev.title}</Text>
          <Text style={styles.cardMeta}>{ev.date} • {ev.mode}</Text>
          <TouchableOpacity
            style={[styles.secondaryBtn, { marginTop: 12 }]}
            onPress={() => {
              if (!currentUser) navigate('login');
              else Alert.alert('RSVP Confirmed', `You are registered for ${ev.title}.`);
            }}
          >
            <Text style={styles.secondaryBtnText}>Register / RSVP</Text>
          </TouchableOpacity>
        </View>
      ))}
    </ScrollView>
  );
};

export const InfoPageScreen: React.FC<NavProps & { title: string; body: string; ctaLabel?: string; ctaScreen?: ScreenName }> = ({
  navigate,
  title,
  body,
  ctaLabel,
  ctaScreen,
}) => (
  <ScrollView style={styles.container} contentContainerStyle={styles.content}>
    <View style={styles.card}>
      <Text style={styles.pageTitle}>{title}</Text>
      <Text style={styles.bodyText}>{body}</Text>
      {ctaLabel && ctaScreen && (
        <TouchableOpacity style={[styles.primaryBtn, { marginTop: 20 }]} onPress={() => navigate(ctaScreen)}>
          <Text style={styles.primaryBtnText}>{ctaLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  </ScrollView>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.screenBg },
  content: { padding: 16, paddingBottom: 32 },
  heroCard: {
    backgroundColor: THEME.primarySoft,
    borderColor: THEME.primaryBorder,
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  heroBadge: {
    color: THEME.primary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 8,
  },
  heroTitle: {
    color: THEME.textDark,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 8,
  },
  heroSubtitle: {
    color: THEME.textBody,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  heroActions: { flexDirection: 'row', gap: 10 },
  primaryBtn: {
    backgroundColor: THEME.primary,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    backgroundColor: THEME.cardBg,
    borderColor: THEME.primaryBorder,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: THEME.primary, fontWeight: '700', fontSize: 14 },
  sectionTitle: { color: THEME.textDark, fontSize: 17, fontWeight: '700', marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  gridCard: {
    width: '48%',
    backgroundColor: THEME.cardBg,
    borderColor: THEME.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  gridHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  gridIcon: { fontSize: 22 },
  gridTitle: { color: THEME.textDark, fontSize: 15, fontWeight: '700', marginBottom: 4 },
  gridSubtitle: { color: THEME.textMuted, fontSize: 12, lineHeight: 16 },
  badge: {
    backgroundColor: THEME.primaryMid,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: { color: THEME.primary, fontSize: 11, fontWeight: '700' },
  footerCard: {
    backgroundColor: THEME.cardBg,
    borderColor: THEME.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginTop: 8,
  },
  footerTitle: { color: THEME.textDark, fontSize: 14, fontWeight: '700', marginBottom: 10 },
  footerLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  footerLink: { color: THEME.primary, fontSize: 13, fontWeight: '600' },
  card: {
    backgroundColor: THEME.cardBg,
    borderColor: THEME.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  pageTitle: { color: THEME.textDark, fontSize: 20, fontWeight: '800', marginBottom: 8 },
  pageSubtitle: { color: THEME.textMuted, fontSize: 14, lineHeight: 20, marginBottom: 16 },
  label: { color: THEME.textDark, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: {
    backgroundColor: THEME.screenBg,
    borderColor: THEME.cardBorder,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: THEME.textDark,
    fontSize: 14,
    marginBottom: 12,
  },
  linkText: { color: THEME.primary, fontSize: 14, fontWeight: '600' },
  successBox: { backgroundColor: THEME.successSoft, padding: 14, borderRadius: 10 },
  successText: { color: THEME.successText, fontSize: 14, lineHeight: 20 },
  cardTitle: { color: THEME.textDark, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  cardMeta: { color: THEME.textMuted, fontSize: 13, marginBottom: 8 },
  tagRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  salaryText: { color: THEME.successText, fontWeight: '700', fontSize: 13 },
  emptyText: { color: THEME.textMuted, fontSize: 14, textAlign: 'center', paddingVertical: 12 },
  backBtn: { marginBottom: 12 },
  bodyText: { color: THEME.textBody, fontSize: 14, lineHeight: 22 },
});
