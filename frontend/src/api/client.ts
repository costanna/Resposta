const SESSION_KEY = 'resolta-session'

export type User = {
  id: number
  name: string
  email: string
  role: 'client' | 'agent'
}

export type Session = {
  token: string
  user: User
}

export const saveSession = (session: Session) => {
  const text = JSON.stringify(session)
  localStorage.setItem(SESSION_KEY, text)
}

export const clearSession = () => {
  localStorage.removeItem(SESSION_KEY)
}

export const getSession = (): Session | null => {
  const text = localStorage.getItem(SESSION_KEY)

  if (!text) {
    return null
  }

  try {
    return JSON.parse(text)
  } catch {
    clearSession()
    return null
  }
}

export class ApiError extends Error {
  status: number

  constructor(status: number) {
    super('Error en la petición')
    this.status = status
  }
}

export const request = async (path: string, options: RequestInit = {}) => {
  const url = import.meta.env.VITE_API_URL + path
  const session = getSession()
  const headers = new Headers(options.headers)
  headers.set('Content-Type', 'application/json')

  if (session) {
    headers.set('Authorization', `Bearer ${session.token}`)
  }

  const response = await fetch(url, { ...options, headers })

  // Sin sesión, un 401 es un login incorrecto y lo trata el formulario
  if (response.status === 401 && session) {
    clearSession()
    window.location.href = '/login'
  }

  if (!response.ok) {
    throw new ApiError(response.status)
  }

  return response.json()
}
