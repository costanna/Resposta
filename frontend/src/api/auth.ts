import { request } from './client'
import type { Session } from './client'

export const login = (email: string, password: string): Promise<Session> => {
  const body = JSON.stringify({ email, password })
  return request('/auth/login', { method: 'POST', body })
}

export const register = (name: string, email: string, password: string): Promise<Session> => {
  const body = JSON.stringify({ name, email, password })
  return request('/auth/register', { method: 'POST', body })
}
