import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SlidersHorizontal, X, MapPin } from 'lucide-react'
import { Modal } from '../ui'
import { referenceData } from '../../services/projectService'
import { pick } from '../../services/format'
import { SectorIcon } from './shared'

function SectorChips({ sector, onSector }) {
  const { t } = useTranslation()
  const chip = (active) => `inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors ${active ? 'border-navy-900 bg-navy-900 text-white' : 'border-navy-100 bg-white text-navy-900 hover:border-navy-300'}`
  return (
    <fieldset>
      <legend className="sr-only">{t('investor.filters.sector')}</legend>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!sector} onClick={() => onSector('')} className={chip(!sector)}>
          {t('investor.filters.allSectors')}
        </button>
        {referenceData.SECTORS.map((s) => (
          <button key={s.id} type="button" aria-pressed={sector === s.id} onClick={() => onSector(sector === s.id ? '' : s.id)} className={chip(sector === s.id)}>
            <SectorIcon id={s.id} />
            {pick(s.label)}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function PlaceSelect({ place, onPlace, id }) {
  const { t } = useTranslation()
  return (
    <div>
      <label htmlFor={id} className="label flex items-center gap-1.5">
        <MapPin className="h-4 w-4 text-navy-700" aria-hidden />
        {t('investor.filters.place')}
      </label>
      <select id={id} value={place} onChange={(e) => onPlace(e.target.value)} className="input">
        <option value="">{t('investor.filters.allPlaces')}</option>
        {referenceData.GOVERNORATES.map((g) => (
          <option key={g.id} value={g.id}>{pick(g.label)}</option>
        ))}
      </select>
    </div>
  )
}

/** Sector chips + governorate select. Inline from 768px, bottom sheet below. */
export default function FiltersBar({ sector, place, onSector, onPlace, onClear, activeCount, count, loading }) {
  const { t } = useTranslation()
  const [sheet, setSheet] = useState(false)
  const summary = loading ? t('investor.filters.loading') : activeCount ? t('investor.filters.results', { count }) : t('investor.filters.none')

  return (
    <div className="rounded-xl border border-navy-100 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-600" aria-live="polite">
          <span className="font-semibold tabular-nums text-navy-900">{summary}</span>
        </p>
        <div className="flex items-center gap-2">
          {activeCount > 0 && (
            <button type="button" onClick={onClear} className="btn-ghost text-terracotta-700 hover:bg-terracotta-50">
              <X className="h-4 w-4" aria-hidden />
              {t('investor.filters.clear')}
            </button>
          )}
          <button type="button" onClick={() => setSheet(true)} className="btn-outline md:hidden" aria-haspopup="dialog">
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
            {t('investor.filters.open')}
            {activeCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-emerald-600 px-1.5 text-xs text-white tabular-nums">{activeCount}</span>}
          </button>
        </div>
      </div>

      <div className="mt-4 hidden gap-5 md:grid md:grid-cols-[1fr_16rem]">
        <SectorChips sector={sector} onSector={onSector} />
        <PlaceSelect place={place} onPlace={onPlace} id="place-desktop" />
      </div>

      <Modal open={sheet} onClose={() => setSheet(false)} title={t('investor.filters.title')}>
        <div className="space-y-5">
          <div>
            <p className="label">{t('investor.filters.sector')}</p>
            <SectorChips sector={sector} onSector={onSector} />
          </div>
          <PlaceSelect place={place} onPlace={onPlace} id="place-sheet" />
          <div className="flex gap-2 border-t border-navy-900/15 pt-4">
            {activeCount > 0 && <button type="button" onClick={onClear} className="btn-ghost">{t('investor.filters.clear')}</button>}
            <button type="button" onClick={() => setSheet(false)} className="btn-primary flex-1">
              {loading ? t('investor.filters.loading') : t('investor.filters.show', { count })}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
