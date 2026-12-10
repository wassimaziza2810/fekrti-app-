import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Search, UsersRound } from 'lucide-react'
import { adminService } from '../../services/userService'
import { formatDate } from '../../services/format'
import { useAsync, Skeleton, EmptyState, VerifiedBadge } from '../../components/ui'
import Avatar from '../../components/Avatar'
import { PlanBadge } from '../../components/Plans'
import { ErrorState, FilterTabs, PageHead, useTitle } from '../../components/shared/SharedUI'
import { RolePill, placeOf, useDebounced } from '../../components/admin/AdminUI'
import VerifyToggle from '../../components/admin/VerifyToggle'


export default function AdminUsers() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  useTitle(t('pages.adminUsers.title'))
  const [role, setRole] = useState('')
  const [q, setQ] = useState('')
  const query = useDebounced(q.trim(), 300)
  const { data, loading, error, reload, setData } = useAsync(() => adminService.listUsers({ role: role || undefined, q: query || undefined }), [role, query])
  const users = data || []
  const replace = (u) => setData((list) => list.map((x) => (x.id === u.id ? u : x)))

  const tabs = ['', 'owner', 'investor', 'admin'].map((r) => ({ id: r, label: r ? t(`admin.roles.${r}Plural`) : t('admin.users.all') }))

  return (
    <div className="container-page py-8 md:py-12">
      <PageHead title={t('pages.adminUsers.title')} text={t('admin.users.intro')} />

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs items={tabs} value={role} onChange={setRole} label={t('admin.users.roleFilter')} />
        <div className="relative lg:w-80">
          <label htmlFor="user-search" className="sr-only">{t('admin.users.search')}</label>
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <input id="user-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('admin.users.search')} className="input ps-10" />
        </div>
      </div>

      <div className="mt-5" aria-live="polite" aria-busy={loading}>
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : loading && !data ? (
          <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)}</div>
        ) : !users.length ? (
          <EmptyState icon={UsersRound} title={t('admin.users.emptyTitle')} text={t('admin.users.emptyText')} action={q || role ? t('admin.users.clearFilters') : undefined} onAction={() => (setQ(''), setRole(''))} />
        ) : (
          <>
            <p className="mb-2 text-sm text-ink-600">{t('admin.users.count', { count: users.length })}</p>
            {/* Desktop table */}
            <div className={`panel hidden overflow-x-auto lg:block ${loading ? 'opacity-60' : ''}`}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-navy-900/15 text-start text-ink-600">
                    {['name', 'role', 'governorate', 'plan', 'verified', 'joined'].map((c) => (
                      <th key={c} scope="col" className="px-4 py-3 text-start font-medium">{t(`admin.users.cols.${c}`)}</th>
                    ))}
                    <th scope="col"><span className="sr-only">{t('admin.users.cols.actions')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-900/15">
                  {users.map((u) => (
                    <tr key={u.id} onClick={() => navigate(`/admin/users/${u.id}`)} className="cursor-pointer hover:bg-white/60">
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-3">
                          <Avatar name={u.fullName} src={u.avatarUrl} size="sm" />
                          <span className="min-w-0">
                            <Link to={`/admin/users/${u.id}`} onClick={(e) => e.stopPropagation()} className="block truncate font-semibold text-navy-900 hover:underline">{u.fullName}</Link>
                            <span className="block truncate text-ink-600">{u.email}</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3"><RolePill role={u.role} /></td>
                      <td className="px-4 py-3 text-ink-700">{placeOf(u.governorate)}</td>
                      <td className="px-4 py-3">{u.role === 'owner' ? <PlanBadge plan={u.subscriptionPlan || 'basic'} /> : <span className="text-ink-400">—</span>}</td>
                      <td className="px-4 py-3">{u.isVerified ? <span className="inline-flex items-center gap-1.5 text-emerald-800"><VerifiedBadge />{t('admin.users.yes')}</span> : <span className="text-ink-600">{t('admin.users.no')}</span>}</td>
                      <td className="px-4 py-3 tabular-nums text-ink-700">{formatDate(u.createdAt)}</td>
                      <td className="px-4 py-2 text-end"><VerifyToggle user={u} onChange={replace} size="sm" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile cards */}
            <ul className={`space-y-2 lg:hidden ${loading ? 'opacity-60' : ''}`}>
              {users.map((u) => (
                <li key={u.id} className="panel p-4">
                  <Link to={`/admin/users/${u.id}`} className="flex items-center gap-3">
                    <Avatar name={u.fullName} src={u.avatarUrl} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 font-semibold text-navy-900">
                        <span className="truncate">{u.fullName}</span>
                        {u.isVerified && <VerifiedBadge className="shrink-0" />}
                      </span>
                      <span className="block truncate text-sm text-ink-600">{u.email}</span>
                    </span>
                  </Link>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-600">
                    <RolePill role={u.role} />
                    {u.role === 'owner' && <PlanBadge plan={u.subscriptionPlan || 'basic'} />}
                    <span>{placeOf(u.governorate)}</span>
                    <span className="tabular-nums">{t('admin.users.joinedOn', { date: formatDate(u.createdAt) })}</span>
                  </div>
                  {u.role !== 'admin' && (
                    <div className="mt-3 border-t border-navy-900/15 pt-3">
                      <VerifyToggle user={u} onChange={replace} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
