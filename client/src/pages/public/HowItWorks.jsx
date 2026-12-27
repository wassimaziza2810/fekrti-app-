import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Hammer, Radar } from 'lucide-react'
import { Reveal } from '../../components/ui'
import { usePageTitle } from '../../components/public/shared'

function Journey({ side }) {
  const { t } = useTranslation()
  const steps = t(`public.how.${side}.steps`, { returnObjects: true })
  const owner = side === 'owner'
  const Icon = owner ? Hammer : Radar
  return (
    <Reveal className={owner ? 'rounded-[2rem] bg-sand-100 p-6 md:p-8' : 'on-dark rounded-xl bg-navy-950 p-6 text-navy-100 md:p-8'}>
      <div className="flex items-center gap-3">
        <span className={`flex h-11 w-11 items-center justify-center ${owner ? 'rounded-2xl bg-terracotta-600 text-white' : 'rounded-lg bg-emerald-400 text-navy-950'}`}><Icon className="h-5 w-5" aria-hidden /></span>
        <h2 className={`text-2xl ${owner ? '' : 'text-white'}`}>{t(`public.how.${side}.title`)}</h2>
      </div>
      <ol className="mt-8 space-y-0">
        {steps.map((s, i) => (
          <li key={s.title} className="relative flex gap-4 pb-7 last:pb-0">
            {i < steps.length - 1 && <span className={`absolute start-[1.1rem] top-10 h-[calc(100%-2.5rem)] w-px ${owner ? 'bg-sand-300' : 'bg-navy-700'}`} aria-hidden />}
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums ${owner ? 'bg-white text-terracotta-700' : 'bg-navy-800 text-emerald-300'}`}>{i + 1}</span>
            <div className="pt-1.5">
              <h3 className={`text-base font-semibold ${owner ? '' : 'text-white'}`}>{s.title}</h3>
              <p className={`mt-1 text-sm ${owner ? 'text-ink-700' : 'text-navy-200'}`}>{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <Link to={owner ? '/signup/owner' : '/signup/investor'} className={`mt-8 ${owner ? 'btn-owner' : 'btn bg-emerald-400 text-navy-950 hover:bg-emerald-300'}`}>
        {t(owner ? 'public.landing.hero.ctaOwner' : 'public.landing.hero.ctaInvestor')}
      </Link>
    </Reveal>
  )
}

function Faq() {
  const { t } = useTranslation()
  const items = t('public.how.faq', { returnObjects: true })
  const [open, setOpen] = useState(0)
  return (
    <section className="container-page max-w-3xl py-16 md:py-24" aria-labelledby="faq-title">
      <h2 id="faq-title" className="text-3xl">{t('public.how.faqTitle')}</h2>
      <div className="mt-8 divide-y divide-ink-100 border-y border-ink-100">
        {items.map((it, i) => {
          const isOpen = open === i
          return (
            <div key={it.q}>
              <h3>
                <button type="button" id={`faq-b-${i}`} aria-expanded={isOpen} aria-controls={`faq-p-${i}`} onClick={() => setOpen(isOpen ? -1 : i)} className="flex min-h-[56px] w-full items-center justify-between gap-4 py-4 text-start text-base font-semibold text-navy-900">
                  {it.q}
                  <ChevronDown className={`h-5 w-5 shrink-0 text-ink-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
                </button>
              </h3>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div id={`faq-p-${i}`} role="region" aria-labelledby={`faq-b-${i}`} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, transition: { duration: 0.22 } }} exit={{ height: 0, opacity: 0, transition: { duration: 0.15 } }} className="overflow-hidden">
                    <p className="max-w-prose pb-5 text-ink-700">{it.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default function HowItWorks() {
  const { t } = useTranslation()
  usePageTitle(t('pages.howItWorks.title'))
  return (
    <>
      <section className="container-page py-12 md:py-20">
        <h1 className="max-w-3xl text-4xl md:text-5xl">{t('pages.howItWorks.title')}</h1>
        <p className="mt-4 max-w-prose text-lg text-ink-700">{t('public.how.lead')}</p>
        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <Journey side="owner" />
          <Journey side="investor" />
        </div>
      </section>
      <Faq />
    </>
  )
}
