import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { authService } from '../services/authService'
import { useToast } from './ToastContext'

const AuthContext = createContext(null)

// ponytail: the boot splash listens to this event, so the loading page plays on login and logout
// of an owner or an investor, not only on a hard load.
const playBoot = () => window.dispatchEvent(new Event('fekrti:boot'))
const BOOT_ROLES = ['owner', 'investor']

export function AuthProvider({ children }) {
  const [user, setUser] = useState(authService.cachedUser)
  const navigate = useNavigate()
  const toast = useToast()
  const { t, i18n } = useTranslation()

  const signIn = useCallback(
    (u) => {
      setUser(u)
      if (BOOT_ROLES.includes(u?.role)) playBoot()
      if (u?.preferredLanguage && u.preferredLanguage !== i18n.language) i18n.changeLanguage(u.preferredLanguage)
    },
    [i18n],
  )

  const updateUser = useCallback((u) => {
    authService.cacheUser(u)
    setUser(u)
  }, [])

  const logout = useCallback(
    (message = t('auth.loggedOut')) => {
      if (BOOT_ROLES.includes(user?.role)) playBoot()
      authService.logout()
      setUser(null)
      toast(message, 'info')
      navigate('/')
    },
    [navigate, t, toast, user],
  )

  // Refresh the profile once on load so a stale cache never outlives the server.
  useEffect(() => {
    if (authService.hasToken()) authService.me().then(setUser).catch(() => {})
  }, [])

  useEffect(() => {
    const onExpired = () => {
      if (!authService.hasToken()) return
      authService.logout()
      setUser(null)
      toast(t('errors.TOKEN_EXPIRED'), 'error')
      navigate('/login')
    }
    window.addEventListener('fekrti:session-expired', onExpired)
    return () => window.removeEventListener('fekrti:session-expired', onExpired)
  }, [navigate, t, toast])

  return <AuthContext.Provider value={{ user, signIn, updateUser, logout }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
