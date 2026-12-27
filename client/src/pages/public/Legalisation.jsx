import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'motion/react'
import { Briefcase, ExternalLink, Fingerprint, Info, Landmark, ShieldCheck, Store, Users } from 'lucide-react'
import { Reveal } from '../../components/ui'
import { usePageTitle } from '../../components/public/shared'

const RNE_URL = 'https://www.registre-entreprises.tn/rne-public/#/'

function OfficialLink({ light = false }) {
  const { t } = useTranslation()
  return (
    <a href={RNE_URL} target="_blank" rel="noreferrer" className={light ? 'btn bg-emerald-400 text-navy-950 hover:bg-emerald-300' : 'btn-primary'}>
      <Landmark className="h-4 w-4" aria-hidden />
      {t('public.rne.official')}
      <ExternalLink className="h-4 w-4" aria-hidden />
      <span className="sr-only">({t('public.rne.newTab')})</span>
    </a>
  )
}

function SoonBanner() {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <div className="mt-8 flex flex-wrap items-center gap-3 rounded-2xl border border-gold-300 bg-gold-100 px-4 py-3 text-sm text-navy-900" role="status">
      <motion.span
        className="relative inline-flex items-center gap-2 rounded-full bg-navy-900 px-3 py-1 text-xs font-semibold text-white"
        animate={reduce ? undefined : { scale: [1, 1.04, 1] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-pulsering rounded-full bg-gold-400" aria-hidden />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-gold-400" />
        </span>
        {t('public.rne.soonPill')}
      </motion.span>
      <span className="font-medium">{t('public.rne.soonText')}</span>
    </div>
  )
}

function IdAnatomy() {
  const { t } = useTranslation()
  const chars = '0000120H'.split('')
  return (
    <figure className="rounded-[2rem] bg-navy-950 p-5 text-navy-100 on-dark sm:p-8">
      <figcaption className="sr-only">{t('public.rne.id.anatomy')}</figcaption>
      <div dir="ltr" aria-hidden="true">
        <div className="grid grid-cols-8 gap-1 sm:gap-2">
          {chars.map((c, i) => (
            <span key={i} className={`flex aspect-[3/4] items-center justify-center rounded-lg text-2xl font-bold tabular-nums sm:text-4xl ${i === 7 ? 'bg-gold-400 text-navy-950' : 'bg-navy-800 text-white'}`}>{c}</span>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-8 gap-1 text-xs sm:gap-2 sm:text-sm">
          <div className="col-span-7">
            <div className="h-2 rounded-b-md border-x-2 border-b-2 border-emerald-400" />
            <p className="mt-2 text-center font-semibold text-emerald-300">{t('public.rne.id.digits')}</p>
          </div>
          <div>
            <div className="mx-auto h-2 w-0.5 bg-gold-400" />
            <p className="mt-2 text-center font-semibold leading-tight text-gold-300">{t('public.rne.id.letter')}</p>
          </div>
        </div>
        <p className="mt-6 font-semibold tabular-nums tracking-wide text-white">
          <span className="rounded bg-emerald-400/20 px-1 text-emerald-300">0000120H</span>
          <span className="text-navy-400">/A/M/000</span>
        </p>
      </div>
      <p className="mt-2 text-sm text-navy-200">{t('public.rne.id.matricule')}</p>
    </figure>
  )
}

export default function Legalisation() {
  const { t } = useTranslation()
  usePageTitle(t('pages.legalisation.title'))
  const contains = t('public.rne.contains.items', { returnObjects: true })
  const steps = t('public.rne.steps.items', { returnObjects: true })
  const icons = [Store, Briefcase, Users, Fingerprint]

  return (
    <>
      <section className="bg-sand-50/40">
        <div className="container-page py-12 md:py-20">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-900 text-white"><Landmark className="h-6 w-6" aria-hidden /></span>
          <h1 className="mt-5 text-4xl md:text-5xl">{t('pages.legalisation.title')}</h1>
          <p className="mt-4 max-w-prose text-lg text-ink-700">{t('public.rne.lead')}</p>
          <div className="mt-8"><OfficialLink /></div>
          <SoonBanner />
        </div>
      </section>

      <section className="container-page grid gap-10 py-16 md:py-20 lg:grid-cols-[1.2fr_1fr]" aria-labelledby="rne-what">
        <div>
          <h2 id="rne-what" className="text-3xl">{t('public.rne.what.title')}</h2>
          <p className="mt-4 max-w-prose text-ink-700">{t('public.rne.what.text')}</p>
        </div>
        <dl className="space-y-4">
          {[['lawLabel', 'law'], ['managerLabel', 'manager']].map(([label, value]) => (
            <div key={value} className="border-s-4 border-terracotta-500 ps-4">
              <dt className="text-sm text-ink-600">{t(`public.rne.what.${label}`)}</dt>
              <dd className="mt-0.5 font-semibold text-navy-900">{t(`public.rne.what.${value}`)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="container-page pb-16 md:pb-20" aria-labelledby="rne-contains">
        <h2 id="rne-contains" className="text-3xl">{t('public.rne.contains.title')}</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {contains.map((it, i) => {
            const Icon = icons[i]
            return (
              <li key={it.title} className="rounded-2xl border border-ink-100 bg-white p-5">
                <Icon className="h-6 w-6 text-terracotta-600" aria-hidden />
                <h3 className="mt-4 text-lg">{it.title}</h3>
                <p className="mt-1 text-sm text-ink-600">{it.text}</p>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="border-y border-ink-100 bg-white py-16 md:py-20" aria-labelledby="rne-id">
        <div className="container-page grid items-start gap-10 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 id="rne-id" className="text-3xl">{t('public.rne.id.title')}</h2>
            <p className="mt-4 max-w-prose text-ink-700">{t('public.rne.id.text')}</p>
            <h3 className="mt-8 text-xl">{t('public.rne.id.whyTitle')}</h3>
            <ul className="mt-4 space-y-3">
              {['why1', 'why2'].map((k) => (
                <li key={k} className="flex items-start gap-3 text-ink-800"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />{t(`public.rne.id.${k}`)}</li>
              ))}
            </ul>
          </div>
          <Reveal><IdAnatomy /></Reveal>
        </div>
      </section>

      <section className="container-page py-16 md:py-20" aria-labelledby="rne-steps">
        <h2 id="rne-steps" className="text-3xl">{t('public.rne.steps.title')}</h2>
        <ol className="relative mt-10 grid gap-8 md:grid-cols-3 md:gap-6">
          <span className="absolute start-5 top-5 hidden h-0.5 w-[calc(100%-2.5rem)] bg-sand-300 md:block" aria-hidden />
          {steps.map((s, i) => (
            <li key={s.title} className="relative flex gap-4 md:block">
              <span className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold tabular-nums ${i === 2 ? 'bg-emerald-600 text-white' : 'bg-terracotta-600 text-white'}`}>{i + 1}</span>
              <div className="md:mt-5">
                <h3 className="text-lg">{s.title}</h3>
                <p className="mt-1 text-ink-600">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="container-page pb-16 md:pb-24">
        <div className="on-dark rounded-xl bg-navy-950 p-6 text-navy-100 md:p-10">
          <h2 className="text-2xl text-white md:text-3xl">{t('public.rne.officialTitle')}</h2>
          <p className="mt-3 max-w-prose text-navy-200">{t('public.rne.officialText')}</p>
          <div className="mt-6"><OfficialLink light /></div>
        </div>
        <p className="mt-6 flex items-start gap-2 text-sm text-ink-600"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t('public.rne.disclaimer')}</p>
      </section>
    </>
  )
}
