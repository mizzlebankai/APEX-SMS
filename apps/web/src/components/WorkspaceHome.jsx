import { useEffect, useRef, useState } from 'react'
import { Badge, Card, FilterBar, SelectField, Tabs } from './ui.jsx'
import SchoolSetup from './SchoolSetup.jsx'
import { supabaseClient } from '../lib/supabase.js'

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
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'attendance', label: 'Attendance', available: false },
      { id: 'finance', label: 'Finance', available: false },
      { id: 'reports', label: 'Reports', available: false },
    ],
  },
]

const accessChecks = [
  { id: 'sign-in', label: 'Supabase sign-in', status: 'Confirmed', tone: 'success' },
  { id: 'api-session', label: 'API session verification', status: 'Pending', tone: 'warning' },
  { id: 'rls', label: 'Cross-school RLS tests', status: 'Passed in CI', tone: 'success' },
  { id: 'recovery', label: 'Password recovery', status: 'Pending', tone: 'warning' },
]

function WorkspaceHome({ userEmail, userId, accessToken, authError, onSignOut }) {
  const [apiStatus, setApiStatus] = useState('Checking API')
  const [schoolAccess, setSchoolAccess] = useState({
    isLoading: true,
    isPlatformAdmin: false,
    manageableSchoolIds: [],
    manageableMemberSchoolIds: [],
    error: '',
  })
  const [activeSection, setActiveSection] = useState('overview')
  const [activeTab, setActiveTab] = useState('workspace')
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

  const activeItem = navigationGroups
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
        const healthResponse = await fetch('/api/health')
        if (!healthResponse.ok) {
          throw new Error(`API returned ${healthResponse.status}`)
        }
        const health = await healthResponse.json()
        if (health.status !== 'ok') {
          if (active) setApiStatus('Unexpected API response')
          return
        }

        const sessionResponse = await fetch('/api/me', {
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

        const manageableSchoolIds = []
        const manageableMemberSchoolIds = []
        for (const membership of memberships) {
          const [schoolPermission, memberPermission] = await Promise.all([
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'school.manage',
            }),
            supabaseClient.rpc('has_school_permission', {
              p_school_id: membership.school_id,
              p_permission_key: 'members.manage',
            }),
          ])
          if (schoolPermission.error) throw schoolPermission.error
          if (memberPermission.error) throw memberPermission.error
          if (schoolPermission.data) manageableSchoolIds.push(membership.school_id)
          if (memberPermission.data) manageableMemberSchoolIds.push(membership.school_id)
        }

        if (active) {
          setSchoolAccess({
            isLoading: false,
            isPlatformAdmin,
            manageableSchoolIds,
            manageableMemberSchoolIds,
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
    closeNavigation()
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
            <span className="brand-mark" aria-hidden="true">A</span>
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
          <strong>Platform workspace</strong>
          <small>School administration</small>
        </div>

        <nav className="workspace-navigation" aria-label="Main navigation">
          {navigationGroups.map((group) => (
            <div className="navigation-group" key={group.label}>
              <p className="navigation-heading">{group.label}</p>
              {group.items.map((item) => {
                const requiresPermission =
                  item.requiresSchoolManagement || item.requiresMemberManagement
                const hasPermission = item.requiresMemberManagement
                  ? canManageMembers
                  : canManageSchools
                const available =
                  item.available || (requiresPermission && !schoolAccess.isLoading && hasPermission)
                const stateLabel = requiresPermission
                  ? schoolAccess.isLoading
                    ? 'Checking'
                    : schoolAccess.error
                      ? 'Unavailable'
                      : hasPermission
                        ? ''
                        : 'Restricted'
                  : item.available ? '' : 'Soon'

                return (
                  <button
                    className={`navigation-item${activeSection === item.id ? ' is-active' : ''}`}
                    type="button"
                    key={item.id}
                    disabled={!available}
                    aria-current={activeSection === item.id ? 'page' : undefined}
                    title={
                      available
                        ? undefined
                        : schoolAccess.error && requiresPermission
                          ? 'School permissions could not be verified'
                          : requiresPermission
                            ? schoolAccess.isLoading
                              ? 'Checking school permissions'
                              : 'Required school permissions are missing'
                            : 'Available in a later milestone'
                    }
                    onClick={() => selectSection(item.id)}
                  >
                    <span>{item.label}</span>
                    {stateLabel && <span className="navigation-soon">{stateLabel}</span>}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="sidebar-footer-mark" aria-hidden="true">A</span>
          <span>
            <strong>APEX LABS SMS</strong>
            <small>Foundation in progress</small>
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
              <span>Workspace</span>
              <span className="breadcrumb-separator" aria-hidden="true">/</span>
              <span aria-current="page">{activeItem?.label}</span>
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
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <span className="user-email" title={userEmail}>{userEmail}</span>
            <button className="sign-out-button" type="button" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </header>

        <main className="workspace-content">
          <div className="page-heading">
            <p className="eyebrow">APEX LABS SCHOOL MANAGEMENT</p>
            <h1>{activeItem?.label}</h1>
            <p>
              {isOverview
                ? 'Your school operations workspace starts here.'
                : activeSection === 'school-setup'
                  ? 'Configure school identity, academic settings, classes, grading, and staff.'
                  : activeSection === 'people'
                    ? 'Manage school members, roles, invitations, and access.'
                    : activeSection === 'academics'
                      ? 'Set the school calendar, class structure, and grading rules.'
                      : `${activeItem?.label} will be available as the foundation milestones are completed.`}
            </p>
          </div>

          {authError && <div className="workspace-alert" role="alert">{authError}</div>}
          {schoolAccess.error && (
            <div className="workspace-alert" role="alert">
              School permissions could not be verified: {schoolAccess.error}
            </div>
          )}

          {isOverview ? (
            <Card className="welcome-card">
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
                          <h2 id="welcome-title">You're signed in.</h2>
                          <p>
                            Supabase Auth is connected. School setup and
                            operational modules will be added in the next
                            milestones.
                          </p>
                        </div>
                        <div className="setup-status">
                          <span className="setup-status-icon" aria-hidden="true">1</span>
                          <div>
                            <strong>Identity and access</strong>
                            <span>
                              Sign-in is confirmed; cross-school RLS tests passed in CI.
                              Password recovery still needs end-to-end verification.
                            </span>
                          </div>
                          <Badge className="status-badge" tone="warning">
                            Recovery check pending
                          </Badge>
                        </div>
                      </div>
                    ),
                  },
                  {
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
                            Supabase database. Password recovery still needs an
                            end-to-end check.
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
                  },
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
          ) : (
            <section className="coming-soon-card" aria-labelledby="coming-soon-title">
              <span className="coming-soon-mark" aria-hidden="true">A</span>
              <h2 id="coming-soon-title">This section is coming soon</h2>
              <p>
                The shared workspace foundation is in progress. This section
                will be enabled when its milestone is ready.
              </p>
            </section>
          )}

          <footer className="workspace-footer">
            <span>APEX LABS SMS</span>
            <span>Milestone 4 · School setup</span>
          </footer>
        </main>
      </div>
    </div>
  )
}

export default WorkspaceHome
