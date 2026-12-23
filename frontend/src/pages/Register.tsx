import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { Link } from 'react-router-dom'
import { register } from '../api/auth'
import { ApiError } from '../api/client'
import type { Session } from '../api/client'
import type { Texts } from '../texts'

type Props = {
  onLogin: (session: Session) => void
  texts: Texts
}

const Register = ({ onLogin, texts }: Props) => {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [sending, setSending] = useState(false)

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    setErrorMessage('')
    setSending(true)

    try {
      const session = await register(name, email, password)
      onLogin(session)
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setErrorMessage(texts.emailTaken)
      } else if (error instanceof ApiError && error.status === 400) {
        setErrorMessage(texts.checkForm)
      } else {
        setErrorMessage(texts.registerFailed)
      }
      setSending(false)
    }
  }

  let submitText = texts.registerButton

  if (sending) {
    submitText = texts.registering
  }

  return (
    <>
      <h1>{texts.registerTitle}</h1>
      <p className="notice">{texts.demoNotice}</p>

      <form onSubmit={handleSubmit}>
        <label htmlFor="name">{texts.name}</label>
        <input
          id="name"
          type="text"
          autoComplete="name"
          required
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />

        <label htmlFor="email">{texts.email}</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <label htmlFor="password">{texts.password}</label>
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          aria-describedby="password-help"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <small id="password-help">{texts.passwordHelp}</small>

        {errorMessage && (
          <p className="error" role="alert">
            {errorMessage}
          </p>
        )}

        <button type="submit" disabled={sending}>
          {submitText}
        </button>
      </form>

      <p>
        {texts.hasAccount} <Link to="/login">{texts.loginLink}</Link>
      </p>
    </>
  )
}

export default Register
