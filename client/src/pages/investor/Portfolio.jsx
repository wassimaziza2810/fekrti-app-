import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { Save, Star, Briefcase, Lock, LockOpen, Send, MessagesSquare, ChevronRight, RotateCcw, ShieldAlert, ReceiptText } from 'lucide-react'
import { useAsync, CardSkeletons, Skeleton, EmptyState, StarRating, Reveal } from '../../components/ui'
import ProjectLogo from '../../components/ProjectLogo'
import Avatar from '../../components/Avatar'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { userService } from '../../services/userService'
import { investorService } from '../../services/investorService'
import { paymentService, tnd } from '../../services/paymentService'
import { messageService } from '../../services/interestService'
import { referenceData } from '../../services/projectService'
import { pick, formatTND, formatDate, timeAgo } from '../../services/format'
import i18n, { LANGS } from '../../i18n'
import Donut, { foldParts } from '../../components/investor/Donut'
import { Khatam, ProjectTags, sectorLabel, useTitle } from '../../components/investor/shared'
import InvestorPlan from '../../components/investor/InvestorPlan'

const PHONE = /^\+?[0-9 ]{8,16}$/

function PersonalInfo() {
  const { t } = useTranslation()
  const toast = useToast()
  const { user, updateUser } = useAuth()
  const values = (u) => ({ fullName: u.fullName || '', phone: u.phone || '', governorate: u.governorate || '', preferredLanguage: u.preferredLanguage || i18n.language })
  const { register, handleSubmit, reset, setError, formState: { errors, isDirty, isSubmitting } } = useForm({ defaultValues: values(user) })

  const onSubmit = (form) =>
    userService
      .updateMe({ ...form, phone: form.phone.trim() || null, governorate: form.governorate || null })
      .then((u) => {
        updateUser(u)
        reset(values(u))
        if (u.preferredLanguage && u.preferredLanguage !== i18n.language) i18n.changeLanguage(u.preferredLanguage)
        toast(t('investor.info.saved'), 'success')
      })
      .catch((err) => {
        if (err.fields) Object.entries(err.fields).forEach(([f, code]) => setError(f, { message: t(`investor.rules.${code}`, { defaultValue: t('investor.rules.required') }) }))
        toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
      })

  const field = (name) => ({ 'aria-invalid': !!errors[name], 'aria-describedby': errors[name] ? `${name}-error` : undefined, className: `input ${errors[name] ? 'input-error' : ''}` })
  const err = (name) => errors[name] && <p id={`${name}-error`} className="field-error">{errors[name].message}</p>

  return (
    <section aria-labelledby="info-title" className="rounded-xl border border-navy-100 bg-white p-5 md:p-6">
      <div className="flex items-center gap-3">
        <Avatar name={user.fullName} src={user.avatarUrl} size="md" />
        <div className="min-w-0">
          <h2 id="info-title" className="text-xl">{t('investor.info.title')}</h2>
          <p className="truncate text-sm text-ink-600">{user.email}</p>
        </div>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-5 space-y-4">
        <div>
          <label htmlFor="fullName" className="label">{t('investor.info.fullName')}</label>
          <input id="fullName" autoComplete="name" {...field('fullName')} {...register('fullName', { required: t('investor.rules.required'), minLength: { value: 2, message: t('investor.rules.fullNameLength') }, maxLength: { value: 80, message: t('investor.rules.fullNameLength') } })} />
          {err('fullName')}
        </div>
        <div>
          <label htmlFor="phone" className="label">{t('investor.info.phone')} <span className="font-normal text-ink-500">{t('investor.optional')}</span></label>
          <input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+216 20 123 456" {...field('phone')} {...register('phone', { validate: (v) => !v.trim() || PHONE.test(v.trim()) || t('investor.rules.phoneFormat') })} />
          {err('phone')}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="governorate" className="label">{t('investor.info.governorate')}</label>
            <select id="governorate" {...field('governorate')} {...register('governorate')}>
              <option value="">{t('investor.info.noGovernorate')}</option>
              {referenceData.GOVERNORATES.map((g) => <option key={g.id} value={g.id}>{pick(g.label)}</option>)}
            </select>
            {err('governorate')}
          </div>
          <div>
            <label htmlFor="preferredLanguage" className="label">{t('investor.info.language')}</label>
            <select id="preferredLanguage" {...field('preferredLanguage')} {...register('preferredLanguage', { required: t('investor.rules.required') })}>
              {LANGS.map((l) => <option key={l} value={l}>{t(`lang.${l}`)}</option>)}
            </select>
            {err('preferredLanguage')}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button type="submit" disabled={!isDirty || isSubmitting} className="btn-primary">
            <Save className="h-4 w-4" aria-hidden />
            {isSubmitting ? t('investor.info.saving') : t('investor.info.save')}
          </button>
          {isDirty && <button type="button" onClick={() => reset(values(user))} className="btn-ghost">{t('investor.info.reset')}</button>}
        </div>
      </form>
    </section>
  )
}

