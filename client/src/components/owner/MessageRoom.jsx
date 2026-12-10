import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import { Lock, LockOpen, MessageCircle } from 'lucide-react'
import Avatar from '../Avatar'
import { Skeleton } from '../ui'
import { useAuth } from '../../context/AuthContext'
import { messageService } from '../../services/interestService'
import { pick, timeAgo } from '../../services/format'

const FAKE = [
  ['Karim M.', 'w-3/4'],
  ['Leila B.', 'w-2/3'],
  ['Sami T.', 'w-4/5'],
]

/**
 * Message room: blurred and padlocked until the owner accepts an interest.
 * When it unlocks during the visit, the padlock opens, then the blur lifts (the card's signature moment).
 */
export default function MessageRoom({ unlocked }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [phase, setPhase] = useState(unlocked ? 'open' : 'locked')
  const [list, setList] = useState(null)
  const wasLocked = useRef(!unlocked)

  useEffect(() => {
    if (!unlocked) return setPhase('locked')
    if (!wasLocked.current) return setPhase('open')
    setPhase('opening')
    const id = setTimeout(() => setPhase('open'), 700)
    return () => clearTimeout(id)
  }, [unlocked])

  useEffect(() => {
    if (unlocked) messageService.list(user).then(setList)
  }, [unlocked, user])

  const open = phase === 'open'

  return (
    <div className="relative min-h-[260px]">
      <motion.div animate={{ filter: open ? 'blur(0px)' : 'blur(6px)', opacity: open ? 1 : 0.7 }} transition={{ duration: 0.4 }} aria-hidden={!open} inert={!open}>
        {open ? (
          list === null ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}</div>
          ) : list.length ? (
            <ul className="space-y-2">
              {list.slice(0, 4).map((c) => (
                <li key={c.id}>
                  <Link to={`/messages/${c.id}`} className="flex items-center gap-3 rounded-xl p-2.5 transition-colors hover:bg-sand-100">
                    <Avatar name={c.investor?.name || ''} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-navy-900">{c.investor?.name}</span>
                        {c.last && <span className="shrink-0 text-xs text-ink-500">{timeAgo(c.last.at)}</span>}
                      </p>
                      <p className="truncate text-sm text-ink-600">
                        {c.last ? `${c.last.from === 'owner' ? t('owner.room.you') : ''}${pick(c.last.text)}` : t('owner.room.noMessages')}
                      </p>
                    </div>
                    {c.unread > 0 && <span className="shrink-0 rounded-full bg-gradient-to-br from-gold-300 to-gold-500 px-2 py-0.5 text-xs font-semibold text-gold-900 shadow-[0_0_12px_rgb(247_193_60/0.6)]">{t('owner.room.unread', { count: c.unread })}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-600">{t('owner.room.empty')}</p>
          )
        ) : (
          <ul className="select-none space-y-2">
            {FAKE.map(([name, w]) => (
              <li key={name} className="flex items-center gap-3 rounded-xl p-2.5">
                <Avatar name={name} size="sm" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-24 rounded bg-ink-200" />
                  <div className={`h-3 ${w} rounded bg-ink-100`} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </motion.div>

      <AnimatePresence>
        {!open && (
          <motion.div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl bg-sand-50/60 p-4 text-center"
            exit={{ opacity: 0, scale: 1.04, transition: { duration: 0.2 } }}
          >
            <motion.span
              key={phase}
              initial={phase === 'opening' ? { rotate: -12, scale: 0.8 } : false}
              animate={{ rotate: 0, scale: phase === 'opening' ? 1.15 : 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 14 }}
              className={`flex h-14 w-14 items-center justify-center rounded-2xl ${phase === 'opening' ? 'bg-emerald-600 text-white' : 'bg-navy-900 text-white'}`}
            >
              {phase === 'opening' ? <LockOpen className="h-6 w-6" aria-hidden /> : <Lock className="h-6 w-6" aria-hidden />}
            </motion.span>
            <p className="max-w-xs font-semibold text-navy-900" role="status">{phase === 'opening' ? t('owner.room.unlocked') : t('owner.room.locked')}</p>
            {phase === 'locked' && <p className="max-w-xs text-sm text-ink-600">{t('owner.room.lockedText')}</p>}
          </motion.div>
        )}
      </AnimatePresence>

      {open && list?.length > 0 && (
        <Link to="/messages" className="btn-ghost mt-3">
          <MessageCircle className="h-4 w-4" aria-hidden />
          {t('owner.room.all')}
        </Link>
      )}
    </div>
  )
}
