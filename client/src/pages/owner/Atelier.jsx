import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LayoutGroup, motion } from 'framer-motion'
import {
  IdCard, ScrollText, FolderKanban, Trophy, Star, HandHeart, MessagesSquare, Gem,
  ShieldCheck, UserRound, FileCheck2, Lock, Handshake, Scale, Flag, CheckCircle2, Rocket, RotateCcw, Check, ArrowUpCircle, MessageCircle, PenLine, CreditCard } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useAsync, Skeleton, EmptyState, Modal, ProgressBar, StarRating } from '../../components/ui'
import ProjectLogo from '../../components/ProjectLogo'
import Avatar from '../../components/Avatar'
import PlanCards, { PlanBadge } from '../../components/Plans'
import Passport from '../../components/owner/Passport'
import MessageRoom from '../../components/owner/MessageRoom'
import ResubmitModal from '../../components/owner/ResubmitModal'
import VerificationTimeline from '../../components/VerificationTimeline'
import { verificationService } from '../../services/verificationService'
import { StatusPill, sectorLabel, useDocumentTitle } from '../../components/owner/kit'
import { usePlanSelect } from '../../components/owner/usePlanSelect'
import { projectService, statusGroup } from '../../services/projectService'
import { ratingService } from '../../services/ratingService'
import { interestService } from '../../services/interestService'
import { userService } from '../../services/userService'
import { effectivePlan, planById, feeFor, PLAN_PRICES_TND } from '../../services/planService'
import { paymentService } from '../../services/paymentService'
import { formatTND, formatCompactTND, formatDate, timeAgo, pick } from '../../services/format'

const SECTIONS = [
  ['passport', IdCard],
  ['charte', ScrollText],
  ['projets', FolderKanban],
  ['finances', Trophy],
  ['notes', Star],
  ['interets', HandHeart],
  ['messages', MessagesSquare],
  ['offre', Gem],
]

const RULES = [
  ['honest', Scale],
  ['identity', UserRound],
  ['documents', FileCheck2],
  ['privacy', Lock],
  ['respect', Handshake],
  ['promises', ShieldCheck],
  ['report', Flag],
]

