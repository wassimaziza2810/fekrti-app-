import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import ProjectLogo from '../ProjectLogo'
import { LikeButton } from '../ui'
import { pick } from '../../services/format'
import { FundButton, FundModal } from '../Investments'
import { Khatam, useProjectActions, InterestAction, ProjectTags, FundingBar } from './shared'
import { RatingLine } from './ProjectRankCard'

// Gold / silver / bronze. Order on desktop: 2nd, 1st, 3rd.
const PLACES = {
  1: { medal: 'fill-gold-400', edge: 'border-t-gold-400', step: 'md:h-32 bg-gold-400/15', order: 'md:order-2', delay: 0.24 },
  2: { medal: 'fill-ink-300', edge: 'border-t-ink-300', step: 'md:h-20 bg-ink-300/15', order: 'md:order-1', delay: 0.12 },
  3: { medal: 'fill-terracotta-300', edge: 'border-t-terracotta-300', step: 'md:h-12 bg-terracotta-300/15', order: 'md:order-3', delay: 0 },
}
const spring = { type: 'spring', stiffness: 220, damping: 22 }

function Place({ project, onChange, interestStatus }) {
  const { t } = useTranslation()
  const a = useProjectActions(project, onChange, interestStatus)
  const [fundOpen, setFundOpen] = useState(false)
  const look = PLACES[project.rank]
  const to = `/investor/projects/${project.id}`
  return (
    <motion.li className={`flex flex-col ${look.order}`} initial={{ opacity: 0, y: 48 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: look.delay }}>
      <article data-tilt aria-labelledby={`podium-${project.id}`} className={`relative flex flex-1 flex-col gap-3 rounded-xl border-t-4 bg-white p-5 pt-8 shadow-xl shadow-navy-950/40 ${look.edge}`}>
        <span className="absolute -top-6 start-5 grid place-items-center">
          <Khatam className={`h-12 w-12 drop-shadow ${look.medal}`} />
          <span className="absolute text-lg font-bold tabular-nums text-navy-950">
            <span className="sr-only">{t('ui.rank')} </span>
            {project.rank}
          </span>
        </span>
        <div className="flex items-start gap-3">
          <ProjectLogo project={project} size="md" />
          <div className="min-w-0">
            <h3 id={`podium-${project.id}`} className="text-lg leading-snug">
              <Link to={to} className="rounded hover:text-navy-700">{project.name}</Link>
            </h3>
            <p className="line-clamp-2 text-sm text-ink-600">{pick(project.tagline)}</p>
          </div>
        </div>
        <ProjectTags project={project} />
        <FundingBar project={project} />
        <RatingLine actions={a} name={project.name} />
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          <LikeButton liked={a.liked} count={a.likeCount} onToggle={a.toggleLike} />
          <InterestAction project={project} status={a.status} onExpress={a.express} className="flex-1" />
        </div>
        {a.status === 'accepted' && <FundButton onClick={() => setFundOpen(true)} className="w-full justify-center" />}
        <FundModal open={fundOpen} onClose={() => setFundOpen(false)} project={project} />
        <Link to={to} className="btn-ghost -mx-2 justify-start text-navy-700">{t('investor.card.details')}</Link>
      </article>
      <motion.div aria-hidden="true" className={`mx-4 h-3 origin-bottom rounded-b-lg ${look.step}`} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ ...spring, delay: look.delay + 0.1 }} />
    </motion.li>
  )
}

/** Ranks 1-3. */
export default function Podium({ projects, onChange, statusOf }) {
  const { t } = useTranslation()
  return (
    <ol aria-label={t('investor.top.podium')} className="grid gap-10 pt-6 md:grid-cols-3 md:items-end md:gap-5">
      {projects.slice(0, 3).map((p) => (
        <Place key={p.id} project={p} onChange={onChange} interestStatus={statusOf?.(p.id)} />
      ))}
    </ol>
  )
}
