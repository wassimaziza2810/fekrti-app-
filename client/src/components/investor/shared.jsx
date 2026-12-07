import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Sprout, UtensilsCrossed, Palmtree, Cpu, Sun, HeartPulse, GraduationCap, Gem, Shirt, Truck, Wallet, Recycle, MapPin, Check, Hourglass, CircleX, Send } from 'lucide-react'
import { Modal, ProgressBar, StarRating } from '../ui'
import { Link } from 'react-router-dom'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'
import { projectService, sectorById, governorateById } from '../../services/projectService'
import { ratingService } from '../../services/ratingService'
import { interestService } from '../../services/interestService'
import { ratingStats } from '../../services/ranking'
import { pick, formatCompactTND } from '../../services/format'

const SECTOR_ICONS = { Sprout, UtensilsCrossed, Palmtree, Cpu, Sun, HeartPulse, GraduationCap, Gem, Shirt, Truck, Wallet, Recycle }

/** The khatam: 8-point star from Tunisian zellige (two squares at 45deg). Used for medals and locked states. */
export function Khatam({ className = 'h-10 w-10', children, ...rest }) {
  const pts = Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 ? 31 : 48
    const a = (Math.PI / 8) * i - Math.PI / 2
    return `${50 + r * Math.cos(a)},${50 + r * Math.sin(a)}`
  }).join(' ')
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" {...rest}>
      <polygon points={pts} />
      {children}
    </svg>
  )
}

export const sectorLabel = (id) => pick(sectorById(id)?.label) || id
export const placeLabel = (id) => pick(governorateById(id)?.label) || id

export function SectorIcon({ id, className = 'h-4 w-4' }) {
  const Icon = SECTOR_ICONS[sectorById(id)?.icon] || Sprout
  return <Icon className={className} aria-hidden />
}

/** Sector and governorate as two quiet tags. */
export function ProjectTags({ project, dark = false }) {
  const tone = dark ? 'bg-white/10 text-navy-100' : 'bg-navy-50 text-navy-800'
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium ${tone}`}>
        <SectorIcon id={project.sector} className="h-3.5 w-3.5" />
        {sectorLabel(project.sector)}
      </span>
      <span className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium ${tone}`}>
        <MapPin className="h-3.5 w-3.5" aria-hidden />
        {placeLabel(project.governorate)}
      </span>
    </div>
  )
}

export function FundingBar({ project, compact = false }) {
  const { t } = useTranslation()
  const pct = Math.min(100, Math.round((project.amountRaised / project.amountNeeded) * 100) || 0)
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs tabular-nums">
        <span className="text-ink-600">
          <span className="font-semibold text-navy-900">{formatCompactTND(project.amountRaised)}</span>
          {!compact && <> {t('investor.card.of', { amount: formatCompactTND(project.amountNeeded) })}</>}
        </span>
        <span className="font-semibold text-emerald-700">{pct} %</span>
      </div>
      <ProgressBar value={project.amountRaised} max={project.amountNeeded} label={t('investor.card.fundedPct', { pct })} />
    </div>
  )
}

/**
 * Like, rating and interest state of one project for the logged-in investor.
 * Like is optimistic. The service's like count excludes the user's own like; the histogram includes their rating only once approved.
 * Rating = stars + a comment (20+ chars) in a modal; it waits for the admin ("awaiting review") before it counts.
 */
/** `interestStatus` comes from the list's single interests fetch: pass it so a list does not ask per card. */
export function useProjectActions(project, onChange, interestStatus) {
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  const verified = Boolean(user?.isVerified)
  const [liked, setLiked] = useState(project.liked)
  const [myRating, setMyRating] = useState(project.myRating || 0)
  const [myStatus, setMyStatus] = useState(project.myRatingStatus || null)
  const [draft, setDraft] = useState(null) // { stars, comment } while the rating modal is open
  const [status, setStatus] = useState(interestStatus ?? 'none')
  useEffect(() => {
    if (interestStatus !== undefined) {
      setStatus(interestStatus)
      return undefined
    }
    let live = true
    interestService.statusFor(project.id).then((s) => live && setStatus(s), () => {})
    return () => {
      live = false
    }
  }, [project.id, interestStatus])

  const baseRatings = useMemo(() => {
    const r = { ...project.ratings }
    if (project.myRating && project.myRatingStatus === 'approved') r[project.myRating] = Math.max(0, (r[project.myRating] || 0) - 1)
    return r
  }, [project.ratings, project.myRating, project.myRatingStatus])
  const ratings = { ...baseRatings }
  if (myRating && myStatus === 'approved') ratings[myRating] = (ratings[myRating] || 0) + 1
  const { average, count } = ratingStats(ratings)

  const toggleLike = () => {
    const next = !liked
    setLiked(next)
    projectService
      .toggleLike(project.id)
      .then((v) => (setLiked(v), onChange?.()))
      .catch(() => (setLiked(!next), toast(t('investor.toast.error'), 'error')))
  }

  const rate = (stars) => {
    if (!verified) return toast(t('shared.verify.gate.toast'), 'info')
    setDraft({ stars, comment: typeof project.myComment === 'string' ? project.myComment : '' })
  }
  const submitRating = async ({ stars, comment }) => {
    await ratingService.rate(project.id, stars, comment.trim())
    setMyRating(stars)
    setMyStatus('pending')
    setDraft(null)
    toast(t('investor.rating.sent'), 'success')
    onChange?.()
  }
  const ratingModal = <RatingModal open={!!draft} draft={draft} name={project.name} onClose={() => setDraft(null)} onSubmit={submitRating} />

  const express = (message) =>
    interestService
      .express(project.id, message)
      .then(() => {
        setStatus('pending')
        toast(t('investor.interest.sent', { name: project.name }), 'success')
        onChange?.()
      })
      .catch((err) => {
        // The plan caps how many projects an investor can reach: say so and keep the modal open.
        toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
        throw err
      })

  return { liked, likeCount: project.likes + (liked ? 1 : 0), toggleLike, myRating, myStatus, rate, ratingModal, average, count, ratings, status, express }
}

