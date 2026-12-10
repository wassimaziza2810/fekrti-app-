import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { ArrowLeft, Info, Lock, MessageSquareOff, MessagesSquare, SendHorizontal, ShieldCheck } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { interestService, messageService } from '../../services/interestService'
import { formatDate, pick, timeAgo } from '../../services/format'
import { useAsync, Skeleton, EmptyState } from '../../components/ui'
import Avatar from '../../components/Avatar'
import ProjectLogo from '../../components/ProjectLogo'
import { useTitle } from '../../components/shared/SharedUI'

const otherName = (c, user) => (user.role === 'owner' ? c.investor?.name : c.ownerName || c.project?.ownerName) || '—'
const textOf = (m) => pick(m?.text) || ''

export default function Messages() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { id } = useParams()
  useTitle(t(id ? 'pages.conversation.title' : 'pages.messages.title'))

  if (user.role === 'admin')
    return (
      <section className="container-page py-8 md:py-12">
        <h1 className="text-2xl md:text-3xl">{t('pages.messages.title')}</h1>
        <div className="mt-6 max-w-xl">
          <EmptyState icon={ShieldCheck} title={t('shared.messages.adminTitle')} text={t('shared.messages.adminText')} action={t('shared.messages.adminCta')} to="/admin/reports" />
        </div>
      </section>
    )
  return <Room user={user} id={id} />
}

