import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { clearSession, getSession, saveSession } from './api/client'
import type { Session, User } from './api/client'
import Login from './pages/Login'
import NewTicket from './pages/NewTicket'
import Register from './pages/Register'
import TicketDetail from './pages/TicketDetail'
import Tickets from './pages/Tickets'
import { texts } from './texts'
import type { Language, Texts } from './texts'

const languages: { code: Language; name: string }[] = [
  { code: 'es', name: 'Español' },
  { code: 'ca', name: 'Català' },
  { code: 'en', name: 'English' },
]

const year = new Date().getFullYear()

const getRoleName = (role: User['role'], currentTexts: Texts) => {
  if (role === 'agent') {
    return currentTexts.agent
  }

  return currentTexts.client
}

const getSavedLanguage = (): Language => {
  const savedLanguage = localStorage.getItem('resolta-language')

  if (savedLanguage === 'ca' || savedLanguage === 'en') {
    return savedLanguage
  }

  return 'es'
}

const getCurrentTheme = (): 'light' | 'dark' => {
  if (document.documentElement.dataset.theme === 'dark') {
    return 'dark'
  }

  return 'light'
}

const getSavedUser = () => {
  const session = getSession()

  if (!session) {
    return null
  }

  return session.user
}

const App = () => {
  const [user, setUser] = useState(getSavedUser)
  const [language, setLanguage] = useState(getSavedLanguage)
  const [theme, setTheme] = useState(getCurrentTheme)
  const location = useLocation()
  const currentTexts = texts[language]

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const handleLanguage = (code: Language) => {
    try {
      setLanguage(code)
      localStorage.setItem('resolta-language', code)
    } catch {
      // Si el navegador no deja guardar, el idioma vale solo para esta visita
    }
  }

  const handleTheme = () => {
    try {
      let newTheme: 'light' | 'dark' = 'dark'

      if (theme === 'dark') {
        newTheme = 'light'
      }

      setTheme(newTheme)
      document.documentElement.dataset.theme = newTheme
      localStorage.setItem('resolta-theme', newTheme)
    } catch {
      // Si el navegador no deja guardar, el tema vale solo para esta visita
    }
  }

  const handleLogin = (session: Session) => {
    saveSession(session)
    setUser(session.user)
  }

  const handleLogout = () => {
    clearSession()
    setUser(null)
  }

  let loginPage = <Login onLogin={handleLogin} texts={currentTexts} />
  let registerPage = <Register onLogin={handleLogin} texts={currentTexts} />
  let homePage = <Navigate to="/login" replace />
  let newTicketPage = <Navigate to="/login" replace />
  let ticketPage = <Navigate to="/login" replace />
  let mainClass = ''
  let layoutClass = 'auth-layout'
  let headerClass = 'auth-panel'
  let homeLinkText = currentTexts.tickets

  let themeText = currentTexts.darkMode

  if (theme === 'dark') {
    themeText = currentTexts.lightMode
  }

  if (user) {
    loginPage = <Navigate to="/" replace />
    registerPage = <Navigate to="/" replace />
    homePage = <Tickets user={user} texts={currentTexts} />
    newTicketPage = <Navigate to="/" replace />
    // La key hace que al pasar de un ticket a otro no se arrastre lo del anterior
    ticketPage = <TicketDetail key={location.pathname} user={user} texts={currentTexts} />
    mainClass = 'wide'
    layoutClass = 'layout'
    headerClass = 'sidebar'

    if (user.role === 'client') {
      homeLinkText = currentTexts.myTickets
      newTicketPage = <NewTicket texts={currentTexts} />
    }
  }

  const languageSelector = (
    <div className="languages" role="group" aria-label={currentTexts.language}>
      {languages.map((item) => {
        const shortName = item.code.toUpperCase()

        return (
          <button
            key={item.code}
            type="button"
            aria-label={`${shortName}, ${item.name}`}
            aria-pressed={item.code === language}
            onClick={() => handleLanguage(item.code)}
          >
            {shortName}
          </button>
        )
      })}
    </div>
  )

  const preferences = (
    <div className="preferences">
      {languageSelector}
      <button type="button" className="theme-button" onClick={handleTheme}>
        {themeText}
      </button>
    </div>
  )

  return (
    <div className={layoutClass}>
      <header className={headerClass}>
        <Link to="/" className="brand">
          Resolta
        </Link>
        {!user && (
          <>
            <p className="auth-text">{currentTexts.intro}</p>
            {preferences}
          </>
        )}
        {user && (
          <>
            <nav aria-label={currentTexts.mainNav}>
              <NavLink to="/">{homeLinkText}</NavLink>
            </nav>
            {preferences}
            <div className="session">
              <span className="user-name">{user.name}</span>
              <span className="user-role">{getRoleName(user.role, currentTexts)}</span>
              <button type="button" className="secondary" onClick={handleLogout}>
                {currentTexts.logout}
              </button>
            </div>
          </>
        )}
      </header>

      <div className="content">
        <main className={mainClass}>
          <Routes>
            <Route path="/login" element={loginPage} />
            <Route path="/register" element={registerPage} />
            <Route path="/" element={homePage} />
            <Route path="/tickets/new" element={newTicketPage} />
            <Route path="/tickets/:id" element={ticketPage} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <footer>
          <span className="footer-brand">Resolta</span>
          <span>
            © {year}{' '}
            <a href="https://anna-dev-teal.vercel.app" target="_blank" rel="noreferrer">
              @costanna
            </a>
          </span>
        </footer>
      </div>
    </div>
  )
}

export default App
