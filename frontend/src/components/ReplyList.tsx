import type { TicketWithReplies } from '../api/tickets'
import type { Texts } from '../texts'
import { formatDate } from '../utils/format'

type Props = {
  ticket: TicketWithReplies
  texts: Texts
}

const ReplyList = ({ ticket, texts }: Props) => {
  return (
    <ul className="cards">
      {ticket.replies.map((reply) => {
        const isAgentReply = reply.authorRole === 'agent'
        let replyClass = 'card'

        if (isAgentReply) {
          replyClass = 'card agent-reply'
        }

        return (
          <li key={reply.id} className={replyClass}>
            <div className="meta">
              <strong>{reply.authorName}</strong>
              {isAgentReply && <span className="agent-tag">{texts.agent}</span>}
              <span>{formatDate(reply.createdAt, texts.locale)}</span>
            </div>
            <p className="text">{reply.text}</p>
          </li>
        )
      })}
    </ul>
  )
}

export default ReplyList
