import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion } from 'motion/react'
import { ArrowRight, BadgeCheck, Check, Hammer, Radar, ShieldCheck } from 'lucide-react'
import { useAsync, Reveal, Skeleton, CardSkeletons } from '../../components/ui'
import { CountUp, StaggerGroup, StaggerItem } from '../../components/MotionKit'
import ProjectLogo from '../../components/ProjectLogo'
import PlanCards from '../../components/Plans'
import ChromeScene from '../../components/ChromeScene'
import { usePageTitle, SectorIcon, Khatam, FundingProgress } from '../../components/public/shared'
import { projectService, sectorById } from '../../services/projectService'
import { pick, formatNumber, formatCompactTND } from '../../services/format'

/** Motion-graphics strip: brand words gliding under the hero (decorative, pauses on hover). */
function Ticker() {
  const { t } = useTranslation()
  const words = [t('nav.explore'), t('nav.howItWorks'), t('nav.pricing'), t('nav.legalisation')]
  const run = [...words, ...words, ...words, ...words]
  return (
    <div aria-hidden="true" className="ticker-mask relative overflow-hidden border-y border-white/10 bg-[#050f27]/60 py-3 backdrop-blur-md">
      <div className="ticker-track flex w-max items-center gap-8 whitespace-nowrap pe-8 sm:gap-10 sm:pe-10">
        {run.map((w, i) => (
          <span key={`${w}-${i}`} className="flex items-center gap-8 text-xs font-semibold uppercase tracking-[0.16em] text-navy-200 sm:gap-10 sm:text-sm sm:tracking-[0.18em]">
            {w}
            <span className="h-1.5 w-1.5 rotate-45 bg-gradient-to-br from-gold-400 to-gold-200 shadow-[0_0_10px_rgb(247_193_60/0.7)]" />
          </span>
        ))}
      </div>
    </div>
  )
}

function Stats() {
  const { t } = useTranslation()
  const { data, loading } = useAsync(() => projectService.stats(), [])
  const items = data
    ? [
        { label: t('public.landing.stats.launched'), value: data.launched, format: formatNumber },
        { label: t('public.landing.stats.raised'), value: data.raised, format: formatCompactTND },
        { label: t('public.landing.stats.investors'), value: data.activeInvestors, format: formatNumber },
      ]
    : []
  return (
    <div className="mt-10">
      <h2 className="sr-only">{t('public.landing.stats.label')}</h2>
      <dl className="grid grid-cols-3 divide-x divide-white/15 rtl:divide-x-reverse">
        {loading || !data
          ? [0, 1, 2].map((i) => <div key={i} className="px-2.5 first:ps-0 sm:px-5"><Skeleton className="h-7 w-16" /><Skeleton className="mt-2 h-3 w-20" /></div>)
          : items.map((item) => (
              <div key={item.label} className="flex flex-col-reverse px-2.5 first:ps-0 sm:px-5">
                <dt className="mt-1 text-[11px] leading-tight text-navy-200 sm:text-sm">{item.label}</dt>
                <dd className="text-xl font-extrabold sm:text-2xl">
                  <CountUp value={item.value} format={item.format} className="bg-[linear-gradient(105deg,#ffffff,#ffffff_30%,#ffe79a_72%,#f7c13c)] bg-clip-text text-transparent" />
                </dd>
              </div>
            ))}
      </dl>
    </div>
  )
}

