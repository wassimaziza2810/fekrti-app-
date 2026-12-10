import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { animate, useReducedMotion } from 'framer-motion'
import { Rocket, Hammer, FolderOpen, Megaphone } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLaunchGate } from '../../components/owner/useLaunchGate'
import { useAsync, Reveal, Skeleton, CardSkeletons, EmptyState } from '../../components/ui'
import ProjectLogo from '../../components/ProjectLogo'
import PlanCards from '../../components/Plans'
import { ContactDock } from '../../components/Contact'
import FameCarousel from '../../components/owner/FameCarousel'
import { Khatam, StatusPill, SectionHead, sectorLabel, useDocumentTitle } from '../../components/owner/kit'
import { usePlanSelect } from '../../components/owner/usePlanSelect'
import { projectService } from '../../services/projectService'
import { investorService } from '../../services/investorService'
import { adService } from '../../services/adService'
import { effectivePlan, showsAds } from '../../services/planService'
import { formatNumber, formatCompactTND, pick } from '../../services/format'

/** Counts up from 0 once on load (the page's one orchestrated moment). */
function CountUp({ value, format = formatNumber }) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(reduce ? value : 0)
  useEffect(() => {
    if (reduce) return setShown(value)
    const controls = animate(0, value, { duration: 1.1, ease: 'easeOut', onUpdate: (v) => setShown(Math.round(v)) })
    return () => controls.stop()
  }, [value, reduce])
  return <span className="tabular-nums">{format(shown)}</span>
}

const AD_TONES = {
  emerald: 'border-emerald-200 bg-emerald-50',
  navy: 'border-azure-200 bg-azure-50',
  terracotta: 'border-gold-300 bg-gold-50',
  gold: 'border-gold-200 bg-gold-100/70',
  sand: 'border-navy-900/15 bg-sand-100/80',
}

