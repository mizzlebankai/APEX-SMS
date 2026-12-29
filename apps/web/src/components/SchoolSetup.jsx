import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabaseClient } from '../lib/supabase.js'
import { apiUrl } from '../lib/api.js'
import {
  Badge,
  Button,
  DataTable,
  Feedback,
  Field,
  LoadingState,
  SelectField,
  Tabs,
  Dialog,
} from './ui.jsx'
import './SchoolSetup.css'

const emptySchoolData = {
  school: null,
  years: [],
  terms: [],
  levels: [],
  streams: [],
  schemes: [],
  bands: [],
  roles: [],
  members: [],
}

function getSupabaseError(error, action) {
  return new Error(`${action}: ${error.message}`)
}

async function requestApi(path, accessToken, body, method = 'POST') {
  const response = await fetch(apiUrl(path), {
    method,
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  const result = await response.json()

  if (!response.ok) {
    throw new Error(result?.error?.message || `The request failed (${response.status}).`)
  }

  return result
}

function SchoolSetup({
  userEmail,
  accessToken,
  isPlatformAdmin,
  manageableSchoolIds,
  manageableMemberSchoolIds,
  initialView,
}) {
  const authorizedSchoolIds = initialView === 'members'
    ? manageableSchoolIds.filter((schoolId) => manageableMemberSchoolIds.includes(schoolId))
    : manageableSchoolIds
  const [schools, setSchools] = useState([])
  const [selectedSchoolId, setSelectedSchoolId] = useState('')
  const [schoolData, setSchoolData] = useState(emptySchoolData)
  const [schoolsLoaded, setSchoolsLoaded] = useState(false)
  const [showCreateSchool, setShowCreateSchool] = useState(
    isPlatformAdmin && authorizedSchoolIds.length === 0,
  )
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [provisionedElsewhere, setProvisionedElsewhere] = useState(null)
  const [reloadDetails, setReloadDetails] = useState(0)
  const [selectedTab, setSelectedTab] = useState(initialView)
  const [lifecycleDialog, setLifecycleDialog] = useState(null)
  const [lifecycleReason, setLifecycleReason] = useState('')
  const [confirmationName, setConfirmationName] = useState('')
  const [isLifecycleSaving, setIsLifecycleSaving] = useState(false)
  const schoolIdsKey = authorizedSchoolIds.join('|')
  const manageableIds = useMemo(
    () => schoolIdsKey ? schoolIdsKey.split('|') : [],
    [schoolIdsKey],
  )
  const canManageMembers = manageableMemberSchoolIds.includes(selectedSchoolId)

  const isLoadingSchools = manageableIds.length > 0 && !schoolsLoaded
  const isLoadingDetails =
    Boolean(selectedSchoolId) &&
    schoolData.school?.id !== selectedSchoolId &&
    !loadError

  useEffect(() => {
    let active = true

    async function loadSchools() {
      if (!supabaseClient) {
        setLoadError('Supabase is not configured. Configure the web app and reload.')
        setSchoolsLoaded(true)
        return
      }

      if (manageableIds.length === 0) return

      const { data, error } = await supabaseClient
        .from('schools')
        .select('id, name, slug, status, address, region, contact_email, contact_phone, website_url, logo_url')
        .in('id', manageableIds)
        .order('name')

      if (!active) return
      if (error) {
        setLoadError(getSupabaseError(error, 'Unable to load schools').message)
        setSchools([])
      } else {
        setSchools(data)
        setSelectedSchoolId((currentId) =>
          data.some((school) => school.id === currentId) ? currentId : data[0]?.id ?? '',
        )
        if (data.length > 0) setShowCreateSchool(false)
      }
      setSchoolsLoaded(true)
    }

    loadSchools().catch((error) => {
      if (!active) return
      setLoadError(
        error instanceof Error ? error.message : 'Unable to load schools.',
      )
      setSchoolsLoaded(true)
    })
    return () => {
      active = false
    }
  }, [isPlatformAdmin, manageableIds])

  const loadSchoolDetails = useCallback(async () => {
    if (!selectedSchoolId) return emptySchoolData
    if (!supabaseClient) throw new Error('Supabase is not configured.')

    const [
      schoolResult,
      yearResult,
      termResult,
      levelResult,
      streamResult,
      schemeResult,
      bandResult,
      memberResult,
      roleResult,
      assignmentResult,
    ] = await Promise.all([
      supabaseClient
        .from('schools')
        .select('id, name, slug, status, address, region, contact_email, contact_phone, website_url, logo_url')
        .eq('id', selectedSchoolId)
        .single(),
      supabaseClient
        .from('academic_years')
        .select('id, name, starts_on, ends_on, is_current')
        .eq('school_id', selectedSchoolId)
        .order('starts_on', { ascending: false }),
      supabaseClient
        .from('academic_terms')
        .select('id, academic_year_id, name, position, starts_on, ends_on')
        .eq('school_id', selectedSchoolId)
        .order('position'),
      supabaseClient
        .from('class_levels')
        .select('id, name, position, is_active')
        .eq('school_id', selectedSchoolId)
        .order('position'),
      supabaseClient
        .from('class_streams')
        .select('id, class_level_id, name, position')
        .eq('school_id', selectedSchoolId)
        .order('position'),
      supabaseClient
        .from('grading_schemes')
        .select('id, name, maximum_score, is_default')
        .eq('school_id', selectedSchoolId)
        .order('name'),
      supabaseClient
        .from('grading_bands')
        .select('id, grading_scheme_id, grade, label, minimum_score, position')
        .eq('school_id', selectedSchoolId)
        .order('position'),
      canManageMembers
        ? supabaseClient
          .from('school_members')
          .select('user_id, status')
          .eq('school_id', selectedSchoolId)
          .order('user_id')
        : Promise.resolve({ data: [], error: null }),
      canManageMembers
        ? supabaseClient
          .from('roles')
          .select('id, key, name')
          .eq('school_id', selectedSchoolId)
          .order('name')
        : Promise.resolve({ data: [], error: null }),
      canManageMembers
        ? supabaseClient
          .from('user_role_assignments')
          .select('user_id, role_id')
          .eq('school_id', selectedSchoolId)
        : Promise.resolve({ data: [], error: null }),
    ])

    const results = [
      ['school profile', schoolResult],
      ['academic years', yearResult],
      ['academic terms', termResult],
      ['class levels', levelResult],
      ['class streams', streamResult],
      ['grading schemes', schemeResult],
      ['grading bands', bandResult],
      ['school members', memberResult],
      ['school roles', roleResult],
      ['member roles', assignmentResult],
    ]
    const failedResult = results.find(([, result]) => result.error)

    if (failedResult) {
      throw getSupabaseError(failedResult[1].error, `Unable to load ${failedResult[0]}`)
    }

    const memberIds = memberResult.data.map((member) => member.user_id)
    let profiles = []
    if (memberIds.length > 0) {
      const { data, error } = await supabaseClient
        .from('profiles')
        .select('id, full_name, email')
        .in('id', memberIds)

      if (error) throw getSupabaseError(error, 'Unable to load member profiles')
      profiles = data
    }

    const profileById = new Map(profiles.map((profile) => [profile.id, profile]))
    const roleById = new Map(roleResult.data.map((role) => [role.id, role]))
    const assignmentByUserId = new Map(
      assignmentResult.data.map((assignment) => [assignment.user_id, assignment]),
    )

    return {
      school: schoolResult.data,
      years: yearResult.data,
      terms: termResult.data,
      levels: levelResult.data,
      streams: streamResult.data,
      schemes: schemeResult.data,
      bands: bandResult.data,
      roles: roleResult.data,
      members: memberResult.data.map((member) => {
        const profile = profileById.get(member.user_id)
        const assignment = assignmentByUserId.get(member.user_id)
        const role = assignment ? roleById.get(assignment.role_id) : null
        return {
          id: member.user_id,
          status: member.status,
          name: profile?.full_name?.trim() || profile?.email || 'School member',
          email: profile?.email || '',
          roleId: role?.id || '',
          roleKey: role?.key || '',
          roleName: role?.name || 'No role assigned',
        }
      }),
    }
  }, [canManageMembers, selectedSchoolId])

  useEffect(() => {
    let active = true
    loadSchoolDetails()
      .then((data) => {
        if (!active) return
        setSchoolData(data)
        setLoadError('')
      })
      .catch((error) => {
        if (!active) return
        setLoadError(
          error instanceof Error ? error.message : 'Unable to load school settings.',
        )
        setSchoolData(emptySchoolData)
      })

    return () => {
      active = false
    }
  }, [loadSchoolDetails, reloadDetails])

  const refreshDetails = useCallback(() => {
    setLoadError('')
    setReloadDetails((current) => current + 1)
  }, [])

  const handleSchoolCreated = useCallback((result) => {
    setNotice(
      result.invitationSent
        ? `School created. An invitation was sent to ${result.initialAdminEmail}; school setup is available after they accept it.`
        : `School created. ${result.initialAdminEmail} is the initial school administrator.`,
    )
    setShowCreateSchool(false)
    setSchoolData(emptySchoolData)
    setLoadError('')

    if (result.initialAdminEmail.toLowerCase() === userEmail?.toLowerCase()) {
      setProvisionedElsewhere(null)
      setSchools((current) => [
        result.school,
        ...current.filter((school) => school.id !== result.school.id),
      ])
      setSelectedSchoolId(result.school.id)
      setReloadDetails((current) => current + 1)
    } else {
      setProvisionedElsewhere({
        name: result.school.name,
        email: result.initialAdminEmail,
        invitationSent: result.invitationSent,
      })
    }
  }, [userEmail])

  const handleProfileSaved = useCallback((updatedSchool) => {
    setSchoolData((current) => ({ ...current, school: updatedSchool }))
    setSchools((current) =>
      current.map((school) => school.id === updatedSchool.id ? updatedSchool : school),
    )
    setNotice('School profile saved.')
  }, [])

  function openLifecycleDialog(action) {
    setLifecycleReason('')
    setConfirmationName('')
    setLifecycleDialog(action)
  }

  async function submitLifecycleAction() {
    if (!selectedSchoolId || !lifecycleDialog) return
    setLoadError('')
    setNotice('')
    setIsLifecycleSaving(true)
    try {
      let path
      let method = 'POST'
      let body = { reason: lifecycleReason }
      if (lifecycleDialog === 'suspend') {
        path = `/api/platform/schools/${selectedSchoolId}/suspend`
      } else if (lifecycleDialog === 'reactivate') {
        path = `/api/platform/schools/${selectedSchoolId}/reactivate`
      } else {
        path = `/api/platform/schools/${selectedSchoolId}`
        method = 'DELETE'
        body = { confirmationName, reason: lifecycleReason }
      }
      const result = await requestApi(path, accessToken, body, method)
      setLifecycleDialog(null)
      setLifecycleReason('')
      setConfirmationName('')
      if (lifecycleDialog === 'purge') {
        setSchools((current) => current.filter((school) => school.id !== selectedSchoolId))
        setSelectedSchoolId('')
        setSchoolData(emptySchoolData)
        setNotice('School and its tenant data were permanently deleted.')
      } else {
        const nextStatus = result.status
        setSchoolData((current) => ({
          ...current,
          school: current.school ? { ...current.school, status: nextStatus } : null,
        }))
        setSchools((current) =>
          current.map((school) =>
            school.id === selectedSchoolId ? { ...school, status: nextStatus } : school,
          ),
        )
        setNotice(
          nextStatus === 'terminated'
            ? 'School was suspended and all active member access was terminated.'
            : 'School was reactivated. School member access must be restored separately.',
        )
      }
    } catch (requestError) {
      setLoadError(requestError.message)
    } finally {
      setIsLifecycleSaving(false)
    }
  }

  const selectedSchool = schools.find((school) => school.id === selectedSchoolId)
  const tabs = [
      {
        id: 'profile',
        label: 'School profile',
        panel: (
          <SchoolProfilePanel
            key={`profile-${selectedSchoolId}`}
            school={schoolData.school}
            onSaved={handleProfileSaved}
          />
        ),
      },
      {
        id: 'academic',
        label: 'Academic years',
        panel: (
          <AcademicYearsPanel
            key={`academic-${selectedSchoolId}`}
            schoolId={selectedSchoolId}
            years={schoolData.years}
            terms={schoolData.terms}
            onSaved={refreshDetails}
          />
        ),
      },
      {
        id: 'classes',
        label: 'Class levels',
        panel: (
          <ClassLevelsPanel
            key={`classes-${selectedSchoolId}`}
            schoolId={selectedSchoolId}
            levels={schoolData.levels}
            streams={schoolData.streams}
            onSaved={refreshDetails}
          />
        ),
      },
      {
        id: 'grading',
        label: 'Grading',
        panel: (
          <GradingPanel
            key={`grading-${selectedSchoolId}`}
            schoolId={selectedSchoolId}
            schemes={schoolData.schemes}
            bands={schoolData.bands}
            onSaved={refreshDetails}
          />
        ),
      },
      ...(canManageMembers ? [{
        id: 'members',
        label: 'People and roles',
        panel: (
          <MembersPanel
            key={`members-${selectedSchoolId}`}
            schoolId={selectedSchoolId}
            accessToken={accessToken}
            members={schoolData.members}
            roles={schoolData.roles}
            onSaved={refreshDetails}
          />
        ),
      }] : []),
  ]

  return (
    <section className="school-setup">
      {isPlatformAdmin && !showCreateSchool && (
        <div className="setup-toolbar">
          <span>Provision another school when a new school joins the platform.</span>
          <Button variant="secondary" onClick={() => setShowCreateSchool(true)}>
            Create a school
          </Button>
        </div>
      )}

      {showCreateSchool && isPlatformAdmin && (
        <CreateSchoolPanel
          accessToken={accessToken}
          onCreated={handleSchoolCreated}
          onCancel={() => setShowCreateSchool(false)}
          canCancel={schools.length > 0 || Boolean(provisionedElsewhere)}
        />
      )}

      {notice && <Feedback tone="success">{notice}</Feedback>}
      {loadError && <Feedback tone="error">{loadError}</Feedback>}

      {isLoadingSchools ? (
        <LoadingState message="Loading schools" />
      ) : schools.length === 0 && !showCreateSchool ? (
        <Feedback tone={isPlatformAdmin ? 'info' : 'warning'}>
          {provisionedElsewhere
            ? `${provisionedElsewhere.name} is ready for ${provisionedElsewhere.email} to configure after signing in${provisionedElsewhere.invitationSent ? ' and accepting the invitation' : ''}.`
            : isPlatformAdmin
              ? 'Create a school to begin configuring its profile, academic calendar, classes, grading, and staff.'
              : 'No school with school-management access is available for this account.'}
        </Feedback>
      ) : null}

      {schools.length > 0 && (
        <>
          {schools.length > 1 && (
            <div className="school-selector">
              <SelectField
                id="school-selection"
                label="School"
                value={selectedSchoolId}
                onChange={(event) => {
                  setSelectedSchoolId(event.target.value)
                  setSchoolData(emptySchoolData)
                  setLoadError('')
                  setNotice('')
                }}
                options={schools.map((school) => ({
                  value: school.id,
                  label: school.name,
                }))}
              />
            </div>
          )}

          {isLoadingDetails ? (
            <LoadingState message="Loading school settings" />
          ) : schoolData.school ? (
            <>
              <div className="setup-school-heading">
                <div>
                  <h2>{schoolData.school.name}</h2>
                  <p>{schoolData.school.slug}</p>
                </div>
                <div className="setup-school-heading-actions">
                  <Badge tone={schoolData.school.status === 'active' ? 'success' : 'danger'}>
                    {schoolData.school.status === 'terminated' ? 'Terminated' : 'Active'}
                  </Badge>
                  {isPlatformAdmin && schoolData.school.status === 'active' && (
                    <Button variant="danger" onClick={() => openLifecycleDialog('suspend')}>
                      Suspend school
                    </Button>
                  )}
                  {isPlatformAdmin && schoolData.school.status === 'terminated' && (
                    <>
                      <Button variant="secondary" onClick={() => openLifecycleDialog('reactivate')}>
                        Reactivate
                      </Button>
                      <Button variant="danger" onClick={() => openLifecycleDialog('purge')}>
                        Permanently delete
                      </Button>
                    </>
                  )}
                </div>
              </div>
              <SchoolSetupChecklist
                schoolData={schoolData}
                canManageMembers={canManageMembers}
              />
              <Tabs
                label="School administration"
                selectedId={selectedTab}
                onChange={setSelectedTab}
                tabs={tabs}
              />
            </>
          ) : null}
        </>
      )}

      {selectedSchool && !schoolData.school && !isLoadingDetails && !loadError && (
        <Feedback tone="warning">The selected school could not be loaded.</Feedback>
      )}

      <Dialog
        open={Boolean(lifecycleDialog)}
        onOpenChange={(open) => {
          if (!open) setLifecycleDialog(null)
        }}
        title={
          lifecycleDialog === 'purge'
            ? 'Permanently delete school'
            : lifecycleDialog === 'reactivate'
              ? 'Reactivate school'
              : 'Suspend school'
        }
        description={
          lifecycleDialog === 'purge'
            ? 'This permanently removes all tenant school data. A lifecycle audit record is retained. Export required records first.'
            : lifecycleDialog === 'reactivate'
              ? 'Restore school availability. Member access remains subject to individual member status.'
              : 'Block all active member access and mark the school as terminated.'
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setLifecycleDialog(null)} disabled={isLifecycleSaving}>
              Cancel
            </Button>
            <Button
              variant={lifecycleDialog === 'purge' ? 'danger' : 'primary'}
              busy={isLifecycleSaving}
              disabled={
                lifecycleReason.trim().length < 1
                || (lifecycleDialog === 'purge'
                  && confirmationName !== schoolData.school?.name)
              }
              onClick={submitLifecycleAction}
            >
              {lifecycleDialog === 'purge'
                ? 'Delete permanently'
                : lifecycleDialog === 'reactivate'
                  ? 'Reactivate'
                  : 'Suspend'}
            </Button>
          </>
        }
      >
        <Field
          id="school-lifecycle-reason"
          label="Reason"
          value={lifecycleReason}
          onChange={(event) => setLifecycleReason(event.target.value)}
          maxLength={2000}
          required
          disabled={isLifecycleSaving}
        />
        {lifecycleDialog === 'purge' && (
          <Field
            id="school-purge-confirmation"
            label={`Type "${schoolData.school?.name || ''}" to confirm`}
            value={confirmationName}
            onChange={(event) => setConfirmationName(event.target.value)}
            required
            disabled={isLifecycleSaving}
          />
        )}
      </Dialog>
    </section>
  )
}

function SchoolSetupChecklist({ schoolData, canManageMembers }) {
  const currentYear = schoolData.years.find((year) => year.is_current)
  const defaultScheme = schoolData.schemes.find((scheme) => scheme.is_default)
  const checks = [
    {
      label: 'School profile',
      complete: Boolean(schoolData.school?.name?.trim() && schoolData.school?.slug?.trim()),
    },
    {
      label: 'Academic calendar',
      complete: Boolean(
        currentYear &&
        schoolData.terms.filter((term) => term.academic_year_id === currentYear.id).length === 3,
      ),
    },
    {
      label: 'Class levels',
      complete: schoolData.levels.some((level) => level.is_active),
    },
    {
      label: 'Grading scheme',
      complete: Boolean(
        defaultScheme &&
        schoolData.bands.some((band) => band.grading_scheme_id === defaultScheme.id),
      ),
    },
    ...(canManageMembers ? [{
      label: 'School administrator',
      complete: schoolData.members.some(
        (member) => member.status === 'active' && member.roleKey === 'school_admin',
      ),
    }] : []),
  ]

  return (
    <ul className="setup-checklist" aria-label="School setup checklist">
      {checks.map((check) => (
        <li key={check.label}>
          <span>{check.label}</span>
          <Badge tone={check.complete ? 'success' : 'warning'}>
            {check.complete ? 'Ready' : 'Needs setup'}
          </Badge>
        </li>
      ))}
    </ul>
  )
}

function CreateSchoolPanel({ accessToken, onCreated, onCancel, canCancel }) {
  const [name, setName] = useState('Olistar Educational Complex')
  const [slug, setSlug] = useState('olistaredu')
  const [initialAdminEmail, setInitialAdminEmail] = useState('')
  const [inviteIfNew, setInviteIfNew] = useState(false)
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setIsSaving(true)

    try {
      const result = await requestApi('/api/platform/schools', accessToken, {
        name,
        slug,
        initialAdminEmail,
        inviteIfNew,
      })
      onCreated(result)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="setup-panel" aria-labelledby="create-school-title">
      <div className="setup-panel-heading">
        <div>
          <h2 id="create-school-title">Create a school</h2>
          <p>Choose the first school administrator. No school record is created until you submit.</p>
        </div>
        {canCancel && (
          <Button variant="quiet" onClick={onCancel}>Cancel</Button>
        )}
      </div>

      {error && <Feedback tone="error">{error}</Feedback>}

      <form className="setup-form" onSubmit={submit}>
        <div className="setup-grid setup-grid--two">
          <Field
            id="new-school-name"
            label="School name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={160}
            required
            disabled={isSaving}
          />
          <Field
            id="new-school-slug"
            label="School slug"
            hint="Use lowercase letters, numbers, and single hyphens."
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            maxLength={80}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            required
            disabled={isSaving}
          />
        </div>

        <Field
          id="initial-admin-email"
          label="Initial administrator email"
          type="email"
          autoComplete="email"
          value={initialAdminEmail}
          onChange={(event) => setInitialAdminEmail(event.target.value)}
          required
          disabled={isSaving}
        />

        <label className="setup-checkbox">
          <input
            type="checkbox"
            checked={inviteIfNew}
            onChange={(event) => setInviteIfNew(event.target.checked)}
            disabled={isSaving}
          />
          <span>Send an email invitation if this address has no existing account</span>
        </label>

        <p className="setup-help">
          Existing accounts are added as school administrators. A newly invited administrator
          becomes active after confirming the invitation.
        </p>

        <div className="setup-actions">
          <Button type="submit" busy={isSaving}>Create school</Button>
        </div>
      </form>
    </section>
  )
}

function SchoolProfilePanel({ school, onSaved }) {
  const [draft, setDraft] = useState(() => ({
    name: school?.name || '',
    slug: school?.slug || '',
    address: school?.address || '',
    region: school?.region || '',
    contact_email: school?.contact_email || '',
    contact_phone: school?.contact_phone || '',
    website_url: school?.website_url || '',
    logo_url: school?.logo_url || '',
  }))
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  function updateField(field, value) {
    setDraft((current) => ({ ...current, [field]: value }))
  }

  async function submit(event) {
    event.preventDefault()
    if (!school) return
    setError('')
    setIsSaving(true)

    const update = {
      ...draft,
      name: draft.name.trim(),
      slug: draft.slug.trim().toLowerCase(),
      address: draft.address.trim() || null,
      region: draft.region.trim() || null,
      contact_email: draft.contact_email.trim().toLowerCase() || null,
      contact_phone: draft.contact_phone.trim() || null,
      website_url: draft.website_url.trim() || null,
      logo_url: draft.logo_url.trim() || null,
    }

    try {
      const { data, error: updateError } = await supabaseClient
        .from('schools')
        .update(update)
        .eq('id', school.id)
        .select('id, name, slug, address, region, contact_email, contact_phone, website_url, logo_url')
        .single()
      if (updateError) throw getSupabaseError(updateError, 'Unable to save school profile')
      onSaved(data)
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="setup-panel" aria-labelledby="school-profile-title">
      <div className="setup-panel-heading">
        <div>
          <h2 id="school-profile-title">School profile</h2>
          <p>Update the school’s contact and identity details.</p>
        </div>
      </div>

      {error && <Feedback tone="error">{error}</Feedback>}

      <form className="setup-form" onSubmit={submit}>
        <div className="setup-grid setup-grid--two">
          <Field
            id="profile-school-name"
            label="School name"
            value={draft.name}
            onChange={(event) => updateField('name', event.target.value)}
            maxLength={160}
            required
            disabled={isSaving}
          />
          <Field
            id="profile-school-slug"
            label="School slug"
            value={draft.slug}
            onChange={(event) => updateField('slug', event.target.value)}
            maxLength={80}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            required
            disabled={isSaving}
          />
          <Field
            id="profile-school-address"
            label="Address"
            value={draft.address}
            onChange={(event) => updateField('address', event.target.value)}
            maxLength={300}
            disabled={isSaving}
          />
          <Field
            id="profile-school-region"
            label="Region"
            value={draft.region}
            onChange={(event) => updateField('region', event.target.value)}
            maxLength={100}
            disabled={isSaving}
          />
          <Field
            id="profile-school-email"
            label="Contact email"
            type="email"
            value={draft.contact_email}
            onChange={(event) => updateField('contact_email', event.target.value)}
            maxLength={254}
            disabled={isSaving}
          />
          <Field
            id="profile-school-phone"
            label="Contact phone"
            type="tel"
            value={draft.contact_phone}
            onChange={(event) => updateField('contact_phone', event.target.value)}
            maxLength={40}
            disabled={isSaving}
          />
          <Field
            id="profile-school-website"
            label="Website"
            hint="Enter a full URL, including https://."
            type="url"
            value={draft.website_url}
            onChange={(event) => updateField('website_url', event.target.value)}
            maxLength={2048}
            disabled={isSaving}
          />
          <Field
            id="profile-school-logo"
            label="Logo URL"
            hint="Optional. Use a public image URL."
            type="url"
            value={draft.logo_url}
            onChange={(event) => updateField('logo_url', event.target.value)}
            maxLength={2048}
            disabled={isSaving}
          />
        </div>
        <div className="setup-actions">
          <Button type="submit" busy={isSaving}>Save profile</Button>
        </div>
      </form>
    </section>
  )
}

const emptyYearDraft = {
  name: '',
  startsOn: '',
  endsOn: '',
  isCurrent: false,
}

function emptyTerms() {
  return [1, 2, 3].map(() => ({
    name: '',
    startsOn: '',
    endsOn: '',
  }))
}

function AcademicYearsPanel({ schoolId, years, terms, onSaved }) {
  const [selectedYearId, setSelectedYearId] = useState('new')
  const [draft, setDraft] = useState(emptyYearDraft)
  const [termDrafts, setTermDrafts] = useState(emptyTerms)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  function updateTerm(index, field, value) {
    setTermDrafts((current) => current.map((term, termIndex) =>
      termIndex === index ? { ...term, [field]: value } : term,
    ))
  }

  function selectYear(yearId) {
    setSelectedYearId(yearId)
    setError('')
    setNotice('')

    if (yearId === 'new') {
      setDraft(emptyYearDraft)
      setTermDrafts(emptyTerms())
      return
    }

    const year = years.find((item) => item.id === yearId)
    if (!year) return
    const savedTerms = terms
      .filter((term) => term.academic_year_id === year.id)
      .sort((first, second) => first.position - second.position)

    setDraft({
      name: year.name,
      startsOn: year.starts_on,
      endsOn: year.ends_on,
      isCurrent: year.is_current,
    })
    setTermDrafts([0, 1, 2].map((index) => ({
      name: savedTerms[index]?.name || '',
      startsOn: savedTerms[index]?.starts_on || '',
      endsOn: savedTerms[index]?.ends_on || '',
    })))
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsSaving(true)

    try {
      const { data, error: saveError } = await supabaseClient.rpc('save_academic_year', {
        p_school_id: schoolId,
        p_academic_year_id: selectedYearId === 'new' ? null : selectedYearId,
        p_name: draft.name.trim(),
        p_starts_on: draft.startsOn,
        p_ends_on: draft.endsOn,
        p_is_current: draft.isCurrent,
        p_terms: termDrafts.map((term, index) => ({
          position: index + 1,
          name: term.name.trim(),
          starts_on: term.startsOn,
          ends_on: term.endsOn,
        })),
      })
      if (saveError) throw getSupabaseError(saveError, 'Unable to save academic year')
      setSelectedYearId(data)
      setNotice('Academic year and all three terms saved.')
      onSaved()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="setup-panel" aria-labelledby="academic-years-title">
      <div className="setup-panel-heading">
        <div>
          <h2 id="academic-years-title">Academic years and terms</h2>
          <p>Each academic year is saved with exactly three school-defined terms.</p>
        </div>
      </div>

      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}

      <form className="setup-form" onSubmit={submit}>
        <SelectField
          id="academic-year-choice"
          label="Academic year"
          value={selectedYearId}
          onChange={(event) => selectYear(event.target.value)}
          options={[
            { value: 'new', label: 'Create a new academic year' },
            ...years.map((year) => ({
              value: year.id,
              label: `${year.name}${year.is_current ? ' · Current' : ''}`,
            })),
          ]}
        />

        <div className="setup-grid setup-grid--two">
          <Field
            id="academic-year-name"
            label="Academic year name"
            value={draft.name}
            onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
            maxLength={80}
            required
            disabled={isSaving}
          />
          <label className="setup-checkbox setup-checkbox--field">
            <input
              type="checkbox"
              checked={draft.isCurrent}
              onChange={(event) => setDraft((current) => ({ ...current, isCurrent: event.target.checked }))}
              disabled={isSaving}
            />
            <span>Set as the current academic year</span>
          </label>
          <Field
            id="academic-year-start"
            label="Year starts"
            type="date"
            value={draft.startsOn}
            onChange={(event) => setDraft((current) => ({ ...current, startsOn: event.target.value }))}
            required
            disabled={isSaving}
          />
          <Field
            id="academic-year-end"
            label="Year ends"
            type="date"
            value={draft.endsOn}
            onChange={(event) => setDraft((current) => ({ ...current, endsOn: event.target.value }))}
            min={draft.startsOn || undefined}
            required
            disabled={isSaving}
          />
        </div>

        <div className="term-editor">
          {termDrafts.map((term, index) => (
            <fieldset className="term-row" key={index}>
              <legend>Term {index + 1}</legend>
              <div className="setup-grid setup-grid--three">
                <Field
                  id={`term-${index + 1}-name`}
                  label="Term name"
                  value={term.name}
                  onChange={(event) => updateTerm(index, 'name', event.target.value)}
                  maxLength={80}
                  required
                  disabled={isSaving}
                />
                <Field
                  id={`term-${index + 1}-start`}
                  label="Starts"
                  type="date"
                  value={term.startsOn}
                  onChange={(event) => updateTerm(index, 'startsOn', event.target.value)}
                  min={draft.startsOn || undefined}
                  max={draft.endsOn || undefined}
                  required
                  disabled={isSaving}
                />
                <Field
                  id={`term-${index + 1}-end`}
                  label="Ends"
                  type="date"
                  value={term.endsOn}
                  onChange={(event) => updateTerm(index, 'endsOn', event.target.value)}
                  min={term.startsOn || draft.startsOn || undefined}
                  max={draft.endsOn || undefined}
                  required
                  disabled={isSaving}
                />
              </div>
            </fieldset>
          ))}
        </div>

        <div className="setup-actions">
          <Button type="submit" busy={isSaving}>Save academic year</Button>
        </div>
      </form>
    </section>
  )
}

function ClassLevelsPanel({ schoolId, levels, streams, onSaved }) {
  const [newLevelName, setNewLevelName] = useState('')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  async function addLevel(event) {
    event.preventDefault()
    setError('')
    setIsSaving(true)

    try {
      const position = Math.max(0, ...levels.map((level) => level.position)) + 1
      const { error: insertError } = await supabaseClient
        .from('class_levels')
        .insert({ school_id: schoolId, name: newLevelName.trim(), position })
      if (insertError) throw getSupabaseError(insertError, 'Unable to add class level')
      setNewLevelName('')
      onSaved()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="setup-panel" aria-labelledby="class-levels-title">
      <div className="setup-panel-heading">
        <div>
          <h2 id="class-levels-title">Class levels and streams</h2>
          <p>Rename or deactivate starter levels, add new levels, and define optional streams.</p>
        </div>
      </div>

      {error && <Feedback tone="error">{error}</Feedback>}
      {levels.length === 0 && (
        <Feedback tone="warning">
          No starter class levels were found. Add the levels your school uses below.
        </Feedback>
      )}

      <div className="class-level-list">
        {levels.map((level) => (
          <ClassLevelRow
            key={`${level.id}-${level.name}-${level.is_active}`}
            schoolId={schoolId}
            level={level}
            streams={streams.filter((stream) => stream.class_level_id === level.id)}
            onSaved={onSaved}
          />
        ))}
      </div>

      <form className="setup-inline-form" onSubmit={addLevel}>
        <Field
          id="new-class-level"
          label="Add a class level"
          value={newLevelName}
          onChange={(event) => setNewLevelName(event.target.value)}
          maxLength={80}
          required
          disabled={isSaving}
        />
        <Button type="submit" busy={isSaving}>Add level</Button>
      </form>
    </section>
  )
}

function ClassLevelRow({ schoolId, level, streams, onSaved }) {
  const [name, setName] = useState(level.name)
  const [isActive, setIsActive] = useState(level.is_active)
  const [streamName, setStreamName] = useState('')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  async function updateLevel(event) {
    event.preventDefault()
    setError('')
    setIsSaving(true)

    try {
      const { error: updateError } = await supabaseClient
        .from('class_levels')
        .update({ name: name.trim(), is_active: isActive })
        .eq('id', level.id)
      if (updateError) throw getSupabaseError(updateError, 'Unable to save class level')
      onSaved()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  async function addStream(event) {
    event.preventDefault()
    setError('')
    setIsSaving(true)

    try {
      const position = Math.max(0, ...streams.map((stream) => stream.position)) + 1
      const { error: insertError } = await supabaseClient
        .from('class_streams')
        .insert({
          school_id: schoolId,
          class_level_id: level.id,
          name: streamName.trim(),
          position,
        })
      if (insertError) throw getSupabaseError(insertError, 'Unable to add class stream')
      setStreamName('')
      onSaved()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  async function removeStream(streamId) {
    setError('')
    setIsSaving(true)

    try {
      const { error: deleteError } = await supabaseClient
        .from('class_streams')
        .delete()
        .eq('id', streamId)
      if (deleteError) throw getSupabaseError(deleteError, 'Unable to remove class stream')
      onSaved()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className={`class-level-row${isActive ? '' : ' is-inactive'}`}>
      {error && <Feedback tone="error">{error}</Feedback>}
      <form className="setup-grid setup-grid--level" onSubmit={updateLevel}>
        <Field
          id={`class-level-${level.id}`}
          label="Class level"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          required
          disabled={isSaving}
        />
        <label className="setup-checkbox">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            disabled={isSaving}
          />
          <span>Active</span>
        </label>
        <Button type="submit" variant="secondary" busy={isSaving}>Save level</Button>
      </form>

      <div className="stream-management">
        <span className="stream-heading">Streams for {level.name}</span>
        {streams.length > 0 ? (
          <ul className="stream-list">
            {streams.map((stream) => (
              <li key={stream.id}>
                <span>{stream.name}</span>
                <Button
                  variant="quiet"
                  disabled={isSaving}
                  onClick={() => removeStream(stream.id)}
                  aria-label={`Remove ${stream.name} stream from ${level.name}`}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="setup-help">No streams configured.</p>
        )}
        <form className="setup-inline-form" onSubmit={addStream}>
          <Field
            id={`new-stream-${level.id}`}
            label="Add a stream"
            value={streamName}
            onChange={(event) => setStreamName(event.target.value)}
            maxLength={80}
            required
            disabled={isSaving}
          />
          <Button type="submit" variant="secondary" busy={isSaving}>Add stream</Button>
        </form>
      </div>
    </div>
  )
}

function GradingPanel({ schoolId, schemes, bands, onSaved }) {
  const initialScheme = schemes.find((scheme) => scheme.is_default) || schemes[0]
  const [selectedSchemeId, setSelectedSchemeId] = useState(initialScheme?.id || '')
  const [newSchemeName, setNewSchemeName] = useState('')
  const [newMaximumScore, setNewMaximumScore] = useState('')
  const [schemeName, setSchemeName] = useState(initialScheme?.name || '')
  const [maximumScore, setMaximumScore] = useState(
    initialScheme ? String(initialScheme.maximum_score) : '',
  )
  const [bandId, setBandId] = useState('')
  const [grade, setGrade] = useState('')
  const [label, setLabel] = useState('')
  const [minimumScore, setMinimumScore] = useState('0')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const selectedScheme = schemes.find((scheme) => scheme.id === selectedSchemeId)
  const schemeBands = bands
    .filter((band) => band.grading_scheme_id === selectedSchemeId)
    .sort((first, second) => first.position - second.position)

  async function createScheme(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsSaving(true)

    try {
      const { data, error: insertError } = await supabaseClient
        .from('grading_schemes')
        .insert({
          school_id: schoolId,
          name: newSchemeName.trim(),
          maximum_score: Number(newMaximumScore),
        })
        .select('id')
        .single()
      if (insertError) throw getSupabaseError(insertError, 'Unable to create grading scheme')
      setNewSchemeName('')
      setNewMaximumScore('')
      setSelectedSchemeId(data.id)
      setSchemeName(newSchemeName.trim())
      setMaximumScore(String(Number(newMaximumScore)))
      setNotice('Grading scheme created. Add the school’s own grade thresholds below.')
      onSaved()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  async function updateScheme(event) {
    event.preventDefault()
    if (!selectedScheme) return
    setError('')
    setNotice('')
    setIsSaving(true)

    try {
      const { error: updateError } = await supabaseClient
        .from('grading_schemes')
        .update({ name: schemeName.trim(), maximum_score: Number(maximumScore) })
        .eq('school_id', schoolId)
        .eq('id', selectedScheme.id)
      if (updateError) throw getSupabaseError(updateError, 'Unable to update grading scheme')
      setNotice('Grading scheme saved.')
      onSaved()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  async function setAsDefault() {
    setError('')
    setNotice('')
    setIsSaving(true)

    try {
      const { error: updateError } = await supabaseClient.rpc('set_default_grading_scheme', {
        p_school_id: schoolId,
        p_grading_scheme_id: selectedSchemeId,
      })
      if (updateError) throw getSupabaseError(updateError, 'Unable to set default grading scheme')
      setNotice('Default grading scheme updated.')
      onSaved()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  async function saveBand(event) {
    event.preventDefault()
    if (!selectedScheme) return
    setError('')
    setNotice('')
    setIsSaving(true)

    const existingBand = schemeBands.find((band) => band.id === bandId)
    const payload = {
      school_id: schoolId,
      grading_scheme_id: selectedScheme.id,
      grade: grade.trim(),
      label: label.trim(),
      minimum_score: Number(minimumScore),
      position: existingBand
        ? existingBand.position
        : Math.max(0, ...schemeBands.map((band) => band.position)) + 1,
    }

    try {
      const result = existingBand
        ? await supabaseClient
          .from('grading_bands')
          .update(payload)
          .eq('school_id', schoolId)
          .eq('id', existingBand.id)
        : await supabaseClient.from('grading_bands').insert(payload)
      if (result.error) throw getSupabaseError(result.error, 'Unable to save grading band')
      setBandId('')
      setGrade('')
      setLabel('')
      setMinimumScore('0')
      setNotice(existingBand ? 'Grading band updated.' : 'Grading band added.')
      onSaved()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  function editBand(band) {
    setBandId(band.id)
    setGrade(band.grade)
    setLabel(band.label)
    setMinimumScore(String(band.minimum_score))
    setError('')
    setNotice('')
  }

  async function removeBand(band) {
    if (band.position === 1) return
    setError('')
    setNotice('')
    setIsSaving(true)

    try {
      const { error: deleteError } = await supabaseClient
        .from('grading_bands')
        .delete()
        .eq('school_id', schoolId)
        .eq('id', band.id)
      if (deleteError) throw getSupabaseError(deleteError, 'Unable to remove grading band')
      setNotice('Grading band removed.')
      onSaved()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="setup-panel" aria-labelledby="grading-title">
      <div className="setup-panel-heading">
        <div>
          <h2 id="grading-title">Grading and reporting</h2>
          <p>Define each grading scale and its thresholds. No grade bands are assumed.</p>
        </div>
      </div>

      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}

      <form className="setup-inline-form" onSubmit={createScheme}>
        <Field
          id="new-grading-scheme-name"
          label="New scheme name"
          value={newSchemeName}
          onChange={(event) => setNewSchemeName(event.target.value)}
          maxLength={100}
          required
          disabled={isSaving}
        />
        <Field
          id="new-grading-scheme-max"
          label="Maximum score"
          type="number"
          min="0.01"
          step="0.01"
          value={newMaximumScore}
          onChange={(event) => setNewMaximumScore(event.target.value)}
          required
          disabled={isSaving}
        />
        <Button type="submit" variant="secondary" busy={isSaving}>Add scheme</Button>
      </form>

      {schemes.length === 0 ? (
        <Feedback tone="info">Create a grading scheme to start setting your school’s scale.</Feedback>
      ) : (
        <>
          <SelectField
            id="grading-scheme-choice"
            label="Grading scheme"
            value={selectedSchemeId}
            onChange={(event) => {
              const scheme = schemes.find((item) => item.id === event.target.value)
              setSelectedSchemeId(event.target.value)
              setSchemeName(scheme?.name || '')
              setMaximumScore(scheme ? String(scheme.maximum_score) : '')
              setBandId('')
              setGrade('')
              setLabel('')
              setMinimumScore('0')
            }}
            options={schemes.map((scheme) => ({
              value: scheme.id,
              label: `${scheme.name}${scheme.is_default ? ' · Default' : ''}`,
            }))}
          />

          {selectedScheme && (
            <>
              <form className="setup-grid setup-grid--two" onSubmit={updateScheme}>
                <Field
                  id="grading-scheme-name"
                  label="Scheme name"
                  value={schemeName}
                  onChange={(event) => setSchemeName(event.target.value)}
                  maxLength={100}
                  required
                  disabled={isSaving}
                />
                <Field
                  id="grading-scheme-maximum"
                  label="Maximum score"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={maximumScore}
                  onChange={(event) => setMaximumScore(event.target.value)}
                  required
                  disabled={isSaving}
                />
                <div className="setup-actions setup-actions--span">
                  <Button type="submit" variant="secondary" busy={isSaving}>Save scheme</Button>
                  {!selectedScheme.is_default && (
                    <Button disabled={isSaving} onClick={setAsDefault}>
                      Set as default
                    </Button>
                  )}
                  {selectedScheme.is_default && <Badge tone="success">Default scheme</Badge>}
                </div>
              </form>

              <div className="grading-band-section">
                <div className="setup-subheading">
                  <h3>Grade thresholds</h3>
                  <p>Enter the minimum score for each grade; thresholds must increase in order.</p>
                </div>
                <DataTable
                  caption="Configured grade thresholds"
                  columns={[
                    { key: 'grade', label: 'Grade' },
                    { key: 'label', label: 'Description' },
                    { key: 'minimum_score', label: 'Minimum score' },
                    {
                      key: 'actions',
                      label: 'Actions',
                      render: (band) => (
                        <div className="setup-table-actions">
                          <Button variant="quiet" disabled={isSaving} onClick={() => editBand(band)}>
                            Edit
                          </Button>
                          <Button
                            variant="quiet"
                            disabled={isSaving || band.position === 1}
                            title={band.position === 1 ? 'The first threshold is required.' : undefined}
                            onClick={() => removeBand(band)}
                          >
                            Remove
                          </Button>
                        </div>
                      ),
                    },
                  ]}
                  rows={schemeBands}
                  emptyMessage="No grade thresholds have been added."
                />

                <form className="setup-inline-form" onSubmit={saveBand}>
                  <Field
                    id="grading-band-grade"
                    label="Grade"
                    value={grade}
                    onChange={(event) => setGrade(event.target.value)}
                    maxLength={20}
                    required
                    disabled={isSaving}
                  />
                  <Field
                    id="grading-band-label"
                    label="Description"
                    value={label}
                    onChange={(event) => setLabel(event.target.value)}
                    maxLength={100}
                    required
                    disabled={isSaving}
                  />
                  <Field
                    id="grading-band-minimum"
                    label="Minimum score"
                    type="number"
                    min="0"
                    max={selectedScheme.maximum_score}
                    step="0.01"
                    value={minimumScore}
                    onChange={(event) => setMinimumScore(event.target.value)}
                    required
                    disabled={isSaving}
                  />
                  <Button type="submit" variant="secondary" busy={isSaving}>
                    {bandId ? 'Update band' : 'Add band'}
                  </Button>
                  {bandId && (
                    <Button
                      variant="quiet"
                      disabled={isSaving}
                      onClick={() => {
                        setBandId('')
                        setGrade('')
                        setLabel('')
                        setMinimumScore('0')
                      }}
                    >
                      Cancel edit
                    </Button>
                  )}
                </form>
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}

function MembersPanel({ schoolId, accessToken, members, roles, onSaved }) {
  const [email, setEmail] = useState('')
  const [roleKey, setRoleKey] = useState(
    roles.find((role) => role.key === 'teacher')?.key || roles[0]?.key || '',
  )
  const [accountAction, setAccountAction] = useState('existing')
  const [roleSelections, setRoleSelections] = useState(() => Object.fromEntries(
    members.map((member) => [member.id, member.roleKey]),
  ))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  async function addMember(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsSaving(true)

    try {
      const result = await requestApi(
        `/api/schools/${schoolId}/members`,
        accessToken,
        {
          email,
          roleKey,
          invite: accountAction === 'invite',
        },
      )
      setEmail('')
      setNotice(
        result.invitationSent
          ? `Invitation sent to ${email.trim()}. The account becomes active after email confirmation.`
          : `${email.trim()} was added to the school.`,
      )
      onSaved()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSaving(false)
    }
  }

  async function saveRole(member) {
    setError('')
    setNotice('')
    setIsSaving(true)

    try {
      const { error: assignmentError } = await supabaseClient.rpc('assign_school_member', {
        p_school_id: schoolId,
        p_user_id: member.id,
        p_role_key: roleSelections[member.id],
        p_status: member.status === 'invited' ? 'invited' : 'active',
      })
      if (assignmentError) throw getSupabaseError(assignmentError, 'Unable to update member role')
      setRoleSelections((current) => {
        const next = { ...current }
        delete next[member.id]
        return next
      })
      setNotice(`Role updated for ${member.email || member.name}.`)
      onSaved()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  async function changeStatus(member) {
    const nextStatus = member.status === 'active' ? 'suspended' : 'active'
    setError('')
    setNotice('')
    setIsSaving(true)

    try {
      await requestApi(
        `/api/schools/${schoolId}/members/${member.id}/status`,
        accessToken,
        { status: nextStatus },
        'PATCH',
      )
      setNotice(`${member.email || member.name} is now ${nextStatus}.`)
      onSaved()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="setup-panel" aria-labelledby="members-title">
      <div className="setup-panel-heading">
        <div>
          <h2 id="members-title">People and roles</h2>
          <p>Add an existing account or invite a new user, then manage school access.</p>
        </div>
      </div>

      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}

      <form className="setup-inline-form" onSubmit={addMember}>
        <Field
          id="member-email"
          label="Staff email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          maxLength={254}
          required
          disabled={isSaving}
        />
        <SelectField
          id="member-role"
          label="School role"
          value={roleKey}
          onChange={(event) => setRoleKey(event.target.value)}
          options={roles.map((role) => ({ value: role.key, label: role.name }))}
          disabled={isSaving || roles.length === 0}
        />
        <SelectField
          id="member-account-action"
          label="Account handling"
          value={accountAction}
          onChange={(event) => setAccountAction(event.target.value)}
          options={[
            { value: 'existing', label: 'Existing account' },
            { value: 'invite', label: 'Invite by email if new' },
          ]}
          disabled={isSaving}
        />
        <Button type="submit" busy={isSaving} disabled={roles.length === 0}>
          {accountAction === 'invite' ? 'Add or invite' : 'Add existing account'}
        </Button>
      </form>
      <p className="setup-help">
        Selecting invite sends an email only when no account exists for the address.
        Existing accounts are added directly.
      </p>

      <DataTable
        caption="School members and assigned roles"
        columns={[
          {
            key: 'member',
            label: 'Member',
            render: (member) => (
              <span className="member-identity">
                <strong>{member.name}</strong>
                <small>{member.email || 'Email unavailable'}</small>
              </span>
            ),
          },
          {
            key: 'role',
            label: 'Role',
            render: (member) => (
              <div className="member-role-control">
                <select
                  id={`member-role-${member.id}`}
                  className="ui-field-input"
                  aria-label={`Role for ${member.email || member.name}`}
                  value={roleSelections[member.id] ?? member.roleKey}
                  onChange={(event) => setRoleSelections((current) => ({
                    ...current,
                    [member.id]: event.target.value,
                  }))}
                  disabled={isSaving || member.status === 'suspended'}
                >
                  <option value="">Select a role</option>
                  {roles.map((role) => (
                    <option value={role.key} key={role.id}>{role.name}</option>
                  ))}
                </select>
                <Button
                  variant="quiet"
                  disabled={
                    isSaving ||
                    member.status === 'suspended' ||
                    !(roleSelections[member.id] ?? member.roleKey) ||
                    (roleSelections[member.id] ?? member.roleKey) === member.roleKey
                  }
                  onClick={() => saveRole(member)}
                >
                  Save
                </Button>
              </div>
            ),
          },
          {
            key: 'status',
            label: 'Access',
            render: (member) => (
              <Badge
                tone={
                  member.status === 'active'
                    ? 'success'
                    : member.status === 'invited'
                      ? 'warning'
                      : 'danger'
                }
              >
                {member.status === 'invited' ? 'Invitation pending' : member.status}
              </Badge>
            ),
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (member) => member.status === 'invited' ? (
              <span className="setup-help">Awaiting email confirmation</span>
            ) : (
              <Button
                variant="quiet"
                disabled={isSaving}
                onClick={() => changeStatus(member)}
              >
                {member.status === 'active' ? 'Suspend access' : 'Reactivate access'}
              </Button>
            ),
          },
        ]}
        rows={members}
        emptyMessage="No members have been added to this school."
      />
    </section>
  )
}

export default SchoolSetup