function Room({ user, id }) {
  const { t } = useTranslation()
  const list = useAsync(() => messageService.list(user), [user.id])
  const convs = list.data || []
  const [unlocked, setUnlocked] = useState(false)
  useEffect(() => {
    interestService.hasAccepted(user).then(setUnlocked, () => {})
  }, [user])

  // Opening a conversation marks it read in the service; mirror that in the list.
  useEffect(() => {
    if (id) list.setData((cs) => cs?.map((c) => (c.id === id ? { ...c, unread: 0 } : c)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, list.loading])

  if (list.loading && !list.data)
    return (
      <section className="container-page py-8 md:py-12">
        <Skeleton className="h-8 w-48" />
        <div className="mt-6 grid gap-3 md:grid-cols-[20rem_1fr]">
          <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)}</div>
          <Skeleton className="hidden h-[28rem] w-full rounded-2xl md:block" />
        </div>
      </section>
    )

  if (!convs.length && !unlocked) return <LockedRoom role={user.role} />
  if (!convs.length && !id)
    return (
      <section className="container-page py-8 md:py-12">
        <h1 className="text-2xl md:text-3xl">{t('pages.messages.title')}</h1>
        <div className="mt-6 max-w-xl">
          <EmptyState icon={MessagesSquare} title={t('shared.messages.noConvTitle')} text={t('shared.messages.emptyUnlocked')} action={t('shared.messages.lockedCta')} to={user.role === 'owner' ? '/owner/profile#interets' : '/investor'} />
        </div>
      </section>
    )

  return (
    <section className="container-page py-6 md:py-10">
      <div className={id ? 'hidden md:block' : ''}>
        <h1 className="text-2xl md:text-3xl">{t('pages.messages.title')}</h1>
        <p className="mt-2 flex items-start gap-2 text-sm text-ink-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t('shared.messages.realtimeHint')}
        </p>
      </div>
      <div className="mt-4 grid gap-4 md:mt-6 md:h-[min(70dvh,40rem)] md:grid-cols-[20rem_1fr]">
        <ConversationList convs={convs} user={user} activeId={id} className={id ? 'hidden md:flex' : 'flex'} />
        <div className={`${id ? 'flex' : 'hidden md:flex'} min-h-0 flex-col`}>
          {id ? (
            <Conversation key={id} id={id} user={user} onSent={(msg) => list.setData((cs) => cs?.map((c) => (c.id === id ? { ...c, last: msg } : c)))} />
          ) : (
            <div className="card flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-ink-600">
              <MessagesSquare className="h-10 w-10 text-ink-300" aria-hidden />
              <p>{t('shared.messages.pick')}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function ConversationList({ convs, user, activeId, className }) {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('shared.messages.listLabel')} className={`${className} card min-h-0 flex-col overflow-hidden`}>
      <ul className="min-h-0 flex-1 divide-y divide-navy-900/15 overflow-y-auto">
        {convs.map((c) => {
          const active = c.id === activeId
          const name = otherName(c, user)
          return (
            <li key={c.id}>
              <Link
                to={`/messages/${c.id}`}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[72px] items-center gap-3 px-4 py-3 transition-colors ${active ? 'bg-navy-50' : 'hover:bg-ink-50'}`}
              >
                <span className="relative shrink-0">
                  <Avatar name={name} size="md" />
                  {c.project && <ProjectLogo project={c.project} size="xs" className="absolute -bottom-1 -end-1 !h-6 !w-6 ring-2 ring-white" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`truncate ${c.unread ? 'font-bold text-navy-900' : 'font-semibold text-ink-900'}`}>{name}</span>
                    {c.last && <span className="shrink-0 text-xs text-ink-500">{timeAgo(c.last.at)}</span>}
                  </span>
                  <span className="block truncate text-xs text-ink-500">{c.project?.name}</span>
                  <span className="flex items-center justify-between gap-2">
                    <span className={`truncate text-sm ${c.unread ? 'text-ink-900' : 'text-ink-600'}`}>{c.last ? textOf(c.last) : t('shared.messages.noMessages')}</span>
                    {c.unread > 0 && (
                      <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-bold tabular-nums text-white" aria-label={t('shared.messages.unread', { count: c.unread })}>
                        {c.unread}
                      </span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function Conversation({ id, user, onSent }) {
  const { t } = useTranslation()
  const toast = useToast()
  const navigate = useNavigate()
  const conv = useAsync(() => messageService.get(id, user), [id, user.id])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const endRef = useRef(null)
  const mine = user.role === 'owner' ? 'owner' : 'investor'
  const messages = conv.data?.messages || []

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length])

  if (conv.loading && !conv.data) return <Skeleton className="h-[28rem] w-full rounded-2xl" />
  if (!conv.data)
    return (
      <div className="flex flex-col gap-4">
        <BackButton onClick={() => navigate('/messages')} />
        <EmptyState icon={MessageSquareOff} title={t('shared.messages.notFoundTitle')} text={t('shared.messages.notFoundText')} action={t('shared.messages.backToList')} to="/messages" />
      </div>
    )

  const c = conv.data
  const name = otherName(c, user)
  const projectLink = c.project && (user.role === 'owner' ? `/owner/projects/${c.project.id}` : `/investor/projects/${c.project.id}`)

  async function send() {
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    try {
      const msg = await messageService.send(id, body, user)
      conv.setData((d) => ({ ...d, messages: [...d.messages, msg] }))
      onSent(msg)
      setText('')
    } catch {
      toast(t('shared.messages.sendError'), 'error')
    } finally {
      setSending(false)
    }
  }

  const dayOf = (m) => formatDate(m.at, { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div className="card flex min-h-[70dvh] flex-1 flex-col overflow-hidden md:min-h-0">
      <header className="flex items-center gap-3 border-b border-navy-900/15 px-3 py-2.5 sm:px-4">
        <span className="md:hidden">
          <BackButton onClick={() => navigate('/messages')} iconOnly />
        </span>
        <Avatar name={name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-navy-900">{name}</p>
          {c.project && (
            <Link to={projectLink} className="flex items-center gap-1.5 truncate text-sm text-navy-700 underline-offset-2 hover:underline">
              <ProjectLogo project={c.project} size="xs" className="!h-5 !w-5" />
              <span className="truncate">{c.project.name}</span>
            </Link>
          )}
        </div>
      </header>

      <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-ink-50/60 px-3 py-4 sm:px-5" aria-label={t('shared.messages.threadLabel', { name })}>
        {!messages.length && <li className="py-10 text-center text-sm text-ink-600">{t('shared.messages.firstMessage', { name })}</li>}
        {messages.map((m, i) => {
          const day = dayOf(m)
          const showDay = i === 0 || day !== dayOf(messages[i - 1])
          const me = m.from === mine
          return (
            <li key={`${m.at}-${i}`}>
              {showDay && (
                <p className="my-3 text-center">
                  <span className="rounded-full bg-white px-3 py-1 text-xs text-ink-600 ring-1 ring-navy-900/15">{day}</span>
                </p>
              )}
              <motion.div initial={i === messages.length - 1 ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className={`flex ${me ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 sm:max-w-[70%] ${me ? 'rounded-ee-md bg-navy-900 text-white' : 'rounded-es-md bg-white text-ink-900 ring-1 ring-navy-900/15'}`}>
                  <p className="whitespace-pre-wrap break-words">{textOf(m)}</p>
                  <p className={`mt-0.5 text-end text-[11px] ${me ? 'text-navy-200' : 'text-ink-500'}`}>
                    <span className="sr-only">{me ? t('shared.messages.you') : name}, </span>
                    {formatDate(m.at, { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </motion.div>
            </li>
          )
        })}
        <li ref={endRef} aria-hidden="true" />
      </ol>

      <form
        className="flex items-end gap-2 border-t border-navy-900/15 p-3"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <label htmlFor="composer" className="sr-only">{t('shared.messages.composerLabel')}</label>
        <textarea
          id="composer"
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
          placeholder={t('shared.messages.composerPlaceholder')}
          aria-describedby="composer-hint"
          className="input max-h-40 min-h-[44px] resize-none py-2.5"
        />
        <button type="submit" disabled={!text.trim() || sending} className="btn-primary !px-4" aria-label={t('shared.messages.send')}>
          <SendHorizontal className="h-5 w-5 flip-x" aria-hidden />
          <span className="hidden sm:inline">{t('shared.messages.send')}</span>
        </button>
        <p id="composer-hint" className="sr-only">{t('shared.messages.composerHint')}</p>
      </form>
    </div>
  )
}

function BackButton({ onClick, iconOnly }) {
  const { t } = useTranslation()
  return iconOnly ? (
    <button type="button" onClick={onClick} className="icon-btn -ms-2 text-navy-900 hover:bg-ink-100" aria-label={t('shared.messages.backToList')}>
      <ArrowLeft className="h-5 w-5 flip-x" aria-hidden />
    </button>
  ) : (
    <button type="button" onClick={onClick} className="btn-ghost -ms-3 self-start">
      <ArrowLeft className="h-4 w-4 flip-x" aria-hidden />
      {t('shared.messages.backToList')}
    </button>
  )
}

/** Signature moment: the locked message room. A blurred fake list sits behind a padlock card. */
function LockedRoom({ role }) {
  const { t } = useTranslation()
  const owner = role === 'owner'
  return (
    <section className="container-page py-8 md:py-12">
      <h1 className="text-2xl md:text-3xl">{t('pages.messages.title')}</h1>
      <div className="relative mt-6 overflow-hidden rounded-3xl border border-navy-900/15 bg-white">
        <ul aria-hidden="true" className="pointer-events-none select-none divide-y divide-navy-900/15 blur-[6px]">
          {[72, 54, 88, 63, 47].map((w, i) => (
            <li key={i} className="flex items-center gap-3 px-5 py-4">
              <span className={`h-12 w-12 shrink-0 rounded-full ${['bg-navy-100', 'bg-emerald-100', 'bg-sand-200', 'bg-terracotta-100', 'bg-gold-100'][i]}`} />
              <span className="flex-1 space-y-2">
                <span className="block h-3 rounded-full bg-ink-200" style={{ width: `${w * 0.5}%` }} />
                <span className="block h-3 rounded-full bg-ink-100" style={{ width: `${w}%` }} />
              </span>
            </li>
          ))}
        </ul>
        <div className="absolute inset-0 flex items-center justify-center bg-white/40 p-4">
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="flex max-w-sm flex-col items-center rounded-3xl bg-white p-6 text-center shadow-xl shadow-navy-900/10 ring-1 ring-navy-900/15"
          >
            <motion.span
              initial={{ rotate: -12 }}
              animate={{ rotate: [-12, 8, -4, 0] }}
              transition={{ duration: 0.6, delay: 0.25 }}
              className={`flex h-14 w-14 items-center justify-center rounded-2xl ${owner ? 'bg-terracotta-50 text-terracotta-600' : 'bg-navy-50 text-navy-800'}`}
            >
              <Lock className="h-7 w-7" aria-hidden />
            </motion.span>
            <p className="mt-4 text-lg font-semibold text-navy-900">{t(owner ? 'shared.messages.lockedOwner' : 'shared.messages.lockedInvestor')}</p>
            <p className="mt-1.5 text-sm text-ink-600">{t(owner ? 'shared.messages.lockedOwnerText' : 'shared.messages.lockedInvestorText')}</p>
            <Link to={owner ? '/owner/profile#interets' : '/investor'} className={`${owner ? 'btn-owner' : 'btn-invest'} mt-5`}>
              {t(owner ? 'shared.messages.lockedOwnerCta' : 'shared.messages.lockedInvestorCta')}
            </Link>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
