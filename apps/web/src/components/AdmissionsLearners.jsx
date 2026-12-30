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
import './AdmissionsLearners.css'

const emptyApplicant = {
  first_name: '',
  middle_name: '',
  last_name: '',
  date_of_birth: '',
  sex: 'unspecified',
  previous_school: '',
  guardian_name: '',
  guardian_email: '',
  guardian_phone: '',
  notes: '',
}

const documentTypes = [
  { value: 'identity', label: 'Identity document' },
  { value: 'birth_certificate', label: 'Birth certificate' },
  { value: 'previous_school_report', label: 'Previous school report' },
  { value: 'photo', label: 'Student photo' },
  { value: 'medical_record', label: 'Medical record' },
  { value: 'other', label: 'Other' },
]

function messageFor(error, action) {
  return `${action}: ${error.message}`
}

function AdmissionsLearners({ viewableSchoolIds, manageableSchoolIds, schoolAdminIds = [] }) {
  const viewableIds = useMemo(() => [...viewableSchoolIds], [viewableSchoolIds])
  const manageableIds = useMemo(() => [...manageableSchoolIds], [manageableSchoolIds])
  const schoolAdminIdsMemo = useMemo(() => [...schoolAdminIds], [schoolAdminIds])
  const [schools, setSchools] = useState([])
  const [selectedSchoolId, setSelectedSchoolId] = useState('')
  const [applicants, setApplicants] = useState([])
  const [students, setStudents] = useState([])
  const [documents, setDocuments] = useState([])
  const [guardians, setGuardians] = useState([])
  const [studentGuardians, setStudentGuardians] = useState([])
  const [enrollments, setEnrollments] = useState([])
  const [academicYears, setAcademicYears] = useState([])
  const [classLevels, setClassLevels] = useState([])
  const [classStreams, setClassStreams] = useState([])
  const [selectedApplicantId, setSelectedApplicantId] = useState('')
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [applicantDialogOpen, setApplicantDialogOpen] = useState(false)
  const [personAction, setPersonAction] = useState(null)
  const [personConfirmation, setPersonConfirmation] = useState('')
  const [applicantDraft, setApplicantDraft] = useState(emptyApplicant)
  const [editingApplicantId, setEditingApplicantId] = useState(null)
  const [activeTab, setActiveTab] = useState('applicants')
  const [isLoadingSchools, setIsLoadingSchools] = useState(true)
  const [isLoadingDetails, setIsLoadingDetails] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const latestRequest = useRef(0)

  const canManage = manageableIds.includes(selectedSchoolId)
  const canManagePeople = schoolAdminIdsMemo.includes(selectedSchoolId)
  const selectedApplicant = applicants.find((item) => item.id === selectedApplicantId)
  const selectedStudent = students.find((item) => item.id === selectedStudentId)
  const studentForApplicant = selectedApplicant
    ? students.find((item) => item.applicant_id === selectedApplicant.id)
    : null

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
        setError(messageFor(requestError, 'Unable to load schools'))
        setSchools([])
      } else {
        setSchools(data)
        setIsLoadingDetails(Boolean(data[0]))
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
  }, [viewableIds])

  const reloadData = useCallback(async () => {
    await Promise.resolve()
    if (!selectedSchoolId || !supabaseClient) {
      setApplicants([])
      setStudents([])
      setDocuments([])
      setGuardians([])
      setStudentGuardians([])
      setEnrollments([])
      setAcademicYears([])
      setClassLevels([])
      setClassStreams([])
      return
    }

    const requestId = ++latestRequest.current
    const schoolId = selectedSchoolId
    const requests = await Promise.all([
      supabaseClient.from('applicants')
        .select('id, first_name, middle_name, last_name, date_of_birth, sex, previous_school, guardian_name, guardian_email, guardian_phone, notes, status, created_at')
        .eq('school_id', schoolId).order('created_at', { ascending: false }),
      supabaseClient.from('students')
        .select('id, applicant_id, student_number, first_name, middle_name, last_name, date_of_birth, sex, status, created_at')
        .eq('school_id', schoolId).order('last_name').order('first_name'),
      supabaseClient.from('student_documents')
        .select('id, applicant_id, student_id, document_type, title, status, file_path, notes')
        .eq('school_id', schoolId),
      supabaseClient.from('guardians')
        .select('id, full_name, email, phone')
        .eq('school_id', schoolId),
      supabaseClient.from('student_guardians')
        .select('student_id, guardian_id, relationship, is_primary, authorized_pickup')
        .eq('school_id', schoolId),
      supabaseClient.from('enrollments')
        .select('id, student_id, academic_year_id, class_level_id, class_stream_id, status, starts_on, ends_on')
        .eq('school_id', schoolId).order('starts_on', { ascending: false }),
      supabaseClient.from('academic_years')
        .select('id, name, is_current').eq('school_id', schoolId)
        .order('starts_on', { ascending: false }),
      supabaseClient.from('class_levels')
        .select('id, name, is_active').eq('school_id', schoolId)
        .order('position'),
      supabaseClient.from('class_streams')
        .select('id, class_level_id, name').eq('school_id', schoolId)
        .order('position'),
    ])

    const resultNames = [
      'applicants', 'students', 'student documents', 'guardians',
      'guardian links', 'enrolment history', 'academic years', 'class levels', 'class streams',
    ]
    const failedIndex = requests.findIndex((result) => result.error)
    if (requestId !== latestRequest.current) return
    if (failedIndex >= 0) {
      throw messageFor(requests[failedIndex].error, `Unable to load ${resultNames[failedIndex]}`)
    }

    setApplicants(requests[0].data)
    setStudents(requests[1].data)
    setDocuments(requests[2].data)
    setGuardians(requests[3].data)
    setStudentGuardians(requests[4].data)
    setEnrollments(requests[5].data)
    setAcademicYears(requests[6].data)
    setClassLevels(requests[7].data)
    setClassStreams(requests[8].data)
    setSelectedApplicantId((current) =>
      requests[0].data.some((item) => item.id === current) ? current : '',
    )
    setSelectedStudentId((current) =>
      requests[1].data.some((item) => item.id === current) ? current : '',
    )
  }, [selectedSchoolId])

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(reloadData)
      .catch((requestError) => {
        if (active) setError(requestError instanceof Error ? requestError.message : String(requestError))
      })
      .finally(() => {
        if (active) setIsLoadingDetails(false)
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
      setIsLoadingDetails(true)
      setReloadKey((value) => value + 1)
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'The request could not be completed.')
    } finally {
      setIsSaving(false)
    }
  }

  async function confirmPersonAction() {
    if (!personAction) return
    await runAction(async () => {
      const { error: actionError } = await supabaseClient.rpc('manage_school_person', {
        p_school_id: selectedSchoolId,
        p_person_type: 'student',
        p_person_id: personAction.person.id,
        p_action: personAction.action,
        p_confirmation_name: personConfirmation.trim(),
      })
      if (actionError) throw actionError
      if (personAction.action === 'delete') setSelectedStudentId('')
      setPersonAction(null)
      setPersonConfirmation('')
    }, personAction.action === 'archive' ? 'Student archived; school history was preserved.' : 'Student and eligible linked records permanently deleted.')
  }

  function openApplicantDialog(applicant) {
    setEditingApplicantId(applicant?.id || null)
    setApplicantDraft(applicant ? {
      ...emptyApplicant,
      ...applicant,
      date_of_birth: applicant.date_of_birth || '',
    } : emptyApplicant)
    setApplicantDialogOpen(true)
  }

  async function saveApplicant(event) {
    event.preventDefault()
    await runAction(async () => {
      const { error: saveError } = await supabaseClient.rpc('save_applicant', {
        p_school_id: selectedSchoolId,
        p_applicant_id: editingApplicantId,
        p_first_name: applicantDraft.first_name,
        p_middle_name: applicantDraft.middle_name || null,
        p_last_name: applicantDraft.last_name,
        p_date_of_birth: applicantDraft.date_of_birth || null,
        p_sex: applicantDraft.sex,
        p_previous_school: applicantDraft.previous_school || null,
        p_guardian_name: applicantDraft.guardian_name,
        p_guardian_email: applicantDraft.guardian_email || null,
        p_guardian_phone: applicantDraft.guardian_phone || null,
        p_notes: applicantDraft.notes || null,
      })
      if (saveError) throw saveError
      setApplicantDialogOpen(false)
    }, editingApplicantId ? 'Applicant details saved.' : 'Applicant captured.')
  }

  function changeApplicantStatus(applicant, status) {
    return runAction(async () => {
      const { error: statusError } = await supabaseClient.rpc('set_applicant_status', {
        p_school_id: selectedSchoolId,
        p_applicant_id: applicant.id,
        p_status: status,
      })
      if (statusError) throw statusError
      setNotice(`Applicant marked ${status.replaceAll('_', ' ')}.`)
    }, `Applicant status updated.`)
  }

  const applicantColumns = [
    {
      key: 'name',
      label: 'Applicant',
      render: (applicant) => (
        <div className="admissions-identity">
          <strong>{[applicant.first_name, applicant.middle_name, applicant.last_name].filter(Boolean).join(' ')}</strong>
          <small>{applicant.guardian_name}{applicant.guardian_phone ? ` - ${applicant.guardian_phone}` : ''}</small>
        </div>
      ),
    },
    { key: 'status', label: 'Status', render: (applicant) => <StatusBadge status={applicant.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (applicant) => (
        <div className="admissions-actions">
          <Button variant="quiet" onClick={() => setSelectedApplicantId(applicant.id)}>
            Review
          </Button>
          {canManage && ['applied', 'under_review'].includes(applicant.status) && (
            <Button variant="quiet" onClick={() => openApplicantDialog(applicant)}>Edit</Button>
          )}
        </div>
      ),
    },
  ]

  const studentColumns = [
    { key: 'student_number', label: 'Student number' },
    {
      key: 'name',
      label: 'Learner',
      render: (student) => [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' '),
    },
    { key: 'status', label: 'Status', render: (student) => <StatusBadge status={student.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (student) => (
        <div className="admissions-actions">
          <Button variant="quiet" onClick={() => setSelectedStudentId(student.id)}>Open profile</Button>
          {canManagePeople && (
            <>
              <Button
                variant="secondary"
                disabled={isSaving || student.status === 'withdrawn'}
                onClick={() => {
                  setPersonAction({ action: 'archive', person: student })
                  setPersonConfirmation('')
                }}
              >
                Archive
              </Button>
              <Button
                variant="danger"
                disabled={isSaving}
                onClick={() => {
                  setPersonAction({ action: 'delete', person: student })
                  setPersonConfirmation('')
                }}
              >
                Delete permanently
              </Button>
            </>
          )}
        </div>
      ),
    },
  ]

  const tabs = [
    {
      id: 'applicants',
      label: `Applicants (${applicants.length})`,
      panel: (
        <div className="admissions-panel">
          {canManage && (
            <div className="admissions-toolbar">
              <p>Capture an applicant, review their checklist, and record a decision.</p>
              <Button onClick={() => openApplicantDialog(null)}>Add applicant</Button>
            </div>
          )}
          <DataTable
            caption="Applicants"
            columns={applicantColumns}
            rows={applicants}
            emptyMessage="No applicants have been recorded for this school."
          />
          {selectedApplicant && (
            <ApplicantReview
              key={`applicant-review-${selectedApplicant.id}`}
              applicant={selectedApplicant}
              student={studentForApplicant}
              documents={documents.filter((item) => item.applicant_id === selectedApplicant.id)}
              canManage={canManage}
              isSaving={isSaving}
              onStatusChange={(status) => changeApplicantStatus(selectedApplicant, status)}
              onApprove={() => runAction(async () => {
                const { error: approvalError } = await supabaseClient.rpc('approve_applicant', {
                  p_school_id: selectedSchoolId,
                  p_applicant_id: selectedApplicant.id,
                })
                if (approvalError) throw approvalError
              }, 'Applicant approved and student profile created.')}
              onSaveDocument={(document) => runAction(async () => {
                const { error: saveError } = await supabaseClient.rpc('save_student_document', {
                  p_school_id: selectedSchoolId,
                  p_document_id: document.id || null,
                  p_applicant_id: selectedApplicant.id,
                  p_student_id: null,
                  p_document_type: document.document_type,
                  p_title: document.title,
                  p_status: document.status,
                  p_file_path: document.file_path || null,
                  p_notes: document.notes || null,
                })
                if (saveError) throw saveError
              }, 'Document checklist updated.')}
              onOpenStudent={() => {
                setSelectedStudentId(studentForApplicant.id)
                setActiveTab('students')
              }}
            />
          )}
        </div>
      ),
    },
    {
      id: 'students',
      label: `Learners (${students.length})`,
      panel: (
        <div className="admissions-panel">
          {canManage && (
            <Feedback tone="info">
              To enrol a learner, approve their application, open their profile, link a guardian, then save a class placement for the academic year.
              Invite the learner or guardian by email from Portals and communication → Linked users.
            </Feedback>
          )}
          <DataTable
            caption="Students"
            columns={studentColumns}
            rows={students}
            emptyMessage="Approved applicants will appear here as learners."
          />
          {selectedStudent && (
            <StudentProfile
              key={`student-profile-${selectedStudent.id}`}
              student={selectedStudent}
              documents={documents.filter((item) => item.student_id === selectedStudent.id)}
              guardians={guardians}
              links={studentGuardians.filter((item) => item.student_id === selectedStudent.id)}
              enrollments={enrollments.filter((item) => item.student_id === selectedStudent.id)}
              academicYears={academicYears}
              classLevels={classLevels}
              classStreams={classStreams}
              canManage={canManage}
              isSaving={isSaving}
              onSaveProfile={(profile) => runAction(async () => {
                const { error: profileError } = await supabaseClient.rpc('save_student_profile', {
                  p_school_id: selectedSchoolId,
                  p_student_id: selectedStudent.id,
                  p_first_name: profile.first_name,
                  p_middle_name: profile.middle_name || null,
                  p_last_name: profile.last_name,
                  p_date_of_birth: profile.date_of_birth || null,
                  p_sex: profile.sex,
                  p_status: profile.status,
                })
                if (profileError) throw profileError
              }, 'Student profile saved.')}
              onSaveGuardian={(guardian) => runAction(async () => {
                const { error: guardianError } = await supabaseClient.rpc('save_guardian_link', {
                  p_school_id: selectedSchoolId,
                  p_student_id: selectedStudent.id,
                  p_guardian_id: guardian.guardian_id || null,
                  p_full_name: guardian.full_name,
                  p_email: guardian.email || null,
                  p_phone: guardian.phone || null,
                  p_relationship: guardian.relationship,
                  p_is_primary: guardian.is_primary,
                  p_authorized_pickup: guardian.authorized_pickup,
                })
                if (guardianError) throw guardianError
              }, 'Guardian linked to student.')}
              onUnlinkGuardian={(guardianId) => runAction(async () => {
                const { error: unlinkError } = await supabaseClient.rpc('unlink_student_guardian', {
                  p_school_id: selectedSchoolId,
                  p_student_id: selectedStudent.id,
                  p_guardian_id: guardianId,
                })
                if (unlinkError) throw unlinkError
              }, 'Guardian unlinked.')}
              onSaveEnrollment={(enrollment) => runAction(async () => {
                const { error: enrollmentError } = await supabaseClient.rpc('save_enrollment', {
                  p_school_id: selectedSchoolId,
                  p_enrollment_id: enrollment.id || null,
                  p_student_id: selectedStudent.id,
                  p_academic_year_id: enrollment.academic_year_id,
                  p_class_level_id: enrollment.class_level_id,
                  p_class_stream_id: enrollment.class_stream_id || null,
                  p_status: enrollment.status,
                  p_starts_on: enrollment.starts_on,
                  p_ends_on: enrollment.ends_on || null,
                })
                if (enrollmentError) throw enrollmentError
              }, 'Class placement saved.')}
              onSaveDocument={(document) => runAction(async () => {
                const { error: saveError } = await supabaseClient.rpc('save_student_document', {
                  p_school_id: selectedSchoolId,
                  p_document_id: document.id || null,
                  p_applicant_id: null,
                  p_student_id: selectedStudent.id,
                  p_document_type: document.document_type,
                  p_title: document.title,
                  p_status: document.status,
                  p_file_path: document.file_path || null,
                  p_notes: document.notes || null,
                })
                if (saveError) throw saveError
              }, 'Document checklist updated.')}
            />
          )}
        </div>
      ),
    },
  ]

  return (
    <section className="admissions-learners">
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      {isLoadingSchools ? (
        <LoadingState message="Loading schools" />
      ) : schools.length === 0 ? (
        <Feedback tone="warning">No school with admissions access is available for this account.</Feedback>
      ) : (
        <>
          <div className="admissions-school-heading">
            <div>
              <h2>{schools.find((school) => school.id === selectedSchoolId)?.name}</h2>
              <p>Admissions, student records, guardians and class placements.</p>
            </div>
            {schools.length > 1 && (
              <SelectField
                id="admissions-school"
                label="School"
                value={selectedSchoolId}
                onChange={(event) => {
                  setSelectedSchoolId(event.target.value)
                  setIsLoadingDetails(true)
                  setSelectedApplicantId('')
                  setSelectedStudentId('')
                  setError('')
                }}
                options={schools.map((school) => ({ value: school.id, label: school.name }))}
              />
            )}
          </div>
          {isLoadingDetails ? <LoadingState message="Loading admissions and learner records" /> : (
            <Tabs
              label="Admissions and learners"
              selectedId={activeTab}
              onChange={setActiveTab}
              tabs={tabs}
            />
          )}
        </>
      )}
      <Dialog
        open={applicantDialogOpen}
        onOpenChange={setApplicantDialogOpen}
        title={editingApplicantId ? 'Edit applicant' : 'Capture applicant'}
        description="Enter learner and guardian contact details."
        actions={(
          <>
            <Button variant="secondary" onClick={() => setApplicantDialogOpen(false)}>Cancel</Button>
            <Button type="submit" form="applicant-form" busy={isSaving}>
              Save applicant
            </Button>
          </>
        )}
      >
        <form className="admissions-form" id="applicant-form" onSubmit={saveApplicant}>
          <div className="admissions-grid">
            <Field id="applicant-first-name" label="First name" required value={applicantDraft.first_name}
              onChange={(event) => setApplicantDraft({ ...applicantDraft, first_name: event.target.value })} />
            <Field id="applicant-middle-name" label="Middle name" value={applicantDraft.middle_name || ''}
              onChange={(event) => setApplicantDraft({ ...applicantDraft, middle_name: event.target.value })} />
            <Field id="applicant-last-name" label="Last name" required value={applicantDraft.last_name}
              onChange={(event) => setApplicantDraft({ ...applicantDraft, last_name: event.target.value })} />
            <Field id="applicant-date-of-birth" label="Date of birth" type="date" value={applicantDraft.date_of_birth || ''}
              onChange={(event) => setApplicantDraft({ ...applicantDraft, date_of_birth: event.target.value })} />
            <SelectField id="applicant-sex" label="Sex" value={applicantDraft.sex}
              onChange={(event) => setApplicantDraft({ ...applicantDraft, sex: event.target.value })}
              options={sexOptions} />
            <Field id="applicant-previous-school" label="Previous school" value={applicantDraft.previous_school || ''}
              onChange={(event) => setApplicantDraft({ ...applicantDraft, previous_school: event.target.value })} />
            <Field id="applicant-guardian-name" label="Guardian full name" required value={applicantDraft.guardian_name}
              onChange={(event) => setApplicantDraft({ ...applicantDraft, guardian_name: event.target.value })} />
            <Field id="applicant-guardian-email" label="Guardian email" type="email" value={applicantDraft.guardian_email || ''}
              onChange={(event) => setApplicantDraft({ ...applicantDraft, guardian_email: event.target.value })} />
            <Field id="applicant-guardian-phone" label="Guardian phone" value={applicantDraft.guardian_phone || ''}
              onChange={(event) => setApplicantDraft({ ...applicantDraft, guardian_phone: event.target.value })} />
          </div>
          <label className="admissions-label" htmlFor="applicant-notes">Notes</label>
          <textarea id="applicant-notes" value={applicantDraft.notes || ''} rows="3"
            onChange={(event) => setApplicantDraft({ ...applicantDraft, notes: event.target.value })} />
        </form>
      </Dialog>
      <Dialog
        open={Boolean(personAction)}
        onOpenChange={(open) => {
            if (!open && !isSaving) {
              setPersonAction(null)
              setPersonConfirmation('')
            }
        }}
        title={personAction?.action === 'delete' ? 'Permanently delete student' : 'Archive student'}
        description={personAction?.action === 'delete'
            ? 'This removes the student, admissions details, attendance, assessment history and unshared guardian records. Students with finance history cannot be permanently deleted. The login identity, if any, is not deleted.'
            : 'This withdraws the student, closes active enrolments and hides this learner from student and guardian dashboards while preserving school history.'}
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
                {personAction?.action === 'delete' ? 'Delete permanently' : 'Archive student'}
              </Button>
            </>
        )}
      >
        {personAction && (
            <Field
              id="student-lifecycle-confirmation"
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

const sexOptions = [
  { value: 'unspecified', label: 'Not specified' },
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
]

function StatusBadge({ status }) {
  const tone = ['approved', 'active', 'enrolled', 'verified'].includes(status)
    ? 'success'
    : ['declined', 'withdrawn', 'inactive', 'rejected'].includes(status)
      ? 'danger'
      : ['under_review', 'required'].includes(status)
        ? 'warning'
        : 'neutral'
  return <Badge tone={tone}>{status.replaceAll('_', ' ')}</Badge>
}

function ApplicantReview({
  applicant,
  student,
  documents,
  canManage,
  isSaving,
  onStatusChange,
  onApprove,
  onSaveDocument,
  onOpenStudent,
}) {
  const canDecide = canManage && ['applied', 'under_review'].includes(applicant.status)
  return (
    <Card className="admissions-record-card">
      <div className="admissions-section-heading">
        <div>
          <p className="admissions-eyebrow">APPLICATION REVIEW</p>
          <h3>{[applicant.first_name, applicant.middle_name, applicant.last_name].filter(Boolean).join(' ')}</h3>
          <p>{applicant.guardian_name} - {applicant.guardian_email || applicant.guardian_phone || 'No guardian contact details'}</p>
        </div>
        <StatusBadge status={applicant.status} />
      </div>
      <DocumentChecklist key={`applicant-documents-${applicant.id}`} documents={documents} canManage={canManage} isSaving={isSaving} onSave={onSaveDocument} />
      {student && (
        <Feedback tone="success">
          Student number {student.student_number} has been generated.
          <Button className="admissions-link-button" variant="quiet" onClick={onOpenStudent}>Open learner profile</Button>
        </Feedback>
      )}
      {canDecide && (
        <div className="admissions-actions">
          {applicant.status === 'applied' && (
            <Button variant="secondary" disabled={isSaving} onClick={() => onStatusChange('under_review')}>Start review</Button>
          )}
          <Button variant="secondary" disabled={isSaving} onClick={() => onStatusChange('withdrawn')}>Withdraw</Button>
          <Button variant="danger" disabled={isSaving} onClick={() => onStatusChange('declined')}>Decline</Button>
          <Button disabled={isSaving} onClick={onApprove}>Approve and create learner</Button>
        </div>
      )}
    </Card>
  )
}

function DocumentChecklist({ documents, canManage, isSaving, onSave }) {
  const [documentDraft, setDocumentDraft] = useState({
    document_type: 'birth_certificate',
    title: '',
    status: 'required',
    file_path: '',
    notes: '',
  })
  return (
    <div className="admissions-subsection">
      <div className="admissions-section-heading">
        <div>
          <h4>Document checklist</h4>
          <p>Record required and received documents. Stored file references stay restricted to admissions staff.</p>
        </div>
      </div>
      {documents.length === 0 ? (
        <p className="admissions-empty-inline">No documents have been added.</p>
      ) : (
        <ul className="admissions-document-list">
          {documents.map((document) => (
            <li key={document.id}>
              <div>
                <strong>{document.title}</strong>
                <small>{documentTypes.find((type) => type.value === document.document_type)?.label || document.document_type}</small>
              </div>
              {canManage ? (
                <SelectField
                  id={`document-status-${document.id}`}
                  label={`${document.title} status`}
                  className="admissions-status-select"
                  value={document.status}
                  onChange={(event) => onSave({ ...document, status: event.target.value })}
                  options={['required', 'received', 'verified', 'rejected'].map((status) => ({ value: status, label: status.replaceAll('_', ' ') }))}
                />
              ) : <StatusBadge status={document.status} />}
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <form className="admissions-inline-form" onSubmit={(event) => {
          event.preventDefault()
          if (!documentDraft.title.trim()) return
          onSave(documentDraft)
          setDocumentDraft({ ...documentDraft, title: '' })
        }}>
          <Field id="document-title" label="Add checklist item" required value={documentDraft.title}
            onChange={(event) => setDocumentDraft({ ...documentDraft, title: event.target.value })} />
          <SelectField id="document-type" label="Type" value={documentDraft.document_type}
            onChange={(event) => setDocumentDraft({ ...documentDraft, document_type: event.target.value })}
            options={documentTypes} />
          <Button type="submit" busy={isSaving}>Add document</Button>
        </form>
      )}
    </div>
  )
}

function StudentProfile({
  student,
  documents,
  guardians,
  links,
  enrollments,
  academicYears,
  classLevels,
  classStreams,
  canManage,
  isSaving,
  onSaveProfile,
  onSaveGuardian,
  onUnlinkGuardian,
  onSaveEnrollment,
  onSaveDocument,
}) {
  const [draft, setDraft] = useState(student)
  const [guardianDraft, setGuardianDraft] = useState({
    guardian_id: '',
    full_name: '',
    email: '',
    phone: '',
    relationship: 'Parent',
    is_primary: false,
    authorized_pickup: false,
  })
  const [enrollmentDraft, setEnrollmentDraft] = useState({
    academic_year_id: academicYears.find((year) => year.is_current)?.id || academicYears[0]?.id || '',
    class_level_id: classLevels.find((level) => level.is_active)?.id || '',
    class_stream_id: '',
    status: 'enrolled',
    starts_on: '',
    ends_on: '',
  })

  const guardianById = new Map(guardians.map((guardian) => [guardian.id, guardian]))
  const yearById = new Map(academicYears.map((year) => [year.id, year.name]))
  const levelById = new Map(classLevels.map((level) => [level.id, level.name]))
  const streamById = new Map(classStreams.map((stream) => [stream.id, stream.name]))
  const availableStreams = classStreams.filter((stream) => stream.class_level_id === enrollmentDraft.class_level_id)

  return (
    <Card className="admissions-record-card">
      <div className="admissions-section-heading">
        <div>
          <p className="admissions-eyebrow">LEARNER PROFILE</p>
          <h3>{student.student_number}</h3>
        </div>
        <StatusBadge status={student.status} />
      </div>
      <form className="admissions-form" onSubmit={(event) => {
        event.preventDefault()
        onSaveProfile(draft)
      }}>
        <div className="admissions-grid">
          <Field id="student-first-name" label="First name" required disabled={!canManage} value={draft.first_name}
            onChange={(event) => setDraft({ ...draft, first_name: event.target.value })} />
          <Field id="student-middle-name" label="Middle name" disabled={!canManage} value={draft.middle_name || ''}
            onChange={(event) => setDraft({ ...draft, middle_name: event.target.value })} />
          <Field id="student-last-name" label="Last name" required disabled={!canManage} value={draft.last_name}
            onChange={(event) => setDraft({ ...draft, last_name: event.target.value })} />
          <Field id="student-date-of-birth" label="Date of birth" type="date" disabled={!canManage}
            value={draft.date_of_birth || ''} onChange={(event) => setDraft({ ...draft, date_of_birth: event.target.value })} />
          <SelectField id="student-sex" label="Sex" disabled={!canManage} value={draft.sex}
            onChange={(event) => setDraft({ ...draft, sex: event.target.value })} options={sexOptions} />
          <SelectField id="student-status" label="Student status" disabled={!canManage} value={draft.status}
            onChange={(event) => setDraft({ ...draft, status: event.target.value })}
            options={['active', 'inactive', 'graduated', 'withdrawn'].map((status) => ({ value: status, label: status }))} />
        </div>
        {canManage && <Button type="submit" busy={isSaving}>Save profile</Button>}
      </form>

      <div className="admissions-subsection">
        <div className="admissions-section-heading"><div><h4>Guardians</h4><p>Link and maintain guardian contacts for this learner.</p></div></div>
        {links.length === 0 ? <p className="admissions-empty-inline">No guardians linked.</p> : (
          <ul className="admissions-document-list">
            {links.map((link) => {
              const guardian = guardianById.get(link.guardian_id)
              if (!guardian) return null
              return (
                <li key={link.guardian_id}>
                  <div><strong>{guardian.full_name} {link.is_primary && <Badge tone="success">Primary</Badge>}</strong>
                    <small>{link.relationship} - {guardian.email || guardian.phone || 'No contact details'}{link.authorized_pickup ? ' - Pickup authorized' : ''}</small></div>
                  {canManage && <Button variant="quiet" onClick={() => onUnlinkGuardian(guardian.id)}>Unlink</Button>}
                </li>
              )
            })}
          </ul>
        )}
        {canManage && (
          <form className="admissions-inline-form" onSubmit={(event) => {
            event.preventDefault()
            if (!guardianDraft.full_name.trim()) return
            onSaveGuardian(guardianDraft)
            setGuardianDraft({ ...guardianDraft, guardian_id: '', full_name: '', email: '', phone: '' })
          }}>
            <SelectField id="existing-guardian" label="Existing guardian (optional)" value={guardianDraft.guardian_id}
              onChange={(event) => {
                const guardianId = event.target.value
                const existing = guardians.find((item) => item.id === guardianId)
                setGuardianDraft({
                  ...guardianDraft,
                  guardian_id: guardianId,
                  full_name: existing?.full_name || guardianDraft.full_name,
                  email: existing?.email || '',
                  phone: existing?.phone || '',
                })
              }}
              options={[{ value: '', label: 'Create a new guardian' }, ...guardians.map((item) => ({ value: item.id, label: item.full_name }))]} />
            <Field id="guardian-full-name" label="Guardian name" required value={guardianDraft.full_name}
              onChange={(event) => setGuardianDraft({ ...guardianDraft, full_name: event.target.value })} />
            <Field id="guardian-email" label="Email" type="email" value={guardianDraft.email}
              onChange={(event) => setGuardianDraft({ ...guardianDraft, email: event.target.value })} />
            <Field id="guardian-phone" label="Phone" value={guardianDraft.phone}
              onChange={(event) => setGuardianDraft({ ...guardianDraft, phone: event.target.value })} />
            <Field id="guardian-relationship" label="Relationship" required value={guardianDraft.relationship}
              onChange={(event) => setGuardianDraft({ ...guardianDraft, relationship: event.target.value })} />
            <label className="admissions-checkbox"><input type="checkbox" checked={guardianDraft.is_primary}
              onChange={(event) => setGuardianDraft({ ...guardianDraft, is_primary: event.target.checked })} /> Primary guardian</label>
            <label className="admissions-checkbox"><input type="checkbox" checked={guardianDraft.authorized_pickup}
              onChange={(event) => setGuardianDraft({ ...guardianDraft, authorized_pickup: event.target.checked })} /> Authorized pickup</label>
            <Button type="submit" busy={isSaving}>Link guardian</Button>
          </form>
        )}
      </div>

      <div className="admissions-subsection">
        <div className="admissions-section-heading"><div><h4>Enrolment history and class placement</h4><p>One enrolment per learner per academic year; prior years remain in the history.</p></div></div>
        {enrollments.length === 0 ? <p className="admissions-empty-inline">No enrolments recorded.</p> : (
          <ul className="admissions-document-list">
            {enrollments.map((enrollment) => (
              <li key={enrollment.id}>
                <div><strong>{yearById.get(enrollment.academic_year_id) || 'Academic year'} - {levelById.get(enrollment.class_level_id) || 'Class'}</strong>
                  <small>{enrollment.class_stream_id ? `${streamById.get(enrollment.class_stream_id) || 'Stream'} - ` : ''}{enrollment.starts_on}{enrollment.ends_on ? ` to ${enrollment.ends_on}` : ''}</small></div>
                <StatusBadge status={enrollment.status} />
              </li>
            ))}
          </ul>
        )}
        {canManage && (
          <form className="admissions-inline-form" onSubmit={(event) => {
            event.preventDefault()
            if (!enrollmentDraft.academic_year_id || !enrollmentDraft.class_level_id || !enrollmentDraft.starts_on) return
            onSaveEnrollment(enrollmentDraft)
          }}>
            <SelectField id="enrollment-year" label="Academic year" value={enrollmentDraft.academic_year_id}
              onChange={(event) => setEnrollmentDraft({ ...enrollmentDraft, academic_year_id: event.target.value })}
              options={[{ value: '', label: 'Select academic year', disabled: true }, ...academicYears.map((year) => ({ value: year.id, label: year.name }))]} />
            <SelectField id="enrollment-level" label="Class level" value={enrollmentDraft.class_level_id}
              onChange={(event) => setEnrollmentDraft({ ...enrollmentDraft, class_level_id: event.target.value, class_stream_id: '' })}
              options={[{ value: '', label: 'Select class level', disabled: true }, ...classLevels.filter((level) => level.is_active).map((level) => ({ value: level.id, label: level.name }))]} />
            <SelectField id="enrollment-stream" label="Stream (optional)" value={enrollmentDraft.class_stream_id}
              onChange={(event) => setEnrollmentDraft({ ...enrollmentDraft, class_stream_id: event.target.value })}
              options={[{ value: '', label: 'No stream' }, ...availableStreams.map((stream) => ({ value: stream.id, label: stream.name }))]} />
            <SelectField id="enrollment-status" label="Status" value={enrollmentDraft.status}
              onChange={(event) => setEnrollmentDraft({ ...enrollmentDraft, status: event.target.value })}
              options={['enrolled', 'completed', 'withdrawn', 'transferred'].map((status) => ({ value: status, label: status }))} />
            <Field id="enrollment-start" label="Start date" type="date" required value={enrollmentDraft.starts_on}
              onChange={(event) => setEnrollmentDraft({ ...enrollmentDraft, starts_on: event.target.value })} />
            <Field id="enrollment-end" label="End date" type="date" value={enrollmentDraft.ends_on}
              onChange={(event) => setEnrollmentDraft({ ...enrollmentDraft, ends_on: event.target.value })} />
            <Button type="submit" busy={isSaving}>Save class placement</Button>
          </form>
        )}
      </div>
      <div className="admissions-subsection">
        <h4>Student document checklist</h4>
        <DocumentChecklist key={`student-documents-${student.id}`} documents={documents} canManage={canManage} isSaving={isSaving} onSave={onSaveDocument} />
      </div>
    </Card>
  )
}

export default AdmissionsLearners
