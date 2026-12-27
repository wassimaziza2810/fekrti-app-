import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BadgeCheck, Bell, BellOff, CheckCheck, CircleCheck, CircleX, Handshake, HeartHandshake, MessageCircle, PartyPopper, PenLine, Send, ShieldAlert, Sparkles, Star, ThumbsDown, Hourglass } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { notificationService } from '../../services/notificationService'
import { timeAgo } from '../../services/format'
import { useAsync, Skeleton, EmptyState } from '../../components/ui'
import { PageHead, useTitle } from '../../components/shared/SharedUI'

const ICONS = {
  interestReceived: [HeartHandshake, 'bg-terracotta-50 text-terracotta-600'],
  interestAccepted: [Handshake, 'bg-emerald-50 text-emerald-700'],
  interestDeclined: [ThumbsDown, 'bg-ink-100 text-ink-600'],
  newRating: [Star, 'bg-gold-100 text-sand-900'],
  projectApproved: [CircleCheck, 'bg-emerald-50 text-emerald-700'],
  projectRejected: [CircleX, 'bg-terracotta-50 text-terracotta-700'],
  newMessage: [MessageCircle, 'bg-navy-50 text-navy-800'],
  welcome: [PartyPopper, 'bg-sand-100 text-terracotta-600'],
  planChanged: [Sparkles, 'bg-navy-50 text-navy-800'],
  projectSubmitted: [Send, 'bg-sand-100 text-terracotta-700'],
  projectChangesRequested: [PenLine, 'bg-gold-100 text-sand-900'],
  projectUnfunded: [Hourglass, 'bg-ink-100 text-ink-600'],
  verificationApproved: [BadgeCheck, 'bg-emerald-50 text-emerald-700'],
  verificationChangesRequested: [PenLine, 'bg-gold-100 text-sand-900'],
  verificationRejected: [ShieldAlert, 'bg-terracotta-50 text-terracotta-700'],
  projectInReview: [Hourglass, 'bg-gold-100 text-sand-900'],
  conversationClosed: [MessageCircle, 'bg-ink-100 text-ink-600'],
  refundDue: [Hourglass, 'bg-gold-100 text-sand-900'],
  refundDone: [CircleCheck, 'bg-emerald-50 text-emerald-700'],
  payoutPaid: [CircleCheck, 'bg-emerald-50 text-emerald-700'],
  refundRequested: [Handshake, 'bg-gold-100 text-sand-900'],
  refundDecided: [CircleCheck, 'bg-emerald-50 text-emerald-700'],
  refundPaid: [CircleCheck, 'bg-emerald-50 text-emerald-700'],
  investmentRecorded: [Handshake, 'bg-emerald-50 text-emerald-700'],
  investmentConfirmed: [Handshake, 'bg-emerald-50 text-emerald-700'],
  ratingApproved: [Star, 'bg-gold-100 text-sand-900'],
  ratingRejected: [Star, 'bg-ink-100 text-ink-600'],
  planExpired: [Sparkles, 'bg-ink-100 text-ink-600'],
  fundsReleased: [CircleCheck, 'bg-emerald-50 text-emerald-700'],
}

function linkFor(n, role) {
  if (n.type === 'newMessage') return '/messages'
  if (n.type === 'planChanged') return '/settings'
  if (n.type === 'payoutPaid') return '/investor/profile#payouts'
  if (n.type === 'refundRequested') return '/admin/money'
  if (n.type === 'refundDecided') return '/profile'
  if (n.type === 'refundPaid') return '/profile'
  if (n.type.startsWith('verification')) return '/settings/verification'
  if (n.type === 'welcome') return role === 'owner' ? '/owner/profile' : role === 'investor' ? '/investor' : '/admin'
  if (role === 'owner') return n.type === 'interestReceived' ? '/owner/profile#interets' : n.projectId ? `/owner/projects/${n.projectId}` : '/owner/profile'
  if (role === 'investor') return n.projectId ? `/investor/projects/${n.projectId}` : '/investor'
  return null
}

function groupOf(iso) {
  const d = new Date(iso)
  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (d >= startToday) return 'today'
  if (d >= new Date(startToday.getTime() - 6 * 86400000)) return 'week'
  return 'earlier'
}

export default function Notifications() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const toast = useToast()
  useTitle(t('pages.notifications.title'))
  const { data, loading, setData } = useAsync(() => notificationService.list(), [user.id])
  const [busy, setBusy] = useState(false)
  const items = data || []
  const unread = items.filter((n) => n.unread).length

  async function markAll() {
    setBusy(true)
    await notificationService.markAllRead()
    setData((list) => list.map((n) => ({ ...n, unread: false })))
    setBusy(false)
    toast(t('shared.notifications.allRead'), 'success')
  }

  const groups = ['today', 'week', 'earlier'].map((g) => [g, items.filter((n) => groupOf(n.at) === g)]).filter(([, list]) => list.length)

  return (
    <section className="container-page max-w-3xl py-8 md:py-12">
      <PageHead title={t('pages.notifications.title')} text={unread ? t('shared.notifications.unreadCount', { count: unread }) : t('shared.notifications.upToDate')}>
        {unread > 0 && (
          <button type="button" onClick={markAll} disabled={busy} className="btn-outline">
            <CheckCheck className="h-4 w-4" aria-hidden />
            {t('shared.notifications.markAll')}
          </button>
        )}
      </PageHead>

      <div className="mt-8 space-y-8">
        {loading && !data && <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[72px] w-full rounded-2xl" />)}</div>}
        {!loading && !items.length && <EmptyState icon={BellOff} title={t('shared.notifications.emptyTitle')} text={t('shared.notifications.emptyText')} />}
        {groups.map(([g, list]) => (
          <div key={g}>
            <h2 className="mb-3 text-base text-ink-700">{t(`shared.notifications.groups.${g}`)}</h2>
            <ul className="card divide-y divide-navy-900/15 overflow-hidden">
              {list.map((n) => {
                const [Icon, tone] = ICONS[n.type] || [Bell, 'bg-ink-100 text-ink-600']
                const to = linkFor(n, user.role)
                const body = (
                  <>
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block ${n.unread ? 'font-semibold text-navy-900' : 'text-ink-800'}`}>
                        {t(`shared.notifications.types.${n.type}`, { actor: n.actor || 'Fekrti', project: n.project?.name || '', stars: n.stars })}
                      </span>
                      <span className="mt-0.5 block text-sm text-ink-500">{timeAgo(n.at)}</span>
                    </span>
                    {n.unread && (
                      <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-terracotta-500">
                        <span className="sr-only">{t('shared.notifications.unread')}</span>
                      </span>
                    )}
                  </>
                )
                return (
                  <li key={n.id} className={n.unread ? 'bg-sand-50/70' : ''}>
                    {to ? (
                      <Link to={to} className="flex min-h-[72px] items-start gap-3 px-4 py-3.5 transition-colors hover:bg-ink-50">
                        {body}
                      </Link>
                    ) : (
                      <div className="flex min-h-[72px] items-start gap-3 px-4 py-3.5">{body}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