function TopFive() {
  const { t } = useTranslation()
  const { data } = useAsync(() => investorService.myTop5(), [])
  return (
    <section aria-labelledby="top5-title" className="on-dark rounded-xl bg-navy-950 p-5 text-white md:p-6">
      <h2 id="top5-title" className="text-xl text-white">{t('investor.top5.title')}</h2>
      <p className="mt-1 text-sm text-navy-200">{t('investor.top5.text')}</p>
      {!data ? (
        <div className="mt-5 space-y-3"><CardSkeletons count={3} className="h-16 !rounded-xl !bg-white/10" /></div>
      ) : !data.length ? (
        <div className="mt-5">
          <EmptyState tone="dark" icon={Star} title={t('investor.top5.emptyTitle')} text={t('investor.top5.emptyText')} action={t('investor.top5.emptyCta')} to="/investor" />
        </div>
      ) : (
        <ol className="mt-5 space-y-2 border-b-4 border-gold-400/60 pb-3">
          {data.map(({ project, stars }, i) => (
            <li key={project.id}>
              <Link to={`/investor/projects/${project.id}`} className="flex items-center gap-3 rounded-xl bg-white/5 p-3 transition-colors hover:bg-white/10">
                <span className={`w-7 text-center text-2xl font-semibold tabular-nums ${i === 0 ? 'text-gold-400' : 'text-navy-200'}`}>
                  <span className="sr-only">{t('ui.rank')} </span>
                  {i + 1}
                </span>
                <ProjectLogo project={project} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{project.name}</span>
                  <span className="block truncate text-xs text-navy-300">{sectorLabel(project.sector)}</span>
                </span>
                <StarRating value={stars} size="sm" />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** Ticket state (§8): reserved, released in two steps, disputed, retracted or refunded. */
const TICKET_TONE = {
  reserved: 'bg-gold-100 text-sand-900',
  released_1: 'bg-emerald-100 text-emerald-800',
  released_2: 'bg-emerald-100 text-emerald-800',
  disputed: 'bg-terracotta-50 text-terracotta-800',
  cancelled: 'bg-ink-100 text-ink-700',
  refunded: 'bg-ink-100 text-ink-700',
}

function Investments() {
  const { t } = useTranslation()
  const toast = useToast()
  const list = useAsync(() => investorService.portfolio(), [])
  const { data } = list
  const [busy, setBusy] = useState(null)
  const [reasonFor, setReasonFor] = useState(null)
  const [reason, setReason] = useState('')
  if (!data)
    return (
      <div className="grid gap-4 md:grid-cols-2"><CardSkeletons count={2} className="h-56" /></div>
    )
  if (!data.items.length)
    return <EmptyState icon={Briefcase} title={t('investor.invest.emptyTitle')} text={t('investor.invest.emptyText')} action={t('investor.invest.emptyCta')} to="/investor" />

  // The server enforces the windows; the buttons only appear while they are open.
  const run = async (id, action, done) => {
    setBusy(id)
    try {
      await action()
      toast(t(`investor.invest.${done}`), 'success')
      setReasonFor(null)
      setReason('')
      list.reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(null)
    }
  }

  const parts = foldParts(data.bySector, sectorLabel, t('investor.invest.other'))
  const lead = parts[0]
  const summary = t('investor.invest.donutSummary', {
    total: formatTND(data.total),
    count: parts.length,
    lead: lead.label,
    pct: Math.round((lead.value / data.total) * 100),
    list: parts.map((p) => `${p.label} ${formatTND(p.value)}`).join(', '),
  })

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          <div className="rounded-xl border border-navy-100 bg-white p-4">
            <dt className="text-sm text-ink-600">{t('investor.invest.projects')}</dt>
            <dd className="mt-1 text-3xl font-semibold tabular-nums text-navy-900">{data.count}</dd>
          </div>
          <div className="rounded-xl border border-navy-100 bg-white p-4">
            <dt className="text-sm text-ink-600">{t('investor.invest.total')}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums text-emerald-700">{formatTND(data.total)}</dd>
          </div>
        </dl>
        <div className="rounded-xl border border-navy-100 bg-white p-5">
          <h3 className="mb-4 text-lg">{t('investor.invest.bySector')}</h3>
          <Donut
            parts={parts}
            format={formatTND}
            summary={summary}
            centerLabel={t('investor.invest.total')}
            caption={t('investor.invest.legend')}
            headers={[t('investor.invest.colSector'), t('investor.invest.colShare'), t('investor.invest.colAmount')]}
          />
        </div>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.items.map((it) => {
          const funded = it.project.amountRaised >= it.project.amountNeeded
          const status = it.status || 'released_2'
          // §8 windows: retraction 48 h after the payment, contest 72 h after the first release.
          const canRetract = status === 'reserved' && Date.now() - new Date(it.date).getTime() <= 48 * 3600000
          const canContest = status === 'released_1' && it.firstReleaseAt && Date.now() - new Date(it.firstReleaseAt).getTime() <= 72 * 3600000
          return (
            <li key={it.id} className="flex h-full flex-col gap-3 rounded-xl border border-navy-100 bg-white p-4">
              <Link to={`/investor/projects/${it.project.id}`} className="flex items-start gap-3">
                <ProjectLogo project={it.project} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-navy-900">{it.project.name}</span>
                  <span className="block text-xs tabular-nums text-ink-600">{t('investor.invest.on', { date: formatDate(it.date) })}</span>
                </span>
                <span className={`pill ${funded ? 'bg-emerald-100 text-emerald-800' : 'bg-gold-100 text-sand-900'}`}>{t(`investor.invest.status.${funded ? 'funded' : 'raising'}`)}</span>
              </Link>
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xl font-semibold tabular-nums text-navy-900">{formatTND(it.amount)}</span>
                <span className={`pill ${TICKET_TONE[status] || 'bg-ink-100 text-ink-700'}`}>{t(`investor.invest.status.${status}`)}</span>
              </span>
              <ProjectTags project={it.project} />
              {canRetract && (
                <button type="button" disabled={busy === it.id} title={t('investor.invest.retractHint')} onClick={() => run(it.id, () => paymentService.retractInvestment(it.id), 'retracted')} className="btn-ghost justify-center">
                  <RotateCcw className="h-4 w-4" aria-hidden />
                  {t('investor.invest.retract')}
                </button>
              )}
              {canContest && (reasonFor === it.id ? (
                <form onSubmit={(e) => { e.preventDefault(); if (reason.trim().length >= 5) run(it.id, () => paymentService.disputeInvestment(it.id, reason.trim()), 'disputed') }} className="space-y-2">
                  <label htmlFor={`dispute-${it.id}`} className="label">{t('investor.invest.disputeReason')}</label>
                  <textarea id={`dispute-${it.id}`} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className="input" />
                  <button type="submit" disabled={busy === it.id || reason.trim().length < 5} className="btn-primary w-full justify-center">{t('investor.invest.disputeSubmit')}</button>
                </form>
              ) : (
                <button type="button" title={t('investor.invest.disputeHint')} onClick={() => setReasonFor(it.id)} className="btn-ghost justify-center">
                  <ShieldAlert className="h-4 w-4" aria-hidden />
                  {t('investor.invest.dispute')}
                </button>
              ))}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Revenue share received (step 3): what each month paid, with a receipt the investor can print. */
function Payouts() {
  const { t } = useTranslation()
  const { data } = useAsync(() => paymentService.myPayouts(), [])
  return (
    <section id="payouts" aria-labelledby="payouts-title" className="scroll-mt-20">
      <h2 id="payouts-title" className="text-2xl md:text-3xl">{t('investor.payouts.title')}</h2>
      <p className="mt-1 mb-4 max-w-prose text-ink-600">{t('investor.payouts.text')}</p>
      {!data ? (
        <Skeleton className="h-24 w-full rounded-xl" />
      ) : !data.payouts.length ? (
        <EmptyState icon={ReceiptText} title={t('investor.payouts.emptyTitle')} text={t('investor.payouts.emptyText')} />
      ) : (
        <>
          <p className="mb-3 text-sm text-ink-600">{t('investor.payouts.total', { total: formatTND(data.total) })}</p>
          <ul className="divide-y divide-navy-900/15 overflow-hidden rounded-xl border border-navy-100 bg-white">
            {data.payouts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-navy-900">{p.projectName || '—'}</span>
                  <span className="block text-xs text-ink-600">{t('investor.payouts.month', { month: p.month })}</span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="tabular-nums font-semibold text-navy-900">{formatTND(tnd(p.amount))}</span>
                  <span className={`pill ${p.status === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-gold-100 text-sand-900'}`}>
                    {t(`investor.payouts.status.${p.status}`)}
                  </span>
                  <Link to={`/receipts/payout/${p.id}`} className="btn-ghost">
                    <ReceiptText className="h-4 w-4" aria-hidden />
                    {t('investor.payouts.receipt')}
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

function Conversation({ id, user, onRead }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { data, loading, setData } = useAsync(() => messageService.get(id, user), [id])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const endRef = useRef(null)

  useEffect(() => {
    if (data) onRead(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.id])
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest' }) }, [data?.messages?.length])

  const send = (e) => {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setSending(true)
    messageService
      .send(id, body, user)
      .then((msg) => (setData((c) => ({ ...c, messages: [...c.messages, msg] })), setText('')))
      .catch(() => toast(t('investor.toast.error'), 'error'))
      .finally(() => setSending(false))
  }

  if (loading && !data) return <div className="space-y-3 p-5"><Skeleton className="h-10 w-2/3" /><Skeleton className="ms-auto h-10 w-1/2" /><Skeleton className="h-10 w-3/5" /></div>
  if (!data) return <p className="p-5 text-sm text-ink-600">{t('investor.room.missing')}</p>
  const owner = data.ownerName || data.project?.ownerName

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-navy-900/15 p-4">
        <Avatar name={owner} size="sm" />
        <div className="min-w-0">
          <p className="truncate font-semibold text-navy-900">{owner}</p>
          {data.project && <Link to={`/investor/projects/${data.project.id}`} className="truncate text-xs text-navy-700 hover:underline">{data.project.name}</Link>}
        </div>
      </header>
      <ol className="flex-1 space-y-2 overflow-y-auto p-4" aria-live="polite" aria-label={t('investor.room.thread', { name: owner })}>
        {!data.messages.length && <li className="text-sm text-ink-600">{t('investor.room.first')}</li>}
        {data.messages.map((m, i) => {
          const mine = m.from === 'investor'
          return (
            <li key={i} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${mine ? 'rounded-ee-md bg-navy-900 text-white' : 'rounded-es-md bg-navy-50 text-ink-900'}`}>
                <p className="whitespace-pre-line">{pick(m.text)}</p>
                <p className={`mt-1 text-[11px] ${mine ? 'text-navy-200' : 'text-ink-500'}`}>{timeAgo(m.at)}</p>
              </div>
            </li>
          )
        })}
        <li ref={endRef} aria-hidden="true" />
      </ol>
      <form onSubmit={send} className="flex items-end gap-2 border-t border-navy-900/15 p-3">
        <label htmlFor="room-text" className="sr-only">{t('investor.room.write')}</label>
        <textarea
          id="room-text"
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && send(e)}
          placeholder={t('investor.room.write')}
          className="input max-h-32 flex-1 resize-none py-2.5"
        />
        <button type="submit" disabled={sending || !text.trim()} className="icon-btn shrink-0 bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50" aria-label={t('investor.room.send')}>
          <Send className="h-5 w-5 flip-x" aria-hidden />
        </button>
      </form>
    </div>
  )
}

function MessageRoom() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data, setData } = useAsync(() => messageService.list(user), [user.id])
  const [selected, setSelected] = useState(null)
  const isDesktop = () => window.matchMedia('(min-width: 768px)').matches

  // Desktop opens the latest conversation by default; mobile shows the list only.
  const current = selected || (data?.length && isDesktop() ? data[0].id : null)

  const open = (id) => (isDesktop() ? setSelected(id) : navigate(`/messages/${id}`))
  const markRead = (id) => setData((list) => list?.map((c) => (c.id === id ? { ...c, unread: 0 } : c)))

  return (
    <section id="messages" aria-labelledby="room-title" className="scroll-mt-20">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id="room-title" className="text-2xl md:text-3xl">{t('investor.room.title')}</h2>
        {data?.length > 0 && (
          <span className="pill bg-emerald-100 text-emerald-800">
            <LockOpen className="h-3.5 w-3.5" aria-hidden />
            {t('investor.room.open')}
          </span>
        )}
      </div>

      {!data ? (
        <Skeleton className="h-72 w-full rounded-xl" />
      ) : !data.length ? (
        <div className="on-dark relative overflow-hidden rounded-xl bg-navy-950 p-6 text-white md:p-10">
          <Khatam className="pointer-events-none absolute -end-10 -top-10 h-56 w-56 fill-white/5" />
          <span className="relative grid h-16 w-16 place-items-center">
            <Khatam className="absolute h-16 w-16 fill-emerald-400/20" />
            <Lock className="h-6 w-6 text-emerald-300" aria-hidden />
          </span>
          <h3 className="relative mt-4 text-xl text-white">{t('investor.room.lockedTitle')}</h3>
          <p className="relative mt-2 max-w-prose text-navy-200">{t('investor.room.lockedText')}</p>
          <Link to="/investor" className="btn-invest relative mt-5">{t('investor.room.lockedCta')}</Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-navy-100 bg-white md:grid md:h-[32rem] md:grid-cols-[19rem_1fr]">
          <ul className="divide-y divide-navy-900/15 overflow-y-auto md:border-e md:border-navy-900/15" aria-label={t('investor.room.list')}>
            {data.map((c) => {
              const owner = c.ownerName || c.project?.ownerName
              const active = current === c.id
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => open(c.id)} aria-current={active ? 'true' : undefined} className={`flex w-full items-center gap-3 p-4 text-start transition-colors ${active ? 'md:bg-navy-50' : 'hover:bg-ink-50'}`}>
                    <span className="relative shrink-0">
                      <Avatar name={owner} size="md" />
                      {c.project && <ProjectLogo project={c.project} size="xs" className="absolute -bottom-1 -end-1 !h-6 !w-6 ring-2 ring-white" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-semibold text-navy-900">{owner}</span>
                        {c.last && <span className="shrink-0 text-xs text-ink-500">{timeAgo(c.last.at)}</span>}
                      </span>
                      <span className="block truncate text-xs text-navy-700">{c.project?.name}</span>
                      <span className={`block truncate text-sm ${c.unread ? 'font-semibold text-ink-900' : 'text-ink-600'}`}>{c.last ? pick(c.last.text) : t('investor.room.empty')}</span>
                    </span>
                    {c.unread > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-emerald-600 px-1.5 text-xs font-semibold tabular-nums text-white" aria-label={t('investor.room.unread', { count: c.unread })}>{c.unread}</span>}
                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-400 flip-x md:hidden" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="hidden min-h-0 md:block">
            {current ? (
              <Conversation key={current} id={current} user={user} onRead={markRead} />
            ) : (
              <div className="grid h-full place-items-center p-6 text-center text-ink-600">
                <span><MessagesSquare className="mx-auto mb-2 h-8 w-8 text-navy-300" aria-hidden />{t('investor.room.pick')}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

export default function Portfolio() {
  const { t } = useTranslation()
  const { user } = useAuth()
  useTitle(t('pages.portfolio.title'))
  return (
    <>
      <div className="on-dark bg-navy-950 text-white">
        <div className="container-page py-10 md:py-14">
          <h1 className="text-3xl text-white md:text-4xl">{t('investor.portfolio.title')}</h1>
          <p className="mt-2 max-w-prose text-navy-200">{t('investor.portfolio.text', { name: user.fullName.split(' ')[0] })}</p>
        </div>
      </div>
      <div className="container-page space-y-14 py-10 md:space-y-20 md:py-14">
        <div className="grid gap-6 lg:grid-cols-2">
          <PersonalInfo />
          <TopFive />
        </div>
        <Reveal as="section" aria-labelledby="invest-title">
          <h2 id="invest-title" className="mb-4 text-2xl md:text-3xl">{t('investor.invest.title')}</h2>
          <Investments />
        </Reveal>
        <Reveal as="section" aria-labelledby="payouts-title">
          <Payouts />
        </Reveal>
        <InvestorPlan user={user} showCards={false} />
        <MessageRoom />
      </div>
    </>
  )
}
