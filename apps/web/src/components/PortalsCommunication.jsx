import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabaseClient } from '../lib/supabase.js'
import { apiUrl } from '../lib/api.js'
import { Badge, Button, Card, DataTable, Feedback, Field, LoadingState, SelectField, Tabs } from './ui.jsx'
import './PortalsCommunication.css'

function messageFor(error, action) {
  return `${action}: ${error.message}`
}

function PortalsCommunication({ viewableSchoolIds, manageableSchoolIds, publishSchoolIds, notificationSchoolIds, accessToken }) {
  const viewableIds = useMemo(() => [...viewableSchoolIds], [viewableSchoolIds])
  const manageableIds = useMemo(() => [...manageableSchoolIds], [manageableSchoolIds])
  const publishIds = useMemo(() => [...publishSchoolIds], [publishSchoolIds])
  const notificationIds = useMemo(() => [...notificationSchoolIds], [notificationSchoolIds])
  const [activeTab, setActiveTab] = useState('portal')
  const [contexts, setContexts] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [notifications, setNotifications] = useState([])
  const [schools, setSchools] = useState([])
  const [students, setStudents] = useState([])
  const [guardians, setGuardians] = useState([])
  const [learnerLinks, setLearnerLinks] = useState([])
  const [guardianLinks, setGuardianLinks] = useState([])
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
    setContexts(contextResult.data || [])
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
    const { data, error: readError } = await supabaseClient.rpc('mark_notification_read', { p_notification_id: id })
    if (readError) setError(messageFor(readError, 'Unable to mark notification read'))
    else if (data) setNotifications((current) => current.map((item) => item.id === id ? { ...item, status: 'read' } : item))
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
            label: 'Portal views',
            panel: (
              <Card className="portals-panel">
                <div className="portals-section-heading">
                  <div><p className="portals-eyebrow">LINKED ACCOUNT</p><h2>My linked learners</h2></div>
                  <Badge tone={contexts.length ? 'success' : 'neutral'}>{contexts.length} linked view(s)</Badge>
                </div>
                {contexts.length === 0 ? (
                  <Feedback>No learner or guardian links are available for this account.</Feedback>
                ) : (
                  <div className="portal-context-grid">
                    {contexts.map((context, index) => (
                      <Card key={`${context.school_id}-${context.student_id}-${index}`} className="portal-context-card">
                        <Badge tone={context.relationship === 'learner' ? 'info' : 'warning'}>
                          {context.relationship === 'learner' ? 'Learner view' : 'Guardian view'}
                        </Badge>
                        <strong>{context.student_first_name} {context.student_last_name}</strong>
                        <span>{context.student_number}</span>
                        <small>{context.school_name}</small>
                      </Card>
                    ))}
                  </div>
                )}
              </Card>
            ),
          },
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
                <DataTable
                  caption="Portal announcements"
                  emptyMessage="No announcements are visible."
                  columns={[
                    { key: 'title', label: 'Announcement' },
                    { key: 'audience_type', label: 'Audience', render: (row) => row.audience_type.replace('_', ' ') },
                    { key: 'status', label: 'Status', render: (row) => <Badge tone={row.status === 'published' ? 'success' : 'neutral'}>{row.status}</Badge> },
                    { key: 'publish_at', label: 'Publish date', render: (row) => row.publish_at ? new Date(row.publish_at).toLocaleString() : '—' },
                    ...(canPublish ? [{ key: 'actions', label: 'Actions', render: (row) => row.status === 'published' ? '—' : <Button variant="secondary" busy={isSaving} onClick={() => publishAnnouncement(row.id)}>Publish</Button> }] : []),
                  ]}
                  rows={announcements.filter((row) => !selectedSchoolId || row.school_id === selectedSchoolId)}
                />
              </Card>
            ),
          },
          {
            id: 'notifications',
            label: 'Notifications',
            panel: (
              <Card className="portals-panel">
                <DataTable
                  caption="My notification records"
                  emptyMessage="No notifications."
                  columns={[
                    { key: 'title', label: 'Notification' },
                    { key: 'channel', label: 'Channel' },
                    { key: 'status', label: 'Status', render: (row) => <Badge tone={row.status === 'read' ? 'neutral' : 'success'}>{row.status}</Badge> },
                    { key: 'created_at', label: 'Created', render: (row) => new Date(row.created_at).toLocaleString() },
                    { key: 'actions', label: 'Actions', render: (row) => row.status === 'read' ? '—' : <Button variant="secondary" onClick={() => markRead(row.id)}>Mark read</Button> },
                  ]}
                  rows={notifications.filter((row) => !selectedSchoolId || row.school_id === selectedSchoolId)}
                />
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
