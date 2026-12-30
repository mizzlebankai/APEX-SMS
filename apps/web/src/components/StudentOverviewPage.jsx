import { useEffect, useMemo, useState } from 'react'
import { supabaseClient } from '../lib/supabase.js'
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SelectField,
  StatCard,
  StatusBadge,
} from './ui.jsx'
import { formatDisplayValue } from '../lib/formatDisplayValue.js'
import './StudentOverviewPage.css'

function contextKey(context) {
  return `${context.school_id}:${context.student_id}`
}

function formatDate(value) {
  if (!value) return 'Date unavailable'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime())
    ? 'Date unavailable'
    : parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function profileName(profile) {
  return [profile?.first_name, profile?.middle_name, profile?.last_name]
    .filter(Boolean)
    .join(' ')
}

function messageFor(error) {
  if (error?.code === '42501') {
    return 'You do not have permission to view this learner information. Contact the school office if you believe this is incorrect.'
  }
  return error?.message || 'The learner dashboard could not be loaded.'
}

function StudentOverviewPage({ contexts, userName, onNavigate }) {
  const [selectedContextKey, setSelectedContextKey] = useState('')
  const [reloadToken, setReloadToken] = useState(0)
  const [dashboardResult, setDashboardResult] = useState({
    contextKey: '',
    reloadToken: -1,
    snapshot: null,
    error: '',
  })
  const contextOptions = useMemo(
    () => contexts.map((context) => ({
      value: contextKey(context),
      label: `${context.student_first_name} ${context.student_last_name} · ${context.school_name}`,
    })),
    [contexts],
  )
  const selectedContext = contexts.find((context) => contextKey(context) === selectedContextKey)
    || contexts[0]
  const activeContextKey = selectedContext ? contextKey(selectedContext) : ''
  const selectedSchoolId = selectedContext?.school_id || ''
  const selectedStudentId = selectedContext?.student_id || ''
  const currentDashboardResult = dashboardResult.contextKey === activeContextKey
    && dashboardResult.reloadToken === reloadToken
    ? dashboardResult
    : null
  const snapshot = currentDashboardResult?.snapshot
  const error = currentDashboardResult?.error || ''
  const isLoading = Boolean(selectedContext)
    && (!currentDashboardResult || Boolean(supabaseClient && !snapshot && !error))

  useEffect(() => {
    let active = true
    if (!selectedSchoolId || !selectedStudentId || !supabaseClient) return () => { active = false }

    async function loadDashboard() {
      try {
        const [profileResult, periodsResult, announcementsResult, notificationsResult] = await Promise.all([
          supabaseClient.rpc('get_portal_learner_summary', {
            p_school_id: selectedSchoolId,
            p_student_id: selectedStudentId,
          }),
          supabaseClient.rpc('list_student_report_periods', {
            p_school_id: selectedSchoolId,
            p_student_id: selectedStudentId,
          }),
          supabaseClient.rpc('list_portal_announcements', { p_school_id: selectedSchoolId }),
          supabaseClient.rpc('list_my_notifications', { p_school_id: selectedSchoolId }),
        ])
        if (profileResult.error) throw profileResult.error
        if (periodsResult.error) throw periodsResult.error

        const periods = periodsResult.data || []
        const period = periods[0]
        let attendance = null
        let reportRows = []
        let attendanceError = ''
        let resultsError = ''
        if (period) {
          const [attendanceResult, reportResult] = await Promise.all([
            supabaseClient.rpc('get_student_term_attendance', {
              p_school_id: selectedSchoolId,
              p_academic_year_id: period.academic_year_id,
              p_academic_term_id: period.academic_term_id,
              p_student_id: selectedStudentId,
            }),
            supabaseClient.rpc('get_student_report_card', {
              p_school_id: selectedSchoolId,
              p_academic_year_id: period.academic_year_id,
              p_academic_term_id: period.academic_term_id,
              p_student_id: selectedStudentId,
            }),
          ])
          attendanceError = attendanceResult.error ? messageFor(attendanceResult.error) : ''
          attendance = attendanceResult.data?.[0] || null
          resultsError = reportResult.error ? messageFor(reportResult.error) : ''
          reportRows = reportResult.data || []
        }

        if (active) {
          setDashboardResult({
            contextKey: activeContextKey,
            reloadToken,
            snapshot: {
              profile: profileResult.data?.[0] || null,
              period,
              attendance,
              attendanceError,
              reportRows,
              resultsError,
              announcements: announcementsResult.error ? [] : announcementsResult.data || [],
              announcementsError: announcementsResult.error ? messageFor(announcementsResult.error) : '',
              notifications: notificationsResult.error ? [] : notificationsResult.data || [],
              notificationsError: notificationsResult.error ? messageFor(notificationsResult.error) : '',
            },
            error: '',
          })
        }
      } catch (requestError) {
        if (active) {
          setDashboardResult({
            contextKey: activeContextKey,
            reloadToken,
            snapshot: null,
            error: messageFor(requestError),
          })
        }
      }
    }

    loadDashboard()
    return () => { active = false }
  }, [selectedSchoolId, selectedStudentId, activeContextKey, reloadToken])

  const profile = snapshot?.profile
  const reportRows = snapshot?.reportRows || []
  const attendance = snapshot?.attendance
  const guardians = Array.isArray(profile?.guardian_contacts) ? profile.guardian_contacts : []
  const name = profileName(profile) || selectedContext?.student_first_name || 'learner'
  const greetingName = selectedContext?.relationship === 'guardian'
    ? selectedContext.guardian_name || userName || 'family'
    : profile?.first_name || selectedContext?.student_first_name || userName || 'learner'
  const average = reportRows.length
    ? reportRows.reduce((total, row) => total + Number(row.score || 0), 0) / reportRows.length
    : null
  const grades = [...new Set(reportRows.map((row) => row.grade).filter(Boolean))]
  const attendanceDescription = snapshot?.attendanceError
    || (attendance?.recorded_count > 0
      ? `${attendance.absent_count} absent · ${attendance.late_count} late · ${attendance.excused_count} excused`
      : 'No finalized attendance recorded yet')
  const attendanceValue = attendance?.recorded_count > 0
    ? `${attendance.present_count}/${attendance.recorded_count} days`
    : 'Not recorded'

  function navigate(tab) {
    onNavigate('portals-communication', tab)
  }

  if (!selectedContext) {
    return (
      <EmptyState
        title="No linked learner is available"
        description="Ask the school office to confirm your learner or guardian portal link."
      />
    )
  }
  if (!supabaseClient) {
    return (
      <ErrorState
        title="Learner dashboard unavailable"
        error="Supabase is not configured."
      />
    )
  }
  if (isLoading) {
    return <LoadingState className="student-overview-loading" message="Loading learner dashboard" />
  }
  if (error) {
    return (
      <ErrorState
        title="Learner dashboard unavailable"
        error={error}
        onRetry={() => setReloadToken((token) => token + 1)}
      />
    )
  }
  if (!snapshot?.profile) {
    return (
      <EmptyState
        title="No linked learner profile"
        description="Ask the school office to confirm your learner or guardian portal link."
      />
    )
  }

  return (
    <div className="student-overview">
      <PageHeader
        eyebrow="Student and family portal"
        title={`Welcome back, ${greetingName}`}
        description="Your learner's school information, attendance, results, and school updates."
        metadata={[
          { label: 'School', value: profile.school_name || selectedContext.school_name },
          { label: 'Student number', value: profile.student_number || selectedContext.student_number || 'Not available' },
          { label: 'Academic year · term', value: [profile.academic_year_name, profile.academic_term_name].filter(Boolean).join(' · ') || 'Not available' },
          { label: 'Class', value: [profile.class_level_name, profile.class_stream_name].filter(Boolean).join(' · ') || 'Not enrolled' },
          { label: 'Status', value: <StatusBadge status={profile.student_status} /> },
        ]}
        actions={contexts.length > 1 ? (
          <SelectField
            id="student-overview-learner"
            label="Learner"
            value={contextKey(selectedContext)}
            onChange={(event) => setSelectedContextKey(event.target.value)}
            options={contextOptions}
          />
        ) : null}
      />

      <div className="ui-stat-grid" aria-label="Learner summary">
        <StatCard
          title="Attendance"
          value={attendanceValue}
          description={attendanceDescription}
          status={snapshot.attendanceError ? 'Unavailable' : attendance?.recorded_count > 0 ? 'Recorded' : 'No data'}
          onClick={() => navigate('attendance')}
        />
        <StatCard
          title="Latest results"
          value={average === null ? 'Not published' : `${average.toFixed(1)}%`}
          description={average === null
            ? snapshot.resultsError || 'No published report card is available for this term.'
            : `${grades.length ? grades.join(', ') : 'Published'} · ${reportRows.length} subject${reportRows.length === 1 ? '' : 's'}`}
          status={snapshot.resultsError ? 'Unavailable' : average === null ? 'Pending' : 'Published'}
          onClick={() => navigate('results')}
        />
        <StatCard
          title="Timetable and upcoming items"
          value="Upcoming items"
          description="Open the learner timetable and school events."
          status="View timetable"
          onClick={() => navigate('timetable')}
        />
      </div>

      <Card className="student-profile-card">
        <div className="student-overview-section-heading">
          <div>
            <p className="ui-page-eyebrow">LEARNER PROFILE</p>
            <h2>{name}</h2>
          </div>
          <Button variant="secondary" onClick={() => navigate('profile')}>View full profile</Button>
        </div>
        <dl className="student-profile-details">
          <div><dt>Student number</dt><dd>{profile.student_number || 'Not available'}</dd></div>
          <div><dt>Class / stream</dt><dd>{[profile.class_level_name, profile.class_stream_name].filter(Boolean).join(' · ') || 'Not enrolled'}</dd></div>
          <div><dt>Enrolment status</dt><dd><StatusBadge status={profile.enrollment_status} /></dd></div>
          <div><dt>School</dt><dd>{profile.school_name || selectedContext.school_name}</dd></div>
          <div><dt>Academic year / term</dt><dd>{[profile.academic_year_name, profile.academic_term_name].filter(Boolean).join(' · ') || 'Not available'}</dd></div>
          {guardians.length > 0 && (
            <div className="student-profile-guardian">
              <dt>Guardian contacts</dt>
              <dd>{guardians.map((guardian) => `${guardian.name} · ${formatDisplayValue(guardian.relationship)}${guardian.phone ? ` · ${guardian.phone}` : ''}`).join(' / ')}</dd>
            </div>
          )}
        </dl>
      </Card>

      <div className="student-overview-updates">
        <Card className="student-overview-list-card">
          <div className="student-overview-section-heading">
            <div><p className="ui-page-eyebrow">SCHOOL UPDATES</p><h2>Recent announcements</h2></div>
            <Button variant="quiet" onClick={() => navigate('announcements')}>View all</Button>
          </div>
          {snapshot.announcementsError ? (
            <ErrorState title="Announcements unavailable" error={snapshot.announcementsError} onRetry={() => setReloadToken((token) => token + 1)} />
          ) : snapshot.announcements.length === 0 ? (
            <EmptyState title="No announcements yet" description="New school announcements will appear here." />
          ) : (
            <ul className="student-overview-list">
              {snapshot.announcements.slice(0, 3).map((announcement) => (
                <li key={announcement.id}>
                  <div className="student-overview-list-copy">
                    <strong>{announcement.title}</strong>
                    <span>{formatDisplayValue(announcement.audience_type)} · {formatDate(announcement.published_at || announcement.created_at)}</span>
                  </div>
                  <StatusBadge status={announcement.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="student-overview-list-card">
          <div className="student-overview-section-heading">
            <div><p className="ui-page-eyebrow">YOUR INBOX</p><h2>Recent notifications</h2></div>
            <Button variant="quiet" onClick={() => navigate('notifications')}>View all</Button>
          </div>
          {snapshot.notificationsError ? (
            <ErrorState title="Notifications unavailable" error={snapshot.notificationsError} onRetry={() => setReloadToken((token) => token + 1)} />
          ) : snapshot.notifications.length === 0 ? (
            <EmptyState title="No notifications yet" description="Your personal school messages will appear here." />
          ) : (
            <ul className="student-overview-list">
              {snapshot.notifications.slice(0, 3).map((notification) => (
                <li key={notification.id}>
                  <div className="student-overview-list-copy">
                    <strong>{notification.title}</strong>
                    <span>{formatDisplayValue(notification.channel)} · {formatDate(notification.created_at)}</span>
                  </div>
                  <StatusBadge status={notification.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

export default StudentOverviewPage
