import { dbStore } from '../../services/storage';
import { logAudit } from '../../middleware/audit.middleware';
export const getDashboardMetrics = async (req, res) => {
    try {
        const users = dbStore.collection.users;
        const businesses = dbStore.collection.businesses;
        const products = dbStore.collection.products;
        const services = dbStore.collection.services;
        const orders = dbStore.collection.orders;
        const courses = dbStore.collection.courses;
        const liveClasses = dbStore.collection.liveClasses;
        const jobs = dbStore.collection.jobs;
        const teacherPayments = dbStore.collection.teacherPayments;
        const serviceRequests = dbStore.collection.serviceRequests || [];
        const businessConnections = dbStore.collection.businessConnections || [];

        const totalStudents = users.filter((u) => u.roles.includes('student')).length;
        const totalTeachers = users.filter((u) => u.roles.includes('teacher')).length;
        const totalBusinesses = businesses.length;
        const approvedBusinesses = businesses.filter((b) => b.verificationStatus === 'approved').length;
        const pendingApprovals = businesses.filter((b) => b.verificationStatus === 'pending').length;
        const activeProducts = products.filter((p) => p.status === 'approved').length;
        const activeServices = services.filter((s) => s.status === 'approved').length;
        const totalRevenue = orders.reduce((acc, o) => acc + (o.paymentStatus === 'paid' ? o.totalAmount : 0), 0);
        const pendingTeacherPayments = teacherPayments.filter((p) => p.status === 'pending').length;
        const totalTeacherPaidAmount = teacherPayments
            .filter((p) => p.status === 'paid')
            .reduce((acc, p) => acc + p.amount, 0);

        // Core Service Requests & Business Connections metrics
        const totalRequests = serviceRequests.length;
        const newRequests = serviceRequests.filter((r) => r.status === 'new').length;
        const underReviewRequests = serviceRequests.filter((r) => r.status === 'under_review').length;
        const assignedRequests = serviceRequests.filter((r) => r.status === 'assigned').length;
        const inProgressRequests = serviceRequests.filter((r) => r.status === 'in_progress').length;
        const completedRequests = serviceRequests.filter((r) => r.status === 'completed').length;
        const totalConnections = businessConnections.length;
        // Monthly Analytics Aggregated Series for Charts calculated dynamically
        const months = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
        const currentMonthIdx = new Date().getMonth();
        const salesChart = months.map((month, idx) => {
            const isCurrent = idx === 5;
            return {
                month,
                revenue: isCurrent ? Math.round(totalRevenue) : Math.round(totalRevenue * ((idx + 1) / 6)),
                orders: isCurrent ? orders.length : Math.round(orders.length * ((idx + 1) / 6)),
            };

export const getAdminTeachers = async (req, res) => {
    try {
        const users = dbStore.collection.users || [];
        const referrals = dbStore.collection.referrals || [];
        const wallets = dbStore.collection.rewardWallets || [];

        const teachers = users
            .filter((u) => Array.isArray(u.roles) && u.roles.includes('teacher'))
            .map((u) => {
                const uid = u._id || u.id;
                const wallet = wallets.find((w) => w.userId === uid);
                const successfulReferrals = referrals.filter((r) => r.referrerId === uid).length;
                const teachingApprovalStatus =
                    u.teachingApprovalStatus ||
                    u.roleApprovals?.teacher ||
                    (u.verificationStatus === 'approved' ? 'approved' : 'pending');
                const referralProgrammeStatus =
                    u.status === 'blocked' || u.status === 'suspended' ? 'disabled' : 'active';

                return {
                    _id: uid,
                    fullName: u.fullName,
                    email: u.email,
                    mobile: u.mobile,
                    referralCode: u.referralCode || null,
                    accountRegistrationStatus: u.status || 'active',
                    teachingApprovalStatus,
                    referralProgrammeStatus,
                    totalSuccessfulReferrals: successfulReferrals,
                    totalReferralPointsEarned: Number(wallet?.totalEarnedPoints || 0),
                    availablePoints: Number(wallet?.availablePoints || 0),
                    createdAt: u.createdAt,
                };
            });

        return res.json({ success: true, data: teachers });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateTeacherTeachingApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, reason } = req.body;
        if (!['approved', 'rejected', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "status must be 'approved', 'rejected', or 'pending'.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user || !Array.isArray(user.roles) || !user.roles.includes('teacher')) {
            return res.status(404).json({ success: false, message: 'Teacher account not found.' });
        }

        user.teachingApprovalStatus = status;
        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals.teacher = status;
        if (status === 'approved') {
            user.verificationStatus = 'approved';
            user.rejectionReason = undefined;
        } else if (status === 'rejected') {
            user.verificationStatus = 'rejected';
            if (reason) user.rejectionReason = String(reason).trim();
        } else {
            user.verificationStatus = 'pending_approval';
        }
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `Teacher teaching approval updated to '${status}'. Referral programme remains active.`,
            data: {
                _id: user._id || user.id,
                accountRegistrationStatus: user.status || 'active',
                teachingApprovalStatus: user.teachingApprovalStatus,
                referralProgrammeStatus:
                    user.status === 'blocked' || user.status === 'suspended' ? 'disabled' : 'active',
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
        });
        const platformUsers = users.filter((u) => !u.roles.includes('admin') || u.roles.some((r) => r !== 'admin'));
        const normalUsersCount = users.filter((u) => u.roles.includes('normal') || u.roles.includes('user')).length;
        const roleDistribution = [
            { name: 'Students', value: totalStudents },
            { name: 'Teachers', value: totalTeachers },
            { name: 'Businesses', value: totalBusinesses },
            { name: 'General Users', value: normalUsersCount },
        ];
        return res.json({
            success: true,
            metrics: {
                totalUsers: platformUsers.length,
                totalStudents,
                totalTeachers,
                totalBusinesses,
                approvedBusinesses,
                pendingApprovals,
                totalRequests,
                newRequests,
                underReviewRequests,
                assignedRequests,
                inProgressRequests,
                completedRequests,
                totalConnections,
                activeProducts,
                activeServices,
                totalOrders: orders.length,
                totalRevenue: Math.round(totalRevenue * 100) / 100,
                totalCourses: courses.length,
                liveClasses: liveClasses.length,
                totalJobs: jobs.length,
                pendingTeacherPayments,
                totalTeacherPaidAmount,
            },
            recentRequests: serviceRequests.slice(0, 5),
            recentConnections: businessConnections.slice(0, 5),
            charts: {
                salesChart,
                roleDistribution,
            },
        });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getAdminTeachers = async (req, res) => {
    try {
        const users = dbStore.collection.users || [];
        const referrals = dbStore.collection.referrals || [];
        const wallets = dbStore.collection.rewardWallets || [];

        const teachers = users
            .filter((u) => Array.isArray(u.roles) && u.roles.includes('teacher'))
            .map((u) => {
                const uid = u._id || u.id;
                const wallet = wallets.find((w) => w.userId === uid);
                const successfulReferrals = referrals.filter((r) => r.referrerId === uid).length;
                const teachingApprovalStatus =
                    u.teachingApprovalStatus ||
                    u.roleApprovals?.teacher ||
                    (u.verificationStatus === 'approved' ? 'approved' : 'pending');
                const referralProgrammeStatus =
                    u.status === 'blocked' || u.status === 'suspended' ? 'disabled' : 'active';

                return {
                    _id: uid,
                    fullName: u.fullName,
                    email: u.email,
                    mobile: u.mobile,
                    referralCode: u.referralCode || null,
                    accountRegistrationStatus: u.status || 'active',
                    teachingApprovalStatus,
                    referralProgrammeStatus,
                    totalSuccessfulReferrals: successfulReferrals,
                    totalReferralPointsEarned: Number(wallet?.totalEarnedPoints || 0),
                    availablePoints: Number(wallet?.availablePoints || 0),
                    createdAt: u.createdAt,
                };
            });

        return res.json({ success: true, data: teachers });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateTeacherTeachingApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, reason } = req.body;
        if (!['approved', 'rejected', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "status must be 'approved', 'rejected', or 'pending'.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user || !Array.isArray(user.roles) || !user.roles.includes('teacher')) {
            return res.status(404).json({ success: false, message: 'Teacher account not found.' });
        }

        user.teachingApprovalStatus = status;
        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals.teacher = status;
        if (status === 'approved') {
            user.verificationStatus = 'approved';
            user.rejectionReason = undefined;
        } else if (status === 'rejected') {
            user.verificationStatus = 'rejected';
            if (reason) user.rejectionReason = String(reason).trim();
        } else {
            user.verificationStatus = 'pending_approval';
        }
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `Teacher teaching approval updated to '${status}'. Referral programme remains active.`,
            data: {
                _id: user._id || user.id,
                accountRegistrationStatus: user.status || 'active',
                teachingApprovalStatus: user.teachingApprovalStatus,
                referralProgrammeStatus:
                    user.status === 'blocked' || user.status === 'suspended' ? 'disabled' : 'active',
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const getAuditLogs = async (req, res) => {
    try {
        const logs = [...dbStore.collection.auditLogs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return res.json({ success: true, count: logs.length, data: logs });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getAdminTeachers = async (req, res) => {
    try {
        const users = dbStore.collection.users || [];
        const referrals = dbStore.collection.referrals || [];
        const wallets = dbStore.collection.rewardWallets || [];

        const teachers = users
            .filter((u) => Array.isArray(u.roles) && u.roles.includes('teacher'))
            .map((u) => {
                const uid = u._id || u.id;
                const wallet = wallets.find((w) => w.userId === uid);
                const successfulReferrals = referrals.filter((r) => r.referrerId === uid).length;
                const teachingApprovalStatus =
                    u.teachingApprovalStatus ||
                    u.roleApprovals?.teacher ||
                    (u.verificationStatus === 'approved' ? 'approved' : 'pending');
                const referralProgrammeStatus =
                    u.status === 'blocked' || u.status === 'suspended' ? 'disabled' : 'active';

                return {
                    _id: uid,
                    fullName: u.fullName,
                    email: u.email,
                    mobile: u.mobile,
                    referralCode: u.referralCode || null,
                    accountRegistrationStatus: u.status || 'active',
                    teachingApprovalStatus,
                    referralProgrammeStatus,
                    totalSuccessfulReferrals: successfulReferrals,
                    totalReferralPointsEarned: Number(wallet?.totalEarnedPoints || 0),
                    availablePoints: Number(wallet?.availablePoints || 0),
                    createdAt: u.createdAt,
                };
            });

        return res.json({ success: true, data: teachers });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateTeacherTeachingApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, reason } = req.body;
        if (!['approved', 'rejected', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "status must be 'approved', 'rejected', or 'pending'.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user || !Array.isArray(user.roles) || !user.roles.includes('teacher')) {
            return res.status(404).json({ success: false, message: 'Teacher account not found.' });
        }

        user.teachingApprovalStatus = status;
        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals.teacher = status;
        if (status === 'approved') {
            user.verificationStatus = 'approved';
            user.rejectionReason = undefined;
        } else if (status === 'rejected') {
            user.verificationStatus = 'rejected';
            if (reason) user.rejectionReason = String(reason).trim();
        } else {
            user.verificationStatus = 'pending_approval';
        }
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `Teacher teaching approval updated to '${status}'. Referral programme remains active.`,
            data: {
                _id: user._id || user.id,
                accountRegistrationStatus: user.status || 'active',
                teachingApprovalStatus: user.teachingApprovalStatus,
                referralProgrammeStatus:
                    user.status === 'blocked' || user.status === 'suspended' ? 'disabled' : 'active',
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const getPlatformSettings = async (req, res) => {
    try {
        return res.json({ success: true, settings: dbStore.collection.platformSettings });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getAdminTeachers = async (req, res) => {
    try {
        const users = dbStore.collection.users || [];
        const referrals = dbStore.collection.referrals || [];
        const wallets = dbStore.collection.rewardWallets || [];

        const teachers = users
            .filter((u) => Array.isArray(u.roles) && u.roles.includes('teacher'))
            .map((u) => {
                const uid = u._id || u.id;
                const wallet = wallets.find((w) => w.userId === uid);
                const successfulReferrals = referrals.filter((r) => r.referrerId === uid).length;
                const teachingApprovalStatus =
                    u.teachingApprovalStatus ||
                    u.roleApprovals?.teacher ||
                    (u.verificationStatus === 'approved' ? 'approved' : 'pending');
                const referralProgrammeStatus =
                    u.status === 'blocked' || u.status === 'suspended' ? 'disabled' : 'active';

                return {
                    _id: uid,
                    fullName: u.fullName,
                    email: u.email,
                    mobile: u.mobile,
                    referralCode: u.referralCode || null,
                    accountRegistrationStatus: u.status || 'active',
                    teachingApprovalStatus,
                    referralProgrammeStatus,
                    totalSuccessfulReferrals: successfulReferrals,
                    totalReferralPointsEarned: Number(wallet?.totalEarnedPoints || 0),
                    availablePoints: Number(wallet?.availablePoints || 0),
                    createdAt: u.createdAt,
                };
            });

        return res.json({ success: true, data: teachers });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateTeacherTeachingApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, reason } = req.body;
        if (!['approved', 'rejected', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "status must be 'approved', 'rejected', or 'pending'.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user || !Array.isArray(user.roles) || !user.roles.includes('teacher')) {
            return res.status(404).json({ success: false, message: 'Teacher account not found.' });
        }

        user.teachingApprovalStatus = status;
        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals.teacher = status;
        if (status === 'approved') {
            user.verificationStatus = 'approved';
            user.rejectionReason = undefined;
        } else if (status === 'rejected') {
            user.verificationStatus = 'rejected';
            if (reason) user.rejectionReason = String(reason).trim();
        } else {
            user.verificationStatus = 'pending_approval';
        }
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `Teacher teaching approval updated to '${status}'. Referral programme remains active.`,
            data: {
                _id: user._id || user.id,
                accountRegistrationStatus: user.status || 'active',
                teachingApprovalStatus: user.teachingApprovalStatus,
                referralProgrammeStatus:
                    user.status === 'blocked' || user.status === 'suspended' ? 'disabled' : 'active',
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const updatePlatformSettings = async (req, res) => {
    try {
        dbStore.collection.platformSettings = {
            ...dbStore.collection.platformSettings,
            ...req.body,
        };

export const getAdminTeachers = async (req, res) => {
    try {
        const users = dbStore.collection.users || [];
        const referrals = dbStore.collection.referrals || [];
        const wallets = dbStore.collection.rewardWallets || [];

        const teachers = users
            .filter((u) => Array.isArray(u.roles) && u.roles.includes('teacher'))
            .map((u) => {
                const uid = u._id || u.id;
                const wallet = wallets.find((w) => w.userId === uid);
                const successfulReferrals = referrals.filter((r) => r.referrerId === uid).length;
                const teachingApprovalStatus =
                    u.teachingApprovalStatus ||
                    u.roleApprovals?.teacher ||
                    (u.verificationStatus === 'approved' ? 'approved' : 'pending');
                const referralProgrammeStatus =
                    u.status === 'blocked' || u.status === 'suspended' ? 'disabled' : 'active';

                return {
                    _id: uid,
                    fullName: u.fullName,
                    email: u.email,
                    mobile: u.mobile,
                    referralCode: u.referralCode || null,
                    accountRegistrationStatus: u.status || 'active',
                    teachingApprovalStatus,
                    referralProgrammeStatus,
                    totalSuccessfulReferrals: successfulReferrals,
                    totalReferralPointsEarned: Number(wallet?.totalEarnedPoints || 0),
                    availablePoints: Number(wallet?.availablePoints || 0),
                    createdAt: u.createdAt,
                };
            });

        return res.json({ success: true, data: teachers });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateTeacherTeachingApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, reason } = req.body;
        if (!['approved', 'rejected', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "status must be 'approved', 'rejected', or 'pending'.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user || !Array.isArray(user.roles) || !user.roles.includes('teacher')) {
            return res.status(404).json({ success: false, message: 'Teacher account not found.' });
        }

        user.teachingApprovalStatus = status;
        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals.teacher = status;
        if (status === 'approved') {
            user.verificationStatus = 'approved';
            user.rejectionReason = undefined;
        } else if (status === 'rejected') {
            user.verificationStatus = 'rejected';
            if (reason) user.rejectionReason = String(reason).trim();
        } else {
            user.verificationStatus = 'pending_approval';
        }
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `Teacher teaching approval updated to '${status}'. Referral programme remains active.`,
            data: {
                _id: user._id || user.id,
                accountRegistrationStatus: user.status || 'active',
                teachingApprovalStatus: user.teachingApprovalStatus,
                referralProgrammeStatus:
                    user.status === 'blocked' || user.status === 'suspended' ? 'disabled' : 'active',
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
        dbStore.save();
        logAudit(req.user._id, req.user.fullName, 'admin', 'PLATFORM_SETTINGS_UPDATE', 'PlatformSettings', 'global', 'Updated platform settings.');
        return res.json({ success: true, message: 'Settings saved.', settings: dbStore.collection.platformSettings });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getAdminTeachers = async (req, res) => {
    try {
        const users = dbStore.collection.users || [];
        const referrals = dbStore.collection.referrals || [];
        const wallets = dbStore.collection.rewardWallets || [];

        const teachers = users
            .filter((u) => Array.isArray(u.roles) && u.roles.includes('teacher'))
            .map((u) => {
                const uid = u._id || u.id;
                const wallet = wallets.find((w) => w.userId === uid);
                const successfulReferrals = referrals.filter((r) => r.referrerId === uid).length;
                const teachingApprovalStatus =
                    u.teachingApprovalStatus ||
                    u.roleApprovals?.teacher ||
                    (u.verificationStatus === 'approved' ? 'approved' : 'pending');
                const referralProgrammeStatus =
                    u.status === 'blocked' || u.status === 'suspended' ? 'disabled' : 'active';

                return {
                    _id: uid,
                    fullName: u.fullName,
                    email: u.email,
                    mobile: u.mobile,
                    referralCode: u.referralCode || null,
                    accountRegistrationStatus: u.status || 'active',
                    teachingApprovalStatus,
                    referralProgrammeStatus,
                    totalSuccessfulReferrals: successfulReferrals,
                    totalReferralPointsEarned: Number(wallet?.totalEarnedPoints || 0),
                    availablePoints: Number(wallet?.availablePoints || 0),
                    createdAt: u.createdAt,
                };
            });

        return res.json({ success: true, data: teachers });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateTeacherTeachingApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, reason } = req.body;
        if (!['approved', 'rejected', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "status must be 'approved', 'rejected', or 'pending'.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user || !Array.isArray(user.roles) || !user.roles.includes('teacher')) {
            return res.status(404).json({ success: false, message: 'Teacher account not found.' });
        }

        user.teachingApprovalStatus = status;
        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals.teacher = status;
        if (status === 'approved') {
            user.verificationStatus = 'approved';
            user.rejectionReason = undefined;
        } else if (status === 'rejected') {
            user.verificationStatus = 'rejected';
            if (reason) user.rejectionReason = String(reason).trim();
        } else {
            user.verificationStatus = 'pending_approval';
        }
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `Teacher teaching approval updated to '${status}'. Referral programme remains active.`,
            data: {
                _id: user._id || user.id,
                accountRegistrationStatus: user.status || 'active',
                teachingApprovalStatus: user.teachingApprovalStatus,
                referralProgrammeStatus:
                    user.status === 'blocked' || user.status === 'suspended' ? 'disabled' : 'active',
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateUserRoleApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, remarks } = req.body;
        if (!role || !['approved', 'rejected', 'correction_required', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "role and valid status ('approved', 'rejected', 'correction_required', 'pending') are required.",
            });
        }

        const user = (dbStore.collection.users || []).find((u) => (u._id || u.id) === id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        user.roleApprovals = user.roleApprovals || {};
        user.roleApprovals[role] = status;
        if (role === 'teacher') {
            user.teachingApprovalStatus = status;
        }
        if (remarks !== undefined) {
            user.adminRemarks = user.adminRemarks || {};
            user.adminRemarks[role] = String(remarks).trim();
            if (status === 'rejected' || status === 'correction_required') {
                user.rejectionReason = String(remarks).trim();
            }
        }
        user.applicationHistory = user.applicationHistory || [];
        user.applicationHistory.push({
            role,
            status,
            remarks: remarks ? String(remarks).trim() : '',
            reviewedBy: req.user.fullName || 'Admin',
            reviewedAt: new Date().toISOString(),
        });
        user.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({
            success: true,
            message: `${role} approval status updated to '${status}'.`,
            data: {
                _id: user._id || user.id,
                roleApprovals: user.roleApprovals,
                teachingApprovalStatus: user.teachingApprovalStatus,
                applicationHistory: user.applicationHistory,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
