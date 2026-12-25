import { useEffect, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import type { User } from '../api/client'
import { getTickets } from '../api/tickets'
import type { StatusCounts, Ticket } from '../api/tickets'
import type { Texts } from '../texts'
import { formatDate, getStatusName } from '../utils/format'

type Props = {
  user: User
  texts: Texts
}

const Tickets = ({ user, texts }: Props) => {
  const [tickets, setTickets] = useState<Ticket[] | null>(null)
  const [counts, setCounts] = useState<StatusCounts | null>(null)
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

  const search = searchParams.get('search') || ''
  const [searchText, setSearchText] = useState(search)
  const [previousSearch, setPreviousSearch] = useState(search)

  // La dirección cambia al volver atrás o al pulsar en el menú, y el campo tiene que cambiar con ella
  if (search !== previousSearch) {
    setPreviousSearch(search)
    setSearchText(search)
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

        const result = await getTickets(status, search, page)

        if (!ignore) {
          setTickets(result.tickets)
          setCounts(result.counts)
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
  }, [attempt, status, search, page])

  const handleRetry = () => {
    setAttempt(attempt + 1)
  }

  const changeParams = (newStatus: string, newSearch: string, newPage: number) => {
    const params = new URLSearchParams()

    if (newStatus !== '') {
      params.set('status', newStatus)
    }

    if (newSearch !== '') {
      params.set('search', newSearch)
    }

    if (newPage > 1) {
      params.set('page', String(newPage))
    }

    setSearchParams(params)
  }

  const handleStatusChange = (value: string) => {
    changeParams(value, search, 1)
  }

  const handlePageChange = (newPage: number) => {
    changeParams(status, search, newPage)
  }

  const handleSearch = (event: SubmitEvent) => {
    event.preventDefault()
    changeParams(status, searchText.trim(), 1)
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

  if (search !== '') {
    emptyText = texts.noTicketsFound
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
      {counts && (
        <ul className="counts">
          <li>
            <strong>{counts.open}</strong>
            <span className="status status-open">{getStatusName('open', texts)}</span>
          </li>
          <li>
            <strong>{counts.in_progress}</strong>
            <span className="status status-in_progress">{getStatusName('in_progress', texts)}</span>
          </li>
          <li>
            <strong>{counts.resolved}</strong>
            <span className="status status-resolved">{getStatusName('resolved', texts)}</span>
          </li>
        </ul>
      )}
      <form className="search" role="search" onSubmit={handleSearch}>
        <label htmlFor="search">{texts.search}</label>
        <input
          id="search"
          type="search"
          maxLength={120}
          placeholder={texts.searchPlaceholder}
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
        />
        <button type="submit" className="secondary">
          {texts.search}
        </button>
      </form>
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
