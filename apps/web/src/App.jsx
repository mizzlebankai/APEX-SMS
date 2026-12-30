import { useEffect, useState } from 'react'
import AuthPage from './components/AuthPage.jsx'
import { LoadingState } from './components/ui.jsx'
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
    const inviteCallback = new URLSearchParams(window.location.search).get('auth') === 'invite'

    function clearInviteCallback() {
      const callbackUrl = new URL(window.location.href)
      callbackUrl.searchParams.delete('auth')
      window.history.replaceState(window.history.state, '', callbackUrl)
    }

    const {
      data: { subscription },
    } = supabaseClient.auth.onAuthStateChange((event, nextSession) => {
      if (!active) {
        return
      }

      setSession(nextSession)
      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('update-password')
      } else if (event === 'SIGNED_IN' && inviteCallback) {
        setAuthMode('update-password')
        clearInviteCallback()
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
          if (data.session && inviteCallback) {
            setAuthMode('update-password')
            clearInviteCallback()
          }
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
      <main className="auth-loading">
        <LoadingState message="Loading sign-in session" />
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
      userName={session.user.user_metadata?.full_name || session.user.user_metadata?.name || ''}
      userId={session.user.id}
      accessToken={session.access_token}
      authError={authError}
      onSignOut={signOut}
    />
  )
}

export default App
