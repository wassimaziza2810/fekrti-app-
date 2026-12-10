import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RotateCw, ZoomIn, ZoomOut, Maximize2, FileWarning } from 'lucide-react'
import { roomService } from '../../services/roomService'
import { formatDate } from '../../services/format'

/**
 * Admin-only ID viewer: files load with the admin token as short-lived object URLs (never cached, every open audited
 * server-side). Zoom, rotate, a diagonal watermark, no download button, right-click save discouraged (not real security).
 */
export default function DocumentViewer({ files = [] }) {
  const { t } = useTranslation()
  const [active, setActive] = useState(files[0]?.id)
  const [doc, setDoc] = useState(null)
  const [error, setError] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [rotate, setRotate] = useState(0)

  useEffect(() => {
    if (!active) return
    let url
    let live = true
    setDoc(null)
    setError(false)
    setZoom(1)
    setRotate(0)
    roomService.fileUrl(active).then(
      (d) => {
        url = d.url
        if (live) setDoc(d)
        else URL.revokeObjectURL(d.url)
      },
      () => live && setError(true),
    )
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [active])

  if (!files.length)
    return (
      <div className="flex min-h-[18rem] flex-col items-center justify-center gap-2 rounded-2xl panel-dark p-6 text-center">
        <FileWarning className="h-8 w-8" aria-hidden />
        <p>{t('admin.room.viewer.none')}</p>
      </div>
    )

  const mark = `Fekrti · admin · ${formatDate(new Date().toISOString())}`
  const tool = 'icon-btn bg-white/10 text-white hover:bg-white/20'
  return (
    <div className="rounded-2xl panel-dark p-3 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label={t('admin.room.viewer.sides')} className="flex flex-wrap gap-1">
          {files.map((f) => (
            <button key={f.id} type="button" role="tab" aria-selected={active === f.id} onClick={() => setActive(f.id)} className={`min-h-[44px] rounded-full px-3 text-sm font-semibold ${active === f.id ? 'bg-white text-navy-950' : 'text-navy-100 hover:bg-white/10'}`}>
              {t(`shared.verify.fields.${f.slot}`)}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          <button type="button" className={tool} onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} aria-label={t('admin.room.viewer.zoomOut')}><ZoomOut className="h-5 w-5" aria-hidden /></button>
          <button type="button" className={tool} onClick={() => setZoom((z) => Math.min(3, z + 0.25))} aria-label={t('admin.room.viewer.zoomIn')}><ZoomIn className="h-5 w-5" aria-hidden /></button>
          <button type="button" className={tool} onClick={() => (setZoom(1), setRotate(0))} aria-label={t('admin.room.viewer.fit')}><Maximize2 className="h-5 w-5" aria-hidden /></button>
          <button type="button" className={tool} onClick={() => setRotate((r) => (r + 90) % 360)} aria-label={t('admin.room.viewer.rotate')}><RotateCw className="h-5 w-5" aria-hidden /></button>
        </div>
      </div>
      <div className="relative mt-3 flex h-[22rem] items-center justify-center overflow-auto rounded-xl bg-black/40 sm:h-[30rem]" onContextMenu={(e) => e.preventDefault()}>
        {error ? (
          <p className="text-navy-200">{t('admin.room.viewer.error')}</p>
        ) : !doc ? (
          <p className="text-navy-200" role="status">{t('admin.room.viewer.loading')}</p>
        ) : doc.type === 'application/pdf' ? (
          <iframe title={t('admin.room.viewer.pdfTitle')} src={`${doc.url}#toolbar=0`} className="h-full w-full bg-white" style={{ transform: `rotate(${rotate}deg)` }} />
        ) : (
          <img src={doc.url} alt={t('admin.room.viewer.alt')} draggable={false} className="max-h-full max-w-full select-none transition-transform duration-200" style={{ transform: `scale(${zoom}) rotate(${rotate}deg)` }} />
        )}
        {/* Watermark drawn over the document: discourages screenshots leaving the admin room. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none overflow-hidden">
          <div className="absolute -inset-1/2 grid rotate-[-30deg] grid-cols-3 content-center gap-x-16 gap-y-20">
            {Array.from({ length: 24 }, (_, i) => (
              <span key={i} className="whitespace-nowrap text-sm font-semibold text-white/15">{mark}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
