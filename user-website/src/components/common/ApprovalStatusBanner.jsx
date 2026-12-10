import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Lock } from 'lucide-react';

export default function ApprovalStatusBanner({ user, role, verifyPath = '/dashboard/profile' }) {
  if (!user) return null;

  const status =
    role === 'teacher'
      ? user.teachingApprovalStatus || user.roleApprovals?.teacher || 'pending'
      : user.roleApprovals?.[role] || (user.verificationStatus === 'approved' ? 'approved' : 'pending');

  if (status === 'approved') return null;

  const remarks = user.adminRemarks?.[role] || user.rejectionReason;
  const isCorrection = status === 'correction_required';
  const isRejected = status === 'rejected';

  return (
    <div
      className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs ${
        isRejected
          ? 'bg-red-50 border-red-200'
          : 'bg-amber-50 border-amber-200'
      }`}
    >
      <div className="flex items-start gap-3">
        {isRejected ? (
          <Lock className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        )}
        <div>
          <p className={`text-xs font-extrabold ${isRejected ? 'text-red-950' : 'text-amber-950'}`}>
            {isCorrection
              ? 'Corrections Requested by Admin'
              : isRejected
              ? 'Application Not Approved — Operational Features Locked'
              : 'Pending Admin Approval — Operational Features Locked'}
          </p>
          <p className={`text-xs mt-0.5 ${isRejected ? 'text-red-800' : 'text-amber-800'}`}>
            {remarks
              ? `Admin Remarks: ${remarks}`
              : 'Your account is active, and you can complete and submit your profile. Operational features will unlock automatically once Admin approves your application.'}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Link
          to={verifyPath}
          className={`px-4 py-2 rounded-xl text-white text-xs font-bold shadow-xs transition-colors ${
            isRejected ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'
          }`}
        >
          {isCorrection ? 'Edit & Resubmit →' : 'Complete Profile →'}
        </Link>
      </div>
    </div>
  );
}
