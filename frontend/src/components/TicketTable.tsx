import { Link, useLocation } from 'react-router-dom'
import type { Ticket } from '../api/tickets'
import type { Texts } from '../texts'
import { formatDate, getStatusName } from '../utils/format'

type Props = {
  tickets: Ticket[]
  isAgent: boolean
  texts: Texts
}

const TicketTable = ({ tickets, isAgent, texts }: Props) => {
  const location = useLocation()

  return (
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

export default TicketTable
