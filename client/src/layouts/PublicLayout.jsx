import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import { Menu, X } from 'lucide-react'
import Logo from '../components/Logo'
import LanguageSwitcher from '../components/LanguageSwitcher'
import Footer from '../components/Footer'
import Ambient from '../components/Ambient'
import ScrollProgress from '../components/ScrollProgress'
import { PUBLIC_NAV } from '../components/navConfig'
import { useAuth } from '../context/AuthContext'
import { homeFor } from '../services/authService'

export default function PublicLayout() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => { setOpen(false) }, [pathname])

  const linkCls = ({ isActive }) => `whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium transition-[background-color,color,box-shadow] duration-200 ${isActive ? 'bg-gradient-to-r from-azure-600 to-azure-800 text-white shadow-glow-azure' : 'text-ink-700 hover:bg-azure-50 hover:text-azure-700'}`
  const actions = user ? (
    <Link to={homeFor(user.role)} className="btn-primary">{t('common.mySpace')}</Link>
  ) : (
    <>
      <Link to="/login" className="btn-ghost">{t('common.login')}</Link>
      <Link to="/signup" className="btn-primary">{t('common.signup')}</Link>
    </>
  )

  return (
    <div className="relative isolate flex min-h-dvh flex-col bg-white">
      <Ambient world="public" />
      <ScrollProgress />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">{t('common.skipToContent')}</a>
      <header className="sticky top-0 z-40 px-2 pt-2 sm:px-4 sm:pt-3">
        <div className="mx-auto max-w-6xl rounded-2xl border border-white/80 bg-white/65 shadow-mirror backdrop-blur-2xl backdrop-saturate-150">
        <div className="flex h-16 items-center justify-between gap-3 px-3 sm:gap-4 sm:px-4">
          <Logo />
          <nav aria-label={t('common.mainNav')} className="hidden items-center gap-1 lg:flex">
            {PUBLIC_NAV.map((l) => <NavLink key={l.to} to={l.to} className={linkCls}>{t(`nav.${l.key}`)}</NavLink>)}
          </nav>
          <div className="hidden items-center gap-2 lg:flex">
            <LanguageSwitcher />
            {actions}
          </div>
          <button className="icon-btn text-ink-900 hover:bg-azure-50 lg:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? t('common.close') : t('common.menu')}>
            {open ? <X aria-hidden /> : <Menu aria-hidden />}
          </button>
        </div>
        <AnimatePresence>
          {open && (
            <motion.div id="mobile-menu" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, transition: { duration: 0.24 } }} exit={{ height: 0, opacity: 0, transition: { duration: 0.16 } }} className="overflow-hidden border-t border-azure-100 lg:hidden">
              <nav aria-label={t('common.mainNav')} className="container-page flex flex-col gap-1 py-4">
                {PUBLIC_NAV.map((l) => <NavLink key={l.to} to={l.to} className={({ isActive }) => `flex min-h-[44px] items-center rounded-xl px-3 font-medium ${isActive ? 'bg-gradient-to-r from-azure-600 to-azure-800 text-white' : 'text-ink-700 hover:bg-azure-50'}`}>{t(`nav.${l.key}`)}</NavLink>)}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-azure-100 pt-4">
                  <LanguageSwitcher />
                  <div className="ms-auto flex gap-2">{actions}</div>
                </div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
        <div aria-hidden="true" className="accent-hairline mx-3 mb-1.5 rounded-full opacity-60" />
        </div>
      </header>
      <main id="main" className="flex-1">
        <motion.div key={pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: 'easeOut' }}>
          <Outlet />
        </motion.div>
      </main>
      <Footer />
    </div>
  )
}
