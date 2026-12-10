import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Building2, Check, ChevronRight, Inbox, Search, Star, UserRound, X, ArrowLeftRight } from 'lucide-react'
import { useAsync, Skeleton, EmptyState, StarRating } from '../../components/ui'
import { PlanBadge } from '../../components/Plans'
import { useToast } from '../../context/ToastContext'
import { roomService } from '../../services/roomService'
import { pick } from '../../services/format'
import { useDebounced } from '../../components/admin/AdminUI'
import { AgeChip, RneChip } from '../../components/admin/RoomUI'
import { StatusPill } from '../../components/admin/AdminUI'
import { useTitle } from '../../components/shared/SharedUI'

const TABS = ['owners', 'investors', 'projects', 'ratings', 'conflicts']

/** Admin home: everything waiting for a decision, oldest first (Pro/Pro+ first within the same age). */
export default function VerificationRoom() {
  const { t } = useTranslation()
  useTitle(t('admin.room.title'))
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'owners'
  const [q, setQ] = useState('')
  const needle = useDebounced(q.trim(), 250)
  const counts = useAsync(() => roomService.counts(), [tab])
  const list = useAsync(() => roomService.list(tab, needle), [tab, needle])
  const [reasons, setReasons] = useState({})

  const moderate = async (item, status) => {
    if (status === 'rejected' && !reasons[item.id]?.trim()) return toast(t('admin.room.ratings.reasonRequired'), 'error')
    try {
      await roomService.moderateRating(item.id, status, reasons[item.id] || '')
      toast(t(`admin.room.ratings.${status}`), 'success')
      list.reload()
      counts.reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }
  const conflict = async (item, status) => {
    await roomService.setConflict(item.id, status)
    toast(t(`admin.room.conflicts.${status}`), 'success')
    list.reload()
    counts.reload()
  }

  return (
    <div className="container-page py-8 md:py-10">
      <h1 className="text-3xl md:text-4xl">{t('admin.room.title')}</h1>
      <p className="mt-1 max-w-prose text-ink-600">{t('admin.room.intro')}</p>

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label={t('admin.room.tabsLabel')} className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
          {TABS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setParams({ tab: k })}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${tab === k ? 'bg-navy-900 text-white' : 'bg-white/70 text-navy-900 ring-1 ring-navy-900/15 backdrop-blur hover:bg-navy-50'}`}
            >
              {t(`admin.room.tabs.${k}`)}
              <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${tab === k ? 'bg-white/20' : 'bg-ink-100'}`}>{counts.data?.[k] ?? '…'}</span>
            </button>
          ))}
        </div>
        <label className="relative block lg:w-80">
          <span className="sr-only">{t('admin.room.search')}</span>
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('admin.room.search')} className="input ps-9" />
        </label>
      </div>

      <section role="tabpanel" aria-label={t(`admin.room.tabs.${tab}`)} className="mt-5">
        {list.loading && !list.data ? (
          <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)}</div>
        ) : !list.data?.length ? (
          <EmptyState icon={Inbox} title={t('admin.room.empty.title')} text={t(`admin.room.empty.${tab}`)} />
        ) : (
          <ul className="space-y-2">
            {list.data.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                {item.kind === 'rating' ? (
                  <div className="panel p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-navy-900">{t('admin.room.ratings.line', { name: item.name, project: item.project })}</p>
                      <AgeChip since={item.waitingSince} />
                    </div>
                    <div className="mt-1 flex items-center gap-2"><StarRating value={item.stars} size="sm" /><span className="text-sm tabular-nums text-ink-600">{item.stars}/5</span></div>
                    <p className="mt-2 whitespace-pre-line text-ink-800">{pick(item.comment)}</p>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <button type="button" onClick={() => moderate(item, 'approved')} className="btn-invest"><Check className="h-4 w-4" aria-hidden />{t('admin.room.ratings.approve')}</button>
                      <label className="flex-1">
                        <span className="sr-only">{t('admin.room.ratings.reasonLabel')}</span>
                        <input value={reasons[item.id] || ''} onChange={(e) => setReasons((r) => ({ ...r, [item.id]: e.target.value }))} placeholder={t('admin.room.ratings.reasonLabel')} className="input" />
                      </label>
                      <button type="button" onClick={() => moderate(item, 'rejected')} className="btn border border-terracotta-200 bg-white text-terracotta-700 hover:bg-terracotta-50"><X className="h-4 w-4" aria-hidden />{t('admin.room.ratings.reject')}</button>
                    </div>
                  </div>
                ) : item.kind === 'conflict' ? (
                  <div className="panel p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-navy-900">{t('admin.room.conflicts.title')} <span dir="ltr" className="tabular-nums tracking-wider">{item.rne}</span></p>
                      <AgeChip since={item.waitingSince} />
                    </div>
                    <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
                      <div className="rounded-xl bg-terracotta-50 p-3">
                        <p className="text-xs font-semibold text-terracotta-800">{t('admin.room.conflicts.attempt')}</p>
                        <p className="font-medium text-navy-900">{item.attempt?.name}</p>
                        <p className="text-sm text-ink-600">{item.attempt?.email} · {t(`ui.roles.${item.attempt?.role}`, { defaultValue: item.attempt?.role })}</p>
                        {item.attempt && <Link to={`/admin/users/${item.attempt.id}`} className="mt-1 inline-flex min-h-[44px] items-center text-sm font-medium text-navy-700 hover:underline">{t('admin.room.conflicts.openAccount')}</Link>}
                      </div>
                      <ArrowLeftRight className="mx-auto hidden h-5 w-5 text-ink-400 md:block" aria-hidden />
                      <div className="rounded-xl bg-emerald-50 p-3">
                        <p className="text-xs font-semibold text-emerald-800">{t('admin.room.conflicts.existing')}</p>
                        <p className="font-medium text-navy-900">{item.existing?.legalName}</p>
                        <p className="text-sm text-ink-600">{item.existing?.owner?.name} · {item.existing?.owner?.email}</p>
                        <RneChip status={item.existing?.rneStatus} className="mt-1" />
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => conflict(item, 'resolved')} className="btn-primary">{t('admin.room.conflicts.resolve')}</button>
                      <button type="button" onClick={() => conflict(item, 'dismissed')} className="btn-outline">{t('admin.room.conflicts.dismiss')}</button>
                    </div>
                  </div>
                ) : (
                  <Link to={`/admin/verifications/${item.kind === 'project' ? 'project' : 'user'}/${item.id}`} className="flex items-center gap-3 panel p-4 hover:ring-navy-200">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-800">
                      {item.kind === 'project' ? <Building2 className="h-5 w-5" aria-hidden /> : item.kind === 'investor' ? <Star className="h-5 w-5" aria-hidden /> : <UserRound className="h-5 w-5" aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-semibold text-navy-900">{item.name}</span>
                        {item.plan && <PlanBadge plan={item.plan} />}
                        {item.status && <StatusPill status={item.status} />}
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-ink-600">{item.kind === 'project' ? `${item.owner} · ${item.email}` : item.email}</span>
                      {item.rne && (
                        <span className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          <span dir="ltr" className="tabular-nums tracking-wider text-ink-700">{item.rne}</span>
                          <RneChip status={item.rneStatus} />
                        </span>
                      )}
                    </span>
                    <AgeChip since={item.waitingSince} />
                    <ChevronRight className="h-5 w-5 shrink-0 text-ink-400 flip-x" aria-hidden />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
