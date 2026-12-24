import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { Link } from 'react-router-dom'
import { login } from '../api/auth'
import { ApiError } from '../api/client'
import type { Session } from '../api/client'
import type { Texts } from '../texts'

const DEMO_PASSWORD = 'demo1234'

type Props = {
  onLogin: (session: Session) => void
  texts: Texts
}

const Login = ({ onLogin, texts }: Props) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [sending, setSending] = useState(false)

  const enter = async (userEmail: string, userPassword: string) => {
    setErrorMessage('')
    setSending(true)

    try {
      const session = await login(userEmail, userPassword)
      onLogin(session)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setErrorMessage(texts.wrongLogin)
      } else if (error instanceof ApiError && error.status === 429) {
        setErrorMessage(texts.tooManyLogins)
      } else {
        setErrorMessage(texts.loginFailed)
      }
      setSending(false)
    }
  }

  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault()
    enter(email, password)
  }

  let submitText = texts.loginButton

  if (sending) {
    submitText = texts.loggingIn
  }

  return (
    <>
      <h1>{texts.loginTitle}</h1>
      <p className="notice">{texts.demoNotice}</p>

      <form onSubmit={handleSubmit}>
        <label htmlFor="email">{texts.email}</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <label htmlFor="password">{texts.password}</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />

        {errorMessage && (
          <p className="error" role="alert">
            {errorMessage}
          </p>
        )}

        <button type="submit" disabled={sending}>
          {submitText}
        </button>
      </form>

      <div className="demo">
        <button
          type="button"
          className="secondary"
          disabled={sending}
          onClick={() => enter('cliente@resolta.dev', DEMO_PASSWORD)}
        >
          {texts.demoClient}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={sending}
          onClick={() => enter('agente@resolta.dev', DEMO_PASSWORD)}
        >
          {texts.demoAgent}
        </button>
      </div>

      <p>
        {texts.noAccount} <Link to="/register">{texts.registerLink}</Link>
      </p>
    </>
  )
}

export default Login
