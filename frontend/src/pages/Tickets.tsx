import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import type { User } from '../api/client'
import { getTickets } from '../api/tickets'
import type { Ticket } from '../api/tickets'
import type { Texts } from '../texts'
import { formatDate, getStatusName } from '../utils/format'

type Props = {
  user: User
  texts: Texts
}

const Tickets = ({ user, texts }: Props) => {
  const [tickets, setTickets] = useState<Ticket[] | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()

  const isAgent = user.role === 'agent'
  const statusParam = searchParams.get('status')
  // Vacío significa Todos
  let status = ''

  if (isAgent) {
    if (statusParam === 'open' || statusParam === 'in_progress' || statusParam === 'resolved') {
      status = statusParam
    }
  }

  const pageParam = searchParams.get('page')
  let page = 1

  if (pageParam && /^[1-9]\d{0,5}$/.test(pageParam)) {
    page = Number(pageParam)
  }

  useEffect(() => {
    let ignore = false

    const loadTickets = async () => {
      try {
        // Para no enseñar la lista del filtro anterior mientras llega la nueva
        setTickets(null)
        setLoadFailed(false)

        const result = await getTickets(status, page)

        if (!ignore) {
          setTickets(result.tickets)
          setCurrentPage(result.page)
          setTotalPages(result.totalPages)
        }
      } catch {
        if (!ignore) {
          setLoadFailed(true)
        }
      }
    }

    loadTickets()

    return () => {
      ignore = true
    }
  }, [attempt, status, page])

  const handleRetry = () => {
    setAttempt(attempt + 1)
  }

  const handleStatusChange = (value: string) => {
    if (value === '') {
      setSearchParams({})
    } else {
      setSearchParams({ status: value })
    }
  }

  const handlePageChange = (newPage: number) => {
    const params = new URLSearchParams()

    if (status !== '') {
      params.set('status', status)
    }

    if (newPage > 1) {
      params.set('page', String(newPage))
    }

    setSearchParams(params)
  }

  let title = texts.myTickets
  let emptyText = texts.noOwnTickets

  if (isAgent) {
    title = texts.tickets
    emptyText = texts.noTickets
  }

  if (status !== '') {
    emptyText = texts.noTicketsWithStatus
  }

  let content = <p role="status">{texts.loadingTickets}</p>

  if (loadFailed) {
    content = (
      <>
        <p className="error" role="alert">
          {texts.loadTicketsFailed}
        </p>
        <button type="button" onClick={handleRetry}>
          {texts.retry}
        </button>
      </>
    )
  } else if (tickets && tickets.length === 0) {
    content = <p>{emptyText}</p>
  } else if (tickets) {
    content = (
      <table className="tickets">
        <thead>
          <tr>
            <th scope="col">{texts.subject}</th>
            <th scope="col">{texts.status}</th>
            {isAgent && <th scope="col">{texts.client}</th>}
            <th scope="col">{texts.agent}</th>
            <th scope="col">{texts.date}</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr key={ticket.id}>
              <td>
                <Link to={`/tickets/${ticket.id}`} state={{ search: location.search }} className="card-title">
                  {ticket.title}
                </Link>
              </td>
              <td>
                <span className={`status status-${ticket.status}`}>{getStatusName(ticket.status, texts)}</span>
              </td>
              {isAgent && <td data-label={texts.client}>{ticket.clientName}</td>}
              <td data-label={texts.agent}>{ticket.agentName || texts.unassigned}</td>
              <td data-label={texts.date} className="date">
                {formatDate(ticket.createdAt, texts.locale)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  return (
    <>
      <div className="title-bar">
        <h1>{title}</h1>
        {isAgent && (
          <div className="filter">
            <label htmlFor="status">{texts.status}</label>
            <select id="status" value={status} onChange={(event) => handleStatusChange(event.target.value)}>
              <option value="">{texts.allStatuses}</option>
              <option value="open">{getStatusName('open', texts)}</option>
              <option value="in_progress">{getStatusName('in_progress', texts)}</option>
              <option value="resolved">{getStatusName('resolved', texts)}</option>
            </select>
          </div>
        )}
        {!isAgent && (
          <Link to="/tickets/new" className="button">
            {texts.newTicket}
          </Link>
        )}
      </div>
      {content}
      {totalPages > 1 && !loadFailed && (
        <nav className="pagination" aria-label={texts.pagination}>
          <button
            type="button"
            className="secondary"
            onClick={() => handlePageChange(currentPage - 1)}
            disabled={currentPage === 1}
          >
            {texts.previous}
          </button>
          <span>
            {texts.page} {currentPage} {texts.of} {totalPages}
          </span>
          <button
            type="button"
            className="secondary"
            onClick={() => handlePageChange(currentPage + 1)}
            disabled={currentPage === totalPages}
          >
            {texts.next}
          </button>
        </nav>
      )}
    </>
  )
}

export default Tickets
