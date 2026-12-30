import { useEffect, useMemo, useState } from 'react'
import { supabaseClient } from '../lib/supabase.js'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Feedback,
  Field,
  LoadingState,
  SelectField,
  Tabs,
} from './ui.jsx'
import './Reports.css'

function messageFor(error, action) {
  return `${action}: ${error.message}`
}

function csvValue(value) {
  const text = value == null ? '' : String(value)
  return `"${text.replaceAll('"', '""')}"`
}

function downloadCsv(filename, columns, rows) {
  const header = columns.map((column) => csvValue(column.label)).join(',')
  const body = rows.map((row) =>
    columns.map((column) => csvValue(row[column.key])).join(','),
  ).join('\n')
  const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function Reports({ viewableSchoolIds }) {
  const viewableIds = useMemo(() => [...viewableSchoolIds], [viewableSchoolIds])
  const [schools, setSchools] = useState([])
  const [selectedSchoolId, setSelectedSchoolId] = useState('')
  const [years, setYears] = useState([])
  const [terms, setTerms] = useState([])
  const [levels, setLevels] = useState([])
  const [streams, setStreams] = useState([])
  const [selectedYearId, setSelectedYearId] = useState('')
  const [selectedTermId, setSelectedTermId] = useState('')
  const [selectedLevelId, setSelectedLevelId] = useState('')
  const [selectedStreamId, setSelectedStreamId] = useState('')
  const [activeSection, setActiveSection] = useState('students')
  const [rows, setRows] = useState([])
  const [search, setSearch] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const pageSize = 100

  useEffect(() => {
    let active = true
    async function loadSchools() {
      setIsLoading(true)
      if (!supabaseClient || viewableIds.length === 0) {
        setSchools([])
        setSelectedSchoolId('')
        setIsLoading(false)
        return
      }
      const { data, error: requestError } = await supabaseClient
        .from('schools').select('id, name').in('id', viewableIds).order('name')
      if (!active) return
      if (requestError) {
        setError(messageFor(requestError, 'Unable to load schools'))
      } else {
        setSchools(data)
        setSelectedSchoolId((current) =>
          data.some((school) => school.id === current) ? current : data[0]?.id || '',
        )
        setError('')
      }
      setIsLoading(false)
    }
    loadSchools()
    return () => { active = false }
  }, [viewableIds])

  useEffect(() => {
    let active = true
    async function loadScope() {
      if (!selectedSchoolId || !supabaseClient) {
        setYears([])
        setTerms([])
        setLevels([])
        setStreams([])
        return
      }
      const [yearResult, termResult, levelResult, streamResult] = await Promise.all([
        supabaseClient.from('academic_years')
          .select('id, name, is_current').eq('school_id', selectedSchoolId)
          .order('starts_on', { ascending: false }),
        supabaseClient.from('academic_terms')
          .select('id, academic_year_id, name, position').eq('school_id', selectedSchoolId)
          .order('position'),
        supabaseClient.from('class_levels')
          .select('id, name, position').eq('school_id', selectedSchoolId).order('position'),
        supabaseClient.from('class_streams')
          .select('id, class_level_id, name, position').eq('school_id', selectedSchoolId)
          .order('position'),
      ])
      if (!active) return
      const failed = [yearResult, termResult, levelResult, streamResult].find((result) => result.error)
      if (failed) {
        setError(messageFor(failed.error, 'Unable to load report filters'))
        return
      }
      setYears(yearResult.data)
      setTerms(termResult.data)
      setLevels(levelResult.data)
      setStreams(streamResult.data)
      setSelectedYearId((current) =>
        yearResult.data.some((year) => year.id === current)
          ? current
          : yearResult.data.find((year) => year.is_current)?.id || yearResult.data[0]?.id || '',
      )
    }
    loadScope()
    return () => { active = false }
  }, [selectedSchoolId])

  useEffect(() => {
    if (selectedYearId) {
      setSelectedTermId((current) => {
        const term = terms.find((item) => item.id === current)
        if (term?.academic_year_id === selectedYearId) return current
        return terms.find((item) => item.academic_year_id === selectedYearId)?.id || ''
      })
    }
  }, [selectedYearId, terms])

  useEffect(() => {
    setPage(0)
  }, [activeSection, selectedSchoolId, selectedYearId, selectedTermId,
    selectedLevelId, selectedStreamId, search, fromDate, toDate])

  useEffect(() => {
    let active = true
    async function loadReport() {
      if (!selectedSchoolId || !supabaseClient) {
        setRows([])
        setIsLoading(false)
        return
      }
      setIsLoading(true)
      setError('')
      const offset = page * pageSize
      let result
      if (activeSection === 'students') {
        result = await supabaseClient.rpc('report_student_directory', {
          p_school_id: selectedSchoolId,
          p_search: search || null,
          p_limit: pageSize,
          p_offset: offset,
        })
      } else if (activeSection === 'attendance') {
        result = await supabaseClient.rpc('report_attendance_summary', {
          p_school_id: selectedSchoolId,
          p_academic_year_id: selectedYearId,
          p_class_level_id: selectedLevelId || null,
          p_class_stream_id: selectedStreamId || null,
          p_from: fromDate || null,
          p_to: toDate || null,
        })
      } else if (activeSection === 'fees') {
        result = await supabaseClient.rpc('report_fee_balances', {
          p_school_id: selectedSchoolId,
          p_academic_year_id: selectedYearId || null,
          p_limit: pageSize,
          p_offset: offset,
        })
      } else if (activeSection === 'academic') {
        result = await supabaseClient.rpc('report_academic_summary', {
          p_school_id: selectedSchoolId,
          p_academic_year_id: selectedYearId,
          p_academic_term_id: selectedTermId,
          p_limit: pageSize,
          p_offset: offset,
        })
      } else {
        result = await supabaseClient.rpc('list_audit_reports', {
          p_school_id: selectedSchoolId,
          p_limit: pageSize,
          p_offset: offset,
        })
      }
      if (!active) return
      if (result.error) {
        setRows([])
        setError(messageFor(result.error, 'Unable to load report'))
      } else {
        setRows(result.data || [])
      }
      setIsLoading(false)
    }
    loadReport()
    return () => { active = false }
  }, [activeSection, selectedSchoolId, selectedYearId, selectedTermId,
    selectedLevelId, selectedStreamId, search, fromDate, toDate, page])

  const columns = useMemo(() => {
    if (activeSection === 'students') {
      return [
        { key: 'student_number', label: 'Student no.' },
        { key: 'student_name', label: 'Student' },
        { key: 'class_level_name', label: 'Level', render: (row) => row.class_level_name || '—' },
        { key: 'class_stream_name', label: 'Stream', render: (row) => row.class_stream_name || '—' },
        { key: 'status', label: 'Status', render: (row) => <Badge tone={row.status === 'active' ? 'success' : 'neutral'}>{row.status}</Badge> },
      ]
    }
    if (activeSection === 'attendance') {
      return [
        { key: 'student_number', label: 'Student no.' },
        { key: 'student_name', label: 'Student' },
        { key: 'present_count', label: 'Present' },
        { key: 'absent_count', label: 'Absent' },
        { key: 'late_count', label: 'Late' },
        { key: 'excused_count', label: 'Excused' },
        { key: 'recorded_count', label: 'Sessions' },
      ]
    }
    if (activeSection === 'fees') {
      return [
        { key: 'student_number', label: 'Student no.' },
        { key: 'student_name', label: 'Student' },
        { key: 'invoiced', label: 'Invoiced', render: (row) => Number(row.invoiced).toFixed(2) },
        { key: 'adjustments', label: 'Adjustments', render: (row) => Number(row.adjustments).toFixed(2) },
        { key: 'paid', label: 'Paid', render: (row) => Number(row.paid).toFixed(2) },
        { key: 'balance', label: 'Balance', render: (row) => <strong>{Number(row.balance).toFixed(2)}</strong> },
      ]
    }
    if (activeSection === 'academic') {
      return [
        { key: 'student_number', label: 'Student no.' },
        { key: 'student_name', label: 'Student' },
        { key: 'subject_count', label: 'Report subjects' },
        { key: 'published_assessments', label: 'Published assessments' },
        { key: 'average_score', label: 'Average', render: (row) => row.average_score == null ? '—' : `${Number(row.average_score).toFixed(2)}%` },
      ]
    }
    return [
      { key: 'source', label: 'Source', render: (row) => <Badge>{row.source}</Badge> },
      { key: 'action', label: 'Action' },
      { key: 'entity_type', label: 'Entity' },
      { key: 'created_at', label: 'Time', render: (row) => new Date(row.created_at).toLocaleString() },
    ]
  }, [activeSection])

  const visibleStreams = streams.filter((stream) => !selectedLevelId
    || stream.class_level_id === selectedLevelId)
  const visibleTerms = terms.filter((term) => term.academic_year_id === selectedYearId)
  const exportName = `apex-sms-${activeSection}-report.csv`

  return (
    <section className="reports-workspace" aria-labelledby="reports-title">
      <header className="workspace-section-header">
        <div>
          <span className="workspace-eyebrow">Operations</span>
          <h1 id="reports-title">Reports</h1>
          <p>Review student, attendance, fee, academic and audit information.</p>
        </div>
        <div className="reports-actions">
          <Button
            variant="secondary"
            onClick={() => downloadCsv(exportName, columns, rows)}
            disabled={rows.length === 0}
          >
            Export CSV
          </Button>
          <Button variant="secondary" onClick={() => window.print()} disabled={rows.length === 0}>
            Print
          </Button>
        </div>
      </header>

      {error && <Feedback tone="error">{error}</Feedback>}

      {viewableIds.length === 0 ? (
        <Card className="reports-empty">
          <h2>Report access is not assigned</h2>
          <p>Ask a school administrator for reports.read or audit.read access.</p>
        </Card>
      ) : (
        <>
          <Card className="reports-filter-card">
            <div className="reports-filter-grid">
              <SelectField
                id="reports-school"
                label="School"
                value={selectedSchoolId}
                onChange={(event) => setSelectedSchoolId(event.target.value)}
                options={schools.map((school) => ({ value: school.id, label: school.name }))}
              />
              {activeSection !== 'students' && activeSection !== 'audit' && (
                <>
                  <SelectField
                    id="reports-year"
                    label="Academic year"
                    value={selectedYearId}
                    onChange={(event) => setSelectedYearId(event.target.value)}
                    options={years.map((year) => ({ value: year.id, label: year.name }))}
                  />
                  {activeSection === 'attendance' && (
                    <>
                      <SelectField
                        id="reports-level"
                        label="Class level"
                        value={selectedLevelId}
                        onChange={(event) => { setSelectedLevelId(event.target.value); setSelectedStreamId('') }}
                        options={[{ value: '', label: 'All levels' }, ...levels.map((level) => ({ value: level.id, label: level.name }))]}
                      />
                      <SelectField
                        id="reports-stream"
                        label="Class stream"
                        value={selectedStreamId}
                        onChange={(event) => setSelectedStreamId(event.target.value)}
                        options={[{ value: '', label: 'All streams' }, ...visibleStreams.map((stream) => ({ value: stream.id, label: stream.name }))]}
                      />
                      <Field id="reports-from" label="From" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
                      <Field id="reports-to" label="To" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
                    </>
                  )}
                  {activeSection === 'academic' && (
                    <SelectField
                      id="reports-term"
                      label="Academic term"
                      value={selectedTermId}
                      onChange={(event) => setSelectedTermId(event.target.value)}
                      options={visibleTerms.map((term) => ({ value: term.id, label: term.name }))}
                    />
                  )}
                </>
              )}
              {activeSection === 'students' && (
                <Field
                  id="reports-search"
                  label="Student search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Name or student number"
                />
              )}
            </div>
          </Card>

          <Tabs
            label="Report type"
            selectedId={activeSection}
            onChange={setActiveSection}
            tabs={[
              { id: 'students', label: 'Students', panel: null },
              { id: 'attendance', label: 'Attendance', panel: null },
              { id: 'fees', label: 'Fees', panel: null },
              { id: 'academic', label: 'Academic', panel: null },
              { id: 'audit', label: 'Audit', panel: null },
            ]}
          />

          <Card className="reports-table-card">
            {isLoading ? (
              <LoadingState message="Loading report" />
            ) : (
              <DataTable
                columns={columns}
                rows={rows}
                emptyMessage="No report records match the selected filters."
              />
            )}
            <div className="reports-pagination" aria-label="Report pagination">
              <Button
                variant="secondary"
                onClick={() => setPage((current) => Math.max(0, current - 1))}
                disabled={page === 0 || isLoading}
              >
                Previous
              </Button>
              <span>Page {page + 1}</span>
              <Button
                variant="secondary"
                onClick={() => setPage((current) => current + 1)}
                disabled={rows.length < pageSize || isLoading}
              >
                Next
              </Button>
            </div>
          </Card>
        </>
      )}
    </section>
  )
}

export default Reports
