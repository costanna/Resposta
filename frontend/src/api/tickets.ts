import { request } from './client'

export type Ticket = {
  id: number
  title: string
  description: string
  status: 'open' | 'in_progress' | 'resolved'
  clientName: string
  agentId: number | null
  agentName: string | null
  createdAt: string
}

export type Reply = {
  id: number
  authorName: string
  authorRole: 'client' | 'agent'
  text: string
  createdAt: string
}

export type TicketWithReplies = Ticket & {
  replies: Reply[]
}

export type StatusCounts = {
  open: number
  in_progress: number
  resolved: number
}

export type TicketPage = {
  tickets: Ticket[]
  total: number
  page: number
  totalPages: number
  counts: StatusCounts | null
}

export const getTickets = (status: string, search: string, page: number): Promise<TicketPage> => {
  const params = new URLSearchParams()

  if (status !== '') {
    params.set('status', status)
  }

  if (search !== '') {
    params.set('search', search)
  }

  params.set('page', String(page))

  return request(`/tickets?${params.toString()}`)
}

export const getTicket = (id: string): Promise<TicketWithReplies> => {
  return request(`/tickets/${encodeURIComponent(id)}`)
}

export const createTicket = (title: string, description: string): Promise<Ticket> => {
  const body = JSON.stringify({ title, description })
  return request('/tickets', { method: 'POST', body })
}

export const createReply = (ticketId: string, text: string): Promise<Reply> => {
  const body = JSON.stringify({ text })
  return request(`/tickets/${encodeURIComponent(ticketId)}/replies`, { method: 'POST', body })
}

// Estas dos devuelven el ticket sin las respuestas
export const assignTicket = (ticketId: string): Promise<Ticket> => {
  return request(`/tickets/${encodeURIComponent(ticketId)}/assign`, { method: 'PATCH' })
}

export const updateStatus = (ticketId: string, status: 'in_progress' | 'resolved'): Promise<Ticket> => {
  const body = JSON.stringify({ status })
  return request(`/tickets/${encodeURIComponent(ticketId)}/status`, { method: 'PATCH', body })
}
