import type { Ticket } from '../api/tickets'
import type { Texts } from '../texts'

export const getStatusName = (status: Ticket['status'], texts: Texts) => {
  if (status === 'resolved') {
    return texts.statusResolved
  }

  if (status === 'in_progress') {
    return texts.statusInProgress
  }

  return texts.statusOpen
}

export const formatDate = (dateText: string, locale: string) => {
  const date = new Date(dateText)

  return date.toLocaleString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
