import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { History, Lock, Save } from 'lucide-react'
import { useAsync, Skeleton, Modal } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { settingsService } from '../../services/settingsService'
import { formatDate } from '../../services/format'
import { useTitle } from '../../components/shared/SharedUI'

const today = () => new Date().toISOString().slice(0, 10)

/** One numeric field of a block. Values are whole TND, percentages or days. */
function Num({ id, label, value, onChange, suffix, min = 0, max }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="flex items-center gap-2">
        <input id={id} type="number" inputMode="numeric" min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)} className="input tabular-nums" />
        {suffix && <span className="text-sm text-ink-600">{suffix}</span>}
      </div>
    </div>
  )
}

/** §9 Réglages: prices, caps, commissions, fee tiers, Cercle values and delays, each saved with a confirmation,
 * an effective date and an append-only history. Amounts are shown in whole TND and stored in millimes by the API. */
export default function AdminSettings() {
  const { t } = useTranslation()
  useTitle(t('admin.settings.title'))
  const toast = useToast()
  const data = useAsync(() => settingsService.get(), [])
  const [draft, setDraft] = useState(null) // { key, value }
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const start = (key, value) => {
    setDraft({ key, value: JSON.parse(JSON.stringify(value)) })
    setDate(today())
    setNote('')
  }
  const patch = (fn) => setDraft((d) => ({ ...d, value: fn(d.value) }))

  const d = data.data
  const effective = d?.effective
  const dirty = !!draft && JSON.stringify(draft.value) !== JSON.stringify(effective?.[draft.key])

  const save = async () => {
    setBusy(true)
    try {
      await settingsService.save(draft.key, draft.value, date, note)
      toast(t('admin.settings.saved'), 'success')
      setDraft(null)
      data.reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (!d && data.loading) return <div className="container-page py-8"><Skeleton className="h-96 w-full rounded-2xl" /></div>
  if (!d) return <div className="container-page py-8"><p>{t('errors.SERVER_ERROR')}</p></div>

  return (
    <div className="container-page space-y-8 py-8 md:py-10">
      <div>
        <h1 className="text-3xl md:text-4xl">{t('admin.settings.title')}</h1>
        <p className="mt-1 max-w-prose text-ink-600">{t('admin.settings.intro')}</p>
      </div>

      <section aria-labelledby="investor-plans" className="panel-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="investor-plans" className="text-lg">{t('admin.settings.blocks.investorPlans')}</h2>
          <button type="button" onClick={() => start('investorPlans', effective.investorPlans)} className="btn-ghost">{t('admin.settings.edit')}</button>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-ink-600"><th className="p-2 text-start font-medium">{t('admin.settings.columns.plan')}</th><th className="p-2 text-end font-medium">{t('admin.settings.columns.price')}</th><th className="p-2 text-end font-medium">{t('admin.settings.columns.maxPerInvest')}</th><th className="p-2 text-end font-medium">{t('admin.settings.columns.maxTotal')}</th><th className="p-2 text-end font-medium">{t('admin.settings.columns.maxProjects')}</th></tr></thead>
            <tbody className="tabular-nums">
              {effective.investorPlans.map((p) => (
                <tr key={p.id} className="border-t border-navy-900/15"><th scope="row" className="p-2 text-start font-medium">{t(`admin.settings.plans.${p.id}`)}</th><td className="p-2 text-end">{p.price / 1000}</td><td className="p-2 text-end">{p.maxPerInvest}</td><td className="p-2 text-end">{p.maxTotal}</td><td className="p-2 text-end">{p.maxProjects ?? '∞'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="owner-plans" className="panel-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="owner-plans" className="text-lg">{t('admin.settings.blocks.ownerPlans')}</h2>
          <button type="button" onClick={() => start('ownerPlans', effective.ownerPlans)} className="btn-ghost">{t('admin.settings.edit')}</button>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-ink-600"><th className="p-2 text-start font-medium">{t('admin.settings.columns.plan')}</th><th className="p-2 text-end font-medium">{t('admin.settings.columns.price')}</th><th className="p-2 text-end font-medium">{t('admin.settings.columns.commission')}</th></tr></thead>
            <tbody className="tabular-nums">
              {effective.ownerPlans.map((p) => (
                <tr key={p.id} className="border-t border-navy-900/15"><th scope="row" className="p-2 text-start font-medium">{t(`admin.settings.plans.${p.id}`)}</th><td className="p-2 text-end">{p.price / 1000}</td><td className="p-2 text-end">{p.commissionPct} %</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-600"><Lock className="h-3.5 w-3.5" aria-hidden />{t('admin.settings.ownerNote')}</p>
      </section>

      <section aria-labelledby="fee-tiers" className="panel-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="fee-tiers" className="text-lg">{t('admin.settings.blocks.feeTiers')}</h2>
          <button type="button" onClick={() => start('feeTiers', effective.feeTiers)} className="btn-ghost">{t('admin.settings.edit')}</button>
        </div>
        <ul className="mt-3 space-y-1 text-sm tabular-nums">
          {effective.feeTiers.map((tier, i) => (
            <li key={i} className="border-t border-navy-900/15 py-2">{t('admin.settings.tier', { upTo: tier.upToTnd ?? '∞', fee: tier.feeTnd })}</li>
          ))}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="cercle" className="panel-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="cercle" className="text-lg">{t('admin.settings.blocks.cercle')}</h2>
            <button type="button" onClick={() => start('cercle', effective.cercle)} className="btn-ghost">{t('admin.settings.edit')}</button>
          </div>
          <dl className="mt-3 space-y-1 text-sm tabular-nums">
            {Object.entries(effective.cercle).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-t border-navy-900/15 py-2"><dt className="text-ink-600">{t(`admin.settings.cercle.${k}`)}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="rules" className="panel-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="rules" className="text-lg">{t('admin.settings.blocks.rules')}</h2>
            <button type="button" onClick={() => start('rules', effective.rules)} className="btn-ghost">{t('admin.settings.edit')}</button>
          </div>
          <dl className="mt-3 grid gap-x-6 text-sm tabular-nums sm:grid-cols-2">
            {Object.entries(effective.rules).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-t border-navy-900/15 py-2"><dt className="text-ink-600">{t(`admin.settings.rules.${k}`)}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </section>
      </div>

      <section aria-labelledby="history" className="panel-lg p-5">
        <h2 id="history" className="flex items-center gap-2 text-lg"><History className="h-5 w-5" aria-hidden />{t('admin.settings.history')}</h2>
        {!d.history.length ? (
          <p className="mt-2 text-sm text-ink-600">{t('admin.settings.noHistory')}</p>
        ) : (
          <ol className="mt-3 space-y-3 border-s-2 border-gold-400/50 ps-4 text-sm">
            {d.history.map((h) => (
              <li key={h.id}>
                <p className="font-medium text-navy-900">{t(`admin.settings.blocks.${h.key}`)} <span className="font-normal text-ink-600">· {h.by || t('admin.settings.system')}</span></p>
                <p className="text-xs text-ink-600">{t('admin.settings.effective', { date: formatDate(h.effectiveAt) })} · {h.applied ? t('admin.settings.applied') : t('admin.settings.pending')}</p>
                {h.note && <p className="text-ink-700">{h.note}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft ? t(`admin.settings.blocks.${draft.key}`) : ''} wide>
        {draft && (
          <form onSubmit={(e) => { e.preventDefault(); if (dirty) save() }} className="space-y-3">
            {draft.key === 'investorPlans' && draft.value.map((p, i) => (
              <fieldset key={p.id} className="tile p-3">
                <legend className="px-1 text-sm font-medium text-navy-900">{t(`admin.settings.plans.${p.id}`)}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Num id={`ip-${p.id}-price`} label={t('admin.settings.columns.priceTnd')} value={p.price / 1000} suffix="TND" onChange={(v) => patch((val) => val.map((x, j) => (j === i ? { ...x, price: Math.round(Number(v) * 1000) } : x)))} />
                  <Num id={`ip-${p.id}-per`} label={t('admin.settings.columns.maxPerInvest')} value={p.maxPerInvest} suffix="TND" onChange={(v) => patch((val) => val.map((x, j) => (j === i ? { ...x, maxPerInvest: Number(v) } : x)))} />
                  <Num id={`ip-${p.id}-total`} label={t('admin.settings.columns.maxTotal')} value={p.maxTotal} suffix="TND" onChange={(v) => patch((val) => val.map((x, j) => (j === i ? { ...x, maxTotal: Number(v) } : x)))} />
                  <Num id={`ip-${p.id}-projects`} label={t('admin.settings.columns.maxProjects')} value={p.maxProjects ?? ''} onChange={(v) => patch((val) => val.map((x, j) => (j === i ? { ...x, maxProjects: v === '' ? null : Number(v) } : x)))} />
                </div>
              </fieldset>
            ))}

            {draft.key === 'ownerPlans' && draft.value.map((p, i) => (
              <fieldset key={p.id} className="tile p-3">
                <legend className="px-1 text-sm font-medium text-navy-900">{t(`admin.settings.plans.${p.id}`)}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Num id={`op-${p.id}-price`} label={t('admin.settings.columns.priceTnd')} value={p.price / 1000} suffix="TND" onChange={(v) => patch((val) => val.map((x, j) => (j === i ? { ...x, price: Math.round(Number(v) * 1000) } : x)))} />
                  <Num id={`op-${p.id}-commission`} label={t('admin.settings.columns.commission')} value={p.commissionPct} suffix="%" max={100} onChange={(v) => patch((val) => val.map((x, j) => (j === i ? { ...x, commissionPct: Number(v) } : x)))} />
                </div>
              </fieldset>
            ))}

            {draft.key === 'feeTiers' && draft.value.map((tier, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-2">
                {tier.upToTnd !== null && <Num id={`ft-${i}-upTo`} label={t('admin.settings.columns.upToTnd')} value={tier.upToTnd} suffix="TND" onChange={(v) => patch((val) => val.map((x, j) => (j === i ? { ...x, upToTnd: Number(v) } : x)))} />}
                <Num id={`ft-${i}-fee`} label={t('admin.settings.columns.feeTnd')} value={tier.feeTnd} suffix="TND" onChange={(v) => patch((val) => val.map((x, j) => (j === i ? { ...x, feeTnd: Number(v) } : x)))} />
              </div>
            ))}

            {draft.key === 'cercle' && (
              <div className="grid gap-2 sm:grid-cols-2">
                {Object.entries(draft.value).map(([k, v]) => (
                  <Num key={k} id={`cercle-${k}`} label={t(`admin.settings.cercle.${k}`)} value={v} onChange={(val) => patch((cur) => ({ ...cur, [k]: Number(val) }))} />
                ))}
              </div>
            )}

            {draft.key === 'rules' && (
              <div className="grid gap-2 sm:grid-cols-2">
                {Object.entries(draft.value).map(([k, v]) => (
                  <Num key={k} id={`rules-${k}`} label={t(`admin.settings.rules.${k}`)} value={v} onChange={(val) => patch((cur) => ({ ...cur, [k]: Number(val) }))} />
                ))}
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor="settings-date" className="label">{t('admin.settings.effectiveDate')}</label>
                <input id="settings-date" type="date" value={date} min={today()} onChange={(e) => setDate(e.target.value)} className="input" required />
              </div>
              <div>
                <label htmlFor="settings-note" className="label">{t('admin.settings.note')}</label>
                <input id="settings-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className="input" />
              </div>
            </div>

            <p className="rounded-xl bg-gold-50/70 p-3 text-xs text-navy-900 ring-1 ring-gold-300/70">{t('admin.settings.effectNote')}</p>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDraft(null)} className="btn-ghost">{t('common.cancel')}</button>
              <button type="submit" disabled={busy || !dirty} className="btn-primary"><Save className="h-4 w-4" aria-hidden />{t('admin.settings.confirm')}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}