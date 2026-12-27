import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Bell, CircleDollarSign, LogOut, Settings, ShieldCheck } from 'lucide-react'
import { motion } from 'motion/react'
import Logo from '../components/Logo'
import LanguageSwitcher from '../components/LanguageSwitcher'
import Avatar from '../components/Avatar'
import Ambient from '../components/Ambient'
import ScrollProgress from '../components/ScrollProgress'
import { BOTTOM_NAV, TOP_NAV } from '../components/navConfig'
import { useAdminPending } from '../hooks/useAdminPending'
import { FloatingHelp } from '../components/Contact'
import RefundRequest from '../components/RefundRequest'
import { useAuth } from '../context/AuthContext'
import { homeFor } from '../services/authService'

const WORLD_BG = { owner: 'bg-[#f7f8ff]', investor: 'bg-[#f6f9ff]', admin: 'bg-[#f7f8ff]' }

// NavLink ignores ?query and #hash, so the investor tabs (Radar / Search / Favorites) need their own match.
function isItemActive(item, loc) {
  const [path, ...restParts] = item.to.split(/(?=[?#])/)
  const rest = restParts.join('')
  if (item.end ? loc.pathname !== path : !loc.pathname.startsWith(path)) return false
  const hash = rest.includes('#') ? '#' + rest.split('#')[1] : ''
  return hash ? loc.hash === hash : !loc.hash || !BOTTOM_NAV.investor.some((i) => i.to.endsWith(loc.hash))
}

function UserMenu() {
  const { t } = useTranslation()
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => (e.key === 'Escape' || (e.type === 'mousedown' && !ref.current?.contains(e.target))) && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => (document.removeEventListener('mousedown', close), document.removeEventListener('keydown', close))
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-label={t('common.accountMenu')} className="rounded-full">
        <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
      </button>
      {open && (
        <div role="menu" className="glass-3d absolute end-0 top-12 z-50 w-60 rounded-2xl p-2">
          <div className="border-b border-ink-100 px-3 pb-3 pt-1">
            <p className="truncate font-semibold text-navy-900">{user.fullName}</p>
            <p className="truncate text-sm text-ink-600">{user.email}</p>
          </div>
          {user.role === 'investor' && <Link role="menuitem" to="/settings#cercle" onClick={() => setOpen(false)} className="mt-1 flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm hover:bg-ink-50"><CircleDollarSign className="h-4 w-4" aria-hidden />{t('nav.cercle')}</Link>}
          <Link role="menuitem" to="/settings" onClick={() => setOpen(false)} className={`${user.role === 'investor' ? '' : 'mt-1 '}flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm hover:bg-ink-50`}><Settings className="h-4 w-4" aria-hidden />{t('nav.settings')}</Link>
          <Link role="menuitem" to="/settings/verification" onClick={() => setOpen(false)} className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm hover:bg-ink-50"><ShieldCheck className="h-4 w-4" aria-hidden />{t('nav.verification')}</Link>
          <button role="menuitem" onClick={() => logout()} className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm text-terracotta-700 hover:bg-terracotta-50"><LogOut className="h-4 w-4 flip-x" aria-hidden />{t('common.logout')}</button>
        </div>
      )}
    </div>
  )
}

export default function AppLayout() {
  const pending = useAdminPending()
  const { t } = useTranslation()
  const { user } = useAuth()
  const loc = useLocation()
  const role = user.role
  // Phase 3: the verifier admin does not see the money / settings / insights links (the server refuses them too).
  const topNav = (TOP_NAV[role] || []).filter((l) => !l.principalOnly || user.adminRole !== 'verifier')

  useEffect(() => {
    if (!loc.hash) { window.scrollTo(0, 0); return }
    // ponytail: the target page may be a lazy chunk that is not in the DOM yet (#cercle in Settings),
    // so retry for up to 2 s until the anchor exists.
    const id = loc.hash.slice(1)
    let tries = 0
    let timer = null
    const go = () => {
      const el = document.getElementById(id)
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return }
      if (tries < 20) { tries += 1; timer = setTimeout(go, 100) }
    }
    go()
    return () => clearTimeout(timer)
  }, [loc.pathname, loc.hash])

  return (
    <div className={`relative isolate min-h-dvh pb-24 md:pb-0 ${WORLD_BG[role]}`} data-world={role}>
      <Ambient world={role} />
      <ScrollProgress />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">{t('common.skipToContent')}</a>
      <header className="sticky top-0 z-40 px-2 pt-2 sm:px-4 sm:pt-3">
        <div className="mx-auto max-w-6xl rounded-[1.4rem] border border-white/80 bg-white/75 shadow-glass-3d backdrop-blur-2xl backdrop-saturate-150">
        <div className="flex h-16 items-center justify-between gap-3 px-3 sm:px-4">
          <Logo to={homeFor(role)} />
          <nav aria-label={t('common.mainNav')} className="hidden items-center gap-1 md:flex">
            {topNav.map((l) => {
              // matchHash items (the Circle anchor in Settings) are active only with their exact path + hash.
              const on = (isActive) => (l.matchHash ? `${loc.pathname}${loc.hash}` === l.to : isActive)
              return (
                <NavLink
                  key={l.to}
                  to={l.to}
                  end={l.end}
                  className={({ isActive }) => `${on(isActive) ? 'nav-pill relative isolate text-white hover:bg-transparent hover:text-white' : 'nav-pill'}`}
                >
                  {({ isActive }) => (
                    <>
                      {on(isActive) && (
                        <motion.span
                          layoutId="nav-pill"
                          aria-hidden="true"
                          className="nav-pill-active absolute inset-0 -z-10 rounded-full"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      )}
                      {t(`nav.${l.key}`)}
                      {l.badge && pending > 0 && <span className="ms-1.5 rounded-full bg-gradient-to-br from-gold-300 to-gold-500 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-gold-900 shadow-[0_0_12px_rgb(247_193_60/0.6)]" aria-label={t('admin.room.pendingCount', { count: pending })}>{pending}</span>}
                    </>
                  )}
                </NavLink>
              )
            })}
          </nav>
          <div className="flex items-center gap-1.5">
            <div className="hidden lg:block"><LanguageSwitcher /></div>
            <Link to="/notifications" className="icon-btn text-ink-900 hover:bg-azure-50" aria-label={t('nav.notifications')}><Bell className="h-5 w-5" aria-hidden /></Link>
            <UserMenu />
          </div>
        </div>
        <div aria-hidden="true" className="accent-hairline mx-3 mb-1.5 rounded-full opacity-50" />
        </div>
      </header>

      <main id="main">
        <motion.div key={loc.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26, ease: 'easeOut' }}>
          <Outlet />
        </motion.div>
      </main>
      <FloatingHelp />
      <RefundRequest />

      <nav aria-label={t('common.mobileNav')} className="fixed inset-x-2 bottom-2 z-40 rounded-3xl border border-white/80 pb-[env(safe-area-inset-bottom)] shadow-glass-3d backdrop-blur-2xl backdrop-saturate-150 md:hidden" style={{ background: 'linear-gradient(170deg, rgb(255 255 255 / 0.9), rgb(244 247 255 / 0.72))' }}>
        <ul className="flex h-16 items-stretch justify-around">
          {BOTTOM_NAV[role].map((item) => {
            const active = isItemActive(item, loc)
            const Icon = item.icon
            return (
              <li key={item.key} className="flex flex-1 justify-center">
                <Link to={item.to} aria-current={active ? 'page' : undefined} className={`relative flex min-w-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${active ? 'text-navy-900' : 'text-ink-500'}`}>
                  {active && !item.primary && (
                    <motion.span layoutId="bottom-nav-dot" aria-hidden="true" className="absolute top-1.5 h-1 w-6 rounded-full bg-gradient-to-r from-azure-500 to-azure-700" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />
                  )}
                  {item.primary ? (
                    <motion.span whileTap={{ scale: 0.92 }} className="-mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-[linear-gradient(165deg,#ffe79a,#f7c13c_45%,#c48912)] text-gold-900 shadow-gold-glow ring-4 ring-white"><Icon className="h-6 w-6" aria-hidden /></motion.span>
                  ) : (
                    <motion.span whileTap={{ scale: 0.86 }} className="relative"><Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : ''}`} aria-hidden />{item.badge && pending > 0 && <span className="absolute -end-2.5 -top-1.5 rounded-full bg-terracotta-600 px-1 text-[10px] font-bold tabular-nums text-white" aria-label={t('admin.room.pendingCount', { count: pending })}>{pending}</span>}</motion.span>
                  )}
                  {t(`nav.${item.key}`)}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}
