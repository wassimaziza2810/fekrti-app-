import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, ChevronRight, Copy, FolderOpen, KeyRound, UserX } from 'lucide-react'
import api from '../../services/api'
import { adminService } from '../../services/userService'
import { useToast } from '../../context/ToastContext'
import { projectService } from '../../services/projectService'
import { formatCompactTND, formatDate } from '../../services/format'
import { useAsync, Skeleton, EmptyState, VerifiedBadge } from '../../components/ui'
import Avatar from '../../components/Avatar'
import ProjectLogo from '../../components/ProjectLogo'
import { PlanBadge } from '../../components/Plans'
import { ErrorState, useTitle } from '../../components/shared/SharedUI'
import { BackLink, RolePill, StatusPill, placeOf } from '../../components/admin/AdminUI'
import VerifyToggle from '../../components/admin/VerifyToggle'

const getUser = (id) => api.get('/admin/users/' + id).then((r) => r.data.user)

export default function AdminUser() {
  const { t, i18n } = useTranslation()
  const { id } = useParams()
  const { data: user, loading, error, reload, setData } = useAsync(() => getUser(id), [id])
  useTitle(user?.fullName || t('pages.adminUser.title'))

  return (
    <div className="container-page max-w-4xl py-8 md:py-12">
      <BackLink to="/admin/users">{t('admin.users.back')}</BackLink>
      <div className="mt-4">
        {loading && !user ? (
          <Skeleton className="h-56 w-full rounded-2xl" />
        ) : error ? (
          error.code === 'NOT_FOUND' ? <EmptyState icon={UserX} title={t('admin.users.notFound')} text={t('errors.NOT_FOUND')} action={t('admin.users.back')} to="/admin/users" /> : <ErrorState error={error} onRetry={reload} />
        ) : (
          <>
            <section className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-4">
                <Avatar name={user.fullName} src={user.avatarUrl} size="lg" />
                <div className="min-w-0 flex-1">
                  <h1 className="flex items-center gap-2 text-2xl">
                    <span className="truncate">{user.fullName}</span>
                    {user.isVerified && <VerifiedBadge className="shrink-0" />}
                  </h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <RolePill role={user.role} />
                    {user.role === 'admin' && (
                      <span className="pill bg-ink-100 text-ink-800">{t(`admin.adminRole.${user.adminRole || 'principal'}`)}</span>
                    )}
                    {user.role === 'owner' && <PlanBadge plan={user.subscriptionPlan || 'basic'} />}
                  </div>
                </div>
                <VerifyToggle user={user} onChange={setData} />
              </div>
              <dl className="mt-6 grid gap-x-6 gap-y-4 border-t border-ink-100 pt-5 sm:grid-cols-2">
                {[
                  ['email', user.email],
                  ['phone', user.phone || '—'],
                  ['governorate', placeOf(user.governorate)],
                  ['language', user.preferredLanguage ? t(`lang.${user.preferredLanguage}`) : '—'],
                  ['joined', formatDate(user.createdAt)],
                  ['rules', user.acceptedRulesAt ? t('admin.user.rulesOn', { date: formatDate(user.acceptedRulesAt) }) : t('admin.user.rulesNo')],
                  ['verified', user.isVerified ? t('admin.users.yes') : t('admin.users.no')],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-sm text-ink-600">{t(`admin.user.fields.${k}`)}</dt>
                    <dd className="mt-0.5 break-words font-medium text-ink-900" lang={k === 'email' ? 'en' : i18n.language}>{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
            {user.role !== 'admin' && !user.deletedAt && <PasswordResetLink user={user} />}
            {user.role === 'owner' && <OwnerProjects email={user.email} />}
          </>
        )}
      </div>
    </div>
  )
}

/** Phase 4: no mail service. The admin generates a one-time link (1 hour) and gives it to the user by hand. */
function PasswordResetLink({ user }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [link, setLink] = useState(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  async function generate() {
    setBusy(true)
    setCopied(false)
    try {
      setLink(await adminService.resetLink(user.id))
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link.url)
      setCopied(true)
    } catch {
      toast(t('errors.SERVER_ERROR'), 'error')
    }
  }

  return (
    <section aria-labelledby="reset-title" className="card mt-5 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-800">
          <KeyRound className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 id="reset-title" className="text-lg">{t('admin.user.reset.title')}</h2>
          <p className="mt-0.5 text-sm text-ink-600">{t('admin.user.reset.text')}</p>
        </div>
      </div>
      <button type="button" onClick={generate} disabled={busy} className="btn-outline mt-4">
        <KeyRound className="h-4 w-4" aria-hidden />
        {busy ? t('admin.user.reset.busy') : t('admin.user.reset.button')}
      </button>
      {link && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <label htmlFor="reset-link" className="label">{t('admin.user.reset.linkLabel')}</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input id="reset-link" readOnly value={link.url} onFocus={(e) => e.target.select()} className="input font-mono text-xs" lang="en" dir="ltr" />
            <button type="button" onClick={copy} className="btn-primary shrink-0">
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {copied ? t('admin.user.reset.copied') : t('admin.user.reset.copy')}
            </button>
          </div>
          <p className="mt-2 text-sm text-ink-700">{t('admin.user.reset.expires', { date: formatDate(link.expiresAt, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) })}</p>
          <p className="mt-1 text-sm text-ink-700">{t('admin.user.reset.note')}</p>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-600">{t('admin.user.reset.hint')}</p>
    </section>
  )
}

function OwnerProjects({ email }) {
  const { t } = useTranslation()
  const { data, loading } = useAsync(() => projectService.byOwner(email), [email])
  return (
    <section aria-labelledby="owner-projects" className="mt-5">
      <h2 id="owner-projects" className="text-lg">{t('admin.user.projects', { count: data?.length ?? 0 })}</h2>
      <div className="mt-3">
        {loading ? (
          <Skeleton className="h-20 w-full rounded-2xl" />
        ) : !data.length ? (
          <EmptyState icon={FolderOpen} title={t('admin.user.noProjects')} />
        ) : (
          <ul className="card divide-y divide-ink-100">
            {data.map((p) => (
              <li key={p.id}>
                <Link to={`/admin/projects/${p.id}`} className="flex min-h-[64px] items-center gap-3 px-4 py-3 hover:bg-ink-50">
                  <ProjectLogo project={p} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-navy-900">{p.name}</span>
                    <span className="block text-sm tabular-nums text-ink-600">{t('admin.projects.raisedOf', { raised: formatCompactTND(p.amountRaised), needed: formatCompactTND(p.amountNeeded) })}</span>
                  </span>
                  <StatusPill status={p.status} />
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-400 flip-x" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
