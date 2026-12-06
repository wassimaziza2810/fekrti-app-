import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ShieldOff, SearchX, Heart, Star, FileText, MapPin, Tag, CalendarDays, RotateCcw, Clock3, HandHeart, Lock } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useAsync, Skeleton, EmptyState, ProgressBar, StarRating } from '../../components/ui'
import ProjectLogo, { ProjectCover } from '../../components/ProjectLogo'
import Avatar from '../../components/Avatar'
import ResubmitModal from '../../components/owner/ResubmitModal'
import { StatusPill, sectorLabel, governorateLabel, useDocumentTitle } from '../../components/owner/kit'
import { projectService, referenceData } from '../../services/projectService'
import { interestService } from '../../services/interestService'
import FeeReceipt from '../../components/FeeReceipt'
import { ConfirmInvestments } from '../../components/Investments'
import { paymentService } from '../../services/paymentService'
import { effectivePlan } from '../../services/planService'
import { formatTND, formatDate, timeAgo, pick } from '../../services/format'

function Block({ title, icon: Icon, children, className = '' }) {
  return (
    <section className={`rounded-3xl border border-sand-200 bg-white p-5 sm:p-6 ${className}`}>
      <h2 className="mb-4 flex items-center gap-2 text-lg">
        {Icon && <Icon className="h-5 w-5 text-terracotta-600" aria-hidden />}
        {title}
      </h2>
      {children}
    </section>
  )
}

