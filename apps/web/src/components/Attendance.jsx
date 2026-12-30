import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabaseClient } from '../lib/supabase.js'
import { errorMessage } from '../lib/errorMessage.js'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Feedback,
  LoadingState,
  SelectField,
  Tabs,
} from './ui.jsx'
import './Attendance.css'

const statuses = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'late', label: 'Late' },
  { value: 'excused', label: 'Excused' },
]

function messageFor(error, action) {
  return `${action}: ${error.message}`
}

function Attendance({ viewableSchoolIds, entrySchoolIds, correctionSchoolIds, reportSchoolIds }) {
  const viewableIds = useMemo(() => [...viewableSchoolIds], [viewableSchoolIds])
  const canEntryIds = useMemo(() => [...entrySchoolIds], [entrySchoolIds])
  const canCorrectIds = useMemo(() => [...correctionSchoolIds], [correctionSchoolIds])
  const canReportIds = useMemo(() => [...reportSchoolIds], [reportSchoolIds])
  const [schools, setSchools] = useState([])
  const [selectedSchoolId, setSelectedSchoolId] = useState('')
  const [years, setYears] = useState([])
  const [selectedYearId, setSelectedYearId] = useState('')
  const [levels, setLevels] = useState([])
  const [streams, setStreams] = useState([])
  const [classSubjects, setClassSubjects] = useState([])
  const [students, setStudents] = useState([])
  const [enrollments, setEnrollments] = useState([])
  const [sessions, setSessions] = useState([])
  const [records, setRecords] = useState([])
  const [corrections, setCorrections] = useState([])
  const [reportRows, setReportRows] = useState([])
  const [selectedLevelId, setSelectedLevelId] = useState('')
  const [selectedStreamId, setSelectedStreamId] = useState('')
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [draftStatus, setDraftStatus] = useState({})
  const [draftNote, setDraftNote] = useState({})
  const [correctionReasons, setCorrectionReasons] = useState({})
  const [reopenReason, setReopenReason] = useState('')
  const [activeTab, setActiveTab] = useState('entry')
  const [isLoadingSchools, setIsLoadingSchools] = useState(true)
  const [isLoadingDetails, setIsLoadingDetails] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const latestRequest = useRef(0)

  const canEntry = canEntryIds.includes(selectedSchoolId)
  const canCorrect = canCorrectIds.includes(selectedSchoolId)
  const canReport = canReportIds.includes(selectedSchoolId)

  useEffect(() => {
    let active = true
    async function loadSchools() {
      setIsLoadingSchools(true)
      if (!supabaseClient || viewableIds.length === 0) {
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
        setError(messageFor(requestError, 'Unable to load schools'))
        setSchools([])
      } else {
        setSchools(data)
        setSelectedSchoolId((current) =>
          data.some((school) => school.id === current) ? current : data[0]?.id || '',
        )
      }
      setIsLoadingSchools(false)
    }
    loadSchools()
    return () => { active = false }
  }, [viewableIds])

  const reloadData = useCallback(async () => {
    if (!selectedSchoolId || !supabaseClient) return
    const requestId = ++latestRequest.current
    setIsLoadingDetails(true)
    const [
      yearResult,
      levelResult,
      streamResult,
      classSubjectResult,
      enrollmentResult,
      studentResult,
      sessionResult,
      correctionResult,
    ] = await Promise.all([
      supabaseClient.from('academic_years').select('id, name, starts_on, ends_on, is_current')
        .eq('school_id', selectedSchoolId).order('starts_on', { ascending: false }),
      supabaseClient.from('class_levels').select('id, name, position')
        .eq('school_id', selectedSchoolId).order('position'),
      supabaseClient.from('class_streams').select('id, class_level_id, name')
        .eq('school_id', selectedSchoolId).order('position'),
      supabaseClient.from('class_subjects').select('id, academic_year_id, class_level_id, class_stream_id')
        .eq('school_id', selectedSchoolId),
      supabaseClient.from('enrollments').select(
        'id, student_id, academic_year_id, class_level_id, class_stream_id, status',
      ).eq('school_id', selectedSchoolId),
      supabaseClient.from('students').select(
        'id, student_number, first_name, middle_name, last_name, status',
      ).eq('school_id', selectedSchoolId).eq('status', 'active'),
      supabaseClient.from('attendance_sessions').select(
        'id, academic_year_id, class_level_id, class_stream_id, attendance_date, status, revision',
      ).eq('school_id', selectedSchoolId).order('attendance_date', { ascending: false }),
      supabaseClient.from('attendance_corrections').select(
        'id, session_id, record_id, student_id, before_status, after_status, before_note, after_note, reason, created_at',
      ).eq('school_id', selectedSchoolId).order('created_at', { ascending: false }).limit(100),
    ])
    if (requestId !== latestRequest.current) return
    const failed = [
      yearResult, levelResult, streamResult, classSubjectResult, enrollmentResult,
      studentResult, sessionResult, correctionResult,
    ].find((result) => result.error)
    if (failed) {
      setError(messageFor(failed.error, 'Unable to load attendance records'))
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
    setClassSubjects(classSubjectResult.data)
    setEnrollments(enrollmentResult.data)
    setStudents(studentResult.data)
    setSessions(sessionResult.data)
    setCorrections(correctionResult.data)
    setError('')
    setIsLoadingDetails(false)
  }, [selectedSchoolId])

  useEffect(() => {
    reloadData()
    return () => { latestRequest.current += 1 }
  }, [reloadData])

  const yearClassSubjects = classSubjects.filter((item) => item.academic_year_id === selectedYearId)
  const classChoices = useMemo(() => {
    const seen = new Set()
    const choices = []
    for (const offering of yearClassSubjects) {
      const key = `${offering.class_level_id}|${offering.class_stream_id || ''}`
      if (seen.has(key)) continue
      seen.add(key)
      const level = levels.find((item) => item.id === offering.class_level_id)
      const stream = streams.find((item) => item.id === offering.class_stream_id)
      choices.push({
        levelId: offering.class_level_id,
        streamId: offering.class_stream_id || '',
        label: `${level?.name || 'Class'}${stream ? ` · ${stream.name}` : ''}`,
      })
    }
    return choices.sort((a, b) => a.label.localeCompare(b.label))
  }, [yearClassSubjects, levels, streams])

  useEffect(() => {
    if (classChoices.length === 0) {
      setSelectedLevelId('')
      setSelectedStreamId('')
      return
    }
    setSelectedLevelId((current) => {
      const nextLevel = classChoices.some((choice) => choice.levelId === current)
        ? current
        : classChoices[0].levelId
      const matchingChoice = classChoices.find((choice) =>
        choice.levelId === nextLevel
        && (choice.streamId === selectedStreamId || !selectedStreamId),
      ) || classChoices.find((choice) => choice.levelId === nextLevel)
      setSelectedStreamId(matchingChoice?.streamId || '')
      return nextLevel
    })
  }, [classChoices])

  const roster = useMemo(() => enrollments
    .filter((enrollment) =>
      enrollment.academic_year_id === selectedYearId
      && enrollment.class_level_id === selectedLevelId
      && (enrollment.class_stream_id || '') === selectedStreamId
      && enrollment.status === 'enrolled',
    )
    .map((enrollment) => students.find((student) => student.id === enrollment.student_id))
    .filter(Boolean)
    .sort((a, b) => `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`)),
    [enrollments, selectedLevelId, selectedStreamId, selectedYearId, students])

  const currentSession = sessions.find((session) =>
    session.academic_year_id === selectedYearId
    && session.class_level_id === selectedLevelId
    && (session.class_stream_id || '') === selectedStreamId
    && session.attendance_date === attendanceDate,
  )

  useEffect(() => {
    let active = true
    async function loadSessionRecords() {
      if (!currentSession) {
        setRecords([])
        setDraftStatus(Object.fromEntries(roster.map((student) => [student.id, 'present'])))
        setDraftNote({})
        return
      }
      const { data, error: requestError } = await supabaseClient
        .from('attendance_records')
        .select('id, student_id, status, note, updated_at')
        .eq('school_id', selectedSchoolId)
        .eq('session_id', currentSession.id)
      if (!active) return
      if (requestError) {
        setError(messageFor(requestError, 'Unable to load attendance register'))
        return
      }
      setRecords(data)
      setDraftStatus(Object.fromEntries(roster.map((student) => {
        const record = data.find((item) => item.student_id === student.id)
        return [student.id, record?.status || 'present']
      })))
      setDraftNote(Object.fromEntries(roster.map((student) => {
        const record = data.find((item) => item.student_id === student.id)
        return [student.id, record?.note || '']
      })))
    }
    loadSessionRecords()
    return () => { active = false }
  }, [currentSession, roster, selectedSchoolId])

  async function saveSession(finalize) {
    if (!canEntry && !canCorrect) return
    if (!selectedLevelId || !attendanceDate) return
    setIsSaving(true)
    setError('')
    setNotice('')
    try {
      const payload = roster.map((student) => ({
        student_id: student.id,
        status: draftStatus[student.id] || 'present',
        note: draftNote[student.id] || '',
      }))
      const { data, error: requestError } = await supabaseClient.rpc('save_attendance_session', {
        p_school_id: selectedSchoolId,
        p_academic_year_id: selectedYearId,
        p_class_level_id: selectedLevelId,
        p_class_stream_id: selectedStreamId || null,
        p_attendance_date: attendanceDate,
        p_expected_revision: currentSession?.revision || 1,
        p_records: payload,
        p_finalize: finalize,
      })
      if (requestError) throw requestError
      setNotice(finalize ? 'Attendance finalized.' : 'Attendance saved.')
      await reloadData()
      return data
    } catch (saveError) {
      setError(errorMessage(saveError, 'Unable to save attendance.'))
    } finally {
      setIsSaving(false)
    }
  }

  async function correctRecord(record) {
    const reason = correctionReasons[record.id]?.trim()
    if (!reason) {
      setError('A correction reason is required.')
      return
    }
    setIsSaving(true)
    setError('')
    setNotice('')
    try {
      const { error: requestError } = await supabaseClient.rpc('correct_attendance_record', {
        p_record_id: record.id,
        p_status: draftStatus[record.student_id],
        p_note: draftNote[record.student_id] || '',
        p_reason: reason,
        p_expected_revision: currentSession?.revision || 1,
      })
      if (requestError) throw requestError
      setNotice('Correction saved and audited.')
      await reloadData()
    } catch (correctionError) {
      setError(errorMessage(correctionError, 'Unable to correct attendance.'))
    } finally {
      setIsSaving(false)
    }
  }

  async function reopenSession() {
    if (!reopenReason.trim() || !currentSession) return
    setIsSaving(true)
    setError('')
    try {
      const { error: requestError } = await supabaseClient.rpc('reopen_attendance_session', {
        p_session_id: currentSession.id,
        p_reason: reopenReason,
        p_expected_revision: currentSession.revision,
      })
      if (requestError) throw requestError
      setNotice('Attendance reopened for authorized correction.')
      setReopenReason('')
      await reloadData()
    } catch (reopenError) {
      setError(errorMessage(reopenError, 'Unable to reopen attendance.'))
    } finally {
      setIsSaving(false)
    }
  }

  async function loadReport() {
    if (!canReport && !canCorrect && !canEntry) return
    setIsSaving(true)
    setError('')
    try {
      const year = years.find((item) => item.id === selectedYearId)
      const { data, error: requestError } = await supabaseClient.rpc('attendance_report', {
        p_school_id: selectedSchoolId,
        p_academic_year_id: selectedYearId,
        p_class_level_id: selectedLevelId,
        p_class_stream_id: selectedStreamId || null,
        p_from: year?.starts_on || attendanceDate,
        p_to: year?.ends_on || attendanceDate,
      })
      if (requestError) throw requestError
      setReportRows(data || [])
    } catch (reportError) {
      setError(errorMessage(reportError, 'Unable to load attendance report.'))
    } finally {
      setIsSaving(false)
    }
  }

  const registerColumns = [
    {
      key: 'student',
      label: 'Learner',
      render: (student) => (
        <div className="attendance-identity">
          <strong>{[student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ')}</strong>
          <small>{student.student_number}</small>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (student) => (
        <SelectField
          id={`attendance-status-${student.id}`}
          label={`Status for ${student.first_name} ${student.last_name}`}
          options={statuses}
          value={draftStatus[student.id] || 'present'}
          disabled={isSaving || currentSession?.status === 'finalized'}
          onChange={(event) => setDraftStatus((current) => ({
            ...current,
            [student.id]: event.target.value,
          }))}
        />
      ),
    },
    {
      key: 'note',
      label: 'Note',
      render: (student) => (
        <input
          className="attendance-note"
          aria-label={`Attendance note for ${student.first_name} ${student.last_name}`}
          value={draftNote[student.id] || ''}
          disabled={isSaving || currentSession?.status === 'finalized'}
          maxLength={2000}
          onChange={(event) => setDraftNote((current) => ({
            ...current,
            [student.id]: event.target.value,
          }))}
        />
      ),
    },
  ]

  const correctionColumns = [
    { key: 'student_id', label: 'Student', render: (record) => {
      const student = students.find((item) => item.id === record.student_id)
      return student ? `${student.first_name} ${student.last_name}` : record.student_id
    } },
    { key: 'before_status', label: 'Before', render: (record) => (
      <Badge tone="neutral">{record.before_status}</Badge>
    ) },
    { key: 'after_status', label: 'After', render: (record) => (
      <Badge tone="success">{record.after_status}</Badge>
    ) },
    { key: 'reason', label: 'Reason' },
  ]

  const reportColumns = [
    { key: 'student_number', label: 'Student number' },
    { key: 'student_name', label: 'Learner' },
    { key: 'present_count', label: 'Present' },
    { key: 'absent_count', label: 'Absent' },
    { key: 'late_count', label: 'Late' },
    { key: 'excused_count', label: 'Excused' },
    { key: 'recorded_count', label: 'Recorded' },
  ]

  if (isLoadingSchools) return <LoadingState message="Loading schools" />
  if (schools.length === 0) {
    return (
      <Card className="attendance-panel">
        <Feedback tone="info">Attendance is available to assigned teachers and staff with attendance permissions.</Feedback>
      </Card>
    )
  }

  const sessionStatusTone = currentSession?.status === 'finalized'
    ? 'success'
    : currentSession?.status === 'reopened'
      ? 'warning'
      : 'neutral'

  return (
    <section className="attendance">
      <div className="attendance-heading">
        <div>
          <h2>Attendance</h2>
          <p>Capture, review, and report daily class attendance.</p>
        </div>
        {schools.length > 1 && (
          <SelectField
            id="attendance-school"
            label="School"
            value={selectedSchoolId}
            options={schools.map((school) => ({ value: school.id, label: school.name }))}
            onChange={(event) => setSelectedSchoolId(event.target.value)}
          />
        )}
      </div>
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      {isLoadingDetails ? <LoadingState message="Loading attendance records" /> : (
        <>
          <Card className="attendance-toolbar">
            <SelectField
              id="attendance-year"
              label="Academic year"
              value={selectedYearId}
              options={years.map((year) => ({ value: year.id, label: `${year.name}${year.is_current ? ' · Current' : ''}` }))}
              onChange={(event) => setSelectedYearId(event.target.value)}
            />
            <SelectField
              id="attendance-class"
              label="Assigned class"
              value={`${selectedLevelId}|${selectedStreamId}`}
              options={classChoices.map((choice) => ({
                value: `${choice.levelId}|${choice.streamId}`,
                label: choice.label,
              }))}
              onChange={(event) => {
                const [levelId, streamId] = event.target.value.split('|')
                setSelectedLevelId(levelId)
                setSelectedStreamId(streamId)
              }}
            />
            <label className="attendance-date-field" htmlFor="attendance-date">
              <span>Date</span>
              <input
                id="attendance-date"
                type="date"
                value={attendanceDate}
                onChange={(event) => setAttendanceDate(event.target.value)}
              />
            </label>
            {currentSession && (
              <Badge tone={sessionStatusTone}>
                {currentSession.status} · revision {currentSession.revision}
              </Badge>
            )}
          </Card>
          {classChoices.length === 0 ? (
            <Card className="attendance-panel">
              <Feedback tone="warning">No assigned class is available for this academic year.</Feedback>
            </Card>
          ) : (
            <Tabs
              label="Attendance"
              selectedId={activeTab}
              onChange={(tabId) => {
                setActiveTab(tabId)
                if (tabId === 'report') void loadReport()
              }}
              tabs={[
                {
                  id: 'entry',
                  label: 'Register',
                  panel: (
                    <Card className="attendance-panel">
                      <div className="attendance-section-heading">
                        <div>
                          <h3>Daily register</h3>
                          <p>{roster.length} active learners enrolled in this class.</p>
                        </div>
                        {canEntry || canCorrect ? (
                          <div className="attendance-actions">
                            <Button
                              variant="secondary"
                              busy={isSaving}
                              disabled={!roster.length || currentSession?.status === 'finalized'}
                              onClick={() => saveSession(false)}
                            >
                              Save draft
                            </Button>
                            {canCorrect && (
                              <Button
                                busy={isSaving}
                                disabled={!roster.length || currentSession?.status === 'finalized'}
                                onClick={() => saveSession(true)}
                              >
                                Finalize
                              </Button>
                            )}
                          </div>
                        ) : <Badge tone="neutral">View only</Badge>}
                      </div>
                      <DataTable
                        caption="Attendance register"
                        columns={registerColumns}
                        rows={roster}
                        emptyMessage="No active learners are enrolled in this class."
                      />
                      {canCorrect && currentSession?.status === 'finalized' && (
                        <div className="attendance-reopen">
                          <label htmlFor="attendance-reopen-reason">Reopen reason</label>
                          <input
                            id="attendance-reopen-reason"
                            value={reopenReason}
                            maxLength={2000}
                            onChange={(event) => setReopenReason(event.target.value)}
                          />
                          <Button
                            variant="secondary"
                            busy={isSaving}
                            disabled={!reopenReason.trim()}
                            onClick={reopenSession}
                          >
                            Reopen for correction
                          </Button>
                        </div>
                      )}
                      {canCorrect && records.length > 0 && (
                        <div className="attendance-corrections">
                          <h3>Authorized corrections</h3>
                          {records.map((record) => (
                            <div className="attendance-correction-row" key={record.id}>
                              <strong>
                                {students.find((student) => student.id === record.student_id)?.first_name}{' '}
                                {students.find((student) => student.id === record.student_id)?.last_name}
                              </strong>
                              <SelectField
                                id={`correction-status-${record.id}`}
                                label="Corrected status"
                                options={statuses}
                                value={draftStatus[record.student_id] || record.status}
                                onChange={(event) => setDraftStatus((current) => ({
                                  ...current,
                                  [record.student_id]: event.target.value,
                                }))}
                              />
                              <input
                                className="attendance-note"
                                aria-label="Correction reason"
                                placeholder="Correction reason"
                                value={correctionReasons[record.id] || ''}
                                maxLength={2000}
                                onChange={(event) => setCorrectionReasons((current) => ({
                                  ...current,
                                  [record.id]: event.target.value,
                                }))}
                              />
                              <Button
                                variant="quiet"
                                busy={isSaving}
                                onClick={() => correctRecord(record)}
                              >
                                Correct
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>
                  ),
                },
                {
                  id: 'report',
                  label: 'Summary and report',
                  panel: (
                    <Card className="attendance-panel">
                      <div className="attendance-section-heading">
                        <div>
                          <h3>Attendance report</h3>
                          <p>Totals for the selected academic year and class.</p>
                        </div>
                        <Button busy={isSaving} onClick={loadReport} disabled={!canReport && !canCorrect && !canEntry}>
                          Generate report
                        </Button>
                      </div>
                      <DataTable
                        caption="Attendance report"
                        columns={reportColumns}
                        rows={reportRows}
                        emptyMessage="Generate a report to view learner totals."
                      />
                    </Card>
                  ),
                },
                {
                  id: 'history',
                  label: 'Correction history',
                  panel: (
                    <Card className="attendance-panel">
                      <DataTable
                        caption="Attendance correction history"
                        columns={correctionColumns}
                        rows={corrections.filter((correction) =>
                          correction.session_id === currentSession?.id,
                        )}
                        emptyMessage="No corrections have been recorded for this register."
                      />
                    </Card>
                  ),
                },
              ]}
            />
          )}
        </>
      )}
    </section>
  )
}

export default Attendance
