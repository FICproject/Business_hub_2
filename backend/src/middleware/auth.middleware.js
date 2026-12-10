import jwt from 'jsonwebtoken';
import { config } from '../config';
import { dbStore } from '../services/storage';
import {
    evaluateUserSubscriptionAccess,
    getEffectivePricingConfig,
} from '../modules/subscriptions/subscriptions.controller';
export const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
    if (!token) {
        return res.status(401).json({ success: false, message: 'Access denied. Authentication token required.' });
    }
    try {
        const decoded = jwt.verify(token, config.jwtSecret);
        const user = dbStore.collection.users.find((u) => u._id === decoded.id || u._id === decoded._id);
        if (!user) {
            return res.status(401).json({ success: false, message: 'User associated with token no longer exists.' });
        }
        if (user.status === 'blocked' || user.status === 'suspended') {
            return res.status(403).json({ success: false, message: `Your account has been ${user.status}. Please contact support.` });
        }
        req.user = user;
        next();
    }
    catch (error) {
        return res.status(401).json({ success: false, message: 'Invalid or expired authentication token.' });
    }
};
export const requireRoles = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ success: false, message: 'Unauthorized. Authentication required.' });
        }
        const hasRole = req.user.roles.some((role) => allowedRoles.includes(role));
        if (!hasRole) {
            return res.status(403).json({
                success: false,
                message: `Forbidden. This action requires one of the following roles: [${allowedRoles.join(', ')}]`,
            });
        }
        next();
    };
};
export const requireApprovedBusiness = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }
    // Admins can bypass business approval check
    if (req.user.roles.includes('admin')) {
        return next();
    }
    const targetBizId = req.body?.businessId || req.query?.businessId;
    const ownedBusinesses = dbStore.collection.businesses.filter((b) => b.ownerId === req.user._id);
    let business = null;

    if (targetBizId) {
        business = dbStore.collection.businesses.find((b) => b._id === targetBizId);
        if (!business || business.ownerId !== req.user._id) {
            return res.status(403).json({
                success: false,
                message: 'You are not authorized to access or publish under this business profile.',
            });
        }
    } else {
        if (ownedBusinesses.length === 0) {
            return res.status(403).json({
                success: false,
                message: 'You have not registered a business yet. Please register your business first.',
            });
        }
        business =
            ownedBusinesses.find((b) => b.verificationStatus === 'approved') ||
            ownedBusinesses[0];
    }

    if (business.verificationStatus !== 'approved') {
        return res.status(403).json({
            success: false,
            message: `Your business verification is currently in status '${business.verificationStatus}'. Only Admin-approved businesses can publish products, services, or jobs.`,
            verificationStatus: business.verificationStatus,
        });
    }
    req.business = business;
    req.approvedBusinesses = ownedBusinesses.filter((b) => b.verificationStatus === 'approved');
    next();
};
export const requireApprovedTeacher = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }
    if (req.user.roles.includes('admin')) {
        return next();
    }
    if (req.user.roles.includes('teacher')) {
        const teachingStatus =
            req.user.teachingApprovalStatus ||
            req.user.roleApprovals?.teacher ||
            (req.user.verificationStatus === 'approved' ? 'approved' : 'pending');
        if (teachingStatus !== 'approved') {
            return res.status(403).json({
                success: false,
                message: teachingStatus === 'rejected'
                    ? 'Your teaching application was not approved. You can still access Referral & Rewards.'
                    : 'Your teaching application is currently pending Admin verification and approval. You can still access Referral & Rewards.',
                teachingApprovalStatus: teachingStatus,
                verificationStatus: req.user.verificationStatus || 'pending_approval',
            });
        }
        return next();
    }
    return res.status(403).json({
        success: false,
        message: 'Teacher authorization required to publish courses, schedule classes, or upload notes.',
    });
};

/**
 * Enforce independent role-based Admin approval on operational endpoints.
 * Admin users always bypass. Existing legacy users with verificationStatus === 'approved'
 * and no explicit roleApprovals entry are treated as approved.
 */
export const requireApprovedRole = (...allowedRoles) => (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }
    if (req.user.roles?.includes('admin')) {
        return next();
    }
    const matchingRoles = (req.user.roles || []).filter((r) => allowedRoles.includes(r));
    if (matchingRoles.length === 0) {
        return res.status(403).json({
            success: false,
            message: 'Access denied for your account role.',
        });
    }
    const isApproved = matchingRoles.some((r) => {
        if (r === 'teacher') {
            const ts = req.user.teachingApprovalStatus || req.user.roleApprovals?.teacher;
            return ts ? ts === 'approved' : req.user.verificationStatus === 'approved';
        }
        const rs = req.user.roleApprovals?.[r];
        return rs ? rs === 'approved' : req.user.verificationStatus === 'approved';
    });
    if (!isApproved) {
        const firstRole = matchingRoles[0];
        const status = req.user.roleApprovals?.[firstRole] || 'pending';
        return res.status(403).json({
            success: false,
            message: status === 'rejected'
                ? `Your ${firstRole} application was not approved. Please review Admin remarks.`
                : status === 'correction_required'
                ? `Admin requested corrections on your ${firstRole} profile. Please update and resubmit.`
                : `Your ${firstRole} profile is pending Admin approval. Complete and submit your profile to unlock operational features.`,
            approvalStatus: status,
        });
    }
    return next();
};

/**
 * Enforce Admin-Controlled Subscription Policy on Student subscription-protected routes:
 * - Admin accounts always remain unrestricted.
 * - Instructors starting/joining their own live class as teacher host are allowed.
 * - Students bypass payment checks ONLY when granted Free access (Individual Override > Global Student Policy).
 * - Otherwise requires an active paid subscription (or valid grace period).
 */
export const requireStudentSubscriptionAccess = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ success: false, message: 'Unauthorized. Authentication required.' });
    }
    if (Array.isArray(req.user.roles) && req.user.roles.includes('admin')) {
        return next();
    }

    // Allow approved teachers when hosting their own live class
    if (req.params?.id && Array.isArray(req.user.roles) && req.user.roles.includes('teacher')) {
        const liveClass = (dbStore.collection.liveClasses || []).find((c) => c._id === req.params.id);
        if (liveClass && (liveClass.instructorId === req.user._id || liveClass.teacherId === req.user._id)) {
            return next();
        }
    }

    if (Array.isArray(req.user.roles) && req.user.roles.includes('student')) {
        const access = evaluateUserSubscriptionAccess(req.user);
        req.subscriptionAccess = access;

        if (access.hasAccess) {
            return next();
        }

        const { currentConfig } = getEffectivePricingConfig();
        const isTempExpired = Boolean(access.studentAccess?.isTemporaryExpired);
        const introLabel = `₹${currentConfig.introductoryPrice} for first ${currentConfig.introductoryDurationMonths} months`;
        return res.status(403).json({
            success: false,
            code: 'SUBSCRIPTION_REQUIRED',
            message: isTempExpired
                ? `Your Admin-granted temporary free student access has expired. Complete the ${introLabel} subscription to continue.`
                : `An active Business Hub subscription (${introLabel}) is required to access this student feature.`,
            redirectUrl: '/dashboard/subscription',
            studentAccess: access.studentAccess,
        });
    }

    return next();
};
