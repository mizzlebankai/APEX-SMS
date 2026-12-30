import { useState } from 'react'
import { supabaseClient } from '../lib/supabase.js'
import { Button, Feedback, Field } from './ui.jsx'
import './AuthPage.css'

const modeContent = {
  'sign-in': {
    title: 'Welcome back',
    description: 'Sign in to your school workspace.',
    button: 'Sign in',
  },
  'request-reset': {
    title: 'Recover your account',
    description: 'Enter your email and we will send a password reset link.',
    button: 'Send reset link',
  },
  'update-password': {
    title: 'Choose a new password',
    description: 'Set a new password for your account.',
    button: 'Update password',
  },
}

function AuthPage({ mode, onModeChange, authError, onAuthError }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const isConfigured = Boolean(supabaseClient)

  async function submit(event) {
    event.preventDefault()
    setFormError('')
    setNotice('')
    onAuthError('')
    setIsSubmitting(true)

    try {
      if (mode === 'sign-in') {
        const { error } = await supabaseClient.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) {
          setFormError(error.message)
        }
      } else if (mode === 'request-reset') {
        const { error } = await supabaseClient.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo: window.location.origin },
        )
        if (error) {
          setFormError(error.message)
        } else {
          setNotice('If an account exists for this email, a reset link has been sent.')
        }
      } else {
        const { error } = await supabaseClient.auth.updateUser({ password })
        if (error) {
          setFormError(error.message)
        } else {
          setNotice('Your password has been updated.')
        }
      }
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'The request could not be completed. Please retry.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  function changeMode(nextMode) {
    setFormError('')
    setNotice('')
    onAuthError('')
    onModeChange(nextMode)
  }

  const content = modeContent[mode]
  const passwordLabel = mode === 'update-password' ? 'New password' : 'Password'

  return (
    <main className="auth-page">
      <section className="auth-card card" aria-labelledby="auth-title">
        <div className="auth-brand">
          <img className="brand-mark" src="/apex-labs-logo.jpeg" alt="" />
          <span>
            <strong>APEX LABS</strong>
            <small>School Management</small>
          </span>
        </div>

        <div className="auth-heading">
          <p className="eyebrow">SCHOOL MANAGEMENT SYSTEM</p>
          <h1 id="auth-title">{content.title}</h1>
          <p>{content.description}</p>
        </div>

        {!isConfigured && (
          <Feedback className="alert alert-warning" tone="warning">
            Sign-in is not configured yet. Add the Supabase URL and public anon
            key to <code>apps/web/.env.local</code>, then restart the web app.
          </Feedback>
        )}

        {(authError || formError) && (
          <Feedback className="alert alert-danger" tone="error">
            {formError || authError}
          </Feedback>
        )}

        {notice && (
          <Feedback className="alert alert-success" tone="success">
            {notice}
          </Feedback>
        )}

        <form onSubmit={submit}>
          {mode !== 'update-password' && (
            <div className="mb-3">
              <Field
                id="email"
                label="Email address"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                disabled={!isConfigured || isSubmitting}
                className="form-control"
              />
            </div>
          )}

          {mode !== 'request-reset' && (
            <div className="mb-3">
              <label className="form-label" htmlFor="password">{passwordLabel}</label>
              <div className="input-group">
                <input
                  className="form-control"
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'update-password' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={8}
                  required
                  disabled={!isConfigured || isSubmitting}
                />
                <button
                  className="btn btn-outline-secondary"
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  disabled={!isConfigured || isSubmitting}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          )}

          {mode === 'sign-in' && (
            <div className="d-flex justify-content-end mb-4">
              <button
                className="auth-link"
                type="button"
                onClick={() => changeMode('request-reset')}
              >
                Forgot password?
              </button>
            </div>
          )}

          <Button
            className="auth-submit w-100"
            type="submit"
            disabled={!isConfigured || isSubmitting}
            busy={isSubmitting}
          >
            {content.button}
          </Button>
        </form>

        {mode !== 'sign-in' && (
          <button
            className="auth-link auth-back"
            type="button"
            onClick={() => changeMode('sign-in')}
          >
            Back to sign in
          </button>
        )}
      </section>
    </main>
  )
}

export default AuthPage
