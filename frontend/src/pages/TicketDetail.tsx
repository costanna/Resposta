import { useEffect, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { User } from '../api/client'
import { assignTicket, createReply, getTicket, updateStatus } from '../api/tickets'
import type { TicketWithReplies } from '../api/tickets'
import ReplyList from '../components/ReplyList'
import type { Texts } from '../texts'
import { formatDate, getStatusName } from '../utils/format'

type Props = {
  user: User
  texts: Texts
}

const TicketDetail = ({ user, texts }: Props) => {
  const { id = '' } = useParams()
  const [ticket, setTicket] = useState<TicketWithReplies | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [text, setText] = useState('')
  const [replyError, setReplyError] = useState('')
  const [sending, setSending] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [actionError, setActionError] = useState('')
  const location = useLocation()

  useEffect(() => {
    let ignore = false

    const loadTicket = async () => {
      try {
        const result = await getTicket(id)

        if (!ignore) {
          setTicket(result)
        }
      } catch (error) {
        if (ignore) {
          return
        }

        if (error instanceof ApiError && error.status === 404) {
          setNotFound(true)
        } else {
          setLoadFailed(true)
        }
      }
    }

    loadTicket()

    return () => {
      ignore = true
    }
  }, [id, attempt])

  const handleRetry = () => {
    setLoadFailed(false)
    setAttempt(attempt + 1)
  }

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault()

    try {
      setReplyError('')
      setSending(true)

      const reply = await createReply(id, text)

      if (ticket) {
        const replies = [...ticket.replies, reply]
        setTicket({ ...ticket, replies })
      }

      setText('')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setReplyError(texts.alreadyResolved)
        setAttempt(attempt + 1)
      } else if (error instanceof ApiError && error.status === 400) {
        setReplyError(texts.checkReply)
      } else {
        setReplyError(texts.replyFailed)
      }
    }

    setSending(false)
  }

  const handleAssign = async () => {
    try {
      setActionError('')
      setUpdating(true)

      const updated = await assignTicket(id)

      if (ticket) {
        setTicket({ ...ticket, ...updated })
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setActionError(texts.alreadyAssigned)
        setAttempt(attempt + 1)
      } else {
        setActionError(texts.updateFailed)
      }
    }

    setUpdating(false)
  }

  const handleStatus = async (status: 'in_progress' | 'resolved') => {
    try {
      setActionError('')
      setReplyError('')
      setUpdating(true)

      const updated = await updateStatus(id, status)

      if (ticket) {
        setTicket({ ...ticket, ...updated })
      }
    } catch {
      setActionError(texts.updateFailed)
    }

    setUpdating(false)
  }

  // La lista pasa su filtro; si se entra por la URL no hay nada y se vuelve a /
  let backTo = '/'

  if (location.state) {
    backTo = '/' + location.state.search
  }

  const backLink = (
    <p>
      <Link to={backTo}>{texts.backToTickets}</Link>
    </p>
  )

  if (notFound) {
    return (
      <>
        <h1>{texts.ticket}</h1>
        <p className="error" role="alert">
          {texts.ticketNotFound}
        </p>
        {backLink}
      </>
    )
  }

  if (loadFailed) {
    return (
      <>
        {backLink}
        <h1>{texts.ticket}</h1>
        <p className="error" role="alert">
          {texts.loadTicketFailed}
        </p>
        <button type="button" onClick={handleRetry}>
          {texts.retry}
        </button>
      </>
    )
  }

  if (!ticket) {
    return (
      <>
        {backLink}
        <h1>{texts.ticket}</h1>
        <p role="status">{texts.loadingTicket}</p>
      </>
    )
  }

  const isResolved = ticket.status === 'resolved'
  const isAgent = user.role === 'agent'
  const isMine = ticket.agentId === user.id
  const canReply = !isResolved && (!isAgent || isMine)
  // Se bloquea todo a la vez para que una respuesta y un cambio de estado no se pisen
  const busy = sending || updating

  let resolvedText = texts.resolvedNotice

  if (isMine) {
    resolvedText = texts.resolvedNoticeMine
  }

  let submitText = texts.sendReply

  if (sending) {
    submitText = texts.sending
  }

  return (
    <>
      {backLink}
      <h1>{ticket.title}</h1>
      <div className="ticket-layout">
        <aside className="card ticket-info" aria-label={texts.ticketData}>
          <span className={`status status-${ticket.status}`}>{getStatusName(ticket.status, texts)}</span>
          <span>
            {texts.client}: {ticket.clientName}
          </span>
          <span>
            {texts.agent}: {ticket.agentName || texts.unassigned}
          </span>
          <span>
            {texts.date}: {formatDate(ticket.createdAt, texts.locale)}
          </span>
          {isAgent && (
            <div className="actions">
              {ticket.agentId === null && (
                <button type="button" disabled={busy} onClick={handleAssign}>
                  {texts.assignToMe}
                </button>
              )}
              {isMine && ticket.status === 'in_progress' && (
                <button type="button" disabled={busy} onClick={() => handleStatus('resolved')}>
                  {texts.markResolved}
                </button>
              )}
              {isMine && isResolved && (
                <button type="button" disabled={busy} onClick={() => handleStatus('in_progress')}>
                  {texts.reopen}
                </button>
              )}
            </div>
          )}
          {actionError && (
            <p className="error" role="alert">
              {actionError}
            </p>
          )}
        </aside>

        <div className="conversation">
          <p className="card text">{ticket.description}</p>

          <h2>{texts.replies}</h2>
          {ticket.replies.length === 0 && <p>{texts.noReplies}</p>}
          <ReplyList ticket={ticket} texts={texts} />

          {isResolved && <p className="notice">{resolvedText}</p>}

          {replyError && (
            <p className="error" role="alert">
              {replyError}
            </p>
          )}

          {canReply && (
            <form onSubmit={handleSubmit}>
              <label htmlFor="reply">{texts.yourReply}</label>
              <textarea
                id="reply"
                rows={4}
                required
                maxLength={2000}
                readOnly={sending}
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
              <button type="submit" disabled={busy}>
                {submitText}
              </button>
            </form>
          )}
        </div>
      </div>
    </>
  )
}

export default TicketDetail
