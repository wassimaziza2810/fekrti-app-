import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Logo from './Logo'

const COLUMNS = [
  { key: 'platform', links: [['/explore', 'nav.explore'], ['/how-it-works', 'nav.howItWorks'], ['/pricing', 'nav.pricing'], ['/legalisation', 'nav.legalisation']] },
  { key: 'legal', links: [['/legal/terms', 'footer.terms'], ['/legal/privacy', 'footer.privacy'], ['/legal/risk', 'footer.risk']] },
  { key: 'join', links: [['/signup/owner', 'footer.asOwner'], ['/signup/investor', 'footer.asInvestor'], ['/login', 'common.login']] },
]

export default function Footer() {
  const { t } = useTranslation()
  return (
    <footer className="on-dark stage-royal relative text-navy-100">
      <div aria-hidden="true" className="gold-rule w-full opacity-60" />
      <div className="container-page relative grid gap-10 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="max-w-xs">
          <Logo light />
          <p className="mt-4 text-sm leading-relaxed text-navy-200">{t('footer.blurb')}</p>
          <div aria-hidden="true" className="gold-rule mt-5 w-16 opacity-80" />
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.key} aria-label={t(`footer.${col.key}`)}>
            <h2 className="text-sm font-semibold text-white">{t(`footer.${col.key}`)}</h2>
            <ul className="mt-3 space-y-1">
              {col.links.map(([to, key]) => (
                <li key={to}>
                  <Link to={to} className="inline-flex min-h-[40px] items-center text-sm text-navy-200 hover:text-white">{t(key)}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="relative border-t border-gold-300/25">
        <p className="container-page py-5 text-xs text-navy-300">© {new Date().getFullYear()} Fekrti · <span className="gold-text font-semibold">فكرتي</span> · {t('footer.rights')}</p>
      </div>
    </footer>
  )
}
