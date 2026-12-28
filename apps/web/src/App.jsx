import { useEffect, useState } from 'react'
import AuthPage from './components/AuthPage.jsx'
import WorkspaceHome from './components/WorkspaceHome.jsx'
import { supabaseClient } from './lib/supabase.js'
import './App.css'

function App() {
  const [session, setSession] = useState(null)
  const [authMode, setAuthMode] = useState('sign-in')
  const [authError, setAuthError] = useState('')
  const [isLoading, setIsLoading] = useState(Boolean(supabaseClient))

  useEffect(() => {
    if (!supabaseClient) {
      return undefined
    }

    let active = true
    const {
      data: { subscription },
    } = supabaseClient.auth.onAuthStateChange((event, nextSession) => {
      if (!active) {
        return
      }

      setSession(nextSession)
      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('update-password')
      }
    })

    supabaseClient.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) {
          return
        }

        if (error) {
          setAuthError(error.message)
        } else {
          setSession(data.session)
        }
        setIsLoading(false)
      })
      .catch((error) => {
        if (active) {
          setAuthError(
            error instanceof Error
              ? error.message
              : 'Unable to load the saved sign-in session.',
          )
          setIsLoading(false)
        }
      })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  async function signOut() {
    setAuthError('')

    try {
      const { error } = await supabaseClient.auth.signOut()
      if (error) {
        setAuthError(error.message)
      }
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Unable to sign out. Please retry.',
      )
    }
  }

  if (isLoading) {
    return (
      <main className="auth-loading" aria-live="polite">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading sign-in</span>
        </div>
      </main>
    )
  }

  if (!session || authMode === 'update-password') {
    return (
      <AuthPage
        mode={authMode}
        onModeChange={setAuthMode}
        authError={authError}
        onAuthError={setAuthError}
      />
    )
  }

  return (
    <WorkspaceHome
      userEmail={session.user.email}
      userId={session.user.id}
      accessToken={session.access_token}
      authError={authError}
      onSignOut={signOut}
    />
  )
}

export default App
