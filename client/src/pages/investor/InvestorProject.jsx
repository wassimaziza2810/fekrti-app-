import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { ArrowLeft, Flag, FileText, Download, Lock, Users, Layers, BadgeInfo, SearchX } from 'lucide-react'
import { useAsync, Skeleton, EmptyState, Modal, LikeButton, StarRating, ProgressBar, Reveal } from '../../components/ui'
import ProjectLogo, { ProjectCover } from '../../components/ProjectLogo'
import Avatar from '../../components/Avatar'
import { useToast } from '../../context/ToastContext'
import { projectService } from '../../services/projectService'
import { pick, formatTND } from '../../services/format'
import { FundButton, FundModal } from '../../components/Investments'
import { Khatam, ProjectTags, InterestAction, useProjectActions, useTitle } from '../../components/investor/shared'

const REASONS = ['misleading', 'duplicate', 'inappropriate', 'fraud']

function ReportModal({ open, onClose, project }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ defaultValues: { reason: '', details: '' } })
  const close = () => (reset(), onClose())
  const onSubmit = ({ reason, details }) =>
    projectService.report(project.id, reason, details.trim()).then(() => {
      toast(t('investor.report.sent'), 'success')
      close()
    })
  return (
    <Modal open={open} onClose={close} title={t('investor.report.title', { name: project.name })}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <fieldset aria-describedby={errors.reason ? 'reason-error' : undefined}>
          <legend className="label">{t('investor.report.reasonLabel')}</legend>
          <div className="space-y-2">
            {REASONS.map((r) => (
              <label key={r} className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-navy-900/15 p-3 has-[:checked]:border-navy-700 has-[:checked]:bg-navy-50">
                <input type="radio" value={r} {...register('reason', { required: true })} className="mt-1 h-4 w-4 accent-navy-700" />
                <span>
                  <span className="block text-sm font-semibold text-navy-900">{t(`investor.report.reasons.${r}.label`)}</span>
                  <span className="block text-xs text-ink-600">{t(`investor.report.reasons.${r}.hint`)}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.reason && <p id="reason-error" className="field-error">{t('investor.report.reasonError')}</p>}
        </fieldset>
        <div>
          <label htmlFor="report-details" className="label">{t('investor.report.detailsLabel')}</label>
          <textarea
            id="report-details"
            rows={4}
            className={`input py-2.5 ${errors.details ? 'input-error' : ''}`}
            placeholder={t('investor.report.detailsPlaceholder')}
            aria-invalid={!!errors.details}
            aria-describedby={errors.details ? 'details-error' : undefined}
            {...register('details', { required: true, validate: (v) => v.trim().length >= 10 })}
          />
          {errors.details && <p id="details-error" className="field-error">{t('investor.report.detailsError')}</p>}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={close} className="btn-ghost">{t('investor.cancel')}</button>
          <button type="submit" disabled={isSubmitting} className="btn bg-terracotta-600 text-white hover:bg-terracotta-700">
            <Flag className="h-4 w-4" aria-hidden />
            {isSubmitting ? t('investor.report.sending') : t('investor.report.submit')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function Documents({ project, status }) {
  const { t } = useTranslation()
  const toast = useToast()
  const docs = project.documents || []
  const unlocked = status === 'accepted'
  const list = (
    <ul className="divide-y divide-navy-900/15">
      {docs.map((d) => (
        <li key={d.name} className="flex items-center gap-3 py-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-navy-50 text-navy-700"><FileText className="h-5 w-5" aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-navy-900">{d.name}</span>
            <span className="block text-xs tabular-nums text-ink-500">{d.size}</span>
          </span>
          {unlocked && (
            <button type="button" onClick={() => toast(t('investor.docs.soon'), 'info')} className="icon-btn text-navy-900 hover:bg-navy-50" aria-label={t('investor.docs.download', { name: d.name })}>
              <Download className="h-5 w-5" aria-hidden />
            </button>
          )}
        </li>
      ))}
    </ul>
  )
  return (
    <section aria-labelledby="docs-title" className="rounded-xl border border-navy-100 bg-white p-5">
      <h2 id="docs-title" className="text-xl">{t('investor.docs.title')}</h2>
      {!docs.length ? (
        <p className="mt-2 text-sm text-ink-600">{t('investor.docs.none')}</p>
      ) : unlocked ? (
        <>
          <p className="mt-1 text-sm text-emerald-700">{t('investor.docs.unlocked')}</p>
          {list}
        </>
      ) : (
        <div className="relative mt-3">
          <div className="pointer-events-none select-none blur-sm" aria-hidden="true">{list}</div>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/60 p-4 text-center">
            <span className="relative grid place-items-center">
              <Khatam className="h-14 w-14 fill-navy-900" />
              <Lock className="absolute h-5 w-5 text-white" aria-hidden />
            </span>
            <p className="font-semibold text-navy-900">{t('investor.docs.locked', { count: docs.length })}</p>
            <p className="max-w-xs text-sm text-ink-600">{t(`investor.docs.lockedHint.${status}`)}</p>
          </div>
        </div>
      )}
    </section>
  )
}

function Ratings({ actions, name }) {
  const { t } = useTranslation()
  const max = Math.max(1, ...[1, 2, 3, 4, 5].map((k) => actions.ratings[k] || 0))
  return (
    <section aria-labelledby="ratings-title" className="rounded-xl border border-navy-100 bg-white p-5">
      <h2 id="ratings-title" className="text-xl">{t('investor.ratings.title')}</h2>
      <div className="mt-4 flex items-center gap-4">
        <p className="text-4xl font-semibold tabular-nums text-navy-900">{actions.average ? actions.average.toFixed(1) : '–'}</p>
        <div>
          <StarRating value={actions.average} size="sm" />
          <p className="text-xs tabular-nums text-ink-600">{t('investor.card.avg', { count: actions.count })}</p>
        </div>
      </div>
      <dl className="mt-4 space-y-1.5">
        {[5, 4, 3, 2, 1].map((k) => {
          const n = actions.ratings[k] || 0
          return (
            <div key={k} className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center gap-2 text-xs tabular-nums">
              <dt className="text-ink-600">{t('investor.ratings.stars', { count: k })}</dt>
              <dd className="h-2 overflow-hidden rounded-full bg-ink-100" aria-hidden="true">
                <div className="h-full rounded-full bg-gold-400 transition-[width] duration-300" style={{ width: `${(n / max) * 100}%` }} />
              </dd>
              <dd className="text-end text-ink-800">{n}</dd>
            </div>
          )
        })}
      </dl>
      <div className="mt-5 border-t border-navy-900/15 pt-4">
        <p className="text-sm font-semibold text-navy-900">{actions.myRating ? t('investor.ratings.change') : t('investor.ratings.rateIt')}</p>
        <div className="mt-1 flex items-center gap-3">
          <StarRating value={actions.myRating} onRate={actions.rate} label={t('investor.card.rateLabel', { name })} />
          {actions.myRating > 0 && <span className="text-sm text-emerald-700" aria-live="polite">{t('investor.card.yours', { count: actions.myRating })}{actions.myStatus === 'pending' && ` · ${t('investor.rating.awaiting')}`}{actions.myStatus === 'rejected' && ` · ${t('investor.rating.rejected')}`}</span>}
        </div>
        {actions.ratingModal}
      </div>
    </section>
  )
}

function ProjectView({ project }) {
  const { t } = useTranslation()
  const a = useProjectActions(project)
  const [reportOpen, setReportOpen] = useState(false)
  const [fundOpen, setFundOpen] = useState(false)
  const pct = Math.min(100, Math.round((project.amountRaised / project.amountNeeded) * 100) || 0)
  const investors = new Set((project.investments || []).map((i) => i.investorId)).size
  const blocks = ['pitch', 'problem', 'solution', 'useOfFunds']

  return (
    <div className="container-page py-6 md:py-10">
      <Link to="/investor" className="btn-ghost -ms-3 mb-4">
        <ArrowLeft className="h-4 w-4 flip-x" aria-hidden />
        {t('investor.project.back')}
      </Link>

      <div className="overflow-hidden rounded-2xl bg-white">
        <ProjectCover project={project} className="h-36 md:h-52" />
        <div className="px-5 pb-6 md:px-8">
          <ProjectLogo project={project} size="lg" className="-mt-10 ring-4 ring-white" />
          <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-3xl md:text-4xl">{project.name}</h1>
              <p className="mt-1 max-w-prose text-ink-600 md:text-lg">{pick(project.tagline)}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ProjectTags project={project} />
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800">
                  <Layers className="h-3.5 w-3.5" aria-hidden />
                  {t(`ui.stage.${project.stage}`)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-ink-50 px-2 py-1 text-xs font-medium tabular-nums text-ink-700">
                  <BadgeInfo className="h-3.5 w-3.5" aria-hidden />
                  {t('investor.project.rne', { id: project.rne })}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <LikeButton liked={a.liked} count={a.likeCount} onToggle={a.toggleLike} />
              <InterestAction project={project} status={a.status} onExpress={a.express} />
              {a.status === 'accepted' && <FundButton onClick={() => setFundOpen(true)} />}
              <button type="button" onClick={() => setReportOpen(true)} className="btn-ghost text-ink-600">
                <Flag className="h-4 w-4" aria-hidden />
                {t('investor.report.cta')}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <article className="space-y-6 rounded-xl border border-navy-100 bg-white p-5 md:p-7">
            {blocks.map((k) => (
              <section key={k} aria-labelledby={`b-${k}`}>
                <h2 id={`b-${k}`} className="text-xl">{t(`investor.project.${k}`)}</h2>
                <p className="mt-2 max-w-prose text-ink-800">{pick(project[k])}</p>
              </section>
            ))}
          </article>

          <Reveal as="section" aria-labelledby="team-title" className="rounded-xl border border-navy-100 bg-white p-5">
            <h2 id="team-title" className="flex items-center gap-2 text-xl">
              <Users className="h-5 w-5 text-navy-700" aria-hidden />
              {t('investor.project.team')}
            </h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {(project.team || []).map((m) => (
                <li key={m.name} className="flex items-center gap-3">
                  <Avatar name={m.name} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-navy-900">{m.name}</span>
                    <span className="block truncate text-sm text-ink-600">{pick(m.role)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Reveal>

          <Documents project={project} status={a.status} />
        </div>

        <aside className="space-y-6 lg:sticky lg:top-20 lg:self-start">
          <section aria-labelledby="funding-title" className="on-dark rounded-xl bg-navy-950 p-5 text-white">
            <h2 id="funding-title" className="text-lg text-white">{t('investor.project.funding')}</h2>
            <p className="mt-3 text-3xl font-semibold tabular-nums text-emerald-400">{pct} %</p>
            <div className="mt-3"><ProgressBar value={project.amountRaised} max={project.amountNeeded} label={t('investor.card.fundedPct', { pct })} /></div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm tabular-nums">
              <div>
                <dt className="text-navy-300">{t('investor.project.raised')}</dt>
                <dd className="font-semibold">{formatTND(project.amountRaised)}</dd>
              </div>
              <div>
                <dt className="text-navy-300">{t('investor.project.needed')}</dt>
                <dd className="font-semibold">{formatTND(project.amountNeeded)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-navy-300">{t('investor.project.investorsLabel')}</dt>
                <dd className="font-semibold">{t('investor.project.investors', { count: investors })}</dd>
              </div>
            </dl>
            {a.status === 'accepted' && <FundButton onClick={() => setFundOpen(true)} className="mt-4 w-full justify-center" />}
          </section>
          <Ratings actions={a} name={project.name} />
        </aside>
      </div>

      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} project={project} />
      <FundModal open={fundOpen} onClose={() => setFundOpen(false)} project={project} />
    </div>
  )
}

export default function InvestorProject() {
  const { t } = useTranslation()
  const { id } = useParams()
  const { data, loading } = useAsync(() => projectService.getById(id), [id])
  const found = data && data.status === 'approved' ? data : null
  useTitle(found ? found.name : t('pages.investorProject.title'))

  if (loading)
    return (
      <div className="container-page space-y-4 py-10">
        <Skeleton className="h-52 w-full rounded-2xl" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    )
  if (!found)
    return (
      <div className="container-page py-16">
        <EmptyState icon={SearchX} title={t('investor.project.notFoundTitle')} text={t('investor.project.notFoundText')} action={t('investor.project.back')} to="/investor" />
      </div>
    )
  return <ProjectView key={found.id} project={found} />
}
