import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Building,
  MapPin,
  Trash2,
  CheckCircle,
  XCircle,
  Users,
  Briefcase,
  FileText,
  Eye,
  Download,
  Printer,
  Calendar,
  GraduationCap,
  Mail,
  Phone,
  ExternalLink,
  Award,
  Clock,
  Sparkles,
  FileCheck,
  Globe,
  DollarSign,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { adminApi } from '../services/api';

export const AdminJobsPage = () => {
  // Navigation Tabs: 'applications' | 'listings'
  const [activeTab, setActiveTab] = useState('applications');

  // Listings state
  const [jobs, setJobs] = useState([]);
  const [listingsSearch, setListingsSearch] = useState('');
  const [listingsStatusFilter, setListingsStatusFilter] = useState('all');
  const [listingsLoading, setListingsLoading] = useState(true);

  // Applications state
  const [applications, setApplications] = useState([]);
  const [appsLoading, setAppsLoading] = useState(true);
  const [appsSearch, setAppsSearch] = useState('');
  const [filterJob, setFilterJob] = useState('all');
  const [filterQualification, setFilterQualification] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Modal inspection state
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [dossierLoading, setDossierLoading] = useState(false);

  // Feedback notifications
  const [feedback, setFeedback] = useState(null);

  // Fetch Jobs Listings
  const loadJobs = () => {
    setListingsLoading(true);
    adminApi
      .getJobs()
      .then((res) => setJobs(res.data.data || []))
      .catch((err) => console.error('Error fetching jobs:', err))
      .finally(() => setListingsLoading(false));
  };

  // Fetch Applications
  const loadApplications = () => {
    setAppsLoading(true);
    adminApi
      .getJobApplications()
      .then((res) => {
        if (res.data?.success) {
          setApplications(res.data.data || []);
        }
      })
      .catch((err) => console.error('Error fetching job applications:', err))
      .finally(() => setAppsLoading(false));
  };

  useEffect(() => {
    loadJobs();
    loadApplications();
  }, []);

  // Inspect Application Dossier (Automatically marks application as Viewed)
  const handleOpenDossier = async (application) => {
    setSelectedApplication(application);
    setDossierLoading(true);
    try {
      const res = await adminApi.getJobApplicationById(application._id);
      if (res.data?.success && res.data.data) {
        setSelectedApplication(res.data.data);
        // Reflect status change to 'Viewed' in parent table
        setApplications((prev) =>
          prev.map((app) =>
            app._id === application._id ? { ...app, status: 'Viewed', viewedAt: new Date().toISOString() } : app
          )
        );
      }
    } catch (err) {
      console.warn('Could not auto-mark viewed:', err.message);
    } finally {
      setDossierLoading(false);
    }
  };

  // Toggle job active status
  const handleToggleJobStatus = async (id, currentStatus) => {
    const newStatus = currentStatus === 'active' ? 'closed' : 'active';
    try {
      await adminApi.updateJobStatus(id, newStatus);
      setFeedback(`Job status updated to ${newStatus}.`);
      loadJobs();
    } catch (err) {
      alert(err.response?.data?.message || err.message);
    }
  };

  // Delete Job Listing
  const handleDeleteJob = async (id, title) => {
    if (!window.confirm(`Are you sure you want to delete the job listing "${title}"?`)) return;
    try {
      await adminApi.deleteJob(id);
      setFeedback(`Job "${title}" deleted.`);
      loadJobs();
    } catch (err) {
      alert(err.response?.data?.message || err.message);
    }
  };

  // Export Applications to CSV / Excel
  const handleExportCSV = () => {
    if (filteredApplications.length === 0) {
      alert('No applications available to export with current filters.');
      return;
    }

    const headers = [
      'Application ID',
      'Student Name',
      'Email',
      'Mobile',
      'Job Title',
      'Employer',
      'Highest Qualification',
      'Degree / Course',
      'Specialization',
      'College / University',
      'Graduation Year',
      'CGPA / Percentage',
      'Professional Type',
      'Experience (Years)',
      'Skills',
      'Submission Date',
      'Status',
      'Resume URL',
    ];

    const rows = filteredApplications.map((app) => [
      `"${app.applicationId || app._id}"`,
      `"${(app.personalInfo?.fullName || app.studentName || '').replace(/"/g, '""')}"`,
      `"${app.personalInfo?.email || app.studentEmail || ''}"`,
      `"${app.personalInfo?.mobile || app.studentMobile || ''}"`,
      `"${(app.jobTitle || '').replace(/"/g, '""')}"`,
      `"${(app.jobSnapshot?.businessName || app.businessName || 'Business Hub Partner').replace(/"/g, '""')}"`,
      `"${app.educationalDetails?.highestQualification || ''}"`,
      `"${(app.educationalDetails?.courseDegree || '').replace(/"/g, '""')}"`,
      `"${(app.educationalDetails?.specialization || '').replace(/"/g, '""')}"`,
      `"${(app.educationalDetails?.collegeUniversity || '').replace(/"/g, '""')}"`,
      `"${app.educationalDetails?.graduationYear || ''}"`,
      `"${app.educationalDetails?.percentageCgpa || ''}"`,
      `"${app.professionalDetails?.isFresher ? 'Fresher' : 'Experienced'}"`,
      `"${app.professionalDetails?.totalExperience || 0}"`,
      `"${(app.professionalDetails?.technicalSkills?.join('; ') || '').replace(/"/g, '""')}"`,
      `"${app.createdAt ? new Date(app.createdAt).toLocaleDateString() : ''}"`,
      `"${app.status || 'Submitted'}"`,
      `"${app.documents?.resumeUrl || ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `job_applications_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Print Applications Summary Report
  const handlePrintReport = () => {
    window.print();
  };

  // Distinct Qualifications for filter dropdown
  const uniqueQualifications = useMemo(() => {
    const list = new Set();
    applications.forEach((app) => {
      const q = app.educationalDetails?.highestQualification;
      if (q) list.add(q);
    });
    return Array.from(list);
  }, [applications]);

  // Distinct Job Titles for filter dropdown
  const uniqueJobTitles = useMemo(() => {
    const list = new Set();
    applications.forEach((app) => {
      const t = app.jobTitle;
      if (t) list.add(t);
    });
    return Array.from(list);
  }, [applications]);

  // Filtered Applications
  const filteredApplications = useMemo(() => {
    return applications.filter((app) => {
      const q = appsSearch.toLowerCase();
      const matchesSearch =
        !appsSearch ||
        (app.applicationId && app.applicationId.toLowerCase().includes(q)) ||
        (app.personalInfo?.fullName && app.personalInfo.fullName.toLowerCase().includes(q)) ||
        (app.personalInfo?.email && app.personalInfo.email.toLowerCase().includes(q)) ||
        (app.jobTitle && app.jobTitle.toLowerCase().includes(q));

      const matchesJob = filterJob === 'all' || app.jobTitle === filterJob;
      const matchesQual =
        filterQualification === 'all' ||
        app.educationalDetails?.highestQualification === filterQualification;
      const matchesStatus = filterStatus === 'all' || app.status === filterStatus;

      return matchesSearch && matchesJob && matchesQual && matchesStatus;
    });
  }, [applications, appsSearch, filterJob, filterQualification, filterStatus]);

  // Filtered Job Listings
  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      const matchesSearch =
        j.title.toLowerCase().includes(listingsSearch.toLowerCase()) ||
        (j.businessName && j.businessName.toLowerCase().includes(listingsSearch.toLowerCase())) ||
        (j.location && j.location.toLowerCase().includes(listingsSearch.toLowerCase()));
      const matchesStatus = listingsStatusFilter === 'all' || j.status === listingsStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [jobs, listingsSearch, listingsStatusFilter]);

  // Metric counts
  const totalAppsCount = applications.length;
  const submittedUnreadCount = applications.filter((a) => a.status === 'Submitted').length;
  const viewedCount = applications.filter((a) => a.status === 'Viewed').length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-8">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-black text-[#0A255C] tracking-tight flex items-center gap-2.5">
            <Briefcase className="w-6 h-6 text-indigo-600 shrink-0" />
            <span>Jobs &amp; Career Management</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Maintain student job applications, examine candidate dossiers, and oversee platform employment opportunities.
          </p>
        </div>

        {/* Global Summary Metric Cards */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200/80 text-xs shadow-sm whitespace-nowrap">
            <span className="text-slate-500">Total Applications: </span>
            <span className="font-extrabold text-slate-900 ml-1">{totalAppsCount}</span>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs shadow-sm whitespace-nowrap">
            <span className="text-amber-700">Submitted (Unread): </span>
            <span className="font-extrabold text-amber-800 ml-1">{submittedUnreadCount}</span>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs shadow-sm whitespace-nowrap">
            <span className="text-indigo-700">Viewed: </span>
            <span className="font-extrabold text-indigo-800 ml-1">{viewedCount}</span>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-emerald-600 hover:text-emerald-900">
            ✕
          </button>
        </div>
      )}

      {/* Tabs Header Switcher */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          onClick={() => setActiveTab('applications')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'applications'
              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30 font-extrabold'
              : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200/80'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Student Job Applications</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              activeTab === 'applications' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {totalAppsCount}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('listings')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'listings'
              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30 font-extrabold'
              : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200/80'
          }`}
        >
          <Building className="w-4 h-4" />
          <span>Job Listings &amp; Moderation</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              activeTab === 'listings' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {jobs.length}
          </span>
        </button>
      </div>

      {/* TAB 1: STUDENT JOB APPLICATIONS */}
      {activeTab === 'applications' && (
        <div className="space-y-4">
          {/* Controls Bar: Search, Filters, CSV Export, Print */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search by student name, application ID, email, or job title..."
                value={appsSearch}
                onChange={(e) => setAppsSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Job Title Filter */}
              <select
                value={filterJob}
                onChange={(e) => setFilterJob(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 rounded-xl px-3 py-2.5 focus:outline-none focus:border-indigo-500"
              >
                <option value="all">All Jobs</option>
                {uniqueJobTitles.map((title) => (
                  <option key={title} value={title}>
                    {title}
                  </option>
                ))}
              </select>

              {/* Qualification Filter */}
              <select
                value={filterQualification}
                onChange={(e) => setFilterQualification(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 rounded-xl px-3 py-2.5 focus:outline-none focus:border-indigo-500"
              >
                <option value="all">All Qualifications</option>
                {uniqueQualifications.map((qual) => (
                  <option key={qual} value={qual}>
                    {qual}
                  </option>
                ))}
              </select>

              {/* Status Filter */}
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 rounded-xl px-3 py-2.5 focus:outline-none focus:border-indigo-500"
              >
                <option value="all">All Statuses</option>
                <option value="Submitted">Submitted (Unread)</option>
                <option value="Viewed">Viewed</option>
              </select>

              {/* Export to CSV */}
              <button
                onClick={handleExportCSV}
                className="flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition-all border border-slate-200 shadow-xs whitespace-nowrap"
                title="Export applications to CSV"
              >
                <Download className="w-3.5 h-3.5 text-indigo-600" />
                <span>Export CSV</span>
              </button>

              {/* Print Report */}
              <button
                onClick={handlePrintReport}
                className="flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition-all border border-slate-200 shadow-xs whitespace-nowrap"
                title="Print Applications Report"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                <span>Print</span>
              </button>
            </div>
          </div>

          {/* Applications Table */}
          <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-sm">
            {appsLoading ? (
              <div className="p-12 text-center text-xs text-slate-500">Loading submitted applications...</div>
            ) : filteredApplications.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-600">No student job applications found</p>
                <p className="text-xs text-slate-400">
                  {applications.length === 0
                    ? 'No students have applied for jobs yet.'
                    : 'No applications match your active search filters.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 bg-slate-50 uppercase font-bold text-[10px] tracking-wider">
                      <th className="p-4">Application ID</th>
                      <th className="p-4">Student Profile</th>
                      <th className="p-4">Target Position</th>
                      <th className="p-4">Qualification</th>
                      <th className="p-4">Submission Date</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Dossier Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredApplications.map((app) => {
                      const isUnread = app.status === 'Submitted';
                      return (
                        <tr
                          key={app._id}
                          className={`hover:bg-slate-50/80 transition-colors ${isUnread ? 'bg-amber-50/30' : ''}`}
                        >
                          <td className="p-4 font-mono font-bold text-indigo-600">
                            {app.applicationId || app._id}
                          </td>
                          <td className="p-4">
                            <div className="font-bold text-slate-900 text-sm">
                              {app.personalInfo?.fullName || app.studentName || 'Student Applicant'}
                            </div>
                            <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-0.5">
                              <span className="flex items-center gap-1">
                                <Mail className="w-3 h-3 text-slate-400" />
                                {app.personalInfo?.email || app.studentEmail}
                              </span>
                              {app.personalInfo?.mobile && (
                                <span className="flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-slate-400" />
                                  {app.personalInfo?.mobile}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-4">
                            <p className="font-bold text-slate-800">{app.jobTitle || 'Career Opening'}</p>
                            <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                              <Building className="w-3 h-3 text-slate-400" />
                              {app.jobSnapshot?.businessName || app.businessName || 'Business Hub Partner'}
                            </p>
                          </td>
                          <td className="p-4">
                            <div className="text-slate-800 font-medium">
                              {app.educationalDetails?.highestQualification || 'Not specified'}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {app.educationalDetails?.courseDegree}
                              {app.educationalDetails?.specialization ? ` (${app.educationalDetails.specialization})` : ''}
                            </div>
                          </td>
                          <td className="p-4 text-slate-500 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              <span>{app.createdAt ? new Date(app.createdAt).toLocaleDateString() : 'N/A'}</span>
                            </div>
                          </td>
                          <td className="p-4">
                            {isUnread ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock className="w-3 h-3" />
                                SUBMITTED
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-slate-100 text-slate-700 border border-slate-200">
                                <Eye className="w-3 h-3 text-indigo-600" />
                                VIEWED
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-right">
                            <button
                              onClick={() => handleOpenDossier(app)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition-all shadow-xs"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Inspect Dossier</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: JOB LISTINGS & MODERATION */}
      {activeTab === 'listings' && (
        <div className="space-y-4">
          {/* Filter and Search Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search by job title, employer, or location..."
                value={listingsSearch}
                onChange={(e) => setListingsSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>

            <select
              value={listingsStatusFilter}
              onChange={(e) => setListingsStatusFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="closed">Closed Only</option>
            </select>
          </div>

          {/* Jobs Table */}
          <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-sm">
            {listingsLoading ? (
              <div className="p-12 text-center text-xs text-slate-500">Loading job postings...</div>
            ) : filteredJobs.length === 0 ? (
              <div className="p-10 text-center text-slate-400">No job listings found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 bg-slate-50 uppercase font-bold text-[10px] tracking-wider">
                      <th className="p-4">Position</th>
                      <th className="p-4">Publisher / Business</th>
                      <th className="p-4">Location &amp; Work Mode</th>
                      <th className="p-4">Salary Range</th>
                      <th className="p-4">Applications Received</th>
                      <th className="p-4">Listing Status</th>
                      <th className="p-4 text-right">Moderation Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredJobs.map((j) => (
                      <tr key={j._id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-4">
                          <p className="font-bold text-slate-900 text-sm leading-snug">{j.title}</p>
                          <p className="text-[11px] text-indigo-600 font-semibold capitalize">{j.employmentType || 'Full-time'}</p>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-1.5 text-slate-700">
                            <Building className="w-3.5 h-3.5 text-slate-400" />
                            <span className="font-medium">{j.businessName || 'Business Partner'}</span>
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-1 text-slate-600">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>{j.location || 'Remote'}</span>
                            <span className="capitalize text-slate-400">({j.workMode || 'Remote'})</span>
                          </div>
                        </td>
                        <td className="p-4 text-slate-800 font-semibold">
                          ₹{j.salaryMin?.toLocaleString()} - ₹{j.salaryMax?.toLocaleString()}
                        </td>
                        <td className="p-4">
                          <span className="inline-flex items-center gap-1 text-indigo-700 font-bold bg-indigo-50 px-2.5 py-0.5 rounded-md border border-indigo-200">
                            <Users className="w-3.5 h-3.5" />
                            {j.applicantsCount || 0} applications
                          </span>
                        </td>
                        <td className="p-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              j.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {j.status?.toUpperCase()}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleToggleJobStatus(j._id, j.status)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                              title={j.status === 'active' ? 'Close Job' : 'Reactivate Job'}
                            >
                              {j.status === 'active' ? (
                                <XCircle className="w-4 h-4 text-amber-600" />
                              ) : (
                                <CheckCircle className="w-4 h-4 text-emerald-600" />
                              )}
                            </button>
                            <button
                              onClick={() => handleDeleteJob(j._id, j.title)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Delete Job"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* APPLICATION DOSSIER MODAL */}
      {selectedApplication && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-4xl w-full p-6 text-slate-900 max-h-[90vh] overflow-y-auto shadow-2xl space-y-6">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-0.5 rounded font-mono text-xs font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {selectedApplication.applicationId || selectedApplication._id}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-slate-100 text-slate-700 border border-slate-200">
                    Status: {selectedApplication.status || 'Viewed'}
                  </span>
                </div>
                <h2 className="text-xl font-black text-slate-900 mt-2">
                  Application for {selectedApplication.jobTitle || 'Career Opportunity'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Submitted on{' '}
                  {selectedApplication.createdAt
                    ? new Date(selectedApplication.createdAt).toLocaleDateString()
                    : 'N/A'}
                  {' • '}
                  Employer: {selectedApplication.jobSnapshot?.businessName || selectedApplication.businessName || 'Business Hub Partner'}
                </p>
              </div>

              <button
                onClick={() => setSelectedApplication(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Structured Dossier Sections */}
            <div className="space-y-6 text-xs">
              {/* SECTION 1: Personal Information */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h3 className="font-extrabold text-sm text-indigo-600 flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  1. Personal Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block">Full Name</span>
                    <span className="font-bold text-slate-900 text-sm">
                      {selectedApplication.personalInfo?.fullName || selectedApplication.studentName || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Email Address</span>
                    <span className="font-bold text-slate-900">
                      {selectedApplication.personalInfo?.email || selectedApplication.studentEmail || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Mobile Number</span>
                    <span className="font-bold text-slate-900">
                      {selectedApplication.personalInfo?.mobile || selectedApplication.studentMobile || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Date of Birth</span>
                    <span className="font-semibold text-slate-800">
                      {selectedApplication.personalInfo?.dob || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Gender</span>
                    <span className="font-semibold text-slate-800 capitalize">
                      {selectedApplication.personalInfo?.gender || 'Not specified'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Residential Location</span>
                    <span className="font-semibold text-slate-800">
                      {selectedApplication.personalInfo?.city || ''},{' '}
                      {selectedApplication.personalInfo?.state || ''} -{' '}
                      {selectedApplication.personalInfo?.pincode || ''}
                    </span>
                  </div>
                  <div className="md:col-span-3">
                    <span className="text-slate-500 block">Address</span>
                    <span className="font-semibold text-slate-700">
                      {selectedApplication.personalInfo?.address || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              {/* SECTION 2: Educational Details */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h3 className="font-extrabold text-sm text-indigo-600 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4" />
                  2. Educational Details
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block">Highest Qualification</span>
                    <span className="font-bold text-slate-900">
                      {selectedApplication.educationalDetails?.highestQualification || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Course / Degree</span>
                    <span className="font-bold text-slate-900">
                      {selectedApplication.educationalDetails?.courseDegree || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Specialization</span>
                    <span className="font-semibold text-slate-800">
                      {selectedApplication.educationalDetails?.specialization || 'N/A'}
                    </span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block">College / University</span>
                    <span className="font-semibold text-slate-800">
                      {selectedApplication.educationalDetails?.collegeUniversity || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Graduation Year &amp; Score</span>
                    <span className="font-semibold text-indigo-600">
                      {selectedApplication.educationalDetails?.graduationYear || 'N/A'} •{' '}
                      {selectedApplication.educationalDetails?.percentageCgpa || 'N/A'}
                    </span>
                  </div>
                  {selectedApplication.educationalDetails?.additionalQualifications && (
                    <div className="md:col-span-3">
                      <span className="text-slate-500 block">Additional Qualifications</span>
                      <span className="font-semibold text-slate-700">
                        {selectedApplication.educationalDetails.additionalQualifications}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* SECTION 3: Professional Details */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h3 className="font-extrabold text-sm text-indigo-600 flex items-center gap-2">
                  <Briefcase className="w-4 h-4" />
                  3. Professional Details
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block">Experience Type</span>
                    <span className="font-bold text-slate-900 capitalize">
                      {selectedApplication.professionalDetails?.isFresher ? 'Fresher' : 'Experienced'}
                    </span>
                  </div>
                  {!selectedApplication.professionalDetails?.isFresher && (
                    <>
                      <div>
                        <span className="text-slate-500 block">Total Experience</span>
                        <span className="font-bold text-slate-900">
                          {selectedApplication.professionalDetails?.totalExperience || 0} years
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Previous Company &amp; Role</span>
                        <span className="font-semibold text-slate-800">
                          {selectedApplication.professionalDetails?.previousCompany || 'N/A'} (
                          {selectedApplication.professionalDetails?.previousJobRole || 'N/A'})
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Technical Skills */}
                <div>
                  <span className="text-slate-500 block mb-1.5">Technical Skills</span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedApplication.professionalDetails?.technicalSkills?.map((skill, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold"
                      >
                        {skill}
                      </span>
                    )) || <span className="text-slate-400">None specified</span>}
                  </div>
                </div>

                {/* Soft Skills */}
                {selectedApplication.professionalDetails?.softSkills?.length > 0 && (
                  <div>
                    <span className="text-slate-500 block mb-1.5">Soft Skills</span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedApplication.professionalDetails.softSkills.map((skill, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-white text-slate-700 border border-slate-200"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Certifications & Internships */}
                {(selectedApplication.professionalDetails?.certifications ||
                  selectedApplication.professionalDetails?.internshipDetails) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                    {selectedApplication.professionalDetails?.certifications && (
                      <div>
                        <span className="text-slate-500 block">Certifications</span>
                        <span className="text-slate-700">
                          {selectedApplication.professionalDetails.certifications}
                        </span>
                      </div>
                    )}
                    {selectedApplication.professionalDetails?.internshipDetails && (
                      <div>
                        <span className="text-slate-500 block">Internship Details</span>
                        <span className="text-slate-700">
                          {selectedApplication.professionalDetails.internshipDetails}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* SECTION 4: Uploaded Documents */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h3 className="font-extrabold text-sm text-indigo-600 flex items-center gap-2">
                  <FileCheck className="w-4 h-4" />
                  4. Uploaded Documents
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Resume / CV (Mandatory) */}
                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 block">Resume / CV</span>
                      <span className="text-[10px] text-indigo-600 font-bold uppercase">Mandatory Document</span>
                    </div>
                    {selectedApplication.documents?.resumeUrl ? (
                      <a
                        href={selectedApplication.documents.resumeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Preview / Download</span>
                      </a>
                    ) : (
                      <span className="text-slate-400">Not provided</span>
                    )}
                  </div>

                  {/* Educational Certificates */}
                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 block">Educational Certificate</span>
                      <span className="text-[10px] text-slate-500">Degree / Marksheet</span>
                    </div>
                    {selectedApplication.documents?.educationalCertificateUrl ? (
                      <a
                        href={selectedApplication.documents.educationalCertificateUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View</span>
                      </a>
                    ) : (
                      <span className="text-slate-400">Not uploaded</span>
                    )}
                  </div>

                  {/* Experience Certificate */}
                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 block">Experience Certificate</span>
                      <span className="text-[10px] text-slate-500">Service letter / Relieving</span>
                    </div>
                    {selectedApplication.documents?.experienceCertificateUrl ? (
                      <a
                        href={selectedApplication.documents.experienceCertificateUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View</span>
                      </a>
                    ) : (
                      <span className="text-slate-400">Not uploaded</span>
                    )}
                  </div>

                  {/* Portfolio Document */}
                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 block">Portfolio Document</span>
                      <span className="text-[10px] text-slate-500">Work sample / Case study</span>
                    </div>
                    {selectedApplication.documents?.portfolioUrl ? (
                      <a
                        href={selectedApplication.documents.portfolioUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View</span>
                      </a>
                    ) : (
                      <span className="text-slate-400">Not uploaded</span>
                    )}
                  </div>
                </div>
              </div>

              {/* SECTION 5: Additional Information */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h3 className="font-extrabold text-sm text-indigo-600 flex items-center gap-2">
                  <Globe className="w-4 h-4" />
                  5. Additional Information &amp; Profiles
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block">LinkedIn Profile</span>
                    {selectedApplication.additionalInfo?.linkedinUrl ? (
                      <a
                        href={selectedApplication.additionalInfo.linkedinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 hover:underline flex items-center gap-1"
                      >
                        <span>Visit Profile</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-slate-400">Not provided</span>
                    )}
                  </div>

                  <div>
                    <span className="text-slate-500 block">GitHub Profile</span>
                    {selectedApplication.additionalInfo?.githubUrl ? (
                      <a
                        href={selectedApplication.additionalInfo.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 hover:underline flex items-center gap-1"
                      >
                        <span>Visit GitHub</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-slate-400">Not provided</span>
                    )}
                  </div>

                  <div>
                    <span className="text-slate-500 block">Portfolio Website</span>
                    {selectedApplication.additionalInfo?.portfolioUrl ? (
                      <a
                        href={selectedApplication.additionalInfo.portfolioUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 hover:underline flex items-center gap-1"
                      >
                        <span>Visit Website</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-slate-400">Not provided</span>
                    )}
                  </div>

                  <div>
                    <span className="text-slate-500 block">Notice Period / Availability</span>
                    <span className="font-semibold text-slate-800">
                      {selectedApplication.additionalInfo?.noticePeriod || 'Immediate'}
                    </span>
                  </div>

                  <div>
                    <span className="text-slate-500 block">Expected Compensation</span>
                    <span className="font-semibold text-slate-800">
                      {selectedApplication.additionalInfo?.expectedSalary
                        ? `₹${selectedApplication.additionalInfo.expectedSalary.toLocaleString()}`
                        : 'Negotiable / Standard'}
                    </span>
                  </div>
                </div>

                {/* Cover Letter */}
                {selectedApplication.additionalInfo?.coverLetter && (
                  <div className="pt-2 border-t border-slate-200">
                    <span className="text-slate-500 block mb-1">Cover Letter</span>
                    <div className="p-3 bg-white border border-slate-200 rounded-xl text-slate-700 whitespace-pre-line leading-relaxed">
                      {selectedApplication.additionalInfo.coverLetter}
                    </div>
                  </div>
                )}
              </div>

              {/* Administrative Policy Notice */}
              <div className="p-3 bg-indigo-50/70 rounded-xl border border-indigo-100 text-[11px] text-slate-600 flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                <span>
                  Business Hub Admin collects, views, and maintains verified student application dossiers. In
                  accordance with platform rules, candidate recruitment and interview scheduling decisions are
                  facilitated directly by hiring organizations.
                </span>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                onClick={() => setSelectedApplication(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
