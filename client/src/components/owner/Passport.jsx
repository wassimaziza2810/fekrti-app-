import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { PenLine, MapPin, CalendarDays, ShieldCheck, ShieldAlert, Star } from 'lucide-react'
import Avatar from '../Avatar'
import { LogoMark } from '../Logo'
import { PlanBadge } from '../Plans'
import { StarRating, VerifiedBadge } from '../ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { userService } from '../../services/userService'
import { effectivePlan } from '../../services/planService'
import { referenceData } from '../../services/projectService'
import { formatDate, pick } from '../../services/format'
import { Khatam, governorateLabel } from './kit'

const LANGS = ['fr', 'en', 'ar']

function Front({ user, rating, onEdit, editRef }) {
  const { t } = useTranslation()
  const number = `FK-${String(user.id).padStart(6, '0')}`
  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-3xl bg-[linear-gradient(160deg,#fffdf6_0%,#fbf3df_52%,#f4e6c4_100%)] shadow-glass-3d ring-1 ring-navy-900/15">
      <Khatam className="pointer-events-none absolute -bottom-16 -end-16 h-72 w-72 text-gold-300/60" />
      <div className="flex items-center justify-between gap-3 bg-[linear-gradient(135deg,#16307e_0%,#122c97_45%,#071435_100%)] px-5 py-3 text-white shadow-[0_1px_0_0_rgb(247_193_60/0.5)_inset] ring-1 ring-inset ring-gold-300/30">
        <span className="flex items-center gap-2 font-semibold">
          <LogoMark className="h-7 w-7" light />
          {t('owner.passport.title')}
        </span>
        <span className="text-xs tabular-nums text-navy-200">{t('owner.passport.number', { id: number })}</span>
      </div>
      <div className="relative flex flex-1 flex-col gap-5 p-5 sm:flex-row sm:p-6">
        <div className="flex shrink-0 flex-col items-start gap-3">
          <div className="panel rounded-2xl p-1.5">
            <Avatar name={user.fullName} src={user.avatarUrl} size="xl" className="!rounded-xl" />
          </div>
          <PlanBadge plan={effectivePlan(user)} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-gold-800">{t('owner.passport.role')}</p>
          <h2 className="mt-0.5 flex items-center gap-2 text-2xl md:text-3xl">
            <span className="truncate">{user.fullName}</span>
            {user.isVerified && <VerifiedBadge className="h-6 w-6 shrink-0" />}
          </h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="flex items-center gap-1.5 text-ink-600"><MapPin className="h-4 w-4" aria-hidden />{t('owner.passport.governorate')}</dt>
              <dd className="mt-0.5 font-semibold text-navy-900">{user.governorate ? governorateLabel(user.governorate) : t('owner.passport.noGovernorate')}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-ink-600"><CalendarDays className="h-4 w-4" aria-hidden />{t('owner.passport.memberSince')}</dt>
              <dd className="mt-0.5 font-semibold text-navy-900">{user.createdAt ? formatDate(user.createdAt, { month: 'long', year: 'numeric' }) : '—'}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-ink-600"><Star className="h-4 w-4" aria-hidden />{t('owner.passport.rating')}</dt>
              <dd className="mt-0.5 flex items-center gap-2 font-semibold text-navy-900">
                {rating?.count ? (
                  <>
                    <StarRating value={rating.average} size="sm" />
                    <span className="tabular-nums">{Number(rating.average).toFixed(1)}</span>
                  </>
                ) : (
                  t('owner.passport.noRating')
                )}
              </dd>
            </div>
            <div>
              <dt className="sr-only">{t('owner.passport.verified')}</dt>
              <dd className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${user.isVerified ? 'bg-emerald-100 text-emerald-800' : 'bg-white/70 text-ink-600 ring-1 ring-navy-900/15'}`}>
                {user.isVerified ? <ShieldCheck className="h-4 w-4" aria-hidden /> : <ShieldAlert className="h-4 w-4" aria-hidden />}
                {user.isVerified ? t('owner.passport.verified') : t('owner.passport.notVerified')}
              </dd>
            </div>
          </dl>
        </div>
      </div>
      <div className="relative flex items-center justify-between gap-3 border-t border-dashed border-gold-400/50 px-5 py-3">
        <p className="truncate text-xs tracking-wider text-gold-700" aria-hidden="true">
          P&lt;TUN&lt;{user.fullName.toUpperCase().replace(/\s+/g, '<')}&lt;&lt;{number}
        </p>
        <button ref={editRef} type="button" onClick={onEdit} className="btn-outline shrink-0">
          <PenLine className="h-4 w-4" aria-hidden />
          {t('owner.passport.edit')}
        </button>
      </div>
    </div>
  )
}

function Back({ user, onCancel, onSaved, active }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { register, handleSubmit, reset, setError, setFocus, formState: { errors, isSubmitting } } = useForm()

  useEffect(() => {
    if (!active) return
    reset({ fullName: user.fullName, phone: user.phone || '', governorate: user.governorate || '', preferredLanguage: user.preferredLanguage || 'fr' })
    const id = setTimeout(() => setFocus('fullName'), 320)
    return () => clearTimeout(id)
  }, [active, user, reset, setFocus])

  const submit = async (values) => {
    try {
      const next = await userService.updateMe({ ...values, governorate: values.governorate || undefined })
      toast(t('owner.passport.saved'), 'success')
      onSaved(next)
    } catch (err) {
      if (err.fields) Object.entries(err.fields).forEach(([field, rule]) => setError(field, { message: t(`owner.errors.${rule}`) }))
      else toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }

  const field = (name) => ({ id: `pp-${name}`, 'aria-invalid': !!errors[name], 'aria-describedby': errors[name] ? `pp-${name}-err` : undefined })
  const err = (name) => errors[name] && <p id={`pp-${name}-err`} className="field-error">{errors[name].message}</p>

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex h-full flex-col panel-lg p-5 sm:p-6">
      <h2 className="text-xl">{t('owner.passport.formTitle')}</h2>
      <div className="mt-4 grid flex-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="pp-fullName" className="label">{t('owner.passport.fullName')}</label>
          <input
            {...field('fullName')}
            autoComplete="name"
            className={`input ${errors.fullName ? 'input-error' : ''}`}
            {...register('fullName', { required: t('owner.errors.required'), validate: (v) => (v.trim().length >= 2 && v.trim().length <= 120) || t('owner.errors.fullNameLength') })}
          />
          {err('fullName')}
        </div>
        <div>
          <label htmlFor="pp-phone" className="label">{t('owner.passport.phone')}</label>
          <input
            {...field('phone')}
            type="tel"
            autoComplete="tel"
            placeholder={t('owner.passport.phoneHint')}
            className={`input ${errors.phone ? 'input-error' : ''}`}
            {...register('phone', { validate: (v) => !v || /^\+?[\d\s]{8,15}$/.test(v.trim()) || t('owner.errors.phoneFormat') })}
          />
          {err('phone')}
        </div>
        <div>
          <label htmlFor="pp-governorate" className="label">{t('owner.passport.governorate')}</label>
          <select {...field('governorate')} className={`input ${errors.governorate ? 'input-error' : ''}`} {...register('governorate')}>
            <option value="">{t('owner.passport.chooseGovernorate')}</option>
            {referenceData.GOVERNORATES.map((g) => (
              <option key={g.id} value={g.id}>{pick(g.label)}</option>
            ))}
          </select>
          {err('governorate')}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="pp-preferredLanguage" className="label">{t('owner.passport.language')}</label>
          <select {...field('preferredLanguage')} className="input" {...register('preferredLanguage')}>
            {LANGS.map((l) => (
              <option key={l} value={l}>{t(`lang.${l}`)}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className="btn-ghost">{t('owner.passport.cancel')}</button>
        <button type="submit" disabled={isSubmitting} className="btn-owner">{isSubmitting ? t('owner.passport.saving') : t('owner.passport.save')}</button>
      </div>
    </form>
  )
}

/** Fekrti Passport: ID-card face; "Edit" flips it in 3D to the personal info form (crossfade under reduced motion). */
export default function Passport({ rating }) {
  const { user, updateUser } = useAuth()
  const { i18n } = useTranslation()
  const reduce = useReducedMotion()
  const [flipped, setFlipped] = useState(false)
  const editRef = useRef(null)
  const rtl = i18n.dir() === 'rtl'

  const close = () => {
    setFlipped(false)
    setTimeout(() => editRef.current?.focus(), reduce ? 50 : 320)
  }
  const saved = (next) => {
    updateUser(next)
    if (next.preferredLanguage && next.preferredLanguage !== i18n.language) i18n.changeLanguage(next.preferredLanguage)
    close()
  }

  const front = <Front user={user} rating={rating} onEdit={() => setFlipped(true)} editRef={editRef} />
  const back = <Back user={user} active={flipped} onCancel={close} onSaved={saved} />

  if (reduce)
    return (
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={flipped ? 'back' : 'front'} className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.2 }}>
          {flipped ? back : front}
        </motion.div>
      </AnimatePresence>
    )

  // Both faces share one grid cell so the card takes the height of the taller face.
  return (
    <div className="h-full [perspective:1600px]">
      <motion.div
        className="grid h-full [grid-template-areas:'card'] [transform-style:preserve-3d]"
        animate={{ rotateY: flipped ? (rtl ? -180 : 180) : 0 }}
        transition={{ type: 'spring', stiffness: 160, damping: 22 }}
      >
        <div className="[grid-area:card] [backface-visibility:hidden]" inert={flipped} aria-hidden={flipped}>
          {front}
        </div>
        <div className="[grid-area:card] [backface-visibility:hidden] [transform:rotateY(180deg)]" inert={!flipped} aria-hidden={!flipped}>
          {back}
        </div>
      </motion.div>
    </div>
  )
}
