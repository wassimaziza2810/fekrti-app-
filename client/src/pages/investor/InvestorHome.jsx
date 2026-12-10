import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { motion } from 'framer-motion'
import { Search, X, Radar, Heart, Star, SearchX, ChevronRight, ChevronDown, ChevronsUp, ShieldAlert } from 'lucide-react'
import { useAsync, CardSkeletons, EmptyState, StarRating, Skeleton } from '../../components/ui'
import ProjectLogo from '../../components/ProjectLogo'
import { ContactDock } from '../../components/Contact'
import { projectService } from '../../services/projectService'
import { interestService } from '../../services/interestService'
import { pick } from '../../services/format'
import Podium from '../../components/investor/Podium'
import ProjectRankCard from '../../components/investor/ProjectRankCard'
import FiltersBar from '../../components/investor/FiltersBar'
import { ProjectTags, useTitle } from '../../components/investor/shared'
import InvestorPlan from '../../components/investor/InvestorPlan'

const STEP = 10
const MAX = 50

/** Decorative radar: rings, cross-hairs and a few emerald blips. */
function RadarArt() {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full" aria-hidden="true">
      {[30, 55, 80, 98].map((r) => (
        <circle key={r} cx="100" cy="100" r={r} className="fill-none stroke-navy-700" strokeWidth="0.75" />
      ))}
      <path d="M100 2v196M2 100h196" className="stroke-navy-800" strokeWidth="0.75" />
                <path d="M100 100L100 2A98 98 0 0 1 169 31z" className="fill-gold-300/10" />
      {[[132, 58, 3], [70, 136, 2.5], [150, 120, 2], [84, 70, 2]].map(([x, y, r]) => (
        <g key={`${x}${y}`}>
          <circle cx={x} cy={y} r={r * 3} className="fill-gold-300/20" />
          <circle cx={x} cy={y} r={r} className="fill-gold-300" />
        </g>
      ))}
    </svg>
  )
}