function Hero({ top }) {
  const { t } = useTranslation()
  const lead = top?.[0]
  return (
    <section className="on-dark stage-royal grain relative overflow-hidden text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.055)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.055)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_50%_35%,black_12%,transparent_72%)]" />
        <motion.div
          className="absolute -start-24 top-24 h-64 w-64 rounded-full bg-azure-500/30 blur-3xl sm:h-96 sm:w-96"
          animate={{ x: [0, 28, 0], y: [0, -18, 0], scale: [1, 1.08, 1] }}
          transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute -end-20 -top-16 h-64 w-64 rounded-full bg-gold-400/20 blur-3xl sm:h-80 sm:w-80"
          animate={{ x: [0, -22, 0], y: [0, 24, 0] }}
          transition={{ duration: 19, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>

      <div className="container-page relative grid items-center gap-10 py-10 sm:py-14 md:py-16 lg:grid-cols-[1.06fr_0.94fr] lg:gap-12 lg:py-20">
        <div className="min-w-0">
          <h1 className="display-title display-chrome kinetic max-w-2xl pb-2">{t('public.landing.hero.title')}</h1>
          <div aria-hidden="true" className="kinetic mt-4 flex items-center gap-3 [animation-delay:60ms]">
            <Khatam className="accent-glow h-4 w-4 fill-gold-300" />
            <span className="gold-rule w-24 sm:w-32" />
          </div>
          <p className="kinetic mt-5 max-w-prose text-base text-navy-100 sm:mt-6 sm:text-lg [animation-delay:90ms]">{t('public.landing.hero.lead')}</p>
          <div className="kinetic mt-7 flex flex-wrap gap-3 sm:mt-8 [animation-delay:160ms]">
            <Link to="/signup/owner" className="btn-gold"><Hammer className="h-4 w-4" aria-hidden />{t('public.landing.hero.ctaOwner')}</Link>
            <Link to="/signup/investor" className="btn-invest"><Radar className="h-4 w-4" aria-hidden />{t('public.landing.hero.ctaInvestor')}</Link>
          </div>
          <Stats />
        </div>

        <div className="relative mx-auto w-full max-w-lg pb-12 sm:pb-8 lg:pb-0">
          <p className="sr-only">{t('public.landing.hero.visual')}</p>
          <ChromeScene />
          {lead && (
            <Link data-depth style={{ '--depth': '80px' }} to={`/projects/${lead.id}`} className="liquid-glass accent-edge absolute -bottom-2 end-0 start-0 mx-auto flex max-w-sm items-center gap-3 p-3 transition-transform duration-200 hover:-translate-y-1 sm:-bottom-3 sm:p-4">
              <ProjectLogo project={lead} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-xs font-medium text-azure-700">
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <motion.span className="absolute inline-flex h-full w-full rounded-full bg-azure-400" animate={{ scale: [1, 2.4], opacity: [0.7, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }} />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-azure-500" />
                  </span>
                  {t('public.landing.hero.liveNow')}
                </p>
                <p className="truncate font-semibold text-navy-900">{lead.name}</p>
                <div className="mt-1"><FundingProgress project={lead} /></div>
              </div>
            </Link>
          )}
        </div>
      </div>
      <Ticker />
    </section>
  )
}

function Sides() {
  const { t } = useTranslation()
  const points = (side, icon) => (
    <ul className="mt-6 space-y-3">
      {['p1', 'p2', 'p3'].map((k) => (
        <li key={k} className="flex items-start gap-3">
          <Check className={`mt-0.5 h-5 w-5 shrink-0 ${icon}`} aria-hidden />
          <span>{t(`public.landing.sides.${side}.${k}`)}</span>
        </li>
      ))}
    </ul>
  )
  return (
    <section className="container-page py-14 sm:py-16 md:py-24">
      <h2 className="display-title-sm max-w-2xl">{t('public.landing.sides.title')}</h2>
      <div className="mt-8 grid gap-5 sm:mt-10 lg:grid-cols-[1fr_1.05fr]">
        <Reveal className="relative overflow-hidden rounded-[2rem] border border-white bg-gradient-to-br from-gold-50 via-white to-azure-50 p-6 text-ink-800 shadow-glass-3d md:p-10">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[linear-gradient(165deg,#ffe79a,#f7c13c_45%,#c48912)] text-gold-900 shadow-gold-glow"><Hammer className="h-6 w-6" aria-hidden /></span>
          <h3 className="mt-5 text-2xl">{t('public.landing.sides.owner.title')}</h3>
          <p className="mt-2 text-ink-700">{t('public.landing.sides.owner.text')}</p>
          {points('owner', 'text-gold-700')}
          <Link to="/signup/owner" className="btn-owner mt-8">{t('public.landing.sides.owner.cta')}</Link>
        </Reveal>
        <Reveal delay={0.06} className="relative overflow-hidden rounded-[2rem] border border-white bg-gradient-to-br from-azure-50 via-white to-mist-100 p-6 text-ink-800 shadow-mirror md:p-10 lg:mt-10">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-azure-500 to-azure-700 text-white shadow-glow-azure"><Radar className="h-6 w-6" aria-hidden /></span>
          <h3 className="mt-5 text-2xl">{t('public.landing.sides.investor.title')}</h3>
          <p className="mt-2 text-ink-700">{t('public.landing.sides.investor.text')}</p>
          {points('investor', 'text-azure-700')}
          <Link to="/signup/investor" className="btn-invest mt-8">{t('public.landing.sides.investor.cta')}</Link>
        </Reveal>
      </div>
    </section>
  )
}

function LiveStrip({ top, loading }) {
  const { t } = useTranslation()
  return (
    <section className="relative overflow-hidden border-y border-white/70 bg-white/55 py-14 backdrop-blur-md sm:py-16 md:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-300 to-transparent" />
      <div className="container-page">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="display-title-sm">{t('public.landing.live.title')}</h2>
            <p className="mt-2 text-ink-600">{t('public.landing.live.text')}</p>
          </div>
          <Link to="/explore" className="btn-outline">{t('public.landing.live.all')}<ArrowRight className="flip-x h-4 w-4" aria-hidden /></Link>
        </div>
        <ol className="-mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 lg:grid-cols-3">
          {loading || !top
            ? <CardSkeletons count={3} className="h-36 min-w-[16rem]" />
            : top.map((p) => {
                const sector = sectorById(p.sector)
                return (
                  <li key={p.id} className="w-[78%] shrink-0 snap-start sm:w-[45%] md:w-auto">
                    <Link data-tilt to={`/projects/${p.id}`} className="flex h-full flex-col gap-4 rounded-2xl border border-white/80 bg-white/70 p-4 backdrop-blur-md transition-colors duration-200 hover:border-gold-300">
                      <div className="flex items-start gap-3">
                        <ProjectLogo project={p} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-navy-900">{p.name}</p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-600"><SectorIcon name={sector?.icon} className="h-3.5 w-3.5" />{pick(sector?.label)}</p>
                        </div>
                        <span className="pill-gold tabular-nums">{t('public.landing.live.rank', { rank: p.rank })}</span>
                      </div>
                      <FundingProgress project={p} />
                    </Link>
                  </li>
                )
              })}
        </ol>
      </div>
    </section>
  )
}

function Steps() {
  const { t } = useTranslation()
  return (
    <section className="container-page py-14 sm:py-16 md:py-24">
      <h2 className="display-title-sm">{t('public.landing.steps.title')}</h2>
      <StaggerGroup as="ol" className="mt-8 grid gap-8 sm:mt-10 md:grid-cols-3 md:gap-6">
        {['s1', 's2', 's3'].map((s, i) => (
          <StaggerItem as="li" key={s} className="relative border-t-2 border-gold-300/70 pt-5">
            <motion.span
              aria-hidden="true"
              className="absolute inset-x-0 -top-0.5 h-0.5 origin-left bg-gradient-to-r from-gold-600 via-gold-400 to-gold-200 rtl:origin-right"
              initial={{ scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, ease: 'easeOut', delay: i * 0.14 }}
            />
            <span className="display-accent text-5xl font-extrabold tabular-nums" aria-hidden>{i + 1}</span>
            <h3 className="mt-2 text-xl">{t(`public.landing.steps.${s}.title`)}</h3>
            <p className="mt-2 text-ink-600">{t(`public.landing.steps.${s}.text`)}</p>
          </StaggerItem>
        ))}
      </StaggerGroup>
      <Link to="/how-it-works" className="btn-ghost -ms-5 mt-8">{t('public.landing.steps.more')}<ArrowRight className="flip-x h-4 w-4" aria-hidden /></Link>
    </section>
  )
}

function PlansTeaser() {
  const { t } = useTranslation()
  return (
    <section className="aurora-band relative border-y border-white/60 py-14 sm:py-16 md:py-24">
      <div className="container-page">
        <h2 className="display-title-sm">{t('public.landing.plans.title')}</h2>
        <p className="mt-3 max-w-prose text-ink-600">{t('public.landing.plans.text')}</p>
        <div className="mt-8"><PlanCards /></div>
        <Link to="/pricing" className="btn-ghost -ms-5 mt-4">{t('public.landing.plans.more')}<ArrowRight className="flip-x h-4 w-4" aria-hidden /></Link>
      </div>
    </section>
  )
}

function Trust() {
  const { t } = useTranslation()
  return (
    <section className="container-page py-14 sm:py-16 md:py-24">
      <div className="liquid-glass grid items-center gap-8 p-6 sm:p-8 md:p-12 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-azure-600 to-azure-800 text-white shadow-glow-azure"><ShieldCheck className="h-6 w-6" aria-hidden /></span>
          <h2 className="mt-5 text-3xl">{t('public.landing.trust.title')}</h2>
          <p className="mt-3 max-w-prose text-ink-700">{t('public.landing.trust.text')}</p>
          <Link to="/legalisation" className="btn-primary mt-6">{t('public.landing.trust.cta')}</Link>
        </div>
        <figure>
          <figcaption className="text-sm text-ink-600">{t('public.landing.trust.idLabel')}</figcaption>
          <motion.div
            dir="ltr"
            className="mt-3 flex gap-1 sm:gap-1.5"
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: '-60px' }}
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.1 } } }}
          >
            {'0000120H'.split('').map((c, i) => (
              <motion.span
                key={i}
                variants={{
                  hidden: { opacity: 0, y: 16, rotateX: -70 },
                  show: { opacity: 1, y: 0, rotateX: 0, transition: { type: 'spring', stiffness: 340, damping: 22 } },
                }}
                className={`flex h-12 flex-1 items-center justify-center rounded-lg text-lg font-bold tabular-nums sm:h-14 sm:text-2xl ${i === 7 ? 'bg-gradient-to-br from-azure-300 to-azure-500 text-azure-950 shadow-glow-azure' : 'bg-white/80 text-ink-900 ring-1 ring-inset ring-azure-200'}`}
              >
                {c}
              </motion.span>
            ))}
          </motion.div>
          <p className="mt-3 flex items-center gap-2 text-sm text-emerald-700"><BadgeCheck className="h-4 w-4" aria-hidden />{t('public.rne.id.why1')}</p>
        </figure>
      </div>
    </section>
  )
}

