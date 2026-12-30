import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabaseClient } from '../lib/supabase.js'
import { apiUrl } from '../lib/api.js'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Feedback,
  Field,
  LoadingState,
  SelectField,
  StatusBadge,
  Tabs,
} from './ui.jsx'
import { formatDisplayValue } from '../lib/formatDisplayValue.js'
import './PortalsCommunication.css'

function messageFor(error, action) {
  if (error?.code === '42501') {
    return `${action}: You do not have permission to view this information.`
  }
  return `${action}: ${error.message}`
}

function portalContextKey(context) {
  return `${context.school_id}:${context.student_id}`
}

function PortalsCommunication({
  viewableSchoolIds,
  manageableSchoolIds,
  publishSchoolIds,
  notificationSchoolIds,
  accessToken,
  initialTab = 'portal',
}) {
  const viewableIds = useMemo(() => [...viewableSchoolIds], [viewableSchoolIds])
  const manageableIds = useMemo(() => [...manageableSchoolIds], [manageableSchoolIds])
  const publishIds = useMemo(() => [...publishSchoolIds], [publishSchoolIds])
  const notificationIds = useMemo(() => [...notificationSchoolIds], [notificationSchoolIds])
  const [activeTab, setActiveTab] = useState(initialTab === 'profile' ? 'portal' : initialTab)
  const [contexts, setContexts] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [notifications, setNotifications] = useState([])
  const [schools, setSchools] = useState([])
  const [students, setStudents] = useState([])
  const [guardians, setGuardians] = useState([])
  const [learnerLinks, setLearnerLinks] = useState([])
  const [guardianLinks, setGuardianLinks] = useState([])
  const [learnerSummaryResult, setLearnerSummaryResult] = useState({
    contextKey: '',
    profile: null,
    error: '',
  })
  const [selectedReportContextKey, setSelectedReportContextKey] = useState('')
  const [reportPeriods, setReportPeriods] = useState([])
  const [reportPeriodsContextKey, setReportPeriodsContextKey] = useState('')
  const [selectedReportYearId, setSelectedReportYearId] = useState('')
  const [selectedReportTermId, setSelectedReportTermId] = useState('')
  const [reportCardResult, setReportCardResult] = useState({
    contextKey: '',
    periodKey: '',
    rows: [],
  })
  const [reportErrorState, setReportErrorState] = useState(null)
  const [attendanceResult, setAttendanceResult] = useState({
    contextKey: '',
    periodKey: '',
    summary: null,
  })
  const [attendanceErrorState, setAttendanceErrorState] = useState(null)
  const [notificationFilter, setNotificationFilter] = useState('all')
  const [selectedSchoolId, setSelectedSchoolId] = useState('')
  const [draft, setDraft] = useState({
    title: '', body: '', audience_type: 'school', audience_class_level_id: '',
    audience_class_stream_id: '', audience_student_id: '', audience_guardian_id: '',
    publish_at: '', expires_at: '',
  })
  const [linkDraft, setLinkDraft] = useState({ link_type: 'learner', email: '', target_id: '' })
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const canManage = manageableIds.includes(selectedSchoolId)
  const canPublish = publishIds.includes(selectedSchoolId)
  const canManageNotifications = notificationIds.includes(selectedSchoolId)
  const schoolIdsKey = [...new Set([...viewableIds, ...manageableIds, ...publishIds])].join('|')
  const reportContexts = [...new Map(
    contexts.map((context) => [portalContextKey(context), context]),
  ).values()]
  const selectedReportContext = reportContexts.find(
    (context) => portalContextKey(context) === selectedReportContextKey,
  )
  const currentReportPeriods = reportPeriodsContextKey === selectedReportContextKey
    ? reportPeriods
    : []
  const selectedReportPeriod = currentReportPeriods.find(
    (period) => period.academic_year_id === selectedReportYearId
      && period.academic_term_id === selectedReportTermId,
  )
  const reportYearOptions = [...new Map(
    currentReportPeriods.map((period) => [period.academic_year_id, period]),
  ).values()]
  const reportTermOptions = currentReportPeriods.filter(
    (period) => period.academic_year_id === selectedReportYearId,
  )
  const currentReportPeriodKey = selectedReportPeriod
    ? `${selectedReportPeriod.academic_year_id}:${selectedReportPeriod.academic_term_id}`
    : ''
  const reportError = reportErrorState
    && reportErrorState.contextKey === selectedReportContextKey
    && (!reportErrorState.periodKey || reportErrorState.periodKey === currentReportPeriodKey)
    ? reportErrorState.message
    : ''
  const attendanceError = attendanceErrorState
    && attendanceErrorState.contextKey === selectedReportContextKey
    && attendanceErrorState.periodKey === currentReportPeriodKey
    ? attendanceErrorState.message
    : ''
  const isLoadingResults = Boolean(selectedReportContext) && (
    reportPeriodsContextKey !== selectedReportContextKey
    || Boolean(selectedReportPeriod && (
      ((reportCardResult.contextKey !== selectedReportContextKey
        || reportCardResult.periodKey !== currentReportPeriodKey) && !reportError)
      || ((attendanceResult.contextKey !== selectedReportContextKey
        || attendanceResult.periodKey !== currentReportPeriodKey) && !attendanceError)
    ))
  )
  const reportCard = reportCardResult.contextKey === selectedReportContextKey
    && reportCardResult.periodKey === currentReportPeriodKey
    ? reportCardResult.rows
    : []
  const attendanceSummary = attendanceResult.contextKey === selectedReportContextKey
    && attendanceResult.periodKey === currentReportPeriodKey
    ? attendanceResult.summary
    : null
  const currentLearnerSummaryResult = learnerSummaryResult.contextKey === selectedReportContextKey
    ? learnerSummaryResult
    : null
  const currentLearnerSummary = currentLearnerSummaryResult?.profile
  const learnerSummaryError = currentLearnerSummaryResult?.error || ''
  const isLoadingLearnerSummary = Boolean(selectedReportContext)
    && !currentLearnerSummaryResult
  const visibleAnnouncements = announcements.filter(
    (row) => !selectedSchoolId || row.school_id === selectedSchoolId,
  )
  const visibleNotifications = notifications
    .filter((item) => !selectedSchoolId || item.school_id === selectedSchoolId)
  const filteredNotifications = visibleNotifications.filter(
    (item) => notificationFilter === 'all' || item.status !== 'read',
  )

  const reload = useCallback(async () => {
    if (!supabaseClient) {
      setError('Supabase is not configured.')
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    const schoolIds = [...new Set([...viewableIds, ...manageableIds, ...publishIds])]
    const [contextResult, announcementResult, notificationResult, schoolResult] = await Promise.all([
      supabaseClient.rpc('list_portal_context'),
      supabaseClient.rpc('list_portal_announcements', { p_school_id: null }),
      supabaseClient.rpc('list_my_notifications', { p_school_id: null }),
      schoolIds.length ? supabaseClient.from('schools').select('id, name').in('id', schoolIds).order('name') : Promise.resolve({ data: [], error: null }),
    ])
    const failed = [contextResult, announcementResult, notificationResult, schoolResult].find((result) => result.error)
    if (failed) {
      setError(messageFor(failed.error, 'Unable to load portal communications'))
      setIsLoading(false)
      return
    }
    const nextContexts = contextResult.data || []
    setContexts(nextContexts)
    setSelectedReportContextKey((current) =>
      nextContexts.some((context) => portalContextKey(context) === current)
        ? current
        : nextContexts[0] ? portalContextKey(nextContexts[0]) : '',
    )
    setAnnouncements(announcementResult.data || [])
    setNotifications(notificationResult.data || [])
    setSchools(schoolResult.data || [])
    setSelectedSchoolId((current) => schoolResult.data?.some((school) => school.id === current) ? current : schoolResult.data?.[0]?.id || '')
    setError('')
    setIsLoading(false)
  }, [viewableIds, manageableIds, publishIds])

  useEffect(() => {
    reload()
  }, [reload, schoolIdsKey])

  useEffect(() => {
    if (!selectedSchoolId || !supabaseClient) return
    let active = true
    async function loadAdminRecords() {
      if (!canManage) {
        setStudents([])
        setGuardians([])
        setLearnerLinks([])
        setGuardianLinks([])
        return
      }
      const [studentResult, guardianResult, learnerLinkResult, guardianLinkResult] = await Promise.all([
        supabaseClient.from('students').select('id, student_number, first_name, last_name, status').eq('school_id', selectedSchoolId).order('last_name'),
        supabaseClient.from('guardians').select('id, full_name, email').eq('school_id', selectedSchoolId).order('full_name'),
        supabaseClient.from('learner_user_links').select('id, student_id, user_id, is_primary, created_at').eq('school_id', selectedSchoolId),
        supabaseClient.from('guardian_user_links').select('id, guardian_id, user_id, is_primary, created_at').eq('school_id', selectedSchoolId),
      ])
      if (!active) return
      const failed = [studentResult, guardianResult, learnerLinkResult, guardianLinkResult].find((result) => result.error)
      if (failed) setError(messageFor(failed.error, 'Unable to load linked portal users'))
      else {
        setStudents(studentResult.data || [])
        setGuardians(guardianResult.data || [])
        setLearnerLinks(learnerLinkResult.data || [])
        setGuardianLinks(guardianLinkResult.data || [])
      }
    }
    loadAdminRecords()
    return () => { active = false }
  }, [selectedSchoolId, canManage])

  useEffect(() => {
    let active = true
    if (!selectedReportContext || !supabaseClient) return () => { active = false }
    const contextKey = portalContextKey(selectedReportContext)
    async function loadLearnerSummary() {
      try {
        const { data, error: requestError } = await supabaseClient.rpc('get_portal_learner_summary', {
          p_school_id: selectedReportContext.school_id,
          p_student_id: selectedReportContext.student_id,
        })
        if (!active) return
        if (requestError) {
          setLearnerSummaryResult({
            contextKey,
            profile: null,
            error: messageFor(requestError, 'Unable to load learner profile'),
          })
        } else {
          setLearnerSummaryResult({
            contextKey,
            profile: data?.[0] || null,
            error: '',
          })
        }
      } catch (requestError) {
        if (active) {
          setLearnerSummaryResult({
            contextKey,
            profile: null,
            error: requestError instanceof Error
              ? requestError.message
              : 'Unable to load learner profile.',
          })
        }
      }
    }
    loadLearnerSummary()
    return () => { active = false }
  }, [selectedReportContext])

  useEffect(() => {
    let active = true
    if (!selectedReportContext) return () => { active = false }
    const contextKey = portalContextKey(selectedReportContext)
    async function loadReportPeriods() {
      try {
        const { data, error: requestError } = await supabaseClient.rpc('list_student_report_periods', {
          p_school_id: selectedReportContext.school_id,
          p_student_id: selectedReportContext.student_id,
        })
        if (!active) return
        if (requestError) {
          setReportPeriods([])
          setReportPeriodsContextKey(contextKey)
          setReportErrorState({
            contextKey,
            periodKey: '',
            message: messageFor(requestError, 'Unable to load result periods'),
          })
        } else {
          const periods = data || []
          setReportPeriods(periods)
          setReportPeriodsContextKey(contextKey)
          setSelectedReportYearId(periods[0]?.academic_year_id || '')
          setSelectedReportTermId(periods[0]?.academic_term_id || '')
          setReportErrorState(null)
        }
      } catch (requestError) {
        if (active) {
          setReportPeriods([])
          setReportPeriodsContextKey(contextKey)
          setReportErrorState({
            contextKey,
            periodKey: '',
            message: requestError instanceof Error ? requestError.message : 'Unable to load result periods.',
          })
        }
      }
    }
    loadReportPeriods()
    return () => { active = false }
  }, [selectedReportContext])

  useEffect(() => {
    let active = true
    if (
      !selectedReportContext
      || !selectedReportPeriod
      || reportPeriodsContextKey !== selectedReportContextKey
      || !supabaseClient
    ) {
      return () => { active = false }
    }
    const contextKey = portalContextKey(selectedReportContext)
    const periodKey = `${selectedReportPeriod.academic_year_id}:${selectedReportPeriod.academic_term_id}`
    async function loadReportCard() {
      try {
        const [reportResult, attendanceResponse] = await Promise.all([
          supabaseClient.rpc('get_student_report_card', {
            p_school_id: selectedReportContext.school_id,
            p_academic_year_id: selectedReportPeriod.academic_year_id,
            p_academic_term_id: selectedReportPeriod.academic_term_id,
            p_student_id: selectedReportContext.student_id,
          }),
          supabaseClient.rpc('get_student_term_attendance', {
            p_school_id: selectedReportContext.school_id,
            p_academic_year_id: selectedReportPeriod.academic_year_id,
            p_academic_term_id: selectedReportPeriod.academic_term_id,
            p_student_id: selectedReportContext.student_id,
          }),
        ])
        if (!active) return
        if (reportResult.error) {
          setReportCardResult({ contextKey, periodKey, rows: [] })
          setReportErrorState({
            contextKey,
            periodKey,
            message: messageFor(reportResult.error, 'Unable to load published results'),
          })
        } else {
          setReportCardResult({ contextKey, periodKey, rows: reportResult.data || [] })
          setReportErrorState(null)
        }
        if (attendanceResponse.error) {
          setAttendanceResult({ contextKey, periodKey, summary: null })
          setAttendanceErrorState({
            contextKey,
            periodKey,
            message: messageFor(attendanceResponse.error, 'Unable to load term attendance'),
          })
        } else {
          setAttendanceResult({
            contextKey,
            periodKey,
            summary: attendanceResponse.data?.[0] || {
              school_days: 0,
              present_count: 0,
              absent_count: 0,
              late_count: 0,
              excused_count: 0,
              recorded_count: 0,
            },
          })
          setAttendanceErrorState(null)
        }
      } catch (requestError) {
        if (active) {
          setReportCardResult({ contextKey, periodKey, rows: [] })
          setAttendanceResult({ contextKey, periodKey, summary: null })
          setReportErrorState({
            contextKey,
            periodKey,
            message: requestError instanceof Error ? requestError.message : 'Unable to load published results.',
          })
          setAttendanceErrorState({
            contextKey,
            periodKey,
            message: requestError instanceof Error ? requestError.message : 'Unable to load term attendance.',
          })
        }
      }
    }
    loadReportCard()
    return () => { active = false }
  }, [
    selectedReportContext,
    selectedReportPeriod,
    selectedReportContextKey,
    reportPeriodsContextKey,
  ])

  async function saveAnnouncement() {
    if (!selectedSchoolId) return
    setIsSaving(true)
    setError('')
    setNotice('')
    const { error: saveError } = await supabaseClient.rpc('save_portal_announcement', {
      p_school_id: selectedSchoolId,
      p_title: draft.title,
      p_body: draft.body,
      p_audience_type: draft.audience_type,
      p_audience_class_level_id: draft.audience_type === 'class_level' ? draft.audience_class_level_id || null : null,
      p_audience_class_stream_id: draft.audience_type === 'class_stream' ? draft.audience_class_stream_id || null : null,
      p_audience_student_id: draft.audience_type === 'learner' ? draft.audience_student_id || null : null,
      p_audience_guardian_id: draft.audience_type === 'guardian' ? draft.audience_guardian_id || null : null,
      p_publish_at: draft.publish_at ? new Date(draft.publish_at).toISOString() : null,
      p_expires_at: draft.expires_at ? new Date(draft.expires_at).toISOString() : null,
    })
    if (saveError) setError(messageFor(saveError, 'Unable to save announcement'))
    else {
      setNotice(draft.publish_at ? 'Announcement saved for scheduled publication.' : 'Announcement saved as draft.')
      setDraft({ title: '', body: '', audience_type: 'school', audience_class_level_id: '', audience_class_stream_id: '', audience_student_id: '', audience_guardian_id: '', publish_at: '', expires_at: '' })
      await reload()
    }
    setIsSaving(false)
  }

  async function publishAnnouncement(id) {
    setIsSaving(true)
    setError('')
    const { data, error: publishError } = await supabaseClient.rpc('publish_portal_announcement', { p_announcement_id: id })
    if (publishError) setError(messageFor(publishError, 'Unable to publish announcement'))
    else {
      setNotice(`Announcement published; ${data} notification records created.`)
      await reload()
    }
    setIsSaving(false)
  }

  async function linkUser() {
    setError('')
    setNotice('')
    if (!linkDraft.email.trim() || !linkDraft.target_id || !selectedSchoolId) {
      setError('Enter an email and select the learner or guardian record to link.')
      return
    }
    setIsSaving(true)
    try {
      const response = await fetch(apiUrl(`/api/schools/${selectedSchoolId}/portal-invitations`), {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          email: linkDraft.email.trim(),
          linkType: linkDraft.link_type,
          targetId: linkDraft.target_id,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error?.message || 'Unable to invite or link portal account.')
      }
      setNotice(result.invitationSent
        ? `Invitation sent to ${linkDraft.email.trim()} and portal access linked. They can sign in after accepting the email.`
        : `Existing account ${linkDraft.email.trim()} linked to the portal.`)
      setLinkDraft({ link_type: 'learner', email: '', target_id: '' })
      await reload()
    } catch (linkError) {
      setError(linkError instanceof Error ? linkError.message : 'Unable to invite or link portal account.')
    } finally {
      setIsSaving(false)
    }
  }

  async function markRead(id) {
    setError('')
    setNotice('')
    setIsSaving(true)
    try {
      const { data, error: readError } = await supabaseClient.rpc('mark_notification_read', { p_notification_id: id })
      if (readError) setError(messageFor(readError, 'Unable to mark notification read'))
      else if (data) {
        setNotifications((current) => current.map((item) => item.id === id
          ? { ...item, status: 'read', read_at: new Date().toISOString() }
          : item))
      } else setError('That notification could not be marked as read. Refresh and try again.')
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : 'Unable to mark notification read.')
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) return <LoadingState message="Loading portals and communications" />

  const audienceOptions = [
    { value: 'school', label: 'Whole school' },
    { value: 'class_level', label: 'Class level' },
    { value: 'class_stream', label: 'Class stream' },
    { value: 'learner', label: 'Specific learner' },
    { value: 'guardian', label: 'Specific guardian' },
  ]

  return (
    <div className="portals-communication">
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}

      <Tabs
        label="Portals and communication"
        selectedId={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            id: 'portal',
            label: 'Learner profile',
            panel: (
              <Card className="portals-panel">
                <div className="portals-section-heading">
                  <div><p className="portals-eyebrow">STUDENT AND FAMILY PORTAL</p>
                    <h2>{selectedReportContext
                      ? `${selectedReportContext.student_first_name} ${selectedReportContext.student_last_name}`
                      : 'Learner profile'}</h2>
                  </div>
                  {selectedReportContext && <StatusBadge status={currentLearnerSummary?.student_status || 'Active'} />}
                </div>
                {reportContexts.length > 1 && (
                  <SelectField
                    id="portal-profile-learner"
                    label="Learner"
                    value={selectedReportContextKey}
                    onChange={(event) => setSelectedReportContextKey(event.target.value)}
                    options={reportContexts.map((context) => ({
                      value: portalContextKey(context),
                      label: `${context.student_first_name} ${context.student_last_name} · ${context.school_name}`,
                    }))}
                  />
                )}
                {reportContexts.length === 0 ? (
                  <EmptyState
                    title="No linked learner is available"
                    description="Ask the school office to confirm your learner or guardian portal link."
                  />
                ) : isLoadingLearnerSummary ? (
                  <LoadingState message="Loading learner profile" />
                ) : learnerSummaryError ? (
                  <Feedback tone="error">{learnerSummaryError}</Feedback>
                ) : (
                  <div className="portal-profile-layout">
                    <dl className="portal-profile-details">
                      <div><dt>Student number</dt><dd>{currentLearnerSummary?.student_number || selectedReportContext?.student_number}</dd></div>
                      <div><dt>School</dt><dd>{currentLearnerSummary?.school_name || selectedReportContext?.school_name}</dd></div>
                      <div><dt>Class / stream</dt><dd>{[
                        currentLearnerSummary?.class_level_name,
                        currentLearnerSummary?.class_stream_name,
                      ].filter(Boolean).join(' · ') || 'Not enrolled'}</dd></div>
                      <div><dt>Academic year / term</dt><dd>{[
                        currentLearnerSummary?.academic_year_name,
                        currentLearnerSummary?.academic_term_name,
                      ].filter(Boolean).join(' · ') || 'Not available'}</dd></div>
                      <div><dt>Enrolment status</dt><dd><StatusBadge status={currentLearnerSummary?.enrollment_status || 'Not enrolled'} /></dd></div>
                      <div><dt>Portal relationship</dt><dd>{formatDisplayValue(selectedReportContext?.relationship)}</dd></div>
                    </dl>
                    <div className="portal-profile-actions">
                      <Button variant="secondary" onClick={() => setActiveTab('attendance')}>View attendance</Button>
                      <Button variant="secondary" onClick={() => setActiveTab('results')}>View report card</Button>
                    </div>
                  </div>
                )}
              </Card>
            ),
          },
          ...(reportContexts.length ? [{
            id: 'guardian-contacts',
            label: 'Guardian contacts',
            panel: (
              <Card className="portals-panel">
                <div className="portals-section-heading">
                  <div><p className="portals-eyebrow">FAMILY CONTACTS</p><h2>Guardian contacts</h2></div>
                </div>
                {isLoadingLearnerSummary ? (
                  <LoadingState message="Loading guardian contacts" />
                ) : learnerSummaryError ? (
                  <Feedback tone="error">{learnerSummaryError}</Feedback>
                ) : (currentLearnerSummary?.guardian_contacts || []).length === 0 ? (
                  <EmptyState
                    title="Guardian contacts aren’t available"
                    description="Contact the school office if you need help reaching a learner’s guardian."
                  />
                ) : (
                  <div className="portal-context-grid">
                    {currentLearnerSummary.guardian_contacts.map((guardian) => (
                      <Card className="portal-context-card" key={`${guardian.name}:${guardian.relationship}`}>
                        <StatusBadge status={guardian.is_primary ? 'Primary contact' : 'Guardian'} />
                        <strong>{guardian.name}</strong>
                        <span>{formatDisplayValue(guardian.relationship)}</span>
                        <small>{guardian.phone || 'Phone not provided'}</small>
                      </Card>
                    ))}
                  </div>
                )}
              </Card>
            ),
          }, {
            id: 'enrollment',
            label: 'Enrolment history',
            panel: (
              <Card className="portals-panel">
                <div className="portals-section-heading">
                  <div><p className="portals-eyebrow">ACADEMIC RECORD</p><h2>Enrolment history</h2></div>
                </div>
                {isLoadingLearnerSummary ? (
                  <LoadingState message="Loading enrolment history" />
                ) : learnerSummaryError ? (
                  <Feedback tone="error">{learnerSummaryError}</Feedback>
                ) : (currentLearnerSummary?.enrollment_history || []).length === 0 ? (
                  <EmptyState title="No enrolment history yet" description="The school will show class placement here after enrolment." />
                ) : (
                  <DataTable
                    caption="Learner enrolment history"
                    rowKey={(row) => `${row.academic_year}:${row.starts_on}:${row.class_level}`}
                    columns={[
                      { key: 'academic_year', label: 'Academic year' },
                      { key: 'class_level', label: 'Class', render: (row) => [row.class_level, row.class_stream].filter(Boolean).join(' · ') },
                      { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                      { key: 'starts_on', label: 'From', render: (row) => row.starts_on || '—' },
                      { key: 'ends_on', label: 'To', render: (row) => row.ends_on || 'Current' },
                    ]}
                    rows={currentLearnerSummary.enrollment_history}
                  />
                )}
              </Card>
            ),
          }, {
            id: 'attendance',
            label: 'Attendance',
            panel: (
              <Card className="portals-panel">
                <div className="portals-section-heading">
                  <div><p className="portals-eyebrow">TERM SUMMARY</p><h2>Attendance</h2></div>
                  {selectedReportPeriod && <StatusBadge status="Finalized records" />}
                </div>
                {isLoadingResults ? (
                  <LoadingState message="Loading term attendance" />
                ) : attendanceError ? (
                  <Feedback tone="error">{attendanceError}</Feedback>
                ) : attendanceSummary?.recorded_count > 0 ? (
                  <div className="portal-attendance-card" aria-label="Attendance this term">
                    <div className="portal-attendance-heading">
                      <h3>{selectedReportPeriod?.academic_year_name} · {selectedReportPeriod?.academic_term_name}</h3>
                      <strong className="portal-attendance-total">{attendanceSummary.school_days} recorded days</strong>
                    </div>
                    <div className="portal-attendance-counts">
                      {[
                        ['Present', attendanceSummary.present_count],
                        ['Absent', attendanceSummary.absent_count],
                        ['Late', attendanceSummary.late_count],
                        ['Excused', attendanceSummary.excused_count],
                      ].map(([label, count]) => (
                        <div className="portal-attendance-count" key={label}>
                          <span>{label}</span><strong>{count}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    title="No attendance recorded yet"
                    description="Finalized attendance for the selected term will appear here."
                  />
                )}
              </Card>
            ),
          }, {
            id: 'timetable',
            label: 'Timetable',
            panel: (
              <Card className="portals-panel">
                <div className="portals-section-heading">
                  <div><p className="portals-eyebrow">UPCOMING ITEMS</p><h2>Timetable and events</h2></div>
                </div>
                <EmptyState
                  title="No upcoming items yet"
                  description="A learner timetable or school event will appear here when the school publishes it to the family portal."
                />
              </Card>
            ),
          }] : []),
          ...(reportContexts.length ? [{
            id: 'results',
            label: 'Results',
            panel: (
              <Card className="portals-panel">
                <div className="portals-section-heading">
                  <div>
                    <p className="portals-eyebrow">LEARNER TERM REPORT</p>
                    <h2>{selectedReportContext
                      ? `${selectedReportContext.student_first_name} ${selectedReportContext.student_last_name}`
                      : 'Student results'}</h2>
                  </div>
                  {selectedReportPeriod && <Badge tone="info">Selected term</Badge>}
                </div>
                <div className="portal-results-filters">
                  {reportContexts.length > 1 && (
                    <SelectField
                      id="portal-results-learner"
                      label="Learner"
                      value={selectedReportContextKey}
                      onChange={(event) => setSelectedReportContextKey(event.target.value)}
                      options={reportContexts.map((context) => ({
                        value: portalContextKey(context),
                        label: `${context.student_first_name} ${context.student_last_name} · ${context.school_name}`,
                      }))}
                    />
                  )}
                  {reportYearOptions.length > 0 && (
                    <SelectField
                      id="portal-results-year"
                      label="Academic year"
                      value={selectedReportYearId}
                      onChange={(event) => {
                        const nextYear = event.target.value
                        const nextTerm = reportPeriods.find((period) =>
                          period.academic_year_id === nextYear,
                        )
                        setSelectedReportYearId(nextYear)
                        setSelectedReportTermId(nextTerm?.academic_term_id || '')
                      }}
                      options={reportYearOptions.map((period) => ({
                        value: period.academic_year_id,
                        label: `${period.academic_year_name}${period.is_current_year ? ' · Current' : ''}`,
                      }))}
                    />
                  )}
                  {reportTermOptions.length > 0 && (
                    <SelectField
                      id="portal-results-term"
                      label="Term"
                      value={selectedReportTermId}
                      onChange={(event) => setSelectedReportTermId(event.target.value)}
                      options={reportTermOptions.map((period) => ({
                        value: period.academic_term_id,
                        label: period.academic_term_name,
                      }))}
                    />
                  )}
                </div>
                {isLoadingResults ? (
                  <LoadingState message="Loading term report" />
                ) : reportPeriodsContextKey === selectedReportContextKey && currentReportPeriods.length === 0 ? (
                  <Feedback tone="info">No enrolment periods are available for this learner yet.</Feedback>
                ) : (
                  <>
                    <section className="portal-attendance-card" aria-label="Attendance this term">
                      <div className="portal-attendance-heading">
                        <div>
                          <p className="portals-eyebrow">TERM ATTENDANCE</p>
                          <h3>Attendance this term</h3>
                        </div>
                        {attendanceSummary && (
                          <strong className="portal-attendance-total">
                            {attendanceSummary.school_days} recorded day{Number(attendanceSummary.school_days) === 1 ? '' : 's'}
                          </strong>
                        )}
                      </div>
                      {attendanceError ? (
                        <Feedback tone="error">{attendanceError}</Feedback>
                      ) : attendanceSummary?.recorded_count > 0 ? (
                        <div className="portal-attendance-counts">
                          {[
                            ['Present', attendanceSummary.present_count],
                            ['Absent', attendanceSummary.absent_count],
                            ['Late', attendanceSummary.late_count],
                            ['Excused', attendanceSummary.excused_count],
                          ].map(([label, count]) => (
                            <div className="portal-attendance-count" key={label}>
                              <span>{label}</span>
                              <strong>{count}</strong>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="portal-attendance-empty">No finalized attendance has been recorded for this term yet.</p>
                      )}
                    </section>
                    {reportError ? (
                      <Feedback tone="error">{reportError}</Feedback>
                    ) : reportCard.length === 0 ? (
                      <Feedback tone="info">
                        Results for this term are not fully published yet. Published subject results will appear here.
                      </Feedback>
                    ) : (
                      <>
                        <div className="portal-results-summary">
                          <span>{selectedReportContext?.student_number}</span>
                          <strong>{selectedReportPeriod?.academic_year_name} · {selectedReportPeriod?.academic_term_name}</strong>
                          <span>{reportCard.length} subject result(s)</span>
                        </div>
                        <DataTable
                          caption="Published student results"
                          columns={[
                            { key: 'subject_name', label: 'Subject' },
                            { key: 'score', label: 'Score', render: (row) => `${Number(row.score).toFixed(2)}%` },
                            { key: 'grade', label: 'Grade', render: (row) => row.grade || '—' },
                            { key: 'grade_label', label: 'Performance', render: (row) => row.grade_label || '—' },
                          ]}
                          rows={reportCard}
                          emptyMessage="No published results for this term."
                        />
                      </>
                    )}
                  </>
                )}
              </Card>
            ),
          }] : []),
          {
            id: 'announcements',
            label: 'Announcements',
            panel: (
              <Card className="portals-panel">
                {(canManage || schools.length > 0) && (
                  <div className="portals-toolbar">
                    {schools.length > 1 && (
                      <SelectField id="portal-school" label="School" value={selectedSchoolId}
                        onChange={(event) => setSelectedSchoolId(event.target.value)}
                        options={schools.map((school) => ({ value: school.id, label: school.name }))} />
                    )}
                  </div>
                )}
                {canManage && (
                  <div className="announcement-form">
                    <Field id="announcement-title" label="Title" value={draft.title} maxLength={160}
                      onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} />
                    <Field id="announcement-publish" label="Publish date" type="datetime-local" value={draft.publish_at}
                      onChange={(event) => setDraft((current) => ({ ...current, publish_at: event.target.value }))} />
                    <Field id="announcement-expires" label="Expires date" type="datetime-local" value={draft.expires_at}
                      onChange={(event) => setDraft((current) => ({ ...current, expires_at: event.target.value }))} />
                    <SelectField id="announcement-audience" label="Audience" value={draft.audience_type}
                      onChange={(event) => setDraft((current) => ({ ...current, audience_type: event.target.value }))}
                      options={audienceOptions} />
                    {draft.audience_type === 'learner' && (
                      <SelectField id="announcement-student" label="Learner" value={draft.audience_student_id}
                        onChange={(event) => setDraft((current) => ({ ...current, audience_student_id: event.target.value }))}
                        options={[{ value: '', label: 'Select learner' }, ...students.map((student) => ({ value: student.id, label: `${student.first_name} ${student.last_name} (${student.student_number})` }))]} />
                    )}
                    {draft.audience_type === 'guardian' && (
                      <SelectField id="announcement-guardian" label="Guardian" value={draft.audience_guardian_id}
                        onChange={(event) => setDraft((current) => ({ ...current, audience_guardian_id: event.target.value }))}
                        options={[{ value: '', label: 'Select guardian' }, ...guardians.map((guardian) => ({ value: guardian.id, label: guardian.full_name }))]} />
                    )}
                    <label className="portals-textarea">
                      <span>Message</span>
                      <textarea value={draft.body} maxLength={8000} rows={5}
                        onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))} />
                    </label>
                    <div className="portals-actions">
                      <Button busy={isSaving} onClick={saveAnnouncement} disabled={!draft.title.trim() || !draft.body.trim()}>
                        Save announcement
                      </Button>
                    </div>
                  </div>
                )}
                <div className="portal-message-list">
                  {visibleAnnouncements.map((announcement) => (
                      <article key={announcement.id} className="portal-message-card">
                        <div className="portal-message-heading">
                          <h3>{announcement.title}</h3>
                          <StatusBadge status={announcement.status} />
                        </div>
                        <p className="portal-message-body">{announcement.body}</p>
                        <div className="portal-message-footer">
                          <span>
                            {formatDisplayValue(announcement.audience_type)}
                            {' · '}
                            {announcement.published_at
                              ? new Date(announcement.published_at).toLocaleString()
                              : new Date(announcement.created_at).toLocaleString()}
                          </span>
                          {canPublish && announcement.status !== 'published' && (
                            <Button
                              variant="secondary"
                              busy={isSaving}
                              onClick={() => publishAnnouncement(announcement.id)}
                            >
                              Publish
                            </Button>
                          )}
                        </div>
                      </article>
                    ))}
                  {visibleAnnouncements.length === 0
                    && <Feedback tone="info">No announcements are available.</Feedback>}
                </div>
              </Card>
            ),
          },
          {
            id: 'notifications',
            label: 'Notifications',
            panel: (
              <Card className="portals-panel">
                <div className="portals-section-heading">
                  <div>
                    <p className="portals-eyebrow">INBOX</p>
                    <h2>Your notifications</h2>
                  </div>
                  <Badge tone="info">
                    {visibleNotifications.filter((item) => item.status !== 'read').length} unread
                  </Badge>
                </div>
                <div className="portal-notification-filters" aria-label="Notification filter">
                  <Button
                    variant={notificationFilter === 'all' ? 'primary' : 'secondary'}
                    aria-pressed={notificationFilter === 'all'}
                    onClick={() => setNotificationFilter('all')}
                  >
                    All
                  </Button>
                  <Button
                    variant={notificationFilter === 'unread' ? 'primary' : 'secondary'}
                    aria-pressed={notificationFilter === 'unread'}
                    onClick={() => setNotificationFilter('unread')}
                  >
                    Unread
                  </Button>
                </div>
                <div className="portal-message-list">
                  {filteredNotifications.map((item) => (
                      <article
                        key={item.id}
                        className={`portal-message-card portal-notification-card${item.status === 'read' ? '' : ' is-unread'}`}
                      >
                        <div className="portal-message-heading">
                          <h3>{item.title}</h3>
                          <StatusBadge status={item.status === 'read' ? 'Read' : 'Unread'} />
                        </div>
                        <p className="portal-message-body">{item.body}</p>
                        <div className="portal-message-footer">
                          <span>
                            {formatDisplayValue(item.channel)}
                            {' · '}
                            {new Date(item.created_at).toLocaleString()}
                          </span>
                          {item.status !== 'read' && (
                            <Button
                              variant="secondary"
                              busy={isSaving}
                              onClick={() => markRead(item.id)}
                            >
                              Mark as read
                            </Button>
                          )}
                        </div>
                      </article>
                    ))}
                  {filteredNotifications.length === 0
                    && <Feedback tone="info">{notificationFilter === 'unread' ? 'You are all caught up.' : 'No notifications yet.'}</Feedback>}
                </div>
                {canManageNotifications && <Feedback className="portals-provider-note">Provider integration hooks are available through the queue_notification_provider SQL RPC. No provider credentials are stored by the web UI.</Feedback>}
              </Card>
            ),
          },
          ...(canManage ? [{
            id: 'links',
            label: 'Linked users',
            panel: (
              <Card className="portals-panel">
                <div className="announcement-form">
                  <SelectField id="link-type" label="Link type" value={linkDraft.link_type}
                    onChange={(event) => setLinkDraft((current) => ({ ...current, link_type: event.target.value, target_id: '' }))}
                    options={[{ value: 'learner', label: 'Learner account' }, { value: 'guardian', label: 'Guardian account' }]} />
                  <Field id="link-user-email" label="Portal account email" type="email"
                    hint="Existing accounts are linked immediately. A new account receives an invitation email."
                    value={linkDraft.email}
                    onChange={(event) => setLinkDraft((current) => ({ ...current, email: event.target.value }))} />
                  {linkDraft.link_type === 'learner' ? (
                    <SelectField id="link-student" label="Learner" value={linkDraft.target_id}
                      onChange={(event) => setLinkDraft((current) => ({ ...current, target_id: event.target.value }))}
                      options={[{ value: '', label: 'Select learner' }, ...students.filter((student) => student.status === 'active').map((student) => ({ value: student.id, label: `${student.first_name} ${student.last_name}` }))]} />
                  ) : (
                    <SelectField id="link-guardian" label="Guardian" value={linkDraft.target_id}
                      onChange={(event) => setLinkDraft((current) => ({ ...current, target_id: event.target.value }))}
                      options={[{ value: '', label: 'Select guardian' }, ...guardians.map((guardian) => ({ value: guardian.id, label: guardian.full_name }))]} />
                  )}
                  <div className="portals-actions"><Button busy={isSaving} onClick={linkUser} disabled={!linkDraft.email.trim() || !linkDraft.target_id}>Invite or link account</Button></div>
                </div>
                <DataTable caption="Linked learner and guardian accounts" emptyMessage="No linked portal accounts."
                  columns={[
                    { key: 'link_type', label: 'Type' },
                    { key: 'target', label: 'Linked record' },
                    { key: 'user_id', label: 'User ID' },
                  ]}
                  rows={[
                    ...learnerLinks.map((link) => ({
                      id: `learner-${link.id}`, link_type: 'Learner',
                      target: students.find((student) => student.id === link.student_id) ? `${students.find((student) => student.id === link.student_id).first_name} ${students.find((student) => student.id === link.student_id).last_name}` : link.student_id,
                      user_id: link.user_id,
                    })),
                    ...guardianLinks.map((link) => ({
                      id: `guardian-${link.id}`, link_type: 'Guardian',
                      target: guardians.find((guardian) => guardian.id === link.guardian_id)?.full_name || link.guardian_id,
                      user_id: link.user_id,
                    })),
                  ]}
                />
              </Card>
            ),
          }] : []),
        ]}
      />
    </div>
  )
}

export default PortalsCommunication
