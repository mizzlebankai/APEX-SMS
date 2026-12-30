import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabaseClient } from '../lib/supabase.js'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Dialog,
  Feedback,
  Field,
  LoadingState,
  SelectField,
  Tabs,
} from './ui.jsx'
import './StaffAcademics.css'

const emptyStaff = {
  user_id: '',
  employee_number: '',
  first_name: '',
  middle_name: '',
  last_name: '',
  work_email: '',
  phone: '',
  job_title: '',
  employment_status: 'active',
  started_on: '',
  ended_on: '',
}

const emptySubject = { code: '', name: '', category: 'core' }
const emptyClassSubject = {
  class_level_id: '',
  class_stream_id: '',
  subject_id: '',
  periods_per_week: '0',
}
const emptyAssignment = { class_subject_id: '', staff_profile_id: '', assignment_role: 'lead' }
const emptyPeriod = { weekday: '1', period_number: '', name: '', starts_at: '', ends_at: '' }
const emptyEntry = { timetable_period_id: '', teacher_assignment_id: '', room: '' }

function messageFor(error, action) {
  return `${action}: ${error.message}`
}

function StaffAcademics({
  viewableSchoolIds,
  manageableStaffSchoolIds,
  manageableAcademicSchoolIds,
  manageableTimetableSchoolIds,
  schoolAdminIds = [],
}) {
  const viewableIds = useMemo(() => [...viewableSchoolIds], [viewableSchoolIds])
  const staffManageIds = useMemo(() => [...manageableStaffSchoolIds], [manageableStaffSchoolIds])
  const academicManageIds = useMemo(
    () => [...manageableAcademicSchoolIds],
    [manageableAcademicSchoolIds],
  )
  const timetableManageIds = useMemo(
    () => [...manageableTimetableSchoolIds],
    [manageableTimetableSchoolIds],
  )
  const schoolAdminIdsMemo = useMemo(() => [...schoolAdminIds], [schoolAdminIds])
  const [schools, setSchools] = useState([])
  const [selectedSchoolId, setSelectedSchoolId] = useState('')
  const [years, setYears] = useState([])
  const [selectedYearId, setSelectedYearId] = useState('')
  const [levels, setLevels] = useState([])
  const [streams, setStreams] = useState([])
  const [staff, setStaff] = useState([])
  const [subjects, setSubjects] = useState([])
  const [classSubjects, setClassSubjects] = useState([])
  const [assignments, setAssignments] = useState([])
  const [periods, setPeriods] = useState([])
  const [entries, setEntries] = useState([])
  const [memberOptions, setMemberOptions] = useState([])
  const [staffDraft, setStaffDraft] = useState(emptyStaff)
  const [editingStaffId, setEditingStaffId] = useState('')
  const [personAction, setPersonAction] = useState(null)
  const [personConfirmation, setPersonConfirmation] = useState('')
  const [subjectDraft, setSubjectDraft] = useState(emptySubject)
  const [classSubjectDraft, setClassSubjectDraft] = useState(emptyClassSubject)
  const [assignmentDraft, setAssignmentDraft] = useState(emptyAssignment)
  const [periodDraft, setPeriodDraft] = useState(emptyPeriod)
  const [entryDraft, setEntryDraft] = useState(emptyEntry)
  const [activeTab, setActiveTab] = useState('staff')
  const [isLoadingSchools, setIsLoadingSchools] = useState(true)
  const [isLoadingDetails, setIsLoadingDetails] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const latestRequest = useRef(0)

  const canManageStaff = staffManageIds.includes(selectedSchoolId)
  const canManagePeople = schoolAdminIdsMemo.includes(selectedSchoolId)
  const canManageAcademics = academicManageIds.includes(selectedSchoolId)
  const canManageTimetable = timetableManageIds.includes(selectedSchoolId)
  const schoolIdsKey = viewableIds.join('|')

  useEffect(() => {
    let active = true

    async function loadSchools() {
      setIsLoadingSchools(true)
      if (!supabaseClient) {
        setError('Supabase is not configured.')
        setIsLoadingSchools(false)
        return
      }
      if (viewableIds.length === 0) {
        setSchools([])
        setSelectedSchoolId('')
        setIsLoadingSchools(false)
        return
      }

      const { data, error: requestError } = await supabaseClient
        .from('schools')
        .select('id, name')
        .in('id', viewableIds)
        .order('name')
      if (!active) return
      if (requestError) {
        setSchools([])
        setError(messageFor(requestError, 'Unable to load schools'))
      } else {
        setSchools(data)
        setSelectedSchoolId((current) =>
          data.some((school) => school.id === current) ? current : data[0]?.id || '',
        )
        setError('')
      }
      setIsLoadingSchools(false)
    }

    loadSchools().catch((requestError) => {
      if (!active) return
      setError(requestError instanceof Error ? requestError.message : 'Unable to load schools.')
      setIsLoadingSchools(false)
    })
    return () => {
      active = false
    }
  }, [schoolIdsKey, viewableIds])

  const reloadData = useCallback(async () => {
    const requestId = ++latestRequest.current
    if (!selectedSchoolId || !supabaseClient) {
      setYears([])
      setLevels([])
      setStreams([])
      setStaff([])
      setSubjects([])
      setClassSubjects([])
      setAssignments([])
      setPeriods([])
      setEntries([])
      setMemberOptions([])
      setIsLoadingDetails(false)
      return
    }

    setIsLoadingDetails(true)
    const schoolId = selectedSchoolId
    const [
      yearResult,
      levelResult,
      streamResult,
      staffResult,
      subjectResult,
      classSubjectResult,
      assignmentResult,
      periodResult,
      entryResult,
      accountResult,
    ] = await Promise.all([
      supabaseClient.from('academic_years')
        .select('id, name, is_current').eq('school_id', schoolId).order('starts_on', { ascending: false }),
      supabaseClient.from('class_levels')
        .select('id, name, position').eq('school_id', schoolId).order('position'),
      supabaseClient.from('class_streams')
        .select('id, class_level_id, name').eq('school_id', schoolId).order('position'),
      supabaseClient.from('staff_profiles')
        .select('id, user_id, employee_number, first_name, middle_name, last_name, work_email, phone, job_title, employment_status, started_on, ended_on')
        .eq('school_id', schoolId).order('last_name').order('first_name'),
      supabaseClient.from('subjects')
        .select('id, code, name, category, is_active').eq('school_id', schoolId).order('name'),
      supabaseClient.from('class_subjects')
        .select('id, academic_year_id, class_level_id, class_stream_id, subject_id, periods_per_week')
        .eq('school_id', schoolId),
      supabaseClient.from('teacher_assignments')
        .select('id, academic_year_id, class_subject_id, staff_profile_id, assignment_role, status')
        .eq('school_id', schoolId),
      supabaseClient.from('timetable_periods')
        .select('id, academic_year_id, weekday, period_number, name, starts_at, ends_at')
        .eq('school_id', schoolId).order('weekday').order('period_number'),
      supabaseClient.from('timetable_entries')
        .select('id, academic_year_id, timetable_period_id, teacher_assignment_id, room')
        .eq('school_id', schoolId),
      canManageStaff
        ? supabaseClient.rpc('list_staff_accounts', { p_school_id: schoolId })
        : Promise.resolve({ data: [], error: null }),
    ])
    const results = [
      yearResult, levelResult, streamResult, staffResult, subjectResult,
      classSubjectResult, assignmentResult, periodResult, entryResult, accountResult,
    ]
    if (requestId !== latestRequest.current) return
    const failed = results.find((result) => result.error)
    if (failed) {
      setError(messageFor(failed.error, 'Unable to load staff and academic records'))
      setIsLoadingDetails(false)
      return
    }

    setYears(yearResult.data)
    setSelectedYearId((current) =>
      yearResult.data.some((year) => year.id === current)
        ? current
        : yearResult.data.find((year) => year.is_current)?.id || yearResult.data[0]?.id || '',
    )
    setLevels(levelResult.data)
    setStreams(streamResult.data)
    setStaff(staffResult.data)
    setSubjects(subjectResult.data)
    setClassSubjects(classSubjectResult.data)
    setAssignments(assignmentResult.data)
    setPeriods(periodResult.data)
    setEntries(entryResult.data)
    setMemberOptions(accountResult.data || [])
    setError('')
    setIsLoadingDetails(false)
  }, [canManageStaff, selectedSchoolId])

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(reloadData)
      .catch((requestError) => {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load records.')
          setIsLoadingDetails(false)
        }
      })
    return () => {
      active = false
      latestRequest.current += 1
    }
  }, [reloadData, reloadKey])

  async function runAction(action, successMessage) {
    setError('')
    setNotice('')
    setIsSaving(true)
    try {
      await action()
      setNotice(successMessage)
      setReloadKey((value) => value + 1)
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'The request could not be completed.')
    } finally {
      setIsSaving(false)
    }
  }

  function setDraft(setter, draft, event) {
    setter({ ...draft, [event.target.name]: event.target.value })
  }

  async function saveStaff(event) {
    event.preventDefault()
    const payload = {
      ...staffDraft,
      school_id: selectedSchoolId,
      user_id: staffDraft.user_id || null,
      employee_number: staffDraft.employee_number.trim() || null,
      middle_name: staffDraft.middle_name.trim() || null,
      work_email: staffDraft.work_email.trim() || null,
      phone: staffDraft.phone.trim() || null,
      job_title: staffDraft.job_title.trim() || null,
      started_on: staffDraft.started_on || null,
      ended_on: staffDraft.ended_on || null,
    }
    await runAction(async () => {
      const result = editingStaffId
        ? await supabaseClient.from('staff_profiles').update(payload)
          .eq('school_id', selectedSchoolId).eq('id', editingStaffId)
        : await supabaseClient.from('staff_profiles').insert(payload)
      if (result.error) throw result.error
      setStaffDraft(emptyStaff)
      setEditingStaffId('')
    }, editingStaffId ? 'Staff profile updated.' : 'Staff profile added.')
  }

  async function confirmPersonAction() {
    if (!personAction) return
    await runAction(async () => {
      const { error: actionError } = await supabaseClient.rpc('manage_school_person', {
        p_school_id: selectedSchoolId,
        p_person_type: 'staff',
        p_person_id: personAction.person.id,
        p_action: personAction.action,
        p_confirmation_name: personConfirmation.trim(),
      })
      if (actionError) throw actionError
      if (editingStaffId === personAction.person.id) {
        setEditingStaffId('')
        setStaffDraft(emptyStaff)
      }
      setPersonAction(null)
      setPersonConfirmation('')
    }, personAction.action === 'archive'
      ? 'Staff profile archived, teaching assignments deactivated, and school access suspended.'
      : 'Staff profile and eligible school access removed. The global login account was retained.')
  }

  async function saveSubject(event) {
    event.preventDefault()
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from('subjects').insert({
        ...subjectDraft,
        school_id: selectedSchoolId,
        code: subjectDraft.code.trim(),
        name: subjectDraft.name.trim(),
      })
      if (requestError) throw requestError
      setSubjectDraft(emptySubject)
    }, 'Subject added.')
  }

  async function saveClassSubject(event) {
    event.preventDefault()
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from('class_subjects').insert({
        school_id: selectedSchoolId,
        academic_year_id: selectedYearId,
        class_level_id: classSubjectDraft.class_level_id,
        class_stream_id: classSubjectDraft.class_stream_id || null,
        subject_id: classSubjectDraft.subject_id,
        periods_per_week: Number(classSubjectDraft.periods_per_week),
      })
      if (requestError) throw requestError
      setClassSubjectDraft(emptyClassSubject)
    }, 'Subject assigned to the class.')
  }

  async function saveAssignment(event) {
    event.preventDefault()
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from('teacher_assignments').insert({
        school_id: selectedSchoolId,
        academic_year_id: selectedYearId,
        ...assignmentDraft,
      })
      if (requestError) throw requestError
      setAssignmentDraft(emptyAssignment)
    }, 'Teacher assigned.')
  }

  async function savePeriod(event) {
    event.preventDefault()
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from('timetable_periods').insert({
        school_id: selectedSchoolId,
        academic_year_id: selectedYearId,
        ...periodDraft,
        weekday: Number(periodDraft.weekday),
        period_number: Number(periodDraft.period_number),
      })
      if (requestError) throw requestError
      setPeriodDraft(emptyPeriod)
    }, 'Timetable period added.')
  }

  async function saveEntry(event) {
    event.preventDefault()
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from('timetable_entries').insert({
        school_id: selectedSchoolId,
        academic_year_id: selectedYearId,
        ...entryDraft,
        room: entryDraft.room.trim() || null,
      })
      if (requestError) throw requestError
      setEntryDraft(emptyEntry)
    }, 'Lesson added to the timetable.')
  }

  async function updateStatus(table, id, field, value, message) {
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from(table)
        .update({ [field]: value }).eq('school_id', selectedSchoolId).eq('id', id)
      if (requestError) throw requestError
    }, message)
  }

  async function removePeriod(periodId) {
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from('timetable_periods')
        .delete().eq('school_id', selectedSchoolId).eq('id', periodId)
      if (requestError) throw requestError
    }, 'Empty timetable period removed.')
  }

  async function removeEntry(entryId) {
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from('timetable_entries')
        .delete().eq('school_id', selectedSchoolId).eq('id', entryId)
      if (requestError) throw requestError
    }, 'Timetable lesson removed.')
  }

  const yearOptions = years.map((year) => ({
    value: year.id,
    label: `${year.name}${year.is_current ? ' · Current' : ''}`,
  }))
  const levelOptions = levels.map((level) => ({ value: level.id, label: level.name }))
  const filteredStreams = streams.filter(
    (stream) => stream.class_level_id === classSubjectDraft.class_level_id,
  )
  const subjectOptions = subjects
    .filter((subject) => subject.is_active)
    .map((subject) => ({ value: subject.id, label: `${subject.name} (${subject.code})` }))
  const classSubjectOptions = classSubjects
    .filter((item) => item.academic_year_id === selectedYearId)
    .map((item) => {
      const level = levels.find((candidate) => candidate.id === item.class_level_id)
      const stream = streams.find((candidate) => candidate.id === item.class_stream_id)
      const subject = subjects.find((candidate) => candidate.id === item.subject_id)
      return {
        value: item.id,
        label: `${level?.name || 'Class'}${stream ? ` ${stream.name}` : ''} · ${subject?.name || 'Subject'}`,
      }
    })
  const staffOptions = staff
    .filter((person) => person.employment_status === 'active')
    .map((person) => ({
      value: person.id,
      label: `${person.first_name} ${person.last_name}${person.employee_number ? ` · ${person.employee_number}` : ''}`,
    }))
  const periodOptions = periods
    .filter((period) => period.academic_year_id === selectedYearId)
    .map((period) => ({
      value: period.id,
      label: `${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][period.weekday - 1]} · ${period.name}`,
    }))
  const yearClassSubjects = classSubjects.filter((item) => item.academic_year_id === selectedYearId)
  const yearAssignments = assignments.filter((item) => item.academic_year_id === selectedYearId)
  const yearPeriods = periods.filter((period) => period.academic_year_id === selectedYearId)
  const yearEntries = entries.filter((entry) => entry.academic_year_id === selectedYearId)

  const classSubjectLabel = (item) => {
    const level = levels.find((candidate) => candidate.id === item.class_level_id)
    const stream = streams.find((candidate) => candidate.id === item.class_stream_id)
    const subject = subjects.find((candidate) => candidate.id === item.subject_id)
    return `${level?.name || 'Class'}${stream ? ` ${stream.name}` : ''} · ${subject?.name || 'Subject'}`
  }
  const assignmentLabel = (item) => {
    const person = staff.find((candidate) => candidate.id === item.staff_profile_id)
    const offering = classSubjects.find((candidate) => candidate.id === item.class_subject_id)
    return `${person ? `${person.first_name} ${person.last_name}` : 'Assigned teacher'} · ${offering ? classSubjectLabel(offering) : 'Class subject'}`
  }
  const periodLabel = (item) =>
    `${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][item.weekday - 1]} · ${item.name} (${item.starts_at.slice(0, 5)}–${item.ends_at.slice(0, 5)})`

  const staffColumns = [
    {
      key: 'name',
      label: 'Staff member',
      render: (person) => (
        <div className="staff-academics-identity">
          <strong>{person.first_name} {person.middle_name ? `${person.middle_name} ` : ''}{person.last_name}</strong>
          <small>{person.employee_number || 'No employee number'}{person.job_title ? ` · ${person.job_title}` : ''}</small>
        </div>
      ),
    },
    { key: 'work_email', label: 'Work email', render: (person) => person.work_email || '—' },
    {
      key: 'employment_status',
      label: 'Employment',
      render: (person) => (
        <Badge tone={person.employment_status === 'active' ? 'success' : 'neutral'}>
          {person.employment_status.replaceAll('_', ' ')}
        </Badge>
      ),
    },
    ...(canManageStaff || canManagePeople ? [{
      key: 'actions',
      label: 'Actions',
      render: (person) => (
        <div className="staff-academics-row-action">
          {canManageStaff && (
            <Button
              variant="quiet"
              disabled={isSaving}
              onClick={() => {
                setStaffDraft({
                  ...emptyStaff,
                  ...person,
                  user_id: person.user_id || '',
                  started_on: person.started_on || '',
                  ended_on: person.ended_on || '',
                })
                setEditingStaffId(person.id)
              }}
            >
              Edit
            </Button>
          )}
          {canManagePeople && (
            <>
              <Button
                variant="secondary"
                disabled={isSaving || person.employment_status === 'terminated'}
                onClick={() => {
                  setPersonAction({ action: 'archive', person })
                  setPersonConfirmation('')
                }}
              >
                Archive
              </Button>
              <Button
                variant="danger"
                disabled={isSaving}
                onClick={() => {
                  setPersonAction({ action: 'delete', person })
                  setPersonConfirmation('')
                }}
              >
                Delete permanently
              </Button>
            </>
          )}
        </div>
      ),
    }] : []),
  ]

  const visibleEntries = yearEntries.map((entry) => {
    const period = periods.find((candidate) => candidate.id === entry.timetable_period_id)
    const assignment = assignments.find((candidate) => candidate.id === entry.teacher_assignment_id)
    return {
      ...entry,
      lesson: assignment ? assignmentLabel(assignment) : 'Assigned lesson',
      schedule: period ? periodLabel(period) : 'Period',
    }
  })
  const entryColumns = [
    { key: 'schedule', label: 'Period' },
    { key: 'lesson', label: 'Teacher and class' },
    { key: 'room', label: 'Room', render: (entry) => entry.room || '—' },
    ...(canManageTimetable ? [{
      key: 'actions',
      label: 'Actions',
      render: (entry) => (
        <Button variant="quiet" disabled={isSaving} onClick={() => removeEntry(entry.id)}>
          Remove
        </Button>
      ),
    }] : []),
  ]

  if (isLoadingSchools) return <LoadingState message="Loading schools" />
  if (schools.length === 0) {
    return (
      <Card className="staff-academics-panel">
        <Feedback tone="info">
          Staff and academic records are available only to members with the matching school permissions
          and teachers with an active teaching assignment.
        </Feedback>
      </Card>
    )
  }

  return (
    <section className="staff-academics">
      <div className="staff-academics-heading">
        <div>
          <h2>Staff and academics</h2>
          <p>Manage staff, curriculum offerings, teaching assignments, and timetable foundations.</p>
        </div>
        <SelectField
          id="staff-academics-school"
          label="School"
          value={selectedSchoolId}
          options={schools.map((school) => ({ value: school.id, label: school.name }))}
          onChange={(event) => {
            setSelectedSchoolId(event.target.value)
            setIsLoadingDetails(true)
            setSelectedYearId('')
            setError('')
            setNotice('')
            setEditingStaffId('')
            setStaffDraft(emptyStaff)
          }}
        />
      </div>

      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      {!isLoadingDetails && years.length === 0 && (
        <Feedback tone="warning">Set up at least one academic year and class level before configuring subjects and teaching assignments.</Feedback>
      )}
      {years.length > 0 && (
        <SelectField
          id="staff-academics-year"
          label="Academic year"
          value={selectedYearId}
          options={yearOptions}
          onChange={(event) => setSelectedYearId(event.target.value)}
        />
      )}
      {isLoadingDetails ? (
        <LoadingState message="Loading staff and academic records" />
      ) : (
        <Tabs
          label="Staff and academics"
          selectedId={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              id: 'staff',
              label: 'Staff',
              panel: (
                <div className="staff-academics-panel">
                  {canManageStaff && (
                    <Card className="staff-academics-card">
                      <form className="staff-academics-form" onSubmit={saveStaff}>
                        <div className="staff-academics-section-heading">
                          <div>
                            <h3>{editingStaffId ? 'Update staff profile' : 'Add staff profile'}</h3>
                            <p>Link an existing active school account to enable assigned-teacher access.</p>
                          </div>
                          {editingStaffId && (
                            <Button
                              variant="quiet"
                              onClick={() => {
                                setEditingStaffId('')
                                setStaffDraft(emptyStaff)
                              }}
                            >
                              Cancel edit
                            </Button>
                          )}
                        </div>
                        <div className="staff-academics-grid">
                          <Field id="staff-first-name" name="first_name" label="First name" required value={staffDraft.first_name} onChange={(event) => setDraft(setStaffDraft, staffDraft, event)} />
                          <Field id="staff-middle-name" name="middle_name" label="Middle name" value={staffDraft.middle_name} onChange={(event) => setDraft(setStaffDraft, staffDraft, event)} />
                          <Field id="staff-last-name" name="last_name" label="Last name" required value={staffDraft.last_name} onChange={(event) => setDraft(setStaffDraft, staffDraft, event)} />
                          <Field id="staff-number" name="employee_number" label="Employee number" value={staffDraft.employee_number} onChange={(event) => setDraft(setStaffDraft, staffDraft, event)} />
                          <Field id="staff-email" name="work_email" type="email" label="Work email" value={staffDraft.work_email} onChange={(event) => setDraft(setStaffDraft, staffDraft, event)} />
                          <Field id="staff-phone" name="phone" type="tel" label="Phone" value={staffDraft.phone} onChange={(event) => setDraft(setStaffDraft, staffDraft, event)} />
                          <Field id="staff-job-title" name="job_title" label="Role or job title" value={staffDraft.job_title} onChange={(event) => setDraft(setStaffDraft, staffDraft, event)} />
                          <SelectField id="staff-account" name="user_id" label="Linked school account" value={staffDraft.user_id} options={[
                            { value: '', label: 'No linked account' },
                            ...memberOptions.map((member) => ({
                              value: member.user_id,
                              label: `${member.full_name || 'School member'}${member.email ? ` · ${member.email}` : ''}`,
                            })),
                          ]} onChange={(event) => setDraft(setStaffDraft, staffDraft, event)} />
                          <SelectField id="staff-status" name="employment_status" label="Employment status" value={staffDraft.employment_status} options={[
                            { value: 'active', label: 'Active' },
                            { value: 'on_leave', label: 'On leave' },
                            { value: 'suspended', label: 'Suspended' },
                            { value: 'terminated', label: 'Terminated' },
                          ]} onChange={(event) => setDraft(setStaffDraft, staffDraft, event)} />
                          <Field id="staff-start-date" name="started_on" type="date" label="Start date" value={staffDraft.started_on} onChange={(event) => setDraft(setStaffDraft, staffDraft, event)} />
                          <Field id="staff-end-date" name="ended_on" type="date" label="End date" value={staffDraft.ended_on} onChange={(event) => setDraft(setStaffDraft, staffDraft, event)} />
                        </div>
                        <Button type="submit" busy={isSaving}>{editingStaffId ? 'Save changes' : 'Add staff member'}</Button>
                      </form>
                    </Card>
                  )}
                  {staff.length === 0 && !canManageStaff && (
                    <Feedback tone="info">No staff profile is linked to your active teaching assignments.</Feedback>
                  )}
                  <DataTable
                    caption="School staff profiles"
                    columns={staffColumns}
                    rows={staff}
                    emptyMessage="No staff profiles have been added."
                  />
                </div>
              ),
            },
            {
              id: 'subjects',
              label: 'Subjects and classes',
              panel: (
                <div className="staff-academics-panel">
                  {canManageAcademics && (
                    <Card className="staff-academics-card">
                      <form className="staff-academics-form" onSubmit={saveSubject}>
                        <div className="staff-academics-section-heading">
                          <div>
                            <h3>School subjects</h3>
                            <p>Record Ghanaian curriculum subjects and locally selected electives.</p>
                          </div>
                        </div>
                        <div className="staff-academics-grid">
                          <Field id="subject-code" label="Subject code" required value={subjectDraft.code} onChange={(event) => setSubjectDraft({ ...subjectDraft, code: event.target.value })} />
                          <Field id="subject-name" label="Subject name" required value={subjectDraft.name} onChange={(event) => setSubjectDraft({ ...subjectDraft, name: event.target.value })} />
                          <SelectField id="subject-category" label="Category" value={subjectDraft.category} options={[
                            { value: 'core', label: 'Core' },
                            { value: 'elective', label: 'Elective' },
                            { value: 'other', label: 'Other' },
                          ]} onChange={(event) => setSubjectDraft({ ...subjectDraft, category: event.target.value })} />
                        </div>
                        <Button type="submit" busy={isSaving}>Add subject</Button>
                      </form>
                    </Card>
                  )}
                  <div className="staff-academics-subsection">
                    <h3>Subjects</h3>
                    <DataTable
                      caption="School subjects"
                      columns={[
                        { key: 'code', label: 'Code' },
                        { key: 'name', label: 'Subject' },
                        { key: 'category', label: 'Category' },
                        {
                          key: 'status',
                          label: 'Status',
                          render: (subject) => (
                            <span className="staff-academics-row-action">
                              <Badge tone={subject.is_active ? 'success' : 'neutral'}>{subject.is_active ? 'Active' : 'Inactive'}</Badge>
                              {canManageAcademics && (
                                <Button
                                  variant="quiet"
                                  disabled={isSaving}
                                  onClick={() => updateStatus('subjects', subject.id, 'is_active', !subject.is_active, `Subject ${subject.is_active ? 'deactivated' : 'activated'}.`)}
                                >
                                  {subject.is_active ? 'Deactivate' : 'Activate'}
                                </Button>
                              )}
                            </span>
                          ),
                        },
                      ]}
                      rows={subjects}
                      emptyMessage="No subjects have been set up."
                    />
                  </div>
                  <Card className="staff-academics-card">
                    <form className="staff-academics-form" onSubmit={saveClassSubject}>
                      <div className="staff-academics-section-heading">
                        <div>
                          <h3>Assign subjects to a class</h3>
                          <p>Use the school’s existing class levels, optional streams and academic year.</p>
                        </div>
                      </div>
                      <div className="staff-academics-grid">
                        <SelectField id="class-subject-level" label="Class level" required value={classSubjectDraft.class_level_id} options={[{ value: '', label: 'Choose a class level' }, ...levelOptions]} onChange={(event) => setClassSubjectDraft({ ...classSubjectDraft, class_level_id: event.target.value, class_stream_id: '' })} />
                        <SelectField id="class-subject-stream" label="Class stream" value={classSubjectDraft.class_stream_id} options={[
                          { value: '', label: 'All streams / no stream' },
                          ...filteredStreams.map((stream) => ({ value: stream.id, label: stream.name })),
                        ]} onChange={(event) => setClassSubjectDraft({ ...classSubjectDraft, class_stream_id: event.target.value })} />
                        <SelectField id="class-subject-subject" label="Subject" required value={classSubjectDraft.subject_id} options={[{ value: '', label: 'Choose a subject' }, ...subjectOptions]} onChange={(event) => setClassSubjectDraft({ ...classSubjectDraft, subject_id: event.target.value })} />
                        <Field id="class-subject-periods" label="Periods per week" type="number" min="0" max="50" required value={classSubjectDraft.periods_per_week} onChange={(event) => setClassSubjectDraft({ ...classSubjectDraft, periods_per_week: event.target.value })} />
                      </div>
                      <Button type="submit" busy={isSaving} disabled={!selectedYearId}>Assign subject</Button>
                    </form>
                  </Card>
                  <div className="staff-academics-subsection">
                    <h3>Class subjects for {years.find((year) => year.id === selectedYearId)?.name || 'the selected year'}</h3>
                    <DataTable
                      caption="Class subjects for the selected academic year"
                      columns={[
                        { key: 'class', label: 'Class', render: classSubjectLabel },
                        { key: 'periods_per_week', label: 'Periods per week' },
                        { key: 'subject_id', label: 'Subject code', render: (item) => subjects.find((subject) => subject.id === item.subject_id)?.code || '—' },
                      ]}
                      rows={yearClassSubjects}
                      emptyMessage="No subjects have been assigned to classes for this year."
                    />
                  </div>
                </div>
              ),
            },
            {
              id: 'assignments',
              label: 'Teaching assignments',
              panel: (
                <div className="staff-academics-panel">
                  {canManageAcademics && (
                    <Card className="staff-academics-card">
                      <form className="staff-academics-form" onSubmit={saveAssignment}>
                        <div className="staff-academics-section-heading">
                          <div>
                            <h3>Assign a teacher</h3>
                            <p>Only active staff can be assigned. Linking an account enables scoped teacher access.</p>
                          </div>
                        </div>
                        <div className="staff-academics-grid">
                          <SelectField id="assignment-staff" label="Staff member" required value={assignmentDraft.staff_profile_id} options={[{ value: '', label: 'Choose staff' }, ...staffOptions]} onChange={(event) => setAssignmentDraft({ ...assignmentDraft, staff_profile_id: event.target.value })} />
                          <SelectField id="assignment-class-subject" label="Class and subject" required value={assignmentDraft.class_subject_id} options={[{ value: '', label: 'Choose a class subject' }, ...classSubjectOptions]} onChange={(event) => setAssignmentDraft({ ...assignmentDraft, class_subject_id: event.target.value })} />
                          <SelectField id="assignment-role" label="Assignment role" value={assignmentDraft.assignment_role} options={[
                            { value: 'lead', label: 'Lead teacher' },
                            { value: 'assistant', label: 'Assistant teacher' },
                          ]} onChange={(event) => setAssignmentDraft({ ...assignmentDraft, assignment_role: event.target.value })} />
                        </div>
                        <Button type="submit" busy={isSaving} disabled={!selectedYearId || staffOptions.length === 0 || classSubjectOptions.length === 0}>Assign teacher</Button>
                      </form>
                    </Card>
                  )}
                  <DataTable
                    caption="Teaching assignments for the selected academic year"
                    columns={[
                      { key: 'staff', label: 'Teacher and class', render: assignmentLabel },
                      { key: 'assignment_role', label: 'Role', render: (assignment) => assignment.assignment_role === 'lead' ? 'Lead teacher' : 'Assistant teacher' },
                      {
                        key: 'status',
                        label: 'Status',
                        render: (assignment) => (
                          <span className="staff-academics-row-action">
                            <Badge tone={assignment.status === 'active' ? 'success' : 'neutral'}>{assignment.status}</Badge>
                            {canManageAcademics && (
                              <Button
                                variant="quiet"
                                disabled={isSaving}
                                onClick={() => updateStatus('teacher_assignments', assignment.id, 'status', assignment.status === 'active' ? 'inactive' : 'active', `Teaching assignment ${assignment.status === 'active' ? 'deactivated' : 'activated'}.`)}
                              >
                                {assignment.status === 'active' ? 'Deactivate' : 'Activate'}
                              </Button>
                            )}
                          </span>
                        ),
                      },
                    ]}
                    rows={yearAssignments}
                    emptyMessage="No teaching assignments have been made for this year."
                  />
                </div>
              ),
            },
            {
              id: 'timetable',
              label: 'Timetable',
              panel: (
                <div className="staff-academics-panel">
                  {canManageTimetable && (
                    <Card className="staff-academics-card">
                      <form className="staff-academics-form" onSubmit={savePeriod}>
                        <div className="staff-academics-section-heading">
                          <div>
                            <h3>Add a timetable period</h3>
                            <p>Define school-day time slots for this academic year before scheduling lessons.</p>
                          </div>
                        </div>
                        <div className="staff-academics-grid">
                          <SelectField id="period-weekday" label="Weekday" value={periodDraft.weekday} options={[
                            { value: '1', label: 'Monday' }, { value: '2', label: 'Tuesday' },
                            { value: '3', label: 'Wednesday' }, { value: '4', label: 'Thursday' },
                            { value: '5', label: 'Friday' }, { value: '6', label: 'Saturday' },
                            { value: '7', label: 'Sunday' },
                          ]} onChange={(event) => setPeriodDraft({ ...periodDraft, weekday: event.target.value })} />
                          <Field id="period-number" label="Period number" type="number" min="1" required value={periodDraft.period_number} onChange={(event) => setPeriodDraft({ ...periodDraft, period_number: event.target.value })} />
                          <Field id="period-name" label="Period name" required value={periodDraft.name} onChange={(event) => setPeriodDraft({ ...periodDraft, name: event.target.value })} />
                          <Field id="period-start" label="Start time" type="time" required value={periodDraft.starts_at} onChange={(event) => setPeriodDraft({ ...periodDraft, starts_at: event.target.value })} />
                          <Field id="period-end" label="End time" type="time" required value={periodDraft.ends_at} onChange={(event) => setPeriodDraft({ ...periodDraft, ends_at: event.target.value })} />
                        </div>
                        <Button type="submit" busy={isSaving} disabled={!selectedYearId}>Add period</Button>
                      </form>
                    </Card>
                  )}
                  <div className="staff-academics-subsection">
                    <h3>Periods for {years.find((year) => year.id === selectedYearId)?.name || 'the selected year'}</h3>
                    <DataTable
                      caption="Timetable periods for the selected academic year"
                      columns={[
                        { key: 'schedule', label: 'Schedule', render: periodLabel },
                        { key: 'period_number', label: 'Period' },
                        ...(canManageTimetable ? [{
                          key: 'actions',
                          label: 'Actions',
                          render: (period) => (
                            <Button
                              variant="quiet"
                              disabled={isSaving || yearEntries.some((entry) => entry.timetable_period_id === period.id)}
                              title={yearEntries.some((entry) => entry.timetable_period_id === period.id) ? 'Remove lessons before removing this period' : undefined}
                              onClick={() => removePeriod(period.id)}
                            >
                              Remove empty period
                            </Button>
                          ),
                        }] : []),
                      ]}
                      rows={yearPeriods}
                      emptyMessage="No periods have been added for this year."
                    />
                  </div>
                  {canManageTimetable && (
                    <Card className="staff-academics-card">
                      <form className="staff-academics-form" onSubmit={saveEntry}>
                        <div className="staff-academics-section-heading">
                          <div>
                            <h3>Schedule a lesson</h3>
                            <p>Teacher and class conflicts are rejected by the database.</p>
                          </div>
                        </div>
                        <div className="staff-academics-grid">
                          <SelectField id="entry-period" label="Timetable period" required value={entryDraft.timetable_period_id} options={[{ value: '', label: 'Choose a period' }, ...periodOptions]} onChange={(event) => setEntryDraft({ ...entryDraft, timetable_period_id: event.target.value })} />
                          <SelectField id="entry-assignment" label="Teaching assignment" required value={entryDraft.teacher_assignment_id} options={[
                            { value: '', label: 'Choose a teaching assignment' },
                            ...yearAssignments.filter((assignment) => assignment.status === 'active').map((assignment) => ({
                              value: assignment.id,
                              label: assignmentLabel(assignment),
                            })),
                          ]} onChange={(event) => setEntryDraft({ ...entryDraft, teacher_assignment_id: event.target.value })} />
                          <Field id="entry-room" label="Room (optional)" value={entryDraft.room} onChange={(event) => setEntryDraft({ ...entryDraft, room: event.target.value })} />
                        </div>
                        <Button type="submit" busy={isSaving} disabled={!selectedYearId || yearAssignments.every((assignment) => assignment.status !== 'active') || yearPeriods.length === 0}>Schedule lesson</Button>
                      </form>
                    </Card>
                  )}
                  <DataTable
                    caption="Timetable lessons for the selected academic year"
                    columns={entryColumns}
                    rows={visibleEntries}
                    emptyMessage="No lessons have been scheduled for this year."
                  />
                </div>
              ),
            },
          ]}
        />
      )}
      <Dialog
        open={Boolean(personAction)}
        onOpenChange={(open) => {
          if (!open && !isSaving) {
            setPersonAction(null)
            setPersonConfirmation('')
          }
        }}
        title={personAction?.action === 'delete' ? 'Permanently delete staff profile' : 'Archive staff profile'}
        description={personAction?.action === 'delete'
          ? 'This removes the staff profile and school membership. Existing teaching assignments prevent permanent deletion. The global login account is retained and is not deleted.'
          : 'This terminates the staff profile, deactivates teaching assignments, and suspends the person’s access to this school while preserving history.'}
        actions={(
          <>
            <Button variant="secondary" disabled={isSaving} onClick={() => setPersonAction(null)}>Cancel</Button>
            <Button
              variant={personAction?.action === 'delete' ? 'danger' : 'primary'}
              busy={isSaving}
              disabled={!personAction || personConfirmation.trim() !== [
                personAction.person.first_name,
                personAction.person.middle_name,
                personAction.person.last_name,
              ].filter(Boolean).join(' ')}
              onClick={confirmPersonAction}
            >
              {personAction?.action === 'delete' ? 'Delete permanently' : 'Archive staff'}
            </Button>
          </>
        )}
      >
        {personAction && (
          <Field
            id="staff-lifecycle-confirmation"
            label={`Type "${[
              personAction.person.first_name,
              personAction.person.middle_name,
              personAction.person.last_name,
            ].filter(Boolean).join(' ')}" to confirm`}
            value={personConfirmation}
            onChange={(event) => setPersonConfirmation(event.target.value)}
            required
            disabled={isSaving}
          />
        )}
      </Dialog>
    </section>
  )
}

export default StaffAcademics
