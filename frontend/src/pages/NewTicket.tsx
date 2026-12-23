import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { createTicket } from '../api/tickets'
import type { Texts } from '../texts'

type Props = {
  texts: Texts
}

const NewTicket = ({ texts }: Props) => {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [sending, setSending] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault()

    try {
      setErrorMessage('')
      setSending(true)

      const ticket = await createTicket(title, description)
      navigate(`/tickets/${ticket.id}`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        setErrorMessage(texts.checkTicket)
      } else {
        setErrorMessage(texts.createFailed)
      }
      setSending(false)
    }
  }

  let submitText = texts.createTicket

  if (sending) {
    submitText = texts.creating
  }

  return (
    <>
      <p>
        <Link to="/">{texts.backToTickets}</Link>
      </p>
      <h1>{texts.newTicket}</h1>
      <p className="notice">{texts.demoNotice}</p>

      <form className="card form-card" onSubmit={handleSubmit}>
        <label htmlFor="title">{texts.subject}</label>
        <input
          id="title"
          type="text"
          required
          maxLength={120}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />

        <label htmlFor="description">{texts.description}</label>
        <textarea
          id="description"
          rows={8}
          required
          maxLength={2000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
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
    </>
  )
}

export default NewTicket
