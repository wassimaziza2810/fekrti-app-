import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ToastProvider } from './context/ToastContext'
import { AuthProvider } from './context/AuthContext'
import { GuestRoute, PrincipalRoute, ProtectedRoute } from './components/RouteGuards'
import BootScreen from './components/BootScreen'
import PublicLayout from './layouts/PublicLayout'
import AppLayout from './layouts/AppLayout'
import StatusPage from './pages/public/StatusPage'
import { loadPricing } from './services/planService'

// One lazy chunk per page keeps the first load small.
const Landing = lazy(() => import('./pages/public/Landing'))
const Explore = lazy(() => import('./pages/public/Explore'))
const ProjectPreview = lazy(() => import('./pages/public/ProjectPreview'))
const HowItWorks = lazy(() => import('./pages/public/HowItWorks'))
const Pricing = lazy(() => import('./pages/public/Pricing'))
const Legalisation = lazy(() => import('./pages/public/Legalisation'))
const LegalPage = lazy(() => import('./pages/public/LegalPage'))
const SignupRole = lazy(() => import('./pages/auth/SignupRole'))
const SignupForm = lazy(() => import('./pages/auth/SignupForm'))
const Login = lazy(() => import('./pages/auth/Login'))
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'))
const OwnerHome = lazy(() => import('./pages/owner/OwnerHome'))
const Atelier = lazy(() => import('./pages/owner/Atelier'))
const LaunchPad = lazy(() => import('./pages/owner/LaunchPad'))
const OwnerProject = lazy(() => import('./pages/owner/OwnerProject'))
const InvestorHome = lazy(() => import('./pages/investor/InvestorHome'))
const InvestorProject = lazy(() => import('./pages/investor/InvestorProject'))
const Portfolio = lazy(() => import('./pages/investor/Portfolio'))
const Messages = lazy(() => import('./pages/shared/Messages'))
const Notifications = lazy(() => import('./pages/shared/Notifications'))
const Settings = lazy(() => import('./pages/shared/Settings'))
const Verification = lazy(() => import('./pages/shared/Verification'))
const Receipt = lazy(() => import('./pages/shared/Receipt'))
const Profile = lazy(() => import('./pages/shared/Profile'))
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'))
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'))
const AdminUser = lazy(() => import('./pages/admin/AdminUser'))
const AdminProjects = lazy(() => import('./pages/admin/AdminProjects'))
const AdminProject = lazy(() => import('./pages/admin/AdminProject'))
const AdminReports = lazy(() => import('./pages/admin/AdminReports'))
const VerificationRoom = lazy(() => import('./pages/admin/VerificationRoom'))
const VerificationCase = lazy(() => import('./pages/admin/VerificationCase'))
const AdminPayments = lazy(() => import('./pages/admin/AdminPayments'))
const AdminInsights = lazy(() => import('./pages/admin/AdminInsights'))
const AdminMoney = lazy(() => import('./pages/admin/AdminMoney'))
const AdminRefunds = lazy(() => import('./pages/admin/AdminRefunds'))
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'))
const PaymentReturn = lazy(() => import('./pages/payments/PaymentReturn'))
const CardCheckout = lazy(() => import('./pages/payments/CardCheckout'))

const Loading = () => (
  <div className="container-page space-y-4 py-16" aria-busy="true">
    <div className="skeleton h-9 w-1/2 max-w-sm" />
    <div className="skeleton h-4 w-2/3" />
    <div className="skeleton h-40 w-full rounded-2xl" />
  </div>
)

export default function App() {
  // Plans and fees come from the server (/pricing): re-render once they arrive; the fallback covers the first paint.
  const [, setPricing] = useState(0)
  useEffect(() => {
    let live = true
    loadPricing().then(() => live && setPricing(1))
    return () => {
      live = false
    }
  }, [])
  return (
    <>
      <BootScreen />
      <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route element={<PublicLayout />}>
                <Route path="/" element={<Landing />} />
                <Route path="/explore" element={<Explore />} />
                <Route path="/projects/:id" element={<ProjectPreview />} />
                <Route path="/how-it-works" element={<HowItWorks />} />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/legalisation" element={<Legalisation />} />
                <Route path="/legal/terms" element={<LegalPage doc="terms" />} />
                <Route path="/legal/privacy" element={<LegalPage doc="privacy" />} />
                <Route path="/legal/risk" element={<LegalPage doc="risk" />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route element={<GuestRoute />}>
                  <Route path="/signup" element={<SignupRole />} />
                  <Route path="/signup/owner" element={<SignupForm role="owner" key="owner" />} />
                  <Route path="/signup/investor" element={<SignupForm role="investor" key="investor" />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/forgot-password" element={<ForgotPassword />} />
                </Route>
                <Route path="/403" element={<StatusPage code={403} />} />
                <Route path="*" element={<StatusPage code={404} />} />
              </Route>

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route element={<ProtectedRoute roles={['owner']} />}>
                    <Route path="/owner" element={<OwnerHome />} />
                    <Route path="/owner/profile" element={<Atelier />} />
                    <Route path="/owner/launch" element={<LaunchPad />} />
                    <Route path="/owner/projects/:id" element={<OwnerProject />} />
                  </Route>
                  <Route element={<ProtectedRoute roles={['investor']} />}>
                    <Route path="/investor" element={<InvestorHome />} />
                    <Route path="/investor/projects/:id" element={<InvestorProject />} />
                    <Route path="/investor/profile" element={<Portfolio />} />
                  </Route>
                  <Route path="/messages" element={<Messages />} />
                  <Route path="/messages/:id" element={<Messages />} />
                  <Route path="/notifications" element={<Notifications />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/settings/verification" element={<Verification />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/receipts/:kind/:id" element={<Receipt />} />
                  <Route path="/payments/return" element={<PaymentReturn />} />
                  <Route path="/payments/checkout" element={<CardCheckout />} />
                  <Route element={<ProtectedRoute roles={['admin']} />}>
                    <Route path="/admin" element={<AdminOverview />} />
                    <Route path="/admin/users" element={<AdminUsers />} />
                    <Route path="/admin/users/:id" element={<AdminUser />} />
                    <Route path="/admin/projects" element={<AdminProjects />} />
                    <Route path="/admin/projects/:id" element={<AdminProject />} />
                    <Route path="/admin/reports" element={<AdminReports />} />
                    <Route path="/admin/verifications" element={<VerificationRoom />} />
                    <Route path="/admin/verifications/:kind/:id" element={<VerificationCase />} />
                    <Route element={<PrincipalRoute />}>
                      <Route path="/admin/payments" element={<AdminPayments />} />
                      <Route path="/admin/insights" element={<AdminInsights />} />
                      <Route path="/admin/money" element={<AdminMoney />} />
                      <Route path="/admin/refunds" element={<AdminRefunds />} />
                      <Route path="/admin/settings" element={<AdminSettings />} />
                    </Route>
                  </Route>
                </Route>
              </Route>
            </Routes>
          </Suspense>
        </AuthProvider>
      </ToastProvider>
      </BrowserRouter>
    </>
  )
}
