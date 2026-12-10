import { useState } from 'react'
import { motion } from 'framer-motion'

// Categorical order, validated with the dataviz validator on white (lightness, chroma, normal-vision pass;
// CVD worst adjacent 6.9 = floor band, so identity also rides on the 2px gaps and the always-visible legend table).
// Slot 5 is the neutral "Other". Color follows the sector's position in the folded list, never re-cycled.
export const DONUT_SLOTS = [
  { stroke: 'stroke-navy-600', swatch: 'bg-navy-600' },
  { stroke: 'stroke-gold-500', swatch: 'bg-gold-500' },
  { stroke: 'stroke-emerald-500', swatch: 'bg-emerald-500' },
  { stroke: 'stroke-terracotta-500', swatch: 'bg-terracotta-500' },
  { stroke: 'stroke-ink-300', swatch: 'bg-ink-300' },
]

/** Folds a { key: value } map into at most 4 named parts + "Other", largest first. */
export function foldParts(map, labelFor, otherLabel) {
  const sorted = Object.entries(map).sort((a, b) => b[1] - a[1])
  const named = sorted.slice(0, 4).map(([key, value]) => ({ key, label: labelFor(key), value }))
  const rest = sorted.slice(4).reduce((s, [, v]) => s + v, 0)
  return rest ? [...named, { key: 'other', label: otherLabel, value: rest }] : named
}

/**
 * Part-to-whole donut in plain SVG. Hover or focus a segment / legend row to read it in the centre.
 * The visible legend table carries every value, so the chart is never color-only.
 */
export default function Donut({ parts, format, summary, centerLabel, caption, headers }) {
  const [active, setActive] = useState(null)
  const total = parts.reduce((s, p) => s + p.value, 0)
  const r = 40
  const C = 2 * Math.PI * r
  const gap = parts.length > 1 ? 1.6 : 0 // ~2px surface gap at this size
  const segs = parts.map((p, i) => {
    const len = (p.value / total) * C
    const offset = parts.slice(0, i).reduce((s, q) => s + (q.value / total) * C, 0)
    return { ...p, i, dash: Math.max(0.5, len - gap), offset }
  })
  const shown = active == null ? null : parts[active]
  const pct = (v) => Math.round((v / total) * 100)

  return (
    <figure className="grid items-center gap-6 sm:grid-cols-[minmax(0,13rem)_1fr]">
      <div className="relative mx-auto aspect-square w-full max-w-[13rem]">
        <svg viewBox="0 0 100 100" role="img" aria-label={summary} className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r={r} className="fill-none stroke-ink-100" strokeWidth="12" />
          {segs.map((s) => (
            <motion.circle
              key={s.key}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              strokeWidth={active === s.i ? 14 : 12}
              className={`${DONUT_SLOTS[s.i].stroke} cursor-pointer transition-[stroke-width] duration-150`}
              strokeDasharray={`${s.dash} ${C}`}
              strokeDashoffset={-s.offset}
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.24, delay: s.i * 0.06 }}
              onMouseEnter={() => setActive(s.i)}
              onMouseLeave={() => setActive(null)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center" aria-hidden="true">
          <span className="line-clamp-1 text-xs text-ink-600">{shown ? shown.label : centerLabel}</span>
          <span className="text-lg font-semibold tabular-nums text-navy-900">{shown ? `${pct(shown.value)} %` : format(total)}</span>
        </div>
      </div>

      <figcaption className="min-w-0">
        <p className="mb-2 text-sm font-medium text-ink-800">{caption}</p>
        <table className="w-full text-sm">
          <thead className="sr-only">
            <tr>
              <th scope="col">{headers[0]}</th>
              <th scope="col">{headers[1]}</th>
              <th scope="col">{headers[2]}</th>
            </tr>
          </thead>
          <tbody>
            {parts.map((p, i) => (
              <tr
                key={p.key}
                tabIndex={0}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className={`border-b border-navy-900/15 last:border-0 ${active === i ? 'bg-navy-50' : ''}`}
              >
                <th scope="row" className="py-2 pe-2 text-start font-normal text-ink-800">
                  <span className="flex items-center gap-2">
                    <span className={`h-3 w-3 shrink-0 rounded-sm ${DONUT_SLOTS[i].swatch}`} aria-hidden="true" />
                    <span className="truncate">{p.label}</span>
                  </span>
                </th>
                <td className="py-2 pe-2 text-end tabular-nums text-ink-600">{pct(p.value)} %</td>
                <td className="py-2 text-end font-semibold tabular-nums text-navy-900">{format(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  )
}