/** Stars + a written comment (20 characters minimum), sent to the admin for review. */
export function RatingModal({ open, draft, name, onClose, onSubmit }) {
  const { t } = useTranslation()
  const [stars, setStars] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) (setStars(draft?.stars || 0), setComment(draft?.comment || ''), setError(''))
  }, [open, draft])
  const send = async (e) => {
    e.preventDefault()
    if (!stars) return setError(t('investor.rating.starsRequired'))
    if (comment.trim().length < 20) return setError(t('investor.rating.commentLength', { count: 20 }))
    setBusy(true)
    try {
      await onSubmit({ stars, comment })
    } catch (err) {
      setError(t(`errors.${err.code || 'SERVER_ERROR'}`))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open={open} onClose={onClose} title={t('investor.rating.title', { name })}>
      <form onSubmit={send} noValidate className="space-y-4">
        <div>
          <p className="label">{t('investor.rating.stars')}</p>
          <StarRating value={stars} onRate={setStars} label={t('investor.card.rateLabel', { name })} />
        </div>
        <div>
          <label htmlFor="rating-comment" className="label">{t('investor.rating.comment')}</label>
          <textarea id="rating-comment" rows={4} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} aria-describedby="rating-hint" className="input py-2.5" />
          <p id="rating-hint" className="mt-1 flex justify-between text-xs text-ink-500"><span>{t('investor.rating.hint')}</span><span className="tabular-nums">{comment.trim().length}/20+</span></p>
        </div>
        {error && <p role="alert" className="field-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">{t('common.cancel', { defaultValue: 'Cancel' })}</button>
          <button type="submit" disabled={busy} className="btn-invest">{busy ? t('investor.rating.sending') : t('investor.rating.send')}</button>
        </div>
      </form>
    </Modal>
  )
}

/** "Express interest" button that reflects the interest status, plus its modal. */
export function InterestAction({ project, status, onExpress, className = '' }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  if (status === 'none' && user?.role === 'investor' && !user.isVerified)
    return (
      <Link to="/settings/verification" className={`btn-outline ${className}`}>
        {t('shared.verify.gate.cta')}
      </Link>
    )
  if (status !== 'none') {
    const look = {
      pending: ['bg-gold-100 text-sand-900', Hourglass],
      accepted: ['bg-emerald-100 text-emerald-800', Check],
      declined: ['bg-ink-100 text-ink-700', CircleX],
    }[status] || ['bg-ink-100 text-ink-700', Hourglass]
    const Icon = look[1]
    return (
      <span className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-semibold ${look[0]} ${className}`}>
        <Icon className="h-4 w-4" aria-hidden />
        {t(`investor.interest.status.${status}`)}
      </span>
    )
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`btn-invest ${className}`}>
        {t('investor.interest.cta')}
      </button>
      <InterestModal open={open} onClose={() => setOpen(false)} project={project} onSubmit={onExpress} />
    </>
  )
}

export function InterestModal({ open, onClose, project, onSubmit }) {
  const { t } = useTranslation()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const max = 500
  const submit = (e) => {
    e.preventDefault()
    setBusy(true)
    onSubmit(message.trim())
      .then(() => (setMessage(''), onClose()))
      .catch(() => {}) // the caller already showed the error toast
      .finally(() => setBusy(false))
  }
  return (
    <Modal open={open} onClose={onClose} title={t('investor.interest.title', { name: project.name })}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-ink-600">{t('investor.interest.text')}</p>
        <div>
          <label htmlFor={`interest-${project.id}`} className="label">
            {t('investor.interest.messageLabel')} <span className="font-normal text-ink-500">{t('investor.optional')}</span>
          </label>
          <textarea id={`interest-${project.id}`} value={message} maxLength={max} onChange={(e) => setMessage(e.target.value)} rows={4} className="input py-2.5" placeholder={t('investor.interest.placeholder')} aria-describedby={`interest-count-${project.id}`} />
          <p id={`interest-count-${project.id}`} className="mt-1 text-end text-xs tabular-nums text-ink-500">{message.length} / {max}</p>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="btn-ghost">{t('investor.cancel')}</button>
          <button type="submit" disabled={busy} className="btn-invest">
            <Send className="h-4 w-4 flip-x" aria-hidden />
            {busy ? t('investor.interest.sending') : t('investor.interest.submit')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** Sets the tab title. */
export function useTitle(title) {
  useEffect(() => {
    document.title = `${title} | Fekrti`
  }, [title])
}