function AdSlot({ ad }) {
  const { t } = useTranslation()
  if (!ad) return null
  return (
    <aside aria-label={t('owner.home.ads.sponsored')} className="container-page py-2">
      <div className={`flex flex-col gap-3 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between ${AD_TONES[ad.tone] || AD_TONES.sand}`}>
        <div className="flex items-start gap-3">
          <Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-ink-500" aria-hidden />
          <div>
            <p className="flex flex-wrap items-center gap-2 text-xs text-ink-600">
              <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-ink-700 ring-1 ring-ink-100">{t('owner.home.ads.sponsored')}</span>
              {t('owner.home.ads.by', { sponsor: pick(ad.sponsor) })}
            </p>
            <p className="mt-1 font-semibold text-navy-900">{pick(ad.title)}</p>
            {ad.body && <p className="mt-0.5 text-sm text-ink-600">{pick(ad.body)}</p>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
          {/* ponytail: ads have no target URL yet, so the CTA is a label; add ad.href and turn it into a link later. */}
          {ad.cta && <span className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy-900 ring-1 ring-ink-100">{pick(ad.cta)}</span>}
          <p className="text-xs text-ink-500">{t('owner.home.ads.hint')}</p>
        </div>
      </div>
    </aside>
  )
}

export default function OwnerHome() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const gate = useLaunchGate()
  useDocumentTitle(t('owner.titles.home'))

  const stats = useAsync(() => projectService.stats(), [])
  const fame = useAsync(() => investorService.hallOfFame(12), [])
  const mine = useAsync(() => projectService.byOwner(user.email), [user.email])
  const similar = useAsync(() => projectService.similarTo(user.email, 8), [user.email])
  const { select, busy } = usePlanSelect()
  const ads = showsAds(user) ? adService.list() : []
  const firstName = user.fullName?.split(' ')[0]

  return (
    <div className="pb-24 md:pb-12">
      {/* 1. Hero */}
      <section id="souk" className="relative overflow-hidden">
        <Khatam className="pointer-events-none absolute -end-24 -top-24 h-96 w-96 text-gold-200/80" />
        <div className="container-page relative grid gap-10 py-12 md:py-20 lg:grid-cols-[1.3fr_1fr] lg:items-end">
          <Reveal>
            <p className="flex items-center gap-2 font-semibold uppercase tracking-[0.14em] text-gold-700">
              <span aria-hidden="true" className="gold-rule w-8" />
              {t('owner.home.hello', { name: firstName })}
            </p>
            <h1 className="mt-3 text-4xl leading-tight md:text-6xl">{t('owner.home.heroTitle')}</h1>
            <p className="mt-5 max-w-prose text-lg text-ink-600">{t('owner.home.heroText')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/owner/launch?step=1" onClick={gate} className="btn-owner h-14 px-7 text-base">
                <Rocket className="h-5 w-5" aria-hidden />
                {t('owner.launchCta')}
              </Link>
              <Link to="/owner/profile" className="btn-outline h-14 px-6 text-base">
                <Hammer className="h-5 w-5" aria-hidden />
                {t('owner.home.atelierLink')}
              </Link>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <dl aria-label={t('owner.home.stats.label')} className="glass-3d p-6">
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.12em] text-gold-700" aria-hidden="true">
                <span className="h-1.5 w-1.5 rotate-45 bg-gradient-to-br from-gold-400 to-gold-200 shadow-[0_0_10px_rgb(247_193_60/0.7)]" />
                {t('owner.home.stats.label')}
              </p>
              {[
                ['launched', (v) => formatNumber(v), stats.data?.launched],
                ['raised', (v) => formatCompactTND(v), stats.data?.raised],
                ['investors', (v) => formatNumber(v), stats.data?.activeInvestors],
              ].map(([key, format, value]) => (
                <div key={key} className="flex items-baseline justify-between gap-4 border-b border-gold-200/60 py-3 last:border-0">
                  <dt className="text-sm text-ink-600">{t(`owner.home.stats.${key}`)}</dt>
                  <dd className="text-3xl font-bold text-navy-900 md:text-4xl">{stats.loading || value == null ? <Skeleton className="h-9 w-24" /> : <CountUp value={value} format={format} />}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </section>

      {/* 2. Hall of fame */}
      <section id="investisseurs" className="container-page py-12 md:py-16">
        <Reveal>
          <SectionHead title={t('owner.home.fame.title')} text={t('owner.home.fame.text')} />
          {fame.loading ? (
            <div className="flex gap-4 overflow-hidden"><CardSkeletons count={3} className="h-52 min-w-[78%] sm:min-w-[44%] lg:min-w-[30%]" /></div>
          ) : (
            <FameCarousel investors={[...(fame.data || [])].sort((a, b) => b.fameScore - a.fameScore)} />
          )}
        </Reveal>
      </section>

      <AdSlot ad={ads[0]} />

      {/* 3. My projects */}
      <section id="mes-projets" className="container-page py-12 md:py-16">
        <Reveal>
          <SectionHead
            title={t('owner.home.mine.title')}
            action={mine.data?.length ? <Link to="/owner/profile#projets" className="btn-ghost">{t('owner.home.mine.seeAll')}</Link> : null}
          />
          {mine.loading ? (
            <div className="grid gap-3 sm:grid-cols-3"><CardSkeletons count={3} className="h-20" /></div>
          ) : mine.data?.length ? (
            <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
              {mine.data.map((p) => (
                <li key={p.id} className="w-[80%] shrink-0 snap-start sm:w-auto">
                  <Link
                    to="/owner/profile#projets"
                    aria-label={t('owner.home.mine.openStatus', { name: p.name, status: t(`ui.status.${p.status}`) })}
                    className="flex items-center gap-3 rounded-2xl border border-navy-900/15 bg-white/70 p-3 backdrop-blur-md transition-colors hover:border-gold-300"
                  >
                    <ProjectLogo project={p} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-navy-900">{p.name}</p>
                      <p className="truncate text-sm text-ink-600">{sectorLabel(p.sector)}</p>
                    </div>
                    <StatusPill status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={FolderOpen} title={t('owner.home.mine.emptyTitle')} text={t('owner.home.mine.emptyText')} action={t('owner.launchCta')} to={user.acceptedRulesAt ? '/owner/launch?step=1' : '/owner/profile#charte'} />
          )}
        </Reveal>
      </section>

      {/* 4. Similar projects: logo, name and sector only, on purpose */}
      <section id="similaires" className="container-page py-12 md:py-16">
        <Reveal>
          <SectionHead title={t('owner.home.similar.title')} text={t('owner.home.similar.text')} />
          {similar.loading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><CardSkeletons count={4} className="h-32" /></div>
          ) : similar.data?.length ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {similar.data.map((p) => (
                <li key={p.id} data-tilt className="flex flex-col items-start gap-3 rounded-2xl bg-white/70 p-4 ring-1 ring-ink-100 backdrop-blur-md">
                  <ProjectLogo project={p} size="md" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy-900">{p.name}</p>
                    <p className="truncate text-sm text-ink-600">{sectorLabel(p.sector)}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-600">{t('owner.home.similar.empty')}</p>
          )}
        </Reveal>
      </section>

      <AdSlot ad={ads[1]} />

      {/* 5. Plans */}
      <section id="offres" className="container-page py-12 md:py-16">
        <Reveal>
          <SectionHead title={t('owner.home.plans.title')} text={t('owner.home.plans.text')} />
          <PlanCards currentPlan={effectivePlan(user)} onSelect={select} busy={busy} />
        </Reveal>
      </section>

      <AdSlot ad={ads[2]} />

      {/* 6. Contact */}
      <section id="contact" className="container-page py-12 md:py-16">
        <Reveal>
          <div className="stage-royal flex flex-col gap-6 overflow-hidden rounded-3xl p-6 text-white on-dark ring-1 ring-white/10 md:flex-row md:items-center md:justify-between md:p-10">
            <div className="max-w-prose">
              <h2 className="text-2xl text-white md:text-3xl">{t('owner.home.contact.title')}</h2>
              <p className="mt-2 text-navy-200">{t('owner.home.contact.text')}</p>
            </div>
            <ContactDock dark />
          </div>
        </Reveal>
      </section>
    </div>
  )
}
