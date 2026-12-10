import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, RotateCw } from 'lucide-react'

/** Sets document.title as "<title> · Fekrti". */
export function useTitle(title) {
  useEffect(() => {
    if (title) document.title = `${title} | Fekrti`
  }, [title])
}

/** Page heading block used by shared + admin pages. */
export function PageHead({ title, text, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl md:text-3xl">{title}</h1>
        {text && <p className="mt-1.5 max-w-prose text-ink-600">{text}</p>}
      </div>
      {children}
    </div>
  )
}

/** Error box with retry; message comes from errors.<code>. */
export function ErrorState({ error, onRetry }) {
  const { t } = useTranslation()
  const code = error?.code || 'SERVER_ERROR'
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl border border-terracotta-200 bg-terracotta-50 p-5 text-terracotta-900">
      <p className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="h-5 w-5" aria-hidden />
        {t(`errors.${code}`, { defaultValue: t('errors.SERVER_ERROR') })}
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-outline">
          <RotateCw className="h-4 w-4" aria-hidden />
          {t('shared.retry')}
        </button>
      )}
    </div>
  )
}

/** Segmented tab bar (role/status filters). items: [{ id, label, count? }]. */
export function FilterTabs({ items, value, onChange, label }) {
  return (
    <div role="tablist" aria-label={label} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {items.map((it) => {
        const on = it.id === value
        return (
          <button
            key={it.id}
            role="tab"
            type="button"
            aria-selected={on}
            onClick={() => onChange(it.id)}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${on ? 'bg-[linear-gradient(135deg,#1b47e8,#10244f)] text-white shadow-glow-azure' : 'bg-white/70 text-ink-700 ring-1 ring-white/90 backdrop-blur-md hover:ring-gold-300'}`}
          >
            {it.label}
            {it.count != null && <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${on ? 'bg-white/15 text-white' : 'bg-ink-100 text-ink-700'}`}>{it.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