function Hero({ q, onQuery, inputRef }) {
  const { t } = useTranslation()
  return (
    <section id="search" className="on-dark stage-royal relative scroll-mt-16 overflow-hidden text-white" aria-labelledby="radar-title">
      <div className="pointer-events-none absolute -end-24 -top-16 hidden h-[28rem] w-[28rem] opacity-80 md:block">
        <RadarArt />
      </div>
      <div className="container-page relative py-12 md:py-20">
        <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-gold-300">
          <Radar className="h-4 w-4 text-gold-300" aria-hidden />
          <span className="gold-text">{t('investor.hero.kicker')}</span>
        </p>
        <h1 id="radar-title" className="mt-3 max-w-2xl text-4xl text-white md:text-5xl">{t('investor.hero.title')}</h1>
        <p className="mt-4 max-w-prose text-navy-200 md:text-lg">{t('investor.hero.text')}</p>

        <form role="search" onSubmit={(e) => (e.preventDefault(), document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' }))} className="mt-8 max-w-2xl">
          <label htmlFor="radar-q" className="sr-only">{t('investor.hero.searchLabel')}</label>
          <div className="relative">
            <Search className="pointer-events-none absolute start-5 top-1/2 h-6 w-6 -translate-y-1/2 text-navy-400" aria-hidden />
            <input
              ref={inputRef}
              id="radar-q"
              type="search"
              value={q}
              onChange={(e) => onQuery(e.target.value)}
              placeholder={t('investor.hero.searchPlaceholder')}
              autoComplete="off"
              className="h-16 w-full rounded-2xl border border-white/30 bg-white/95 pe-14 ps-14 text-lg text-ink-900 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.7),0_0_0_1px_rgb(247_193_60/0.35)] backdrop-blur-xl placeholder:text-ink-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#071435] [&::-webkit-search-cancel-button]:hidden"
            />
            {q && (
              <button type="button" onClick={() => onQuery('')} className="icon-btn absolute end-2 top-1/2 -translate-y-1/2 text-ink-600 hover:bg-ink-100" aria-label={t('investor.hero.clearSearch')}>
                <X className="h-5 w-5" aria-hidden />
              </button>
            )}
          </div>
          <p className="mt-3 text-sm text-navy-300">{t('investor.hero.searchHint')}</p>
        </form>
      </div>
    </section>
  )
}

function TopList({ onChange, statusOf }) {
  const { t } = useTranslation()
  const [limit, setLimit] = useState(STEP)
  const { data, loading } = useAsync(() => projectService.getTop(limit), [limit])
  const list = data || []
  const exhausted = list.length < limit || limit >= MAX
  const from = limit + 1
  const to = Math.min(limit + STEP, MAX)

  return (
    <section aria-labelledby="top-title" className="space-y-6">
      <div className="on-dark stage-royal relative overflow-hidden rounded-[1.75rem] px-4 pb-8 pt-6 shadow-depth ring-1 ring-white/10 sm:px-6 md:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="top-title" className="text-2xl text-white md:text-3xl">{t('investor.top.title')}</h2>
            <p className="mt-1 text-sm text-navy-200">{t('investor.top.text')}</p>
          </div>
        </div>
        {!data ? (
          <div className="grid gap-5 md:grid-cols-3"><CardSkeletons count={3} className="h-72" /></div>
        ) : list.length ? (
          <Podium projects={list} onChange={onChange} statusOf={statusOf} />
        ) : (
          <EmptyState tone="dark" icon={Radar} title={t('investor.top.emptyTitle')} text={t('investor.top.emptyText')} />
        )}
      </div>

      {list.length > 3 && (
        <ol className="space-y-3" aria-label={t('investor.top.rest')}>
          {list.slice(3).map((p) => (
            <motion.li key={p.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, ease: 'easeOut', delay: ((p.rank - 4) % STEP) * 0.04 }}>
              <ProjectRankCard project={p} onChange={onChange} interestStatus={statusOf(p.id)} />
            </motion.li>
          ))}
        </ol>
      )}
      {loading && data && <Skeleton className="h-24 w-full rounded-xl" />}

      {data && list.length > 3 && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={() => setLimit((l) => Math.min(MAX, l + STEP))} disabled={exhausted || loading} className="btn-primary">
            <ChevronDown className="h-4 w-4" aria-hidden />
            {exhausted ? t('investor.top.end') : t('investor.top.more', { from, to })}
          </button>
          {limit > STEP && (
            <button type="button" onClick={() => (setLimit(STEP), document.getElementById('top-title')?.scrollIntoView({ behavior: 'smooth' }))} className="btn-ghost">
              <ChevronsUp className="h-4 w-4" aria-hidden />
              {t('investor.top.less')}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function FilteredResults({ data, loading, onClear, onChange, statusOf }) {
  const { t } = useTranslation()
  if (!data) return <div className="space-y-3"><CardSkeletons count={3} className="h-36" /></div>
  if (!data.length)
    return <EmptyState icon={SearchX} title={t('investor.results.emptyTitle')} text={t('investor.results.emptyText')} action={t('investor.filters.clear')} onAction={onClear} />
  return (
    <ol className={`space-y-3 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-label={t('investor.results.title')}>
      {data.map((p, i) => (
        <motion.li key={p.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: Math.min(i, 8) * 0.03 }}>
          <ProjectRankCard project={p} onChange={onChange} interestStatus={statusOf(p.id)} />
        </motion.li>
      ))}
    </ol>
  )
}

function FavoriteItem({ project, showStars }) {
  const { t } = useTranslation()
  return (
    <li>
      <Link to={`/investor/projects/${project.id}`} className="flex h-full items-start gap-3 rounded-xl border border-navy-100 bg-white p-4 transition-colors hover:border-navy-300">
        <ProjectLogo project={project} size="sm" />
        <span className="min-w-0 flex-1 space-y-2">
          <span className="block font-semibold text-navy-900">{project.name}</span>
          <span className="line-clamp-1 block text-sm text-ink-600">{pick(project.tagline)}</span>
          <ProjectTags project={project} />
          {showStars && (
            <span className="flex items-center gap-2 text-xs text-ink-600">
              <StarRating value={project.myRating} size="sm" />
              {t('investor.card.yours', { count: project.myRating })}
            </span>
          )}
        </span>
        <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-ink-400 flip-x" aria-hidden />
      </Link>
    </li>
  )
}

function Favorites({ version }) {
  const { t } = useTranslation()
  const { data } = useAsync(() => projectService.favorites(), [version])
  const [tab, setTab] = useState('liked')
  const tabs = [
    { id: 'liked', icon: Heart, count: data?.liked.length },
    { id: 'rated', icon: Star, count: data?.rated.length },
  ]
  const refs = useRef({})
  const onKey = (e) => {
    const i = tabs.findIndex((x) => x.id === tab)
    let n = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') n = (i + 1) % tabs.length // two tabs: either arrow switches, in LTR and RTL
    if (e.key === 'Home') n = 0
    if (e.key === 'End') n = tabs.length - 1
    if (n == null) return
    e.preventDefault()
    setTab(tabs[n].id)
    refs.current[tabs[n].id]?.focus()
  }
  const items = data?.[tab] || []

  return (
    <section id="favorites" aria-labelledby="fav-title" className="scroll-mt-20">
      <h2 id="fav-title" className="text-2xl md:text-3xl">{t('investor.favorites.title')}</h2>
      <p className="mt-1 text-sm text-ink-600">{t('investor.favorites.text')}</p>
      <div role="tablist" aria-label={t('investor.favorites.title')} className="mt-5 inline-flex rounded-xl bg-navy-100 p-1" onKeyDown={onKey}>
        {tabs.map(({ id, icon: Icon, count }) => (
          <button
            key={id}
            ref={(el) => (refs.current[id] = el)}
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${tab === id ? 'bg-white text-navy-900 shadow-sm' : 'text-navy-700 hover:text-navy-900'}`}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {t(`investor.favorites.${id}`)}
            {count != null && <span className="tabular-nums text-ink-500">{count}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} tabIndex={0} className="mt-5 rounded-xl">
        {!data ? (
          <div className="grid gap-3 sm:grid-cols-2"><CardSkeletons count={2} className="h-28" /></div>
        ) : items.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((p) => <FavoriteItem key={p.id} project={p} showStars={tab === 'rated'} />)}
          </ul>
        ) : (
          <EmptyState
            icon={tab === 'liked' ? Heart : Star}
            title={t(`investor.favorites.empty.${tab}.title`)}
            text={t(`investor.favorites.empty.${tab}.text`)}
            action={t('investor.favorites.empty.cta')}
            onAction={() => (document.getElementById('top-title') || document.getElementById('results'))?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          />
        )}
      </div>
    </section>
  )
}

export default function InvestorHome() {
  const { user } = useAuth()
  const { t } = useTranslation()
  useTitle(t('pages.investorHome.title'))
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const sector = params.get('sector') || ''
  const q = params.get('q') || ''
  const place = params.get('place') || ''
  const focus = params.get('focus')
  const activeCount = [sector, q, place].filter(Boolean).length
  const filtering = activeCount > 0
  const inputRef = useRef(null)
  const [version, setVersion] = useState(0)
  const bump = useCallback(() => setVersion((v) => v + 1), [])

  // Typing replaces the history entry; chips and the select push one, so Back undoes a filter.
  const update = (patch, replace = false) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    next.delete('focus')
    setParams(next, { replace })
  }

  useEffect(() => {
    if (focus !== 'search') return
    inputRef.current?.focus({ preventScroll: true })
    document.getElementById('search')?.scrollIntoView({ block: 'start' })
  }, [focus, location.key])

  const filtered = useAsync(() => (filtering ? projectService.getTop(MAX, { sector, q, place }) : Promise.resolve(null)), [sector, q, place])
  // One interests request for the whole radar: every card reads its status from this map (§8 funding button).
  const interests = useAsync(() => interestService.all(), [version])
  const statusOf = useMemo(() => {
    const byProject = new Map((interests.data || []).map((i) => [i.projectId, i.status]))
    return (id) => byProject.get(id) || 'none'
  }, [interests.data])

  return (
    <>
      <Hero q={q} onQuery={(v) => update({ q: v }, true)} inputRef={inputRef} />

      <div className="container-page space-y-14 py-10 md:space-y-20 md:py-14">
        {user && !user.isVerified && (
          <div className="flex flex-col items-start gap-3 rounded-2xl bg-gold-50 p-4 text-sand-900 ring-1 ring-gold-200 sm:flex-row sm:items-center sm:justify-between" role="status">
            <p className="flex items-start gap-2 text-sm"><ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />{t(user.verificationStatus === 'pending' ? 'shared.verify.gate.pending' : 'shared.verify.gate.text')}</p>
            {user.verificationStatus !== 'pending' && <Link to="/settings/verification" className="btn-primary shrink-0">{t('shared.verify.gate.cta')}</Link>}
          </div>
        )}
        <div id="results" className="scroll-mt-20 space-y-6">
          <FiltersBar
            sector={sector}
            place={place}
            onSector={(v) => update({ sector: v })}
            onPlace={(v) => update({ place: v })}
            onClear={() => update({ sector: '', q: '', place: '' })}
            activeCount={activeCount}
            count={filtered.data?.length ?? 0}
            loading={filtering && filtered.loading}
          />
          {filtering ? (
            <section aria-labelledby="results-title" className="space-y-4">
              <h2 id="results-title" className="text-2xl">{t('investor.results.title')}</h2>
              <FilteredResults data={filtered.data} loading={filtered.loading} onClear={() => update({ sector: '', q: '', place: '' })} onChange={bump} statusOf={statusOf} />
            </section>
          ) : (
            <TopList onChange={bump} statusOf={statusOf} />
          )}
        </div>

        <Favorites version={version} />

        <InvestorPlan user={user} />

        <section aria-labelledby="contact-title" className="on-dark rounded-2xl bg-navy-950 p-6 text-white md:flex md:items-center md:justify-between md:gap-8 md:p-8">
          <div className="mb-5 md:mb-0">
            <h2 id="contact-title" className="text-2xl text-white">{t('investor.contact.title')}</h2>
            <p className="mt-1 max-w-prose text-sm text-navy-200">{t('investor.contact.text')}</p>
          </div>
          <ContactDock dark />
        </section>
      </div>
    </>
  )
}