function Card({ id, title, text, icon: Icon, className = '', children, action }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`scroll-mt-36 rounded-3xl border border-sand-200 bg-white p-5 sm:p-6 lg:scroll-mt-24 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sand-100 text-terracotta-600"><Icon className="h-5 w-5" aria-hidden /></span>
          <div>
            <h2 id={`${id}-title`} className="text-xl">{title}</h2>
            {text && <p className="mt-0.5 text-sm text-ink-600">{text}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function Charte() {
  const { t } = useTranslation()
  const { user, updateUser } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const accept = async () => {
    setBusy(true)
    try {
      updateUser(await userService.updateMe({ acceptRules: true }))
      toast(t('owner.charte.acceptedToast'), 'success')
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card id="charte" icon={ScrollText} title={t('owner.charte.title')} text={t('owner.charte.text')} className="lg:col-span-5 lg:row-span-2">
      <ol className="space-y-3">
        {RULES.map(([key, Icon]) => (
          <li key={key} className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-terracotta-50 text-terracotta-600"><Icon className="h-4 w-4" aria-hidden /></span>
            <div>
              <p className="font-semibold text-navy-900">{t(`owner.charte.rules.${key}.title`)}</p>
              <p className="text-sm text-ink-600">{t(`owner.charte.rules.${key}.text`)}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-5 border-t border-sand-200 pt-4">
        {user.acceptedRulesAt ? (
          <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 font-semibold text-emerald-700" role="status">
            <CheckCircle2 className="h-5 w-5" aria-hidden />
            {t('owner.charte.accepted', { date: formatDate(user.acceptedRulesAt) })}
          </motion.p>
        ) : (
          <button type="button" onClick={accept} disabled={busy} className="btn-owner w-full sm:w-auto">
            <Check className="h-4 w-4" aria-hidden />
            {busy ? t('owner.charte.accepting') : t('owner.charte.accept')}
          </button>
        )}
      </div>
    </Card>
  )
}

function Board({ projects, loading, onResubmit, onReload }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const cols = ['in_review', 'approved', 'rejected']
  return (
    <Card id="projets" icon={FolderKanban} title={t('owner.board.title')} text={t('owner.board.text')} className="lg:col-span-12">
      <LayoutGroup>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {cols.map((col) => {
            const items = (projects || []).filter((p) => statusGroup(p.status) === col)
            return (
              <div key={col} className="rounded-2xl bg-sand-50 p-3">
                <h3 className="mb-3 flex items-center justify-between px-1 text-sm font-semibold">
                  <StatusPill status={col} />
                  <span className="tabular-nums text-ink-500">{loading ? '' : items.length}</span>
                </h3>
                {loading ? (
                  <Skeleton className="h-24 w-full rounded-xl" />
                ) : items.length ? (
                  <ul className="space-y-2">
                    {items.map((p) => (
                      <motion.li layout layoutId={`board-${p.id}`} key={p.id} transition={{ duration: 0.28 }} className="rounded-xl bg-white p-3 ring-1 ring-sand-200">
                        <Link to={`/owner/projects/${p.id}`} className="flex items-center gap-3 rounded-lg">
                          <ProjectLogo project={p} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-navy-900">{p.name}</p>
                            <p className="truncate text-xs text-ink-600">{sectorLabel(p.sector)}</p>
                            <p className="truncate text-xs tabular-nums text-ink-500">{t('owner.board.needed', { amount: formatCompactTND(p.amountNeeded) })}</p>
                          </div>
                        </Link>
                        {p.status !== statusGroup(p.status) && <StatusPill status={p.status} className="mt-2" />}
                        {p.status === 'draft' && (
                          <div className="mt-3 rounded-lg bg-sand-50 p-2.5 text-sm ring-1 ring-sand-200">
                            <p className="text-ink-700">{t('owner.board.draftNote')}</p>
                            <button type="button" onClick={() => projectService.submit(p.id).then(onReload, () => {})} className="btn-owner mt-2 min-h-[40px] w-full px-3">
                              <Rocket className="h-4 w-4" aria-hidden />
                              {t('owner.board.submit')}
                            </button>
                          </div>
                        )}
                        {p.status === 'approved' && !p.identityConfirmedAt && (
                          <div className="mt-3 rounded-lg bg-gold-50 p-2.5 text-sm ring-1 ring-gold-200">
                            <p className="text-sand-900">{t('owner.board.identityPending')}</p>
                          </div>
                        )}
                        {p.status === 'approved' && p.identityConfirmedAt && !p.feePaidAt && (
                          <div className="mt-3 rounded-lg bg-emerald-50 p-2.5 text-sm ring-1 ring-emerald-200">
                            <p className="text-ink-700">{t('owner.board.feeDue')}</p>
                            <button type="button" onClick={() => paymentService.payProjectFee(p.id).catch(() => {})} className="btn-owner mt-2 min-h-[40px] w-full px-3">
                              <CreditCard className="h-4 w-4" aria-hidden />
                              {t('owner.board.payFeeAmount', { amount: formatTND(feeFor(p.amountNeeded).fee, { decimals: 0 }) })}
                            </button>
                          </div>
                        )}
                        {p.status === 'changes_requested' && (
                          <div className="mt-3 rounded-lg bg-gold-50 p-2.5 text-sm ring-1 ring-gold-200">
                            <p className="font-medium text-sand-900">{t('owner.board.changes')}</p>
                            {p.review?.note && <p className="mt-0.5 text-sand-900">{p.review.note}</p>}
                            <p className="mt-0.5 text-xs text-sand-900">{(p.review?.requestedChanges || []).map((f) => t(`shared.verify.fields.${f}`)).join(', ')}</p>
                            <button type="button" onClick={() => onResubmit(p)} className="btn mt-2 min-h-[40px] w-full bg-white px-3 text-navy-900 ring-1 ring-gold-300 hover:bg-gold-100">
                              <PenLine className="h-4 w-4" aria-hidden />
                              {t('owner.board.fix')}
                            </button>
                          </div>
                        )}
                        {p.status === 'rejected' && (
                          <div className="mt-3 rounded-lg bg-terracotta-50 p-2.5 text-sm">
                            <p className="font-medium text-terracotta-800">{t('owner.board.reason')}</p>
                            <p className="mt-0.5 text-terracotta-900">{pick(p.rejectionReason)}</p>
                            <button type="button" onClick={() => onResubmit(p)} className="btn mt-2 min-h-[40px] w-full bg-white px-3 text-terracotta-700 ring-1 ring-terracotta-200 hover:bg-terracotta-100">
                              <RotateCcw className="h-4 w-4" aria-hidden />
                              {t('owner.board.resubmit')}
                            </button>
                          </div>
                        )}
                      </motion.li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-1 py-4 text-sm text-ink-500">{t(`owner.board.columnEmpty.${col}`)}</p>
                )}
              </div>
            )
          })}
          {user.acceptedRulesAt ? (
            <Link to="/owner/launch?step=1" className="group flex min-h-[160px] flex-col items-start justify-end gap-2 rounded-2xl border-2 border-dashed border-terracotta-300 bg-terracotta-50 p-5 transition-colors hover:border-terracotta-500 hover:bg-terracotta-100">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-terracotta-600 text-white transition-transform duration-200 group-hover:-translate-y-0.5"><Rocket className="h-6 w-6" aria-hidden /></span>
              <span className="text-lg font-semibold text-navy-900">{t('owner.board.launchTile')}</span>
              <span className="text-sm text-ink-600">{t('owner.board.launchTileText')}</span>
            </Link>
          ) : (
            <div className="flex min-h-[160px] flex-col items-start justify-end gap-2 rounded-2xl border-2 border-dashed border-ink-200 bg-ink-50 p-5">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-200 text-ink-700"><Lock className="h-6 w-6" aria-hidden /></span>
              <span className="text-lg font-semibold text-navy-900">{t('owner.board.lockedTile')}</span>
              <span className="text-sm text-ink-600">{t('owner.board.lockedTileText')}</span>
              <a href="#charte" className="btn-outline mt-1">{t('owner.board.lockedTileLink')}</a>
            </div>
          )}
        </div>
      </LayoutGroup>
    </Card>
  )
}

function Trophies({ projects, loading }) {
  const { t } = useTranslation()
  const funded = (projects || []).filter((p) => p.investments?.length)
  return (
    <Card id="finances" icon={Trophy} title={t('owner.trophies.title')} text={t('owner.trophies.text')} className="lg:col-span-7">
      {loading ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : funded.length ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {funded.map((p) => {
            const investors = new Set(p.investments.map((i) => i.investorId)).size
            const timeline = [...p.investments].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 4)
            return (
              <li key={p.id} className="relative overflow-hidden rounded-2xl bg-navy-900 p-4 text-white on-dark">
                <span className="absolute -end-3 -top-3 h-16 w-16 rounded-full bg-gold-400/20" aria-hidden="true" />
                <div className="flex items-center gap-3">
                  <ProjectLogo project={p} size="sm" />
                  <Link to={`/owner/projects/${p.id}`} className="min-w-0 truncate font-semibold text-white hover:underline">{p.name}</Link>
                  <Trophy className="ms-auto h-5 w-5 shrink-0 text-gold-400" aria-hidden />
                </div>
                <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
                  <span className="text-2xl font-bold tabular-nums text-gold-300">{formatTND(p.amountRaised)}</span>
                  <span className="text-sm text-navy-200">{t('owner.trophies.raised')} {t('owner.trophies.of', { amount: formatCompactTND(p.amountNeeded) })}</span>
                </p>
                <div className="mt-2"><ProgressBar value={p.amountRaised} max={p.amountNeeded} tone="gold" label={p.name} /></div>
                <p className="mt-2 text-sm text-navy-200">{t('owner.trophies.investors', { count: investors })}</p>
                <h3 className="sr-only">{t('owner.trophies.timeline')}</h3>
                <ol className="mt-3 space-y-2 border-s border-navy-700 ps-4">
                  {timeline.map((inv, i) => (
                    <li key={i} className="relative text-sm">
                      <span className="absolute -start-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-navy-900" aria-hidden="true" />
                      <span className="font-medium text-white">{inv.investorName || t('owner.trophies.unknownInvestor')}</span>
                      <span className="block text-xs text-navy-200">
                        <span className="tabular-nums">{formatTND(inv.amount)}</span>, {formatDate(inv.date)}
                      </span>
                    </li>
                  ))}
                </ol>
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState icon={Trophy} title={t('owner.trophies.emptyTitle')} text={t('owner.trophies.emptyText')} />
      )}
    </Card>
  )
}

function Ratings({ data, loading, projects }) {
  const { t } = useTranslation()
  const nameOf = (id) => projects?.find((p) => p.id === id)?.name || ''
  return (
    <Card id="notes" icon={Star} title={t('owner.ratings.title')} className="lg:col-span-5">
      {loading ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : data?.count ? (
        <>
          <div className="flex items-center gap-4">
            <p className="text-5xl font-bold tabular-nums text-navy-900">{Number(data.average).toFixed(1)}</p>
            <div>
              <StarRating value={data.average} />
              <p className="text-sm text-ink-600">{t('owner.ratings.count', { count: data.count })}</p>
            </div>
          </div>
          <ul className="mt-4 space-y-1.5" aria-label={t('owner.ratings.histogram')}>
            {[5, 4, 3, 2, 1].map((s) => {
              const n = data.histogram[s] || 0
              const pct = data.count ? (n / data.count) * 100 : 0
              return (
                <li key={s} className="flex items-center gap-2 text-sm" aria-label={t('owner.ratings.starsRow', { stars: s, count: n })}>
                  <span className="w-3 tabular-nums text-ink-600" aria-hidden="true">{s}</span>
                  <Star className="h-3.5 w-3.5 fill-gold-400 stroke-gold-500" aria-hidden />
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100" aria-hidden="true">
                    <motion.span className="block h-full rounded-full bg-gold-400" initial={{ width: 0 }} whileInView={{ width: `${pct}%` }} viewport={{ once: true }} transition={{ duration: 0.5, delay: (5 - s) * 0.05 }} />
                  </span>
                  <span className="w-8 text-end tabular-nums text-ink-500" aria-hidden="true">{n}</span>
                </li>
              )
            })}
          </ul>
          {data.feedback?.length > 0 && (
            <>
              <h3 className="mt-5 text-base">{t('owner.ratings.latest')}</h3>
              <ul className="mt-2 space-y-2">
                {data.feedback.slice(0, 3).map((f) => (
                  <li key={f.id || `${f.projectId}-${f.at}`} className="rounded-xl bg-sand-50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <StarRating value={f.stars} size="sm" />
                      <span className="text-xs text-ink-500">{timeAgo(f.at)}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-ink-800">{pick(f.comment)}</p>
                    <p className="mt-1 text-xs text-ink-600">
                      {f.investorName} {nameOf(f.projectId) && t('owner.ratings.on', { project: nameOf(f.projectId) })}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : (
        <EmptyState icon={Star} title={t('owner.ratings.emptyTitle')} text={t('owner.ratings.emptyText')} />
      )}
    </Card>
  )
}

function Interests({ interests, onAccepted }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { data, loading, setData } = interests
  const [busy, setBusy] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [conversations, setConversations] = useState({})

  const respond = async (interest, accept) => {
    setBusy(interest.id)
    try {
      const { conversationId } = await interestService.respond(interest, accept)
      setData((list) => list.map((i) => (i.id === interest.id ? { ...i, status: accept ? 'accepted' : 'declined' } : i)))
      if (accept) {
        setConversations((c) => ({ ...c, [interest.id]: conversationId }))
        toast(t('owner.interests.accepted'), 'success')
        onAccepted()
      } else toast(t('owner.interests.declined'), 'info')
    } finally {
      setBusy(null)
      setConfirm(null)
    }
  }

  return (
    <Card id="interets" icon={HandHeart} title={t('owner.interests.title')} text={t('owner.interests.text')} className="lg:col-span-7">
      {loading ? (
        <Skeleton className="h-32 w-full rounded-2xl" />
      ) : data?.length ? (
        <ul className="space-y-3">
          {data.map((i) => (
            <motion.li layout key={i.id} className={`rounded-2xl p-4 ring-1 ${i.status === 'pending' ? 'bg-white ring-terracotta-200' : 'bg-sand-50 ring-sand-200'}`}>
              <div className="flex items-start gap-3">
                <Avatar name={i.investor?.name || ''} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-navy-900">{i.investor?.name}</p>
                  <p className="text-sm text-ink-600">
                    {i.investor?.organization} {i.project && t('owner.interests.for', { project: i.project.name })}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-500">{timeAgo(i.at)}</p>
                </div>
                {i.status !== 'pending' && (
                  <span className={`pill shrink-0 ${i.status === 'accepted' ? 'bg-emerald-100 text-emerald-800' : 'bg-ink-100 text-ink-700'}`}>{t(`owner.interests.status.${i.status}`)}</span>
                )}
              </div>
              {pick(i.message) && <p className="mt-3 rounded-xl bg-sand-50 p-3 text-sm text-ink-800">{pick(i.message)}</p>}
              {i.status === 'pending' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={busy === i.id} onClick={() => respond(i, true)} className="btn-invest">
                    <Check className="h-4 w-4" aria-hidden />
                    {t('owner.interests.accept')}
                  </button>
                  <button type="button" disabled={busy === i.id} onClick={() => setConfirm(i)} className="btn-outline">{t('owner.interests.decline')}</button>
                </div>
              )}
              {i.status === 'accepted' && conversations[i.id] && (
                <Link to={`/messages/${conversations[i.id]}`} className="btn-invest mt-3">
                  <MessageCircle className="h-4 w-4" aria-hidden />
                  {t('owner.interests.openConversation')}
                </Link>
              )}
            </motion.li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={HandHeart} title={t('owner.interests.emptyTitle')} text={t('owner.interests.emptyText')} />
      )}

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={confirm ? t('owner.interests.confirmTitle', { name: confirm.investor?.name }) : ''}>
        {confirm && (
          <>
            <p className="text-ink-700">{t('owner.interests.confirmText', { name: confirm.investor?.name, project: confirm.project?.name })}</p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setConfirm(null)} className="btn-ghost">{t('owner.interests.keep')}</button>
              <button type="button" disabled={busy === confirm.id} onClick={() => respond(confirm, false)} className="btn bg-terracotta-600 text-white hover:bg-terracotta-700">{t('owner.interests.confirmDecline')}</button>
            </div>
          </>
        )}
      </Modal>
    </Card>
  )
}

function MyPlan() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const { select, busy } = usePlanSelect(() => setOpen(false))
  const planId = effectivePlan(user)
  const plan = planById(planId)
  const benefits = [
    t('ui.plans.features.commission', { value: plan.commissionPct }),
    t('ui.plans.features.reviewSlots', { value: plan.reviewSlots || t('ui.plans.unlimited') }),
    t(`ui.plans.features.stats.${plan.stats}`),
    t('ui.plans.features.newsletter'),
  ]
  return (
    <Card id="offre" icon={Gem} title={t('owner.myPlan.title')} className="lg:col-span-12">
      <div className="grid gap-6 md:grid-cols-[1fr_1fr_auto] md:items-center">
        <div>
          <PlanBadge plan={planId} className="text-sm" />
          <p className="mt-2 text-sm text-ink-600">{t(`ui.plans.${planId}.pitch`)}</p>
          <ul className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
            {benefits.map((b) => (
              <li key={b} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />{b}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl bg-sand-50 p-4">
          <p className="text-sm text-ink-600">{t('owner.myPlan.fee')}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <span className="text-3xl font-bold tabular-nums text-navy-900">{PLAN_PRICES_TND[planId] ? t('ui.plans.perMonth', { amount: formatTND(PLAN_PRICES_TND[planId]) }) : t('ui.plans.free')}</span>
          </p>
          <p className="mt-1 text-sm font-medium text-emerald-700">{t('ui.plans.features.commission', { value: plan.commissionPct })}</p>
          <p className="mt-1 text-xs text-ink-600">{t('ui.fee.rule')}</p>
          {user.planExpiresAt && planId !== 'basic' && <p className="mt-1 text-xs text-ink-600">{t('shared.settings.plan.until', { date: new Date(user.planExpiresAt).toLocaleDateString() })}</p>}
        </div>
        {planId === 'proplus' ? (
          <p className="text-sm text-ink-600">{t('owner.myPlan.top')}</p>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className="btn-owner">
            <ArrowUpCircle className="h-4 w-4" aria-hidden />
            {t('owner.myPlan.upgrade')}
          </button>
        )}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title={t('owner.myPlan.modalTitle')} wide>
        <PlanCards currentPlan={planId} onSelect={select} busy={busy} />
      </Modal>
    </Card>
  )
}

export default function Atelier() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { hash } = useLocation()
  useDocumentTitle(t('owner.titles.atelier'))

  const projects = useAsync(() => projectService.byOwner(user.email), [user.email])
  const ratings = useAsync(() => ratingService.receivedBy(user.email), [user.email])
  const interests = useAsync(() => interestService.forOwner(user.email), [user.email])
  const verification = useAsync(() => (user.verificationStatus === 'verified' ? Promise.resolve(null) : verificationService.myVerification()), [user.verificationStatus])
  const [unlocked, setUnlocked] = useState(false)
  useEffect(() => {
    interestService.hasAccepted(user).then(setUnlocked, () => {})
  }, [user])
  const [resubmit, setResubmit] = useState(null)

  // Deep links (#charte, #projets...) once the cards are in the page.
  useEffect(() => {
    if (!hash) return
    const id = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
    return () => clearTimeout(id)
  }, [hash])

  return (
    <div className="pb-24 md:pb-12">
      <header className="container-page pb-4 pt-8 md:pt-12">
        <h1 className="text-3xl md:text-4xl">{t('owner.atelier.title')}</h1>
        <p className="mt-1.5 text-ink-600">{t('owner.atelier.intro')}</p>
      </header>

      <nav aria-label={t('owner.atelier.menu')} className="sticky top-16 z-30 border-y border-sand-200 bg-sand-50/95 backdrop-blur lg:hidden">
        <ul className="container-page flex gap-2 overflow-x-auto py-2 [scrollbar-width:none]">
          {SECTIONS.map(([id, Icon]) => (
            <li key={id} className="shrink-0">
              <a href={`#${id}`} className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ring-1 transition-colors ${hash === `#${id}` ? 'bg-terracotta-600 text-white ring-terracotta-600' : 'bg-white text-navy-900 ring-sand-200 hover:bg-sand-100'}`}>
                <Icon className="h-4 w-4" aria-hidden />
                {t(`owner.atelier.sections.${id}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="container-page mt-4 grid gap-4 lg:grid-cols-12 lg:gap-5">
        {user.verificationStatus !== 'verified' && (
          <Card id="verification" icon={ShieldCheck} title={t('shared.verify.atelierTitle')} text={t('shared.verify.atelierText')} className="lg:col-span-12">
            {verification.loading && !verification.data ? <Skeleton className="h-20 w-full" /> : <VerificationTimeline data={verification.data} />}
          </Card>
        )}
        <section id="passport" aria-label={t('owner.passport.title')} className="scroll-mt-36 lg:col-span-7 lg:row-span-2 lg:scroll-mt-24">
          <Passport rating={ratings.data} />
        </section>
        <Charte />
        <Board projects={projects.data} loading={projects.loading} onResubmit={setResubmit} onReload={projects.reload} />
        <Trophies projects={projects.data} loading={projects.loading} />
        <Ratings data={ratings.data} loading={ratings.loading} projects={projects.data} />
        <Interests interests={interests} onAccepted={() => setUnlocked(true)} />
        <Card id="messages" icon={MessagesSquare} title={t('owner.room.title')} className="lg:col-span-5">
          <MessageRoom unlocked={unlocked} />
        </Card>
        <MyPlan />
      </div>

      <ResubmitModal project={resubmit} open={!!resubmit} onClose={() => setResubmit(null)} onDone={projects.reload} />
    </div>
  )
}