function FinalCta() {
  const { t } = useTranslation()
  return (
    <section className="cta-aurora on-dark relative overflow-hidden py-14 text-white sm:py-16 md:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute -end-24 -top-24 h-80 w-80 rounded-full bg-white/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_85%_10%,rgba(255,255,255,0.22),transparent_60%)]" />
      <div className="container-page relative">
        <Khatam className="accent-glow h-8 w-8 fill-ice-300" />
        <div aria-hidden="true" className="accent-hairline mt-5 w-28 opacity-80" />
        <h2 className="mt-5 max-w-2xl text-3xl text-white sm:text-4xl md:text-5xl">{t('public.landing.final.title')}</h2>
        <p className="mt-3 max-w-prose text-base text-white/85 sm:text-lg">{t('public.landing.final.text')}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/signup/owner" className="btn-owner">{t('public.landing.hero.ctaOwner')}</Link>
          <Link to="/signup/investor" className="btn bg-white/95 text-azure-900 shadow-lift hover:bg-white">{t('public.landing.hero.ctaInvestor')}</Link>
        </div>
      </div>
    </section>
  )
}

export default function Landing() {
  const { t } = useTranslation()
  usePageTitle(t('pages.landing.title'))
  const { data: top, loading } = useAsync(() => projectService.getTop(6), [])
  return (
    <>
      <Hero top={top} />
      <Sides />
      <LiveStrip top={top} loading={loading} />
      <Steps />
      <PlansTeaser />
      <Trust />
      <FinalCta />
    </>
  )
}
