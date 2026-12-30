import { useEffect, useRef, useState } from 'react'
import { Badge, Card, FilterBar, SelectField, Tabs } from './ui.jsx'
import SchoolSetup from './SchoolSetup.jsx'
import AdmissionsLearners from './AdmissionsLearners.jsx'
import StaffAcademics from './StaffAcademics.jsx'
import Attendance from './Attendance.jsx'
import FeesPayments from './FeesPayments.jsx'
import AssessmentsResults from './AssessmentsResults.jsx'
import PortalsCommunication from './PortalsCommunication.jsx'
import StudentOverviewPage from './StudentOverviewPage.jsx'
import Reports from './Reports.jsx'
import { supabaseClient } from '../lib/supabase.js'
import { apiUrl } from '../lib/api.js'

const navigationGroups = [
  {
    label: 'Workspace',
    items: [{ id: 'overview', label: 'Overview', available: true }],
  },
  {
    label: 'Administration',
    items: [
      { id: 'school-setup', label: 'School setup', requiresSchoolManagement: true },
      { id: 'people', label: 'People and roles', requiresMemberManagement: true },
      { id: 'academics', label: 'Academic setup', requiresSchoolManagement: true },
      { id: 'admissions', label: 'Admissions and learners', requiresAdmissionAccess: true },
      { id: 'staff-academics', label: 'Staff and academics', requiresStaffAcademicsAccess: true },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'attendance', label: 'Attendance', requiresAttendanceAccess: true },
      { id: 'finance', label: 'Fees and payments', requiresFinanceAccess: true },
      { id: 'assessments-results', label: 'Assessments and results', requiresAssessmentsAccess: true },
      { id: 'portals-communication', label: 'Portals and communication' },
      { id: 'reports', label: 'Reports', requiresReportsAccess: true },
    ],
  },
]

const accessChecks = [
  { id: 'sign-in', label: 'Supabase sign-in', status: 'Confirmed', tone: 'success' },
  { id: 'api-session', label: 'API session verification', status: 'Confirmed', tone: 'success' },
  { id: 'rls', label: 'Cross-school RLS tests', status: 'Passed in CI', tone: 'success' },
  { id: 'recovery', label: 'Password recovery', status: 'Confirmed', tone: 'success' },
]