export default function OwnerProject() {
  const { id } = useParams()
  const { t } = useTranslation()
  const { user } = useAuth()
  const project = useAsync(() => projectService.getById(id), [id])
  const interests = useAsync(() => interestService.forOwner(user.email).then((list) => list.filter((i) => i.projectId === id)), [id, user.email])
  const [editing, setEditing] = useState(false)
  const p = project.data
  useDocumentTitle(p ? t('owner.titles.project', { name: p.name }) : t('owner.titles.atelier'))

  const back = (
    <Link to="/owner/profile#projets" className="btn-ghost -ms-3">
      <ChevronLeft className="h-4 w-4 flip-x" aria-hidden />
      {t('owner.project.back')}
    </Link>
  )

  if (project.loading)
    return (
      <div className="container-page space-y-4 py-8">
        <Skeleton className="h-44 w-full rounded-3xl" />
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-40 w-full rounded-3xl" />
      </div>
    )

  if (!p || p.ownerEmail !== user.email)
    return (
      <section className="container-page py-10 md:py-16">
        {back}
        <div className="mt-4 max-w-xl">
          <EmptyState
            icon={p ? ShieldOff : SearchX}
            title={p ? t('owner.project.forbiddenTitle') : t('owner.project.notFoundTitle')}
            text={p ? t('owner.project.forbiddenText') : t('owner.project.notFoundText')}
            action={t('owner.project.back')}
            to="/owner/profile#projets"
          />
        </div>
      </section>
    )

  const pct = p.amountNeeded ? Math.round((p.amountRaised / p.amountNeeded) * 100) : 0
  const timeline = [...(p.investments || [])].sort((a, b) => new Date(b.date) - new Date(a.date))
  const stage = pick(referenceData.STAGES.find((s) => s.id === p.stage)?.label)

  return (
    <div className="pb-24 md:pb-12">
      <div className="container-page pt-4">{back}</div>
      <div className="container-page mt-2">
        <div className="relative overflow-hidden rounded-3xl">
          <ProjectCover project={p} className="h-36 md:h-48" />
        </div>
        <div className="-mt-10 flex flex-col gap-4 px-2 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div className="flex items-end gap-4">
            <ProjectLogo project={p} size="xl" className="shadow-lg ring-4 ring-sand-50" />
            <div className="min-w-0 pb-1">
              <StatusPill status={p.status} />
              <h1 className="mt-1.5 text-3xl md:text-4xl">{p.name}</h1>
            </div>
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 pb-1 text-sm text-ink-600">
            <li className="inline-flex items-center gap-1.5"><Tag className="h-4 w-4" aria-hidden />{sectorLabel(p.sector)}</li>
            <li className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" aria-hidden />{governorateLabel(p.governorate)}</li>
            {p.createdAt && <li className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4" aria-hidden />{t('owner.project.createdAt', { date: formatDate(p.createdAt) })}</li>}
          </ul>
        </div>
        {pick(p.tagline) && <p className="mt-4 max-w-prose px-2 text-lg text-ink-700 sm:px-6">{pick(p.tagline)}</p>}
      </div>

      <div className="container-page mt-8 grid gap-4 lg:grid-cols-3 lg:gap-5">
        {p.status === 'rejected' && (
          <section className="rounded-3xl border border-terracotta-200 bg-terracotta-50 p-5 sm:p-6 lg:col-span-3">
            <h2 className="text-lg text-terracotta-900">{t('owner.project.rejected')}</h2>
            <p className="mt-1 text-terracotta-900">{pick(p.rejectionReason)}</p>
            <button type="button" onClick={() => setEditing(true)} className="btn-owner mt-4">
              <RotateCcw className="h-4 w-4" aria-hidden />
              {t('owner.board.resubmit')}
            </button>
          </section>
        )}
        {p.status === 'changes_requested' && (
          <section className="rounded-3xl border border-gold-300 bg-gold-50 p-5 sm:p-6 lg:col-span-3">
            <h2 className="text-lg text-sand-900">{t('owner.project.changesTitle')}</h2>
            {p.review?.note && <p className="mt-1 text-sand-900">{t('shared.verify.decisionNote', { note: p.review.note })}</p>}
            <p className="mt-1 text-sm text-sand-900">{t('shared.verify.toFix')}: {(p.review?.requestedChanges || []).map((f) => t(`shared.verify.fields.${f}`)).join(', ')}</p>
            <button type="button" onClick={() => setEditing(true)} className="btn-owner mt-4">
              <RotateCcw className="h-4 w-4" aria-hidden />
              {t('owner.board.fix')}
            </button>
          </section>
        )}
        {p.status === 'draft' && (
          <section className="rounded-3xl border border-sand-300 bg-sand-50 p-5 sm:p-6 lg:col-span-3">
            <h2 className="text-lg">{t('owner.project.draftTitle')}</h2>
            <p className="mt-1 text-ink-700">{t('owner.board.draftNote')}</p>
            <div className="mt-3 max-w-md"><FeeReceipt amount={p.amountNeeded} plan={effectivePlan(user)} /></div>
            <button type="button" onClick={() => paymentService.payProjectFee(p.id).catch(() => {})} className="btn-owner mt-4">{t('owner.board.payFee')}</button>
          </section>
        )}
        {['submitted', 'in_review'].includes(p.status) && (
          <p className="flex items-start gap-2 rounded-3xl bg-gold-100 p-4 text-sand-900 lg:col-span-3">
            <Clock3 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            {t('owner.project.pendingNote')}
          </p>
        )}
        {p.status === 'unfunded' && <p className="rounded-3xl bg-ink-100 p-4 text-ink-800 lg:col-span-3">{t('owner.project.unfundedNote')}</p>}
        {p.status === 'approved' && <ConfirmInvestments projectId={p.id} onDone={project.reload} />}

        <Block title={t('owner.project.funding')} className="lg:col-span-2">
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-3xl font-bold tabular-nums text-navy-900">{formatTND(p.amountRaised)}</span>
            <span className="text-ink-600">{t('owner.trophies.raised')} {t('owner.trophies.of', { amount: formatTND(p.amountNeeded) })}</span>
          </p>
          <div className="mt-3"><ProgressBar value={p.amountRaised} max={p.amountNeeded} tone="emerald" label={t('owner.project.percent', { value: pct })} /></div>
          <p className="mt-2 text-sm text-ink-600">{t('owner.project.percent', { value: pct })}</p>
          <div className="mt-5 flex flex-wrap gap-6 border-t border-sand-200 pt-4">
            <p className="inline-flex items-center gap-2 text-navy-900">
              <Heart className="h-5 w-5 fill-terracotta-600 stroke-terracotta-600" aria-hidden />
              <span className="font-semibold">{t('owner.project.likes', { count: p.likes })}</span>
            </p>
            <div className="inline-flex items-center gap-2">
              <span className="sr-only">{t('owner.project.ratings')}</span>
              <StarRating value={p.ratingAvg || 0} size="sm" />
              <span className="font-semibold tabular-nums text-navy-900">{p.ratingCount ? Number(p.ratingAvg).toFixed(1) : '—'}</span>
              <span className="text-sm text-ink-600">{t('owner.ratings.count', { count: p.ratingCount || 0 })}</span>
            </div>
          </div>
        </Block>

        <Block title={t('owner.project.ratings')} icon={Star}>
          <ul className="space-y-1.5" aria-label={t('owner.ratings.histogram')}>
            {[5, 4, 3, 2, 1].map((s) => {
              const n = p.ratings?.[s] || 0
              return (
                <li key={s} className="flex items-center gap-2 text-sm" aria-label={t('owner.ratings.starsRow', { stars: s, count: n })}>
                  <span className="w-3 tabular-nums text-ink-600" aria-hidden="true">{s}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100" aria-hidden="true">
                    <span className="block h-full rounded-full bg-gold-400" style={{ width: `${p.ratingCount ? (n / p.ratingCount) * 100 : 0}%` }} />
                  </span>
                  <span className="w-8 text-end tabular-nums text-ink-500" aria-hidden="true">{n}</span>
                </li>
              )
            })}
          </ul>
        </Block>

        <Block title={t('owner.project.pitch')} className="lg:col-span-2">
          <p className="whitespace-pre-line text-ink-800">{pick(p.pitch)}</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {['problem', 'solution', 'useOfFunds'].map((k) => pick(p[k]) && (
              <div key={k} className={k === 'useOfFunds' ? 'sm:col-span-2' : ''}>
                <h3 className="text-base">{t(`owner.project.${k}`)}</h3>
                <p className="mt-1 text-sm text-ink-700">{pick(p[k])}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 flex flex-wrap gap-2 text-xs">
            {stage && <span className="pill bg-sand-100 text-sand-900">{stage}</span>}
            {p.rne && <span className="pill bg-ink-100 text-ink-700" dir="ltr">{t('owner.project.rne', { rne: p.rne })}</span>}
          </p>
        </Block>

        <Block title={t('owner.project.team')}>
          <ul className="space-y-3">
            {(p.team || []).map((m) => (
              <li key={m.name} className="flex items-center gap-3">
                <Avatar name={m.name} size="sm" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-navy-900">{m.name}</p>
                  <p className="truncate text-sm text-ink-600">{pick(m.role)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Block>

        <Block title={t('owner.project.investments')} className="lg:col-span-2">
          {timeline.length ? (
            <ol className="space-y-3 border-s-2 border-sand-200 ps-5">
              {timeline.map((inv, i) => (
                <li key={i} className="relative">
                  <span className="absolute -start-[27px] top-1.5 h-3 w-3 rounded-full bg-emerald-500 ring-4 ring-white" aria-hidden="true" />
                  <p className="font-semibold text-navy-900">{inv.investorName || t('owner.trophies.unknownInvestor')}</p>
                  <p className="text-sm text-ink-600"><span className="font-semibold tabular-nums text-emerald-700">{formatTND(inv.amount)}</span>, {formatDate(inv.date)}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-600">{t('owner.project.noInvestments')}</p>
          )}
        </Block>

        <Block title={t('owner.project.documents')} icon={Lock}>
          {p.documents?.length ? (
            <ul className="space-y-2">
              {p.documents.map((d) => (
                <li key={d.name} className="flex items-center gap-3 rounded-xl bg-sand-50 p-3">
                  <FileText className="h-5 w-5 shrink-0 text-terracotta-600" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-navy-900">{d.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-ink-500">{d.size}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-600">{t('owner.project.noDocuments')}</p>
          )}
          <p className="mt-3 text-xs text-ink-500">{t('owner.project.documentsNote')}</p>
        </Block>

        <Block title={t('owner.project.interests')} icon={HandHeart} className="lg:col-span-3">
          {interests.loading ? (
            <Skeleton className="h-20 w-full rounded-2xl" />
          ) : interests.data?.length ? (
            <>
              <ul className="grid gap-3 md:grid-cols-2">
                {interests.data.map((i) => (
                  <li key={i.id} className="flex items-start gap-3 rounded-2xl bg-sand-50 p-4">
                    <Avatar name={i.investor?.name || ''} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-navy-900">{i.investor?.name}</span>
                        <span className={`pill ${i.status === 'accepted' ? 'bg-emerald-100 text-emerald-800' : i.status === 'declined' ? 'bg-ink-100 text-ink-700' : 'bg-gold-100 text-sand-900'}`}>{t(`owner.interests.status.${i.status}`)}</span>
                      </p>
                      <p className="flex flex-wrap gap-x-3 text-xs text-ink-500"><span>{i.investor?.organization}</span><span>{timeAgo(i.at)}</span></p>
                      {pick(i.message) && <p className="mt-1.5 line-clamp-3 text-sm text-ink-700">{pick(i.message)}</p>}
                    </div>
                  </li>
                ))}
              </ul>
              {interests.data.some((i) => i.status === 'pending') && (
                <Link to="/owner/profile#interets" className="btn-owner mt-4">{t('owner.project.answer')}</Link>
              )}
            </>
          ) : (
            <p className="text-sm text-ink-600">{t('owner.project.noInterests')}</p>
          )}
        </Block>
      </div>

      <ResubmitModal project={p} open={editing} onClose={() => setEditing(false)} onDone={project.reload} />
    </div>
  )
}
