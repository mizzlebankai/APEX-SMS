import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabaseClient } from '../lib/supabase.js'
import { errorMessage } from '../lib/errorMessage.js'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Feedback,
  Field,
  LoadingState,
  SelectField,
} from './ui.jsx'
import './AssessmentsResults.css'

const emptyAssessment = {
  class_subject_id: '',
  component_id: '',
  title: '',
  assessment_type: 'continuous',
  maximum_score: '100',
}

function messageFor(error, action) {
  return `${action}: ${error.message}`
}

function AssessmentsResults({
  viewableSchoolIds,
  manageableSchoolIds,
  entrySchoolIds,
  reviewSchoolIds,
  publishSchoolIds,
  reportSchoolIds,
}) {
  const viewableIds = useMemo(() => [...viewableSchoolIds], [viewableSchoolIds])
  const manageableIds = useMemo(() => [...manageableSchoolIds], [manageableSchoolIds])
  const entryIds = useMemo(() => [...entrySchoolIds], [entrySchoolIds])
  const reviewIds = useMemo(() => [...reviewSchoolIds], [reviewSchoolIds])
  const publishIds = useMemo(() => [...publishSchoolIds], [publishSchoolIds])
  const reportIds = useMemo(() => [...reportSchoolIds], [reportSchoolIds])
  const [schools, setSchools] = useState([])
  const [selectedSchoolId, setSelectedSchoolId] = useState('')
  const [years, setYears] = useState([])
  const [terms, setTerms] = useState([])
  const [selectedYearId, setSelectedYearId] = useState('')
  const [selectedTermId, setSelectedTermId] = useState('')
  const [classSubjects, setClassSubjects] = useState([])
  const [subjects, setSubjects] = useState([])
  const [levels, setLevels] = useState([])
  const [streams, setStreams] = useState([])
  const [components, setComponents] = useState([])
  const [assessments, setAssessments] = useState([])
  const [marks, setMarks] = useState([])
  const [gradingSchemes, setGradingSchemes] = useState([])
  const [gradingBands, setGradingBands] = useState([])
  const [auditHistory, setAuditHistory] = useState([])
  const [selectedClassSubjectId, setSelectedClassSubjectId] = useState('')
  const [selectedAssessmentId, setSelectedAssessmentId] = useState('')
  const [assessmentDraft, setAssessmentDraft] = useState(emptyAssessment)
  const [componentDraft, setComponentDraft] = useState({ name: '', weight: '', position: '1' })
  const [componentWeights, setComponentWeights] = useState({})
  const [learners, setLearners] = useState([])
  const [markDrafts, setMarkDrafts] = useState({})
  const [selectedReportStudentId, setSelectedReportStudentId] = useState('')
  const [reportCard, setReportCard] = useState([])
  const [reportStudent, setReportStudent] = useState(null)
  const [reviewReason, setReviewReason] = useState('')
  const [activeSection, setActiveSection] = useState('assessment')
  const [isLoadingSchools, setIsLoadingSchools] = useState(true)
  const [isLoadingDetails, setIsLoadingDetails] = useState(false)
  const [isLoadingGrid, setIsLoadingGrid] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const latestRequest = useRef(0)

  const canManage = manageableIds.includes(selectedSchoolId)
  const canEnter = entryIds.includes(selectedSchoolId)
  const canReview = reviewIds.includes(selectedSchoolId)
  const canPublish = publishIds.includes(selectedSchoolId)
  const canViewReports = reportIds.includes(selectedSchoolId)
  const schoolIdsKey = viewableIds.join('|')
  const selectedAssessment = assessments.find((item) => item.id === selectedAssessmentId)
  const selectedOffering = classSubjects.find(
    (item) => item.id === selectedClassSubjectId,
  )
  const selectedYear = years.find((item) => item.id === selectedYearId)
  const selectedTerm = terms.find((item) => item.id === selectedTermId)
  const assessmentRows = assessments
    .filter((item) =>
      item.academic_year_id === selectedYearId
      && item.academic_term_id === selectedTermId
      && item.class_subject_id === selectedClassSubjectId,
    )
    .map((item) => ({
      ...item,
      component_name: components.find((component) => component.id === item.component_id)?.name || '—',
    }))
  const termComponents = components.filter((component) =>
    component.academic_year_id === selectedYearId
    && component.academic_term_id === selectedTermId
    && component.class_subject_id === selectedClassSubjectId,
  )
  const visibleClassSubjects = classSubjects.filter((item) => item.academic_year_id === selectedYearId)
  const visibleTerms = terms.filter((term) => term.academic_year_id === selectedYearId)
  const currentMarksByStudent = new Map(
    marks.filter((mark) => mark.assessment_id === selectedAssessmentId)
      .map((mark) => [mark.student_id, mark]),
  )
  const totalWeight = termComponents.reduce((sum, component) => sum + Number(component.weight), 0)
  const defaultScheme = gradingSchemes.find((scheme) => scheme.is_default)
  const defaultBands = gradingBands
    .filter((band) => band.grading_scheme_id === defaultScheme?.id)
    .sort((a, b) => Number(a.minimum_score) - Number(b.minimum_score))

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
        .from('schools').select('id, name').in('id', viewableIds).order('name')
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
    return () => { active = false }
  }, [schoolIdsKey, viewableIds])

  const reloadData = useCallback(async () => {
    const requestId = ++latestRequest.current
    if (!selectedSchoolId || !supabaseClient) {
      setYears([])
      setTerms([])
      setClassSubjects([])
      setSubjects([])
      setLevels([])
      setStreams([])
      setComponents([])
      setAssessments([])
      setMarks([])
      setGradingSchemes([])
      setGradingBands([])
      setAuditHistory([])
      setLearners([])
      setIsLoadingDetails(false)
      return
    }
    setIsLoadingDetails(true)
    const schoolId = selectedSchoolId
    const results = await Promise.all([
      supabaseClient.from('academic_years')
        .select('id, name, is_current').eq('school_id', schoolId).order('starts_on', { ascending: false }),
      supabaseClient.from('academic_terms')
        .select('id, academic_year_id, name, position').eq('school_id', schoolId).order('position'),
      supabaseClient.from('class_subjects')
        .select('id, academic_year_id, class_level_id, class_stream_id, subject_id').eq('school_id', schoolId),
      supabaseClient.from('subjects')
        .select('id, name, code').eq('school_id', schoolId).order('name'),
      supabaseClient.from('class_levels')
        .select('id, name').eq('school_id', schoolId).order('position'),
      supabaseClient.from('class_streams')
        .select('id, class_level_id, name').eq('school_id', schoolId).order('position'),
      supabaseClient.from('assessment_components')
        .select('id, academic_year_id, academic_term_id, class_subject_id, name, weight, position')
        .eq('school_id', schoolId).order('position'),
      supabaseClient.from('assessments')
        .select('id, academic_year_id, academic_term_id, class_subject_id, component_id, title, assessment_type, maximum_score, status, revision, submitted_by, approved_by')
        .eq('school_id', schoolId).order('created_at', { ascending: false }),
      supabaseClient.from('assessment_marks')
        .select('id, assessment_id, student_id, score, note').eq('school_id', schoolId),
      supabaseClient.from('grading_schemes')
        .select('id, name, maximum_score, is_default').eq('school_id', schoolId),
      supabaseClient.from('grading_bands')
        .select('id, grading_scheme_id, grade, label, minimum_score, position')
        .eq('school_id', schoolId).order('position'),
      supabaseClient.from('assessment_audit_history')
        .select('id, action, entity_type, entity_id, metadata, created_at')
        .eq('school_id', schoolId).order('created_at', { ascending: false }).limit(100),
    ])
    if (requestId !== latestRequest.current) return
    const failed = results.find((result) => result.error)
    if (failed) {
      setError(messageFor(failed.error, 'Unable to load assessment records'))
      setIsLoadingDetails(false)
      return
    }
    const [
      yearResult, termResult, classSubjectResult, subjectResult, levelResult, streamResult,
      componentResult, assessmentResult, markResult, schemeResult, bandResult, auditResult,
    ] = results
    setYears(yearResult.data)
    setTerms(termResult.data)
    setSelectedYearId((current) =>
      yearResult.data.some((year) => year.id === current)
        ? current
        : yearResult.data.find((year) => year.is_current)?.id || yearResult.data[0]?.id || '',
    )
    setSelectedTermId((current) =>
      termResult.data.some((term) => term.id === current)
        ? current
        : termResult.data.find((term) => term.academic_year_id === yearResult.data.find((year) => year.is_current)?.id)?.id
          || termResult.data[0]?.id || '',
    )
    setClassSubjects(classSubjectResult.data)
    setSubjects(subjectResult.data)
    setLevels(levelResult.data)
    setStreams(streamResult.data)
    setComponents(componentResult.data)
    setComponentWeights(Object.fromEntries(componentResult.data.map((item) => [item.id, String(item.weight)])))
    setAssessments(assessmentResult.data)
    setMarks(markResult.data)
    setGradingSchemes(schemeResult.data)
    setGradingBands(bandResult.data)
    setAuditHistory(auditResult.data)
    setSelectedClassSubjectId((current) =>
      classSubjectResult.data.some((item) => item.id === current)
        ? current
        : classSubjectResult.data.find((item) =>
          item.academic_year_id === (yearResult.data.find((year) => year.is_current)?.id || yearResult.data[0]?.id),
        )?.id || '',
    )
    setSelectedAssessmentId((current) =>
      assessmentResult.data.some((item) => item.id === current) ? current : '',
    )
    setError('')
    setIsLoadingDetails(false)
  }, [selectedSchoolId])

  useEffect(() => {
    let active = true
    Promise.resolve().then(reloadData).catch((requestError) => {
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

  useEffect(() => {
    let active = true
    async function loadGrid() {
      if (!selectedSchoolId || !selectedYearId || !selectedClassSubjectId || !supabaseClient) {
        setLearners([])
        setMarkDrafts({})
        setIsLoadingGrid(false)
        return
      }
      setIsLoadingGrid(true)
      const learnerResult = selectedAssessmentId
        ? await supabaseClient.rpc('list_assessment_learners', { p_assessment_id: selectedAssessmentId })
        : await supabaseClient.rpc('list_class_subject_learners', {
          p_school_id: selectedSchoolId,
          p_academic_year_id: selectedYearId,
          p_class_subject_id: selectedClassSubjectId,
        })
      const markResult = selectedAssessmentId
        ? await supabaseClient.from('assessment_marks')
          .select('student_id, score, note').eq('school_id', selectedSchoolId)
          .eq('assessment_id', selectedAssessmentId)
        : { data: [], error: null }
      if (!active) return
      if (learnerResult.error || markResult.error) {
        setError(messageFor(learnerResult.error || markResult.error, 'Unable to load score-entry grid'))
      } else {
        setLearners(learnerResult.data)
        setMarkDrafts(Object.fromEntries(markResult.data.map((mark) => [
          mark.student_id,
          { score: String(mark.score), note: mark.note || '' },
        ])))
        setError('')
      }
      setIsLoadingGrid(false)
    }
    loadGrid().catch((requestError) => {
      if (active) {
        setError(requestError instanceof Error ? requestError.message : 'Unable to load score-entry grid.')
        setIsLoadingGrid(false)
      }
    })
    return () => { active = false }
  }, [selectedAssessmentId, selectedSchoolId, selectedYearId, selectedClassSubjectId, reloadKey])

  async function runAction(action, successMessage) {
    setError('')
    setNotice('')
    setIsSaving(true)
    try {
      await action()
      setNotice(successMessage)
      setReloadKey((value) => value + 1)
    } catch (actionError) {
      setError(errorMessage(actionError, 'The request could not be completed.'))
    } finally {
      setIsSaving(false)
    }
  }

  async function saveComponent(event) {
    event.preventDefault()
    const name = componentDraft.name.trim()
    const weight = Number(componentDraft.weight)
    if (!name || weight <= 0 || weight > 100 || !selectedClassSubjectId || !selectedTermId) {
      setError('Provide a component name, a weight between 0 and 100, a class subject and a term.')
      return
    }
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from('assessment_components').insert({
        school_id: selectedSchoolId,
        academic_year_id: selectedYearId,
        academic_term_id: selectedTermId,
        class_subject_id: selectedClassSubjectId,
        name,
        weight,
        position: Number(componentDraft.position) || termComponents.length + 1,
      })
      if (requestError) throw requestError
      setComponentDraft({ name: '', weight: '', position: String(termComponents.length + 2) })
    }, 'Assessment component added.')
  }

  async function updateComponentWeight(component) {
    const weight = Number(componentWeights[component.id])
    if (!Number.isFinite(weight) || weight <= 0 || weight > 100) {
      setError('Component weights must be between 0 and 100.')
      return
    }
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from('assessment_components')
        .update({ weight }).eq('school_id', selectedSchoolId).eq('id', component.id)
      if (requestError) throw requestError
    }, 'Component weight updated.')
  }

  async function createAssessment(event) {
    event.preventDefault()
    const maximumScore = Number(assessmentDraft.maximum_score)
    if (!assessmentDraft.title.trim() || !assessmentDraft.component_id
      || !Number.isFinite(maximumScore) || maximumScore <= 0) {
      setError('Provide an assessment title, component and positive maximum score.')
      return
    }
    await runAction(async () => {
      const { data, error: requestError } = await supabaseClient.from('assessments').insert({
        school_id: selectedSchoolId,
        academic_year_id: selectedYearId,
        academic_term_id: selectedTermId,
        class_subject_id: selectedClassSubjectId,
        component_id: assessmentDraft.component_id,
        title: assessmentDraft.title.trim(),
        assessment_type: assessmentDraft.assessment_type,
        maximum_score: maximumScore,
      }).select('id').single()
      if (requestError) throw requestError
      setAssessmentDraft({ ...emptyAssessment, class_subject_id: selectedClassSubjectId })
      setSelectedAssessmentId(data.id)
    }, 'Assessment created.')
  }

  async function saveMarks() {
    if (!selectedAssessment) return
    const payload = []
    for (const learner of learners) {
      const draft = markDrafts[learner.student_id]
      if (!draft || draft.score === '') continue
      const score = Number(draft.score)
      if (!Number.isFinite(score) || score < 0 || score > Number(selectedAssessment.maximum_score)) {
        setError(`Enter a score from 0 to ${selectedAssessment.maximum_score} for ${learner.first_name} ${learner.last_name}.`)
        return
      }
      payload.push({ student_id: learner.student_id, score, note: draft.note || null })
    }
    await runAction(async () => {
      const { data, error: requestError } = await supabaseClient.rpc('save_assessment_marks', {
        p_assessment_id: selectedAssessment.id,
        p_expected_revision: selectedAssessment.revision,
        p_marks: payload,
      })
      if (requestError) throw requestError
      setAssessments((current) => current.map((item) =>
        item.id === selectedAssessment.id ? { ...item, revision: data } : item,
      ))
    }, 'Scores saved.')
  }

  async function submitAssessment() {
    if (!selectedAssessment) return
    const filledCount = learners.filter((learner) => {
      const value = markDrafts[learner.student_id]?.score
      return value !== undefined && value !== ''
    }).length
    if (filledCount !== learners.length || learners.length === 0) {
      setError('Enter a valid score for every active learner before submitting for review.')
      return
    }
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.rpc('submit_assessment', {
        p_assessment_id: selectedAssessment.id,
        p_expected_revision: selectedAssessment.revision,
      })
      if (requestError) throw requestError
    }, 'Assessment submitted for review.')
  }

  async function reviewAssessment(decision) {
    if (!selectedAssessment) return
    if (decision === 'return' && !reviewReason.trim()) {
      setError('A reason is required when returning an assessment.')
      return
    }
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.rpc('review_assessment', {
        p_assessment_id: selectedAssessment.id,
        p_decision: decision,
        p_reason: reviewReason.trim() || null,
      })
      if (requestError) throw requestError
      setReviewReason('')
    }, decision === 'approve' ? 'Assessment approved.' : 'Assessment returned for correction.')
  }

  async function publishAssessment() {
    if (!selectedAssessment) return
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.rpc('publish_assessment', {
        p_assessment_id: selectedAssessment.id,
      })
      if (requestError) throw requestError
    }, 'Approved results published.')
  }

  async function loadReportCard(event) {
    event.preventDefault()
    const learner = learners.find((item) => item.student_id === selectedReportStudentId)
    if (!learner || !canViewReports) return
    await runAction(async () => {
      const { data, error: requestError } = await supabaseClient.rpc('get_student_report_card', {
        p_school_id: selectedSchoolId,
        p_academic_year_id: selectedYearId,
        p_academic_term_id: selectedTermId,
        p_student_id: learner.student_id,
      })
      if (requestError) throw requestError
      setReportCard(data)
      setReportStudent(learner)
    }, 'Published report card loaded.')
  }

  function displaySubject(offering) {
    const level = levels.find((item) => item.id === offering.class_level_id)
    const stream = streams.find((item) => item.id === offering.class_stream_id)
    const subject = subjects.find((item) => item.id === offering.subject_id)
    return `${level?.name || 'Class'}${stream ? ` ${stream.name}` : ''} · ${subject?.name || 'Subject'}`
  }

  function calculatedTotal(studentId) {
    if (termComponents.length === 0 || totalWeight !== 100) return null
    let weightedTotal = 0
    for (const component of termComponents) {
      const componentAssessments = assessmentRows.filter((item) => item.component_id === component.id)
      if (componentAssessments.length === 0) return null
      let componentPercent = 0
      for (const assessment of componentAssessments) {
        const mark = marks.find((item) =>
          item.assessment_id === assessment.id && item.student_id === studentId,
        )
        if (!mark) return null
        componentPercent += Number(mark.score) / Number(assessment.maximum_score) * 100
      }
      weightedTotal += (componentPercent / componentAssessments.length) * Number(component.weight) / 100
    }
    return Math.round(weightedTotal * 100) / 100
  }

  function gradeFor(score) {
    if (score === null || !defaultScheme) return '—'
    const scaled = score * Number(defaultScheme.maximum_score) / 100
    return [...defaultBands].reverse().find((band) => Number(band.minimum_score) <= scaled)?.grade || '—'
  }

  function printReport() {
    window.print()
  }

  const componentColumns = [
    { key: 'name', label: 'Component' },
    {
      key: 'weight',
      label: 'Weight',
      render: (component) => (
        <div className="assessment-weight-field">
          <Field
            id={`component-weight-${component.id}`}
            label={`${component.name} weight (%)`}
            type="number"
            min="0.01"
            max="100"
            step="0.01"
            value={componentWeights[component.id] ?? component.weight}
            disabled={!canManage || componentAssessmentsExist(component.id)}
            onChange={(event) => setComponentWeights((current) => ({
              ...current, [component.id]: event.target.value,
            }))}
          />
          {canManage && !componentAssessmentsExist(component.id) && (
            <Button variant="quiet" disabled={isSaving} onClick={() => updateComponentWeight(component)}>
              Save
            </Button>
          )}
        </div>
      ),
    },
    {
      key: 'position',
      label: 'Order',
      render: (component) => component.position,
    },
  ]

  function componentAssessmentsExist(componentId) {
    return assessments.some((item) => item.component_id === componentId && item.status !== 'draft')
  }

  const assessmentColumns = [
    { key: 'title', label: 'Assessment' },
    { key: 'component_name', label: 'Component' },
    { key: 'assessment_type', label: 'Type', render: (item) => item.assessment_type.replace('_', ' ') },
    { key: 'maximum_score', label: 'Maximum' },
    {
      key: 'status',
      label: 'Status',
      render: (item) => <Badge tone={item.status === 'published' ? 'success' : item.status === 'in_review' ? 'warning' : 'neutral'}>{item.status.replace('_', ' ')}</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (item) => (
        <Button variant="quiet" disabled={isSaving} onClick={() => {
          setSelectedAssessmentId(item.id)
          setActiveSection('assessment')
          setReportCard([])
          setReportStudent(null)
          setSelectedReportStudentId('')
        }}>
          Open marks
        </Button>
      ),
    },
  ]

  const markColumns = [
    {
      key: 'student',
      label: 'Learner',
      render: (learner) => (
        <div><strong>{learner.first_name} {learner.last_name}</strong><small>{learner.student_number}</small></div>
      ),
    },
    {
      key: 'score',
      label: `Score / ${selectedAssessment?.maximum_score || '—'}`,
      render: (learner) => (
        <Field
          id={`assessment-score-${learner.student_id}`}
          label={`Score for ${learner.first_name} ${learner.last_name}`}
          type="number"
          min="0"
          max={selectedAssessment?.maximum_score}
          step="0.01"
          value={markDrafts[learner.student_id]?.score ?? ''}
          disabled={!canEnter || selectedAssessment?.status !== 'draft'}
          onChange={(event) => setMarkDrafts((current) => ({
            ...current,
            [learner.student_id]: {
              ...current[learner.student_id],
              score: event.target.value,
            },
          }))}
        />
      ),
    },
    {
      key: 'total',
      label: 'Weighted total / grade',
      render: (learner) => {
        const total = calculatedTotal(learner.student_id)
        return total === null ? '—' : `${total.toFixed(2)}% · ${gradeFor(total)}`
      },
    },
  ]

  if (isLoadingSchools) return <LoadingState message="Loading schools" />
  if (schools.length === 0) {
    return (
      <Card className="assessments-panel">
        <Feedback tone="info">
          Assessments and results are available to authorized academic staff and teachers
          with active class-subject assignments.
        </Feedback>
      </Card>
    )
  }

  return (
    <section className="assessments-results" aria-label="Assessments and results">
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      <div className="assessment-filters">
        <SelectField
          id="assessments-school"
          label="School"
          value={selectedSchoolId}
          options={schools.map((school) => ({ value: school.id, label: school.name }))}
          onChange={(event) => {
            setSelectedSchoolId(event.target.value)
            setSelectedYearId('')
            setSelectedTermId('')
            setSelectedClassSubjectId('')
            setSelectedAssessmentId('')
            setReportCard([])
            setReportStudent(null)
            setSelectedReportStudentId('')
            setError('')
            setNotice('')
          }}
        />
        <SelectField
          id="assessments-year"
          label="Academic year"
          value={selectedYearId}
          options={years.map((year) => ({ value: year.id, label: `${year.name}${year.is_current ? ' · Current' : ''}` }))}
          onChange={(event) => {
            setSelectedYearId(event.target.value)
            setSelectedTermId('')
            setSelectedClassSubjectId('')
            setSelectedAssessmentId('')
            setReportCard([])
            setReportStudent(null)
            setSelectedReportStudentId('')
          }}
        />
        <SelectField
          id="assessments-term"
          label="Academic term"
          value={selectedTermId}
          options={visibleTerms.map((term) => ({ value: term.id, label: term.name }))}
          onChange={(event) => {
            setSelectedTermId(event.target.value)
            setSelectedAssessmentId('')
            setReportCard([])
            setReportStudent(null)
            setSelectedReportStudentId('')
          }}
        />
        <SelectField
          id="assessments-class-subject"
          label="Class and subject"
          value={selectedClassSubjectId}
          options={visibleClassSubjects.map((offering) => ({ value: offering.id, label: displaySubject(offering) }))}
          onChange={(event) => {
            setSelectedClassSubjectId(event.target.value)
            setSelectedAssessmentId('')
            setAssessmentDraft({ ...emptyAssessment, class_subject_id: event.target.value })
            setReportCard([])
            setReportStudent(null)
            setSelectedReportStudentId('')
          }}
        />
      </div>
      {isLoadingDetails ? (
        <LoadingState message="Loading assessment setup and results" />
      ) : (
        <>
          <div className="assessment-section-tabs" role="tablist" aria-label="Assessment workspace sections">
            {[
              ['assessment', 'Assessment setup and entry'],
              ['report', 'Report cards'],
              ['history', 'Audit history'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeSection === id}
                className={activeSection === id ? 'is-active' : ''}
                onClick={() => setActiveSection(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {activeSection === 'assessment' && (
            <div className="assessment-workspace-grid">
              <Card className="assessment-setup-card">
                <div className="assessment-card-heading">
                  <div><p className="eyebrow">WEIGHTED MARKING</p><h3>Assessment components</h3></div>
                  <Badge tone={totalWeight === 100 ? 'success' : 'warning'}>{totalWeight.toFixed(2)}% total</Badge>
                </div>
                <p className="assessment-helper">
                  Component weights for {selectedOffering ? displaySubject(selectedOffering) : 'the selected subject'}
                  {selectedTerm ? ` · ${selectedTerm.name}` : ''} must total exactly 100%.
                </p>
                <DataTable
                  caption="Assessment components and their weights"
                  columns={componentColumns}
                  rows={termComponents}
                  emptyMessage="No weighted components are configured for this subject and term."
                />
                {canManage && (
                  <form className="assessment-inline-form" onSubmit={saveComponent}>
                    <Field id="component-name" label="Component name" name="name" required maxLength="100"
                      value={componentDraft.name} onChange={(event) => setComponentDraft((current) => ({ ...current, name: event.target.value }))} />
                    <Field id="component-weight" label="Weight (%)" name="weight" type="number" min="0.01" max="100" step="0.01" required
                      value={componentDraft.weight} onChange={(event) => setComponentDraft((current) => ({ ...current, weight: event.target.value }))} />
                    <Field id="component-position" label="Display order" name="position" type="number" min="1" step="1" required
                      value={componentDraft.position} onChange={(event) => setComponentDraft((current) => ({ ...current, position: event.target.value }))} />
                    <Button type="submit" disabled={isSaving || !selectedTermId || !selectedClassSubjectId}>Add component</Button>
                  </form>
                )}
                <p className="assessment-helper">
                  Grading scale: {defaultScheme?.name || 'No default grading scheme configured'}.
                </p>
              </Card>

              <Card className="assessment-setup-card">
                <div className="assessment-card-heading">
                  <div><p className="eyebrow">ASSESSMENT REGISTER</p><h3>Assessments</h3></div>
                  <Badge>{assessmentRows.length} configured</Badge>
                </div>
                {canEnter && termComponents.length === 0 && (
                  <Feedback tone="info" className="assessment-prerequisite">
                    {canManage
                      ? 'Add assessment components in the panel to the left. Their weights must total exactly 100% before results can be published.'
                      : 'No weighted components are configured for this subject and term. Ask a school administrator to set them up before creating assessments.'}
                  </Feedback>
                )}
                {canEnter && (
                  <form className="assessment-create-form" onSubmit={createAssessment}>
                    <Field id="assessment-title" label="Assessment title" required maxLength="160"
                      value={assessmentDraft.title}
                      onChange={(event) => setAssessmentDraft((current) => ({ ...current, title: event.target.value }))} />
                    <SelectField id="assessment-component" label="Component"
                      value={assessmentDraft.component_id}
                      options={[
                        { value: '', label: 'Select component' },
                        ...termComponents.map((component) => ({ value: component.id, label: `${component.name} · ${component.weight}%` })),
                      ]}
                      disabled={termComponents.length === 0}
                      onChange={(event) => setAssessmentDraft((current) => ({ ...current, component_id: event.target.value }))} />
                    <SelectField id="assessment-type" label="Assessment type" value={assessmentDraft.assessment_type}
                      options={[
                        { value: 'continuous', label: 'Continuous assessment' },
                        { value: 'examination', label: 'Examination' },
                      ]}
                      onChange={(event) => setAssessmentDraft((current) => ({ ...current, assessment_type: event.target.value }))} />
                    <Field id="assessment-max-score" label="Maximum score" type="number" min="0.01" step="0.01" required
                      value={assessmentDraft.maximum_score}
                      onChange={(event) => setAssessmentDraft((current) => ({ ...current, maximum_score: event.target.value }))} />
                    <Button type="submit" disabled={isSaving || !selectedTermId || !selectedClassSubjectId || termComponents.length === 0}>
                      Create assessment
                    </Button>
                  </form>
                )}
                <DataTable
                  caption="Assessments, approval and publication status"
                  columns={assessmentColumns}
                  rows={assessmentRows}
                  emptyMessage="No assessments are configured for this class, subject and term."
                />
              </Card>

              {selectedAssessment && (
                <Card className="assessment-entry-card">
                  <div className="assessment-card-heading">
                    <div>
                      <p className="eyebrow">SCORE ENTRY GRID</p>
                      <h3>{selectedAssessment.title}</h3>
                    </div>
                    <Badge tone={selectedAssessment.status === 'published' ? 'success' : selectedAssessment.status === 'in_review' ? 'warning' : 'neutral'}>
                      {selectedAssessment.status.replace('_', ' ')}
                    </Badge>
                  </div>
                  <p className="assessment-helper">
                    Scores must be between 0 and {selectedAssessment.maximum_score}. Only active learners currently enrolled in the selected class are shown.
                  </p>
                  {selectedAssessment.status === 'published' && (
                    <Feedback tone="success">Published marks are read-only and are included in report cards.</Feedback>
                  )}
                  {isLoadingGrid ? (
                    <LoadingState message="Loading enrolled learners and marks" />
                  ) : (
                    <>
                      <DataTable
                        caption="Learner marks, weighted totals and grades"
                        columns={markColumns}
                        rows={learners}
                        rowKey="student_id"
                        emptyMessage="No active learners are enrolled in the selected class."
                      />
                      <div className="assessment-actions">
                        {canEnter && selectedAssessment.status === 'draft' && (
                          <>
                            <Button disabled={isSaving} onClick={saveMarks}>Save scores</Button>
                            <Button variant="secondary" disabled={isSaving || learners.length === 0} onClick={submitAssessment}>
                              Submit for review
                            </Button>
                          </>
                        )}
                        {canReview && selectedAssessment.status === 'in_review' && (
                          <>
                            <Field id="assessment-review-reason" label="Return reason (required to return)" value={reviewReason}
                              onChange={(event) => setReviewReason(event.target.value)} maxLength="2000" />
                            {selectedAssessment.submitted_by !== undefined && (
                              <small>Approval requires a different reviewer than the submitting user.</small>
                            )}
                            <Button disabled={isSaving} onClick={() => reviewAssessment('approve')}>Approve</Button>
                            <Button variant="quiet" disabled={isSaving || !reviewReason.trim()} onClick={() => reviewAssessment('return')}>Return for correction</Button>
                          </>
                        )}
                        {canPublish && selectedAssessment.status === 'approved' && (
                          <Button disabled={isSaving} onClick={publishAssessment}>Publish results</Button>
                        )}
                      </div>
                    </>
                  )}
                </Card>
              )}
            </div>
          )}

          {activeSection === 'report' && (
            <Card className="assessment-report-tools">
              <div className="assessment-card-heading">
                <div><p className="eyebrow">PUBLISHED RESULTS</p><h3>Report-card preview</h3></div>
                <Badge tone="success">Published only</Badge>
              </div>
              <p className="assessment-helper">
                Preview is available when all configured components and assessments are approved and published.
              </p>
              <form className="assessment-report-form" onSubmit={loadReportCard}>
                <SelectField id="report-card-student" label="Learner" value={selectedReportStudentId}
                  options={[
                    { value: '', label: 'Select a learner from the selected assessment' },
                    ...learners.map((learner) => ({
                      value: learner.student_id,
                      label: `${learner.first_name} ${learner.last_name} · ${learner.student_number}`,
                    })),
                  ]}
                  onChange={(event) => setSelectedReportStudentId(event.target.value)} />
                <Button type="submit" disabled={isSaving || !canViewReports || !selectedReportStudentId}>
                  Preview report card
                </Button>
              </form>
              {!selectedClassSubjectId
                ? <Feedback tone="info">Select a class and subject to load enrolled learners.</Feedback>
                : learners.length === 0
                  ? <Feedback tone="info">No active learners are enrolled in the selected class.</Feedback>
                  : null}
              {reportCard.length > 0 && reportStudent && (
                <section className="report-card-preview" aria-label="Printable report card">
                  <div className="report-card-heading">
                    <div>
                      <p className="eyebrow">{schools.find((school) => school.id === selectedSchoolId)?.name}</p>
                      <h2>Academic report card</h2>
                      <p>{selectedYear?.name} · {selectedTerm?.name}</p>
                    </div>
                    <div className="report-card-learner">
                      <strong>{reportStudent.first_name} {reportStudent.last_name}</strong>
                      <span>Student no. {reportStudent.student_number}</span>
                    </div>
                  </div>
                  <DataTable
                    caption="Published report-card subject results"
                    rowKey="subject_id"
                    columns={[
                      { key: 'subject_name', label: 'Subject' },
                      { key: 'score', label: 'Total (%)', render: (row) => Number(row.score).toFixed(2) },
                      { key: 'grade', label: 'Grade' },
                      { key: 'grade_label', label: 'Remark', render: (row) => row.grade_label || '—' },
                    ]}
                    rows={reportCard}
                    emptyMessage="This learner's results are not fully published yet."
                  />
                  <div className="report-card-actions">
                    <Button onClick={printReport}>Print report card</Button>
                  </div>
                </section>
              )}
              {reportCard.length === 0 && reportStudent && (
                <Feedback tone="warning">No complete published results are available for this learner and term.</Feedback>
              )}
            </Card>
          )}

          {activeSection === 'history' && (
            <Card className="assessment-history-card">
              <div className="assessment-card-heading">
                <div><p className="eyebrow">IMMUTABLE LOG</p><h3>Assessment history</h3></div>
                <Badge>{auditHistory.length} recent</Badge>
              </div>
              <DataTable
                caption="Recent assessment setup and workflow events"
                columns={[
                  { key: 'created_at', label: 'When', render: (entry) => new Date(entry.created_at).toLocaleString() },
                  { key: 'action', label: 'Action', render: (entry) => entry.action.replaceAll('.', ' ') },
                  { key: 'entity_type', label: 'Record' },
                  { key: 'metadata', label: 'Details', render: (entry) => JSON.stringify(entry.metadata) },
                ]}
                rows={auditHistory}
                emptyMessage="No assessment activity has been recorded yet."
              />
            </Card>
          )}
        </>
      )}
      <div className="assessment-live-calculation" aria-live="polite">
        {selectedAssessment && <span>{currentMarksByStudent.size} mark{currentMarksByStudent.size === 1 ? '' : 's'} saved · {totalWeight.toFixed(2)}% configured component weight</span>}
      </div>
    </section>
  )
}

export default AssessmentsResults
