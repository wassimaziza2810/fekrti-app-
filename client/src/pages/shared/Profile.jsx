import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BadgeCheck, Briefcase, CalendarDays, HandCoins, Mail, MapPin, Phone, Printer, ReceiptText, Settings, Sparkles, UserRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useAsync, Skeleton, EmptyState } from '../../components/ui'
import Avatar from '../../components/Avatar'
import { PageHead, useTitle } from '../../components/shared/SharedUI'
import { paymentService, tnd } from '../../services/paymentService'
import { refundService } from '../../services/refundService'
import { formatDate, formatTND } from '../../services/format'

const PAYMENT_TONE = {
  success: 'bg-emerald-100 text-emerald-800',
  refund_due: 'bg-gold-100 text-sand-900',
  refunded: 'bg-navy-50 text-navy-800',
  partially_refunded: 'bg-navy-50 text-navy-800',
  pending: 'bg-ink-100 text-ink-700',
  failed: 'bg-terracotta-100 text-terracotta-800',
}
const REFUND_TONE = { pending: 'bg-gold-100 text-sand-900', approved: 'bg-emerald-100 text-emerald-800', rejected: 'bg-terracotta-100 text-terracotta-800' }

function Info({ user }) {
  const { t } = useTranslation()
  const row = 'flex items-start justify-between gap-3 border-b border-ink-50 py-2.5 last:border-0'
  const items = [
    [Mail, t('shared.profile.email'), user.email],
    [Phone, t('shared.profile.phone'), user.phone || t('shared.profile.noPhone')],
    [MapPin, t('shared.profile.governorate'), user.governorate ? user.governorate.charAt(0).toUpperCase() + user.governorate.slice(1) : t('shared.profile.noPhone')],
    [Sparkles, t('shared.profile.plan'), t(`ui.plans.${user.subscriptionPlan || 'basic'}.name`, { defaultValue: user.subscriptionPlan || 'basic' })],
    [CalendarDays, t('shared.profile.memberSince'), formatDate(user.createdAt)],
  ]
  return (
    <section aria-labelledby="profile-info" className="card p-5 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <Avatar name={user.fullName} src={user.avatarUrl} size="lg" />
        <div className="min-w-0">
          <h2 id="profile-info" className="truncate text-xl">{user.fullName}</h2>
          <p className="text-sm text-ink-600">{t(`shared.profile.roleLabel.${user.role}`)}</p>
        </div>
        <span className={`pill ms-auto ${user.isVerified ? 'bg-emerald-100 text-emerald-800' : 'bg-ink-100 text-ink-700'}`}>
          <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
          {user.isVerified ? t('shared.profile.verified') : t('shared.profile.notVerified')}
        </span>
      </div>
      <dl className="mt-4">
        {items.map(([Icon, label, value]) => (
          <div key={label} className={row}>
            <dt className="flex items-center gap-2 text-sm text-ink-600"><Icon className="h-4 w-4 shrink-0" aria-hidden />{label}</dt>
            <dd className="min-w-0 break-words text-sm font-medium text-navy-900" dir={label === t('shared.profile.email') ? 'ltr' : undefined}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to={user.role === 'owner' ? '/owner/profile' : '/investor/profile'} className="btn-ghost">
          <Briefcase className="h-4 w-4" aria-hidden />
          {user.role === 'owner' ? t('shared.profile.openAtelier') : t('shared.profile.openPortfolio')}
        </Link>
        <Link to="/settings" className="btn-ghost">
          <Settings className="h-4 w-4" aria-hidden />
          {t('shared.profile.settings')}
        </Link>
      </div>
    </section>
  )
}

/** Every successful payment gets a receipt. Revenue shares (investors) keep their own receipt. */
function Receipts({ user }) {
  const { t } = useTranslation()
  const payments = useAsync(() => paymentService.mine(), [user.id])
  const payouts = useAsync(() => (user.role === 'investor' ? paymentService.myPayouts() : Promise.resolve({ payouts: [], total: 0 })), [user.id])
  // A paid refund is a receipt too: it shows the money that came back.
  const paid = (payments.data || []).filter((p) => p.status === 'success' || (p.purpose === 'refund' && p.status === 'refunded'))
  const shares = payouts.data?.payouts || []

  return (
    <section aria-labelledby="profile-receipts" className="card p-5 md:p-6">
      <h2 id="profile-receipts" className="text-xl">{t('shared.profile.receiptsTitle')}</h2>
      <p className="mt-1 text-sm text-ink-600">{t('shared.profile.receiptsText')}</p>

      {!payments.data ? (
        <Skeleton className="mt-4 h-24 w-full rounded-xl" />
      ) : !paid.length ? (
        <div className="mt-4"><EmptyState icon={ReceiptText} title={t('shared.profile.emptyTitle')} text={t('shared.profile.emptyText')} /></div>
      ) : (
        <ul className="mt-4 divide-y divide-ink-50 rounded-xl border border-ink-100">
          {paid.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
              <span className="min-w-0">
                <span className="block truncate font-medium text-navy-900">
                  {p.purpose === 'refund' && !p.refundOf
                    ? t('shared.profile.refundReceived')
                    : t(`ui.payment.purpose.${p.purpose}`, { plan: p.plan ? t(`ui.plans.${p.plan}.name`) : '', project: p.projectName || '' })}
                </span>
                <span className="block text-xs text-ink-600">{formatDate(p.createdAt)} · {t(`ui.payment.status.${p.status}`)}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className="tabular-nums font-semibold text-navy-900">{formatTND(tnd(p.amount), { decimals: 3 })}</span>
                <Link to={`/receipts/payment/${p.id}`} className="btn-ghost">
                  <Printer className="h-4 w-4" aria-hidden />
                  {t('shared.profile.receipt')}
                </Link>
              </span>
            </li>
          ))}
        </ul>
      )}

      {shares.length > 0 && (
        <>
          <h3 className="mt-6 text-base">{t('shared.profile.payoutsTitle')}</h3>
          <ul className="mt-2 divide-y divide-ink-50 rounded-xl border border-ink-100">
            {shares.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-navy-900">{p.projectName || '—'}</span>
                  <span className="block text-xs text-ink-600">{t('investor.payouts.month', { month: p.month })} · {t(`investor.payouts.status.${p.status}`)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums font-semibold text-navy-900">{formatTND(tnd(p.amount), { decimals: 3 })}</span>
                  <Link to={`/receipts/payout/${p.id}`} className="btn-ghost">
                    <Printer className="h-4 w-4" aria-hidden />
                    {t('shared.profile.receipt')}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function RefundHistory() {
  const { t } = useTranslation()
  const { data } = useAsync(() => refundService.mine(), [])
  if (!data) return null
  if (!data.length) return null
  return (
    <section aria-labelledby="profile-refunds" className="card p-5 md:p-6">
      <h2 id="profile-refunds" className="text-xl">{t('shared.profile.refundsTitle')}</h2>
      <ul className="mt-3 divide-y divide-ink-50 rounded-xl border border-ink-100">
        {data.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
            <span className="min-w-0">
              <span className="flex items-center gap-2 font-medium text-navy-900">
                <HandCoins className="h-4 w-4 shrink-0" aria-hidden />
                {formatTND(tnd(r.amount), { decimals: 0 })}
              </span>
              <span className="block text-xs text-ink-600">{formatDate(r.askedAt)}</span>
              {r.note && <span className="mt-1 block text-sm text-ink-700">{r.note}</span>}
            </span>
            <span className={`pill ${REFUND_TONE[r.status] || REFUND_TONE.pending}`}>{t(`shared.refund.status.${r.status}`)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Profile (both users): personal information and every receipt in one place. */
export default function Profile() {
  const { t } = useTranslation()
  const { user } = useAuth()
  useTitle(t('pages.profile.title'))
  return (
    <div className="container-page max-w-4xl py-8 md:py-12">
      <PageHead title={t('pages.profile.title')} text={t('shared.profile.intro')} />
      <div className="mt-8 grid gap-5">
        <Info user={user} />
        <Receipts user={user} />
        <RefundHistory />
      </div>
    </div>
  )
}
