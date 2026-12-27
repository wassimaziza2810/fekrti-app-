import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { homeFor } from '../services/authService'

export function ProtectedRoute({ roles }) {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (roles && !roles.includes(user.role)) return <Navigate to="/403" replace />
  return <Outlet />
}

// Phase 3: money, settings and insights are for the principal admin only (the server refuses the verifier too).
export function PrincipalRoute() {
  const { user } = useAuth()
  if (user?.adminRole === 'verifier') return <Navigate to="/403" replace />
  return <Outlet />
}

export function GuestRoute() {
  const { user } = useAuth()
  return user ? <Navigate to={homeFor(user.role)} replace /> : <Outlet />
}
