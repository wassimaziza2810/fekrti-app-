import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Ban, ChevronRight, EyeOff, FlagOff, Undo2, X } from 'lucide-react'
import { adminDataService } from '../../services/adminDataService'
import { pick, timeAgo } from '../../services/format'
import { useToast } from '../../context/ToastContext'
import { useAsync, Skeleton, EmptyState } from '../../components/ui'
import ProjectLogo from '../../components/ProjectLogo'
import { ErrorState, FilterTabs, PageHead, useTitle } from '../../components/shared/SharedUI'
import { ReportPill } from '../../components/admin/AdminUI'

const FILTERS = ['open', 'dismissed', 'resolved', 'hidden', 'all']
const ACTIONS = [
  { status: 'dismissed', icon: X, cls: 'btn-outline' },
  { status: 'resolved', icon: Ban, cls: 'btn border border-terracotta-200 bg-white text-terracotta-700 hover:bg-terracotta-50' },
  { status: 'hidden', icon: EyeOff, cls: 'btn-primary' },
]

export default function AdminReports() {
  const { t } = useTranslation()
  const toast = useToast()
  useTitle(t('pages.adminReports.title'))
  const { data, loading, error, reload, setData } = useAsync(() => adminDataService.reports(), [])
  const [filter, setFilter] = useState('open')
  const [busy, setBusy] = useState(null)
  const all = data || []
  const list = all.filter((r) => filter === 'all' || r.status === filter)
  const tabs = FILTERS.map((f) => ({ id: f, label: t(f === 'all' ? 'admin.reports.all' : `admin.reports.status.${f}`), count: f === 'all' ? all.length : all.filter((r) => r.status === f).length }))

  async function act(report, status) {
    setBusy(report.id)
    try {
      await adminDataService.setReportStatus(report.id, status)
      setData((l) => l.map((r) => (r.id === report.id ? { ...r, status } : r)))
      toast(t(`admin.reports.toast.${status}`, { project: report.project?.name || '' }), status === 'open' ? 'info' : 'success')
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(null)
    }
  }

  const reporter = (r) => r.reporterName || t('admin.reports.anonymous')

  return (
    <div className="container-page max-w-4xl py-8 md:py-12">
      <PageHead title={t('pages.adminReports.title')} text={t('admin.reports.intro')} />
      <div className="mt-6">
        <FilterTabs items={tabs} value={filter} onChange={setFilter} label={t('admin.reports.filter')} />
      </div>
      <div className="mt-5">
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : loading && !data ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 w-full rounded-2xl" />)}</div>
        ) : !list.length ? (
          <EmptyState icon={FlagOff} title={t(filter === 'open' ? 'admin.reports.emptyOpen' : 'admin.reports.emptyTitle')} text={t(filter === 'open' ? 'admin.reports.emptyOpenText' : 'admin.reports.emptyText')} />
        ) : (
          <ul className="space-y-3">
            {list.map((r) => (
              <li key={r.id} className="panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <Link to={`/admin/projects/${r.projectId}`} className="group flex min-w-0 items-center gap-3">
                    {r.project && <ProjectLogo project={r.project} size="sm" />}
                    <span className="min-w-0">
                      <span className="flex items-center gap-1 font-semibold text-navy-900 group-hover:underline">
                        <span className="truncate">{r.project?.name || t('admin.reports.unknownProject')}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 flip-x" aria-hidden />
                      </span>
                      <span className="block text-sm text-ink-600">{t('admin.reports.by', { name: reporter(r), when: timeAgo(r.at) })}</span>
                    </span>
                  </Link>
                  <ReportPill status={r.status} />
                </div>
                <p className="mt-4 font-medium text-ink-900">{t(`admin.reports.reasons.${r.reason}`, { defaultValue: pick(r.reason) })}</p>
                {pick(r.details) && <p className="mt-1 max-w-prose text-ink-700">{pick(r.details)}</p>}
                <div className="mt-4 flex flex-wrap gap-2 border-t border-navy-900/15 pt-4">
                  {r.status === 'open' ? (
                    ACTIONS.map(({ status, icon: Icon, cls }) => (
                      <button key={status} type="button" disabled={busy === r.id} onClick={() => act(r, status)} className={cls}>
                        <Icon className="h-4 w-4" aria-hidden />
                        {t(`admin.reports.actions.${status}`)}
                      </button>
                    ))
                  ) : (
                    <button type="button" disabled={busy === r.id} onClick={() => act(r, 'open')} className="btn-ghost">
                      <Undo2 className="h-4 w-4 flip-x" aria-hidden />
                      {t('admin.reports.actions.reopen')}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