function WorkspaceHome({ userEmail, userName, userId, accessToken, authError, onSignOut }) {
  const [apiStatus, setApiStatus] = useState('Checking API')
  const [schoolAccess, setSchoolAccess] = useState({
    isLoading: true,
    isPlatformAdmin: false,
    manageableSchoolIds: [],
    manageableMemberSchoolIds: [],
    viewableAdmissionSchoolIds: [],
    manageableAdmissionSchoolIds: [],
    viewableStaffAcademicsSchoolIds: [],
    manageableStaffSchoolIds: [],
    manageableAcademicSchoolIds: [],
    manageableTimetableSchoolIds: [],
    viewableAttendanceSchoolIds: [],
    manageableAttendanceSchoolIds: [],
    correctAttendanceSchoolIds: [],
    reportAttendanceSchoolIds: [],
    viewableFinanceSchoolIds: [],
    manageableFinanceSchoolIds: [],
    adjustableFinanceSchoolIds: [],
    reversibleFinanceSchoolIds: [],
    viewableAssessmentSchoolIds: [],
    manageableAssessmentSchoolIds: [],
    entryAssessmentSchoolIds: [],
    reviewAssessmentSchoolIds: [],
    publishAssessmentSchoolIds: [],
    reportAssessmentSchoolIds: [],
    viewablePortalSchoolIds: [],
    manageablePortalSchoolIds: [],
    publishPortalSchoolIds: [],
    notificationPortalSchoolIds: [],
    viewableReportSchoolIds: [],
    viewableAuditSchoolIds: [],
    linkedPortalContextCount: 0,
    portalContexts: [],
    error: '',
  })
  const [activeSection, setActiveSection] = useState('overview')
  const [activeTab, setActiveTab] = useState('workspace')
  const [portalInitialTab, setPortalInitialTab] = useState('portal')
  const [accessFilter, setAccessFilter] = useState('all')
  const [isNavigationOpen, setIsNavigationOpen] = useState(false)
  const [theme, setTheme] = useState(
    () => (window.localStorage.getItem('sms-theme') === 'dark' ? 'dark' : 'light'),
  )
  const mobileMenuButtonRef = useRef(null)
  const sidebarRef = useRef(null)
  const canManageSchools =
    schoolAccess.isPlatformAdmin || schoolAccess.manageableSchoolIds.length > 0
  const canManageMembers = schoolAccess.manageableSchoolIds.some((schoolId) =>
    schoolAccess.manageableMemberSchoolIds.includes(schoolId),
  )
  const canReadAdmissions = schoolAccess.viewableAdmissionSchoolIds.length > 0
  const canReadStaffAcademics = schoolAccess.viewableStaffAcademicsSchoolIds.length > 0
  const canReadAttendance = schoolAccess.viewableAttendanceSchoolIds.length > 0
  const canReadFinance = schoolAccess.viewableFinanceSchoolIds.length > 0
  const canReadAssessments = schoolAccess.viewableAssessmentSchoolIds.length > 0
  const canReadReports = schoolAccess.viewableReportSchoolIds.length > 0
  const canReadPortals = schoolAccess.viewablePortalSchoolIds.length > 0
  const canViewPortal = canReadPortals || schoolAccess.linkedPortalContextCount > 0
  const isSchoolAdministrator = canManageSchools || canManageMembers
  const isTeacher = !isSchoolAdministrator
    && (canReadStaffAcademics || canReadAttendance || canReadAssessments)
  const isPortalUser = !isSchoolAdministrator && !isTeacher
    && schoolAccess.linkedPortalContextCount > 0
  const activePortalContext = schoolAccess.portalContexts[0]
  const portalRoleLabel = schoolAccess.portalContexts.some((context) => context.relationship === 'guardian')
    ? schoolAccess.portalContexts.some((context) => context.relationship === 'learner')
      ? 'Learner and guardian'
      : 'Guardian'
    : 'Learner'
  const signedInName = userName?.trim()
    || activePortalContext?.guardian_name
    || [activePortalContext?.student_first_name, activePortalContext?.student_last_name].filter(Boolean).join(' ')
    || userEmail?.split('@')[0]
    || 'Account'
  const userInitials = signedInName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  const workspaceRoleTitle = schoolAccess.isPlatformAdmin
    ? 'Platform administrator'
    : isSchoolAdministrator
      ? 'School administration'
      : isTeacher
        ? 'Teacher workspace'
        : isPortalUser
          ? 'Student and family portal'
          : 'School workspace'

  const availableNavigationGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.requiresSchoolManagement) return canManageSchools
        if (item.requiresMemberManagement) return canManageMembers
        if (item.requiresAdmissionAccess) return canReadAdmissions
        if (item.requiresStaffAcademicsAccess) return canReadStaffAcademics
        if (item.requiresAttendanceAccess) return canReadAttendance
        if (item.requiresFinanceAccess) return canReadFinance
        if (item.requiresAssessmentsAccess) return canReadAssessments
        if (item.requiresReportsAccess) return canReadReports
        if (item.id === 'portals-communication') return canViewPortal
        return Boolean(item.available)
      }),
    }))
    .filter((group) => group.items.length > 0)

  const activeItem = availableNavigationGroups
    .flatMap((group) => group.items)
    .find((item) => item.id === activeSection)

  const resolvedAccessChecks = accessChecks.map((check) => {
    if (check.id !== 'api-session') return check

    if (apiStatus === 'API session verified') {
      return { ...check, status: 'Confirmed', tone: 'success' }
    }

    if (apiStatus === 'API session rejected' || apiStatus === 'API identity mismatch') {
      return { ...check, status: 'Failed', tone: 'danger' }
    }

    if (apiStatus === 'Auth verification unavailable' || apiStatus === 'API unavailable') {
      return { ...check, status: 'Unavailable', tone: 'danger' }
    }

    return check
  })

  useEffect(() => {
    let active = true

    async function verifyApiSession() {
      try {
        const healthResponse = await fetch(apiUrl('/api/health'))
        if (!healthResponse.ok) {
          throw new Error(`API returned ${healthResponse.status}`)
        }
        const health = await healthResponse.json()
        if (health.status !== 'ok') {
          if (active) setApiStatus('Unexpected API response')
          return
        }

        const sessionResponse = await fetch(apiUrl('/api/me'), {
          cache: 'no-store',
          headers: { authorization: `Bearer ${accessToken}` },
        })
        if (!sessionResponse.ok) {
          if (active) {
            setApiStatus(
              sessionResponse.status === 401
                ? 'API session rejected'
                : 'Auth verification unavailable',
            )
          }
          return
        }

        const { user } = await sessionResponse.json()
        if (active) {
          setApiStatus(user?.id === userId ? 'API session verified' : 'API identity mismatch')
        }
      } catch {
        if (active) setApiStatus('API unavailable')
      }
    }

    verifyApiSession()

    return () => {
      active = false
    }
  }, [accessToken, userId])

  useEffect(() => {
    let active = true

    async function loadSchoolAccess() {
      if (!supabaseClient) {
        setSchoolAccess({
          isLoading: false,
          isPlatformAdmin: false,
          manageableSchoolIds: [],
          manageableMemberSchoolIds: [],
          viewableAdmissionSchoolIds: [],
          manageableAdmissionSchoolIds: [],
          viewableStaffAcademicsSchoolIds: [],
          manageableStaffSchoolIds: [],
          manageableAcademicSchoolIds: [],
          manageableTimetableSchoolIds: [],
          viewableAttendanceSchoolIds: [],
          manageableAttendanceSchoolIds: [],
          correctAttendanceSchoolIds: [],
          reportAttendanceSchoolIds: [],
          viewableFinanceSchoolIds: [],
          manageableFinanceSchoolIds: [],
          adjustableFinanceSchoolIds: [],
          reversibleFinanceSchoolIds: [],
          viewableAssessmentSchoolIds: [],
          manageableAssessmentSchoolIds: [],
          entryAssessmentSchoolIds: [],
          reviewAssessmentSchoolIds: [],
          publishAssessmentSchoolIds: [],
          reportAssessmentSchoolIds: [],
          viewablePortalSchoolIds: [],
          manageablePortalSchoolIds: [],
          publishPortalSchoolIds: [],
          notificationPortalSchoolIds: [],
          viewableReportSchoolIds: [],
          viewableAuditSchoolIds: [],
          linkedPortalContextCount: 0,
          portalContexts: [],
          error: 'Supabase is not configured.',
        })
        return
      }

      try {
        const { data: isPlatformAdmin, error: platformAdminError } =
          await supabaseClient.rpc('is_platform_admin')
        if (platformAdminError) throw platformAdminError

        const { data: memberships, error: membershipsError } = await supabaseClient
          .from('school_members')
          .select('school_id')
          .eq('user_id', userId)
          .eq('status', 'active')
        if (membershipsError) throw membershipsError
        const { data: portalContexts, error: portalContextError } =
          await supabaseClient.rpc('list_portal_context')
        if (portalContextError) throw portalContextError

        let allSchoolIds = []
        if (isPlatformAdmin) {
          const { data: allSchools, error: allSchoolsError } = await supabaseClient
            .from('schools')
            .select('id')
          if (allSchoolsError) throw allSchoolsError
          allSchoolIds = allSchools.map((school) => school.id)
        }

        const manageableSchoolIds = []
        const manageableMemberSchoolIds = []
        const viewableAdmissionSchoolIds = []
        const manageableAdmissionSchoolIds = []
        const viewableStaffAcademicsSchoolIds = []
        const manageableStaffSchoolIds = []
        const manageableAcademicSchoolIds = []
        const manageableTimetableSchoolIds = []
        const viewableAttendanceSchoolIds = []
        const manageableAttendanceSchoolIds = []
        const correctAttendanceSchoolIds = []
        const reportAttendanceSchoolIds = []
        const viewableFinanceSchoolIds = []
        const manageableFinanceSchoolIds = []
        const adjustableFinanceSchoolIds = []
        const reversibleFinanceSchoolIds = []
        const viewableAssessmentSchoolIds = []
        const manageableAssessmentSchoolIds = []
        const entryAssessmentSchoolIds = []
        const reviewAssessmentSchoolIds = []
        const publishAssessmentSchoolIds = []
        const reportAssessmentSchoolIds = []
        const viewablePortalSchoolIds = []
        const manageablePortalSchoolIds = []
        const publishPortalSchoolIds = []
        const notificationPortalSchoolIds = []
        const viewableReportSchoolIds = []
        const viewableAuditSchoolIds = []
        for (const membership of memberships) {
          const [
            schoolPermission,
            memberPermission,
            admissionsManage,
            admissionsRead,
            staffRead,
            staffManage,
            academicsRead,
            academicsManage,
            timetableRead,
            timetableManage,
            hasTeachingAssignment,
            attendanceRead,
            attendanceEntry,
            attendanceCorrect,
            attendanceReport,
            financeRead,
            financeManage,
            financeAdjust,
            financeReverse,
            assessmentsRead,
            assessmentsManage,
            assessmentsEnter,
            assessmentsReview,
            assessmentsPublish,
            assessmentsReport,
            portalsRead,
            portalsManage,
            portalsPublish,
            notificationsManage,
            reportsRead,
            auditRead,
          ] = await Promise.all([
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'school.manage',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'members.manage',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'admissions.manage',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'admissions.read',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'staff.read',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'staff.manage',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'academics.read',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'academics.manage',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'timetable.read',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'timetable.manage',
            }),
            supabaseClient.rpc('has_teaching_assignment', {
              p_school_id: membership.school_id,
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'attendance.read',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'attendance.entry',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'attendance.correct',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'attendance.report',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'finance.read',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'finance.manage',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'finance.adjust',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'finance.reverse',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'assessments.read',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'assessments.manage',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'assessments.enter',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'assessments.review',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'assessments.publish',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'assessments.report',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'portals.read',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'portals.manage',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'portals.publish',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'notifications.manage',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'reports.read',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'audit.read',
            }),
          ])
          const results = [
            schoolPermission, memberPermission, admissionsManage, admissionsRead,
            staffRead, staffManage, academicsRead, academicsManage,
            timetableRead, timetableManage, hasTeachingAssignment,
            attendanceRead, attendanceEntry, attendanceCorrect, attendanceReport,
            financeRead, financeManage, financeAdjust, financeReverse,
            assessmentsRead, assessmentsManage, assessmentsEnter, assessmentsReview,
            assessmentsPublish, assessmentsReport,
            portalsRead, portalsManage, portalsPublish, notificationsManage,
            reportsRead, auditRead,
          ]
          const permissionError = results.find((result) => result.error)
          if (permissionError) throw permissionError.error
          if (schoolPermission.data) manageableSchoolIds.push(membership.school_id)
          if (memberPermission.data) manageableMemberSchoolIds.push(membership.school_id)
          if (admissionsManage.data || schoolPermission.data) {
            manageableAdmissionSchoolIds.push(membership.school_id)
          }
          if (admissionsManage.data || admissionsRead.data || schoolPermission.data) {
            viewableAdmissionSchoolIds.push(membership.school_id)
          }
          if (
            staffRead.data || staffManage.data || academicsRead.data || academicsManage.data
            || timetableRead.data || timetableManage.data || hasTeachingAssignment.data
          ) {
            viewableStaffAcademicsSchoolIds.push(membership.school_id)
          }
          if (staffManage.data) manageableStaffSchoolIds.push(membership.school_id)
          if (academicsManage.data) manageableAcademicSchoolIds.push(membership.school_id)
          if (timetableManage.data) manageableTimetableSchoolIds.push(membership.school_id)
          if (
            attendanceRead.data || attendanceEntry.data || attendanceCorrect.data
            || attendanceReport.data || hasTeachingAssignment.data
          ) {
            viewableAttendanceSchoolIds.push(membership.school_id)
          }
          if (attendanceEntry.data || attendanceCorrect.data || schoolPermission.data) {
            manageableAttendanceSchoolIds.push(membership.school_id)
          }
          if (attendanceCorrect.data || schoolPermission.data) {
            correctAttendanceSchoolIds.push(membership.school_id)
          }
          if (attendanceReport.data || attendanceCorrect.data || schoolPermission.data) {
            reportAttendanceSchoolIds.push(membership.school_id)
          }
          if (
            financeRead.data || financeManage.data || financeAdjust.data
            || financeReverse.data || schoolPermission.data
          ) {
            viewableFinanceSchoolIds.push(membership.school_id)
          }
          if (financeManage.data || schoolPermission.data) {
            manageableFinanceSchoolIds.push(membership.school_id)
          }
          if (financeAdjust.data || financeManage.data || schoolPermission.data) {
            adjustableFinanceSchoolIds.push(membership.school_id)
          }
          if (financeReverse.data || schoolPermission.data) {
            reversibleFinanceSchoolIds.push(membership.school_id)
          }
          if (
            assessmentsRead.data || assessmentsManage.data || assessmentsEnter.data
            || assessmentsReview.data || assessmentsPublish.data || assessmentsReport.data
            || hasTeachingAssignment.data
          ) {
            viewableAssessmentSchoolIds.push(membership.school_id)
          }
          if (assessmentsManage.data || schoolPermission.data) {
            manageableAssessmentSchoolIds.push(membership.school_id)
          }
          if (assessmentsEnter.data || assessmentsManage.data || schoolPermission.data
            || hasTeachingAssignment.data) {
            entryAssessmentSchoolIds.push(membership.school_id)
          }
          if (assessmentsReview.data || schoolPermission.data) {
            reviewAssessmentSchoolIds.push(membership.school_id)
          }
          if (assessmentsPublish.data || schoolPermission.data) {
            publishAssessmentSchoolIds.push(membership.school_id)
          }
          if (
            assessmentsReport.data || assessmentsRead.data || assessmentsReview.data
            || assessmentsPublish.data || schoolPermission.data || hasTeachingAssignment.data
          ) {
            reportAssessmentSchoolIds.push(membership.school_id)
          }
          if (portalsRead.data || portalsManage.data || portalsPublish.data || schoolPermission.data) {
            viewablePortalSchoolIds.push(membership.school_id)
          }
          if (portalsManage.data || schoolPermission.data) {
            manageablePortalSchoolIds.push(membership.school_id)
          }
          if (portalsPublish.data || schoolPermission.data) {
            publishPortalSchoolIds.push(membership.school_id)
          }
          if (notificationsManage.data || schoolPermission.data) {
            notificationPortalSchoolIds.push(membership.school_id)
          }
          if (reportsRead.data || auditRead.data || schoolPermission.data) {
            viewableReportSchoolIds.push(membership.school_id)
          }
          if (auditRead.data || schoolPermission.data) {
            viewableAuditSchoolIds.push(membership.school_id)
          }
        }

        if (isPlatformAdmin) {
          for (const schoolId of allSchoolIds) {
            if (!manageableSchoolIds.includes(schoolId)) manageableSchoolIds.push(schoolId)
            if (!manageableMemberSchoolIds.includes(schoolId)) manageableMemberSchoolIds.push(schoolId)
          }
        }

        if (active) {
          setSchoolAccess({
            isLoading: false,
            isPlatformAdmin,
            manageableSchoolIds,
            manageableMemberSchoolIds,
            viewableAdmissionSchoolIds,
            manageableAdmissionSchoolIds,
            viewableStaffAcademicsSchoolIds,
            manageableStaffSchoolIds,
            manageableAcademicSchoolIds,
            manageableTimetableSchoolIds,
            viewableAttendanceSchoolIds,
            manageableAttendanceSchoolIds,
            correctAttendanceSchoolIds,
            reportAttendanceSchoolIds,
            viewableFinanceSchoolIds,
            manageableFinanceSchoolIds,
            adjustableFinanceSchoolIds,
            reversibleFinanceSchoolIds,
            viewableAssessmentSchoolIds,
            manageableAssessmentSchoolIds,
            entryAssessmentSchoolIds,
            reviewAssessmentSchoolIds,
            publishAssessmentSchoolIds,
            reportAssessmentSchoolIds,
            viewablePortalSchoolIds,
            manageablePortalSchoolIds,
            publishPortalSchoolIds,
            notificationPortalSchoolIds,
            viewableReportSchoolIds,
            viewableAuditSchoolIds,
            linkedPortalContextCount: portalContexts.length,
            portalContexts,
            error: '',
          })
        }
      } catch (error) {
        if (active) {
          setSchoolAccess({
            isLoading: false,
            isPlatformAdmin: false,
            manageableSchoolIds: [],
            manageableMemberSchoolIds: [],
            viewableAdmissionSchoolIds: [],
            manageableAdmissionSchoolIds: [],
            viewableStaffAcademicsSchoolIds: [],
            manageableStaffSchoolIds: [],
            manageableAcademicSchoolIds: [],
            manageableTimetableSchoolIds: [],
            viewableAttendanceSchoolIds: [],
            manageableAttendanceSchoolIds: [],
            correctAttendanceSchoolIds: [],
            reportAttendanceSchoolIds: [],
            viewableFinanceSchoolIds: [],
            manageableFinanceSchoolIds: [],
            adjustableFinanceSchoolIds: [],
            reversibleFinanceSchoolIds: [],
            viewableAssessmentSchoolIds: [],
            manageableAssessmentSchoolIds: [],
            entryAssessmentSchoolIds: [],
            reviewAssessmentSchoolIds: [],
            publishAssessmentSchoolIds: [],
            reportAssessmentSchoolIds: [],
            viewablePortalSchoolIds: [],
            manageablePortalSchoolIds: [],
            publishPortalSchoolIds: [],
            notificationPortalSchoolIds: [],
            viewableReportSchoolIds: [],
            viewableAuditSchoolIds: [],
            linkedPortalContextCount: 0,
            portalContexts: [],
            error: error instanceof Error ? error.message : 'Unable to verify school permissions.',
          })
        }
      }
    }

    loadSchoolAccess()
    return () => {
      active = false
    }
  }, [userId])

  useEffect(() => {
    window.localStorage.setItem('sms-theme', theme)
  }, [theme])

  useEffect(() => {
    if (!isNavigationOpen) return undefined

    const sidebar = sidebarRef.current
    const focusableElements = sidebar?.querySelectorAll(
      'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])',
    )
    focusableElements?.[0]?.focus()

    function handleNavigationKeyDown(event) {
      if (event.key === 'Escape') {
        closeNavigation()
        return
      }

      if (event.key !== 'Tab' || !focusableElements?.length) {
        return
      }

      const firstElement = focusableElements[0]
      const lastElement = focusableElements[focusableElements.length - 1]

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault()
        lastElement.focus()
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault()
        firstElement.focus()
      }
    }

    window.addEventListener('keydown', handleNavigationKeyDown)
    return () => window.removeEventListener('keydown', handleNavigationKeyDown)
  }, [isNavigationOpen])

  function closeNavigation() {
    setIsNavigationOpen(false)
    mobileMenuButtonRef.current?.focus()
  }

  function selectSection(section) {
    setActiveSection(section)
    if (isNavigationOpen) {
      closeNavigation()
    }
  }

  function navigateFromOverview(section, tab) {
    if (tab) setPortalInitialTab(tab)
    selectSection(section)
  }

  const isOverview = activeSection === 'overview'
  const filteredAccessChecks = resolvedAccessChecks.filter(
    (check) => accessFilter === 'all' || check.tone === accessFilter,
  )

  return (
    <div
      className={`workspace-shell${isNavigationOpen ? ' is-navigation-open' : ''}`}
      data-theme={theme}
    >
      {isNavigationOpen && (
        <button
          className="sidebar-backdrop"
          type="button"
          aria-label="Close navigation"
          onClick={closeNavigation}
        />
      )}

      <aside
        ref={sidebarRef}
        className="workspace-sidebar"
        id="workspace-navigation"
        role={isNavigationOpen ? 'dialog' : undefined}
        aria-modal={isNavigationOpen || undefined}
        aria-label="Workspace sidebar"
      >
        <div className="workspace-sidebar-header">
          <a className="workspace-brand" href="/" aria-label="APEX LABS workspace overview">
            <img className="brand-mark" src="/apex-labs-logo.jpeg" alt="" />
            <span>
              <strong>APEX LABS</strong>
              <small>School Management</small>
            </span>
          </a>
          {isNavigationOpen && (
            <button
              className="sidebar-close-button"
              type="button"
              aria-label="Close navigation"
              onClick={closeNavigation}
            >
              Close
            </button>
          )}
        </div>

        <div className="workspace-scope">
          <span className="workspace-scope-label">CURRENT WORKSPACE</span>
          <strong>{workspaceRoleTitle}</strong>
          <small>
            {isPortalUser && activePortalContext
              ? `${activePortalContext.school_name} · ${activePortalContext.student_first_name} ${activePortalContext.student_last_name}`
              : isSchoolAdministrator
              ? 'School operations and administration'
              : isTeacher
                ? 'Assigned classes and teaching tools'
                : isPortalUser
                  ? 'Your linked learner information'
                  : 'Your school account'}
          </small>
        </div>

        <nav className="workspace-navigation" aria-label="Main navigation">
          {availableNavigationGroups.map((group) => (
            <div className="navigation-group" key={group.label}>
              <p className="navigation-heading">{group.label}</p>
              {group.items.map((item) => (
                  <button
                    className={`navigation-item${activeSection === item.id ? ' is-active' : ''}`}
                    type="button"
                    key={item.id}
                    aria-current={activeSection === item.id ? 'page' : undefined}
                    onClick={() => selectSection(item.id)}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <img className="sidebar-footer-mark" src="/apex-labs-logo.jpeg" alt="" />
          <span>
            <strong>APEX LABS SMS</strong>
            <small>Secure school workspace</small>
          </span>
        </div>
      </aside>

      <div className="workspace-main">
        <header className="workspace-topbar">
          <div className="topbar-leading">
            <button
              ref={mobileMenuButtonRef}
              className="mobile-menu-button"
              type="button"
              aria-label="Open navigation"
              aria-controls="workspace-navigation"
              aria-expanded={isNavigationOpen}
              onClick={() => setIsNavigationOpen(true)}
            >
              <span aria-hidden="true">Menu</span>
            </button>
            <nav className="breadcrumbs" aria-label="Breadcrumb">
              <button type="button" onClick={() => selectSection('overview')}>
                Workspace
              </button>
              <span className="breadcrumb-separator" aria-hidden="true">/</span>
              <button
                type="button"
                aria-current="page"
                onClick={() => selectSection(activeSection)}
              >
                {activeItem?.label}
              </button>
            </nav>
          </div>

          <div className="topbar-actions">
            <span
              className={`api-status${apiStatus === 'API session verified' ? ' is-online' : ''}`}
              role="status"
              aria-live="polite"
            >
              <span className="status-dot" aria-hidden="true" />
              {apiStatus}
            </span>
            <button
              className="theme-toggle"
              type="button"
              aria-pressed={theme === 'dark'}
              aria-label={`${theme === 'dark' ? 'Dark' : 'Light'} mode is active; switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              <span aria-hidden="true">{theme === 'dark' ? '☾' : '☼'}</span>
              {theme === 'dark' ? 'Dark mode' : 'Light mode'}
            </button>
            <details className="topbar-profile">
              <summary aria-label={`Account menu for ${signedInName}, ${isPortalUser ? portalRoleLabel : workspaceRoleTitle}`}>
                <span className="topbar-avatar" aria-hidden="true">{userInitials}</span>
                <span className="topbar-profile-name">
                  <strong>{signedInName}</strong>
                  <small>{isPortalUser ? portalRoleLabel : workspaceRoleTitle}</small>
                </span>
              </summary>
              <div className="topbar-profile-menu">
                <span>{userEmail}</span>
                <button className="sign-out-button" type="button" onClick={onSignOut}>Sign out</button>
              </div>
            </details>
          </div>
        </header>

        <main className="workspace-content">
          {!(isOverview && isPortalUser) && <div className="page-heading">
            <p className="eyebrow">{workspaceRoleTitle}</p>
            <h1>{isOverview ? workspaceRoleTitle : activeItem?.label}</h1>
            <p>
              {isOverview
                ? isSchoolAdministrator
                  ? 'Manage school operations, people, learning, and reporting from one workspace.'
                  : isTeacher
                    ? 'Your assigned classes and teaching tools are ready here.'
                    : isPortalUser
                      ? 'Your linked learner information, school updates, and notifications are here.'
                      : 'Your school account workspace is ready.'
                : activeSection === 'school-setup'
                  ? 'Configure school identity, academic settings, classes, grading, and staff.'
                  : activeSection === 'admissions'
                    ? 'Capture applicants, manage learner profiles, link guardians, and place students in classes.'
                  : activeSection === 'people'
                    ? 'Manage school members, roles, invitations, and access.'
                    : activeSection === 'academics'
                      ? 'Set the school calendar, class structure, and grading rules.'
                        : activeSection === 'staff-academics'
                          ? 'Manage school staff, curriculum subjects, teaching assignments, and timetables.'
                        : activeSection === 'attendance'
                          ? 'Take assigned-class attendance, review registers, and authorize corrections.'
                          : activeSection === 'finance'
                          ? 'Set fees, issue learner or group invoices, record payments, review receipts, and control reversals.'
                          : activeSection === 'assessments-results'
                            ? 'Configure weighted assessments, enter and approve marks, publish results, and print report cards.'
                          : activeSection === 'portals-communication'
                            ? schoolAccess.manageablePortalSchoolIds.length > 0
                              ? 'View linked learner and guardian portals, publish announcements, and manage notification records.'
                              : 'View your linked learner information, announcements, and notifications.'
                      : `${activeItem?.label} will be available as the foundation milestones are completed.`}
            </p>
          </div>}

          {authError && <div className="workspace-alert" role="alert">{authError}</div>}
          {schoolAccess.error && (
            <div className="workspace-alert" role="alert">
              School permissions could not be verified: {schoolAccess.error}
            </div>
          )}

          {isOverview ? (
            isPortalUser ? (
              <StudentOverviewPage
                contexts={schoolAccess.portalContexts}
                userName={userName}
                onNavigate={navigateFromOverview}
              />
            ) : <Card className="welcome-card">
              <Tabs
                label="Workspace information"
                selectedId={activeTab}
                onChange={setActiveTab}
                tabs={[
                  {
                    id: 'workspace',
                    label: 'Workspace',
                    panel: (
                      <div className="workspace-tab-overview">
                        <div className="welcome-card-copy">
                          <p className="eyebrow">WORKSPACE STATUS</p>
                          <h2 id="welcome-title">
                            {isSchoolAdministrator
                              ? 'Your school is ready to manage.'
                              : isTeacher
                                ? 'Your teaching workspace is ready.'
                                : isPortalUser
                                  ? 'Welcome to your learner portal.'
                                  : "You're signed in."}
                          </h2>
                          <p>
                            {isSchoolAdministrator
                              ? 'Use the sections available to your administrator role to manage your school.'
                              : isTeacher
                                ? 'Open your assigned class tools to take attendance, manage teaching information, and work with results where permitted.'
                                : isPortalUser
                                  ? 'Check your linked learner details, school announcements, and personal notifications.'
                                  : 'Your account is active. Contact your school administrator if you need access to a school workspace.'}
                          </p>
                        </div>
                        <div className="setup-status">
                          <span className="setup-status-icon" aria-hidden="true">1</span>
                          <div>
                            <strong>{isPortalUser ? 'Linked account' : 'Identity and access'}</strong>
                            <span>
                              {isPortalUser
                                ? `${schoolAccess.linkedPortalContextCount} linked learner or guardian view(s) are available to this account.`
                                : 'Your sign-in is confirmed and workspace access is based on your school role.'}
                            </span>
                          </div>
                          <Badge className="status-badge" tone="success">
                            Connected
                          </Badge>
                        </div>
                      </div>
                    ),
                  },
                  ...(isSchoolAdministrator ? [{
                    id: 'access',
                    label: 'Access checks',
                    panel: (
                      <div className="access-checks-panel">
                        <div>
                          <p className="eyebrow">SECURITY VERIFICATION</p>
                          <h2>Access checks</h2>
                          <p>
                            Sign-in has been confirmed. API token forwarding
                            {apiStatus === 'API session verified'
                              ? ' is verified for this session.'
                              : ' verification is in progress.'}{' '}
                            Cross-school RLS tests passed in CI against an isolated
                            Supabase database.
                          </p>
                        </div>
                        <div className="access-check-list">
                          <FilterBar
                            className="access-filter-bar"
                            onClear={accessFilter === 'all' ? undefined : () => setAccessFilter('all')}
                          >
                            <SelectField
                              id="access-status-filter"
                              label="Status"
                              className="ui-filter-select"
                              value={accessFilter}
                              onChange={(event) => setAccessFilter(event.target.value)}
                              options={[
                                { value: 'all', label: 'All statuses' },
                                { value: 'success', label: 'Passed or confirmed' },
                                { value: 'warning', label: 'Pending' },
                                { value: 'danger', label: 'Failed or unavailable' },
                              ]}
                            />
                          </FilterBar>
                          <p className="access-check-count" aria-live="polite">
                            Showing {filteredAccessChecks.length} of {accessChecks.length} checks
                          </p>
                          <div className="access-check-statuses">
                            {filteredAccessChecks.map((check) => (
                              <div key={check.id}>
                                <span>{check.label}</span>
                                <Badge tone={check.tone}>{check.status}</Badge>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ),
                  }] : []),
                ]}
              />
            </Card>
          ) : ['school-setup', 'people', 'academics'].includes(activeSection) ? (
            <SchoolSetup
              key={activeSection}
              userEmail={userEmail}
              accessToken={accessToken}
              isPlatformAdmin={schoolAccess.isPlatformAdmin}
              manageableSchoolIds={schoolAccess.manageableSchoolIds}
              manageableMemberSchoolIds={schoolAccess.manageableMemberSchoolIds}
              initialView={
                activeSection === 'people'
                  ? 'members'
                  : activeSection === 'academics'
                    ? 'academic'
                    : 'profile'
              }
            />
          ) : activeSection === 'admissions' ? (
            <AdmissionsLearners
              key={activeSection}
              viewableSchoolIds={schoolAccess.viewableAdmissionSchoolIds}
              manageableSchoolIds={schoolAccess.manageableAdmissionSchoolIds}
              schoolAdminIds={schoolAccess.manageableSchoolIds}
            />
          ) : activeSection === 'staff-academics' ? (
            <StaffAcademics
              key={activeSection}
              viewableSchoolIds={schoolAccess.viewableStaffAcademicsSchoolIds}
              manageableStaffSchoolIds={schoolAccess.manageableStaffSchoolIds}
              manageableAcademicSchoolIds={schoolAccess.manageableAcademicSchoolIds}
              manageableTimetableSchoolIds={schoolAccess.manageableTimetableSchoolIds}
              schoolAdminIds={schoolAccess.manageableSchoolIds}
            />
          ) : activeSection === 'attendance' ? (
            <Attendance
              key={activeSection}
              viewableSchoolIds={schoolAccess.viewableAttendanceSchoolIds}
              entrySchoolIds={schoolAccess.manageableAttendanceSchoolIds}
              correctionSchoolIds={schoolAccess.correctAttendanceSchoolIds}
              reportSchoolIds={schoolAccess.reportAttendanceSchoolIds}
            />
          ) : activeSection === 'finance' ? (
            <FeesPayments
              key={activeSection}
              viewableSchoolIds={schoolAccess.viewableFinanceSchoolIds}
              manageableSchoolIds={schoolAccess.manageableFinanceSchoolIds}
              adjustableSchoolIds={schoolAccess.adjustableFinanceSchoolIds}
              reversibleSchoolIds={schoolAccess.reversibleFinanceSchoolIds}
            />
          ) : activeSection === 'assessments-results' ? (
            <AssessmentsResults
              key={activeSection}
              viewableSchoolIds={schoolAccess.viewableAssessmentSchoolIds}
              manageableSchoolIds={schoolAccess.manageableAssessmentSchoolIds}
              entrySchoolIds={schoolAccess.entryAssessmentSchoolIds}
              reviewSchoolIds={schoolAccess.reviewAssessmentSchoolIds}
              publishSchoolIds={schoolAccess.publishAssessmentSchoolIds}
              reportSchoolIds={schoolAccess.reportAssessmentSchoolIds}
            />
          ) : activeSection === 'portals-communication' ? (
            <PortalsCommunication
              key={activeSection}
              viewableSchoolIds={schoolAccess.viewablePortalSchoolIds}
              manageableSchoolIds={schoolAccess.manageablePortalSchoolIds}
              publishSchoolIds={schoolAccess.publishPortalSchoolIds}
              notificationSchoolIds={schoolAccess.notificationPortalSchoolIds}
              accessToken={accessToken}
              initialTab={portalInitialTab}
            />
          ) : activeSection === 'reports' ? (
            <Reports
              key={activeSection}
              viewableSchoolIds={schoolAccess.viewableReportSchoolIds}
            />
          ) : (
            <section className="coming-soon-card" aria-labelledby="coming-soon-title">
              <img className="coming-soon-mark" src="/apex-labs-logo.jpeg" alt="" />
              <h2 id="coming-soon-title">This section is coming soon</h2>
              <p>
                The shared workspace foundation is in progress. This section
                will be enabled when its milestone is ready.
              </p>
            </section>
          )}

          <footer className="workspace-footer">
            <span>APEX LABS SMS</span>
            <span>© 2026 APEX LABS</span>
          </footer>
        </main>
      </div>
    </div>
  )
}

export default WorkspaceHome
