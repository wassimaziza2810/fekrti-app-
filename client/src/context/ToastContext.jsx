import { createContext, useCallback, useContext, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const ToastContext = createContext(null)
const ICONS = { success: CheckCircle2, info: Info, error: AlertTriangle }
const TONES = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  info: 'border-navy-200 bg-white text-navy-900',
  error: 'border-terracotta-200 bg-terracotta-50 text-terracotta-900',
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const { t } = useTranslation()
  const dismiss = useCallback((id) => setToasts((list) => list.filter((x) => x.id !== id)), [])
  const toast = useCallback(
    (message, type = 'info') => {
      const id = crypto.randomUUID()
      setToasts((list) => [...list.slice(-2), { id, message, type }])
      setTimeout(() => dismiss(id), 4500)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:pe-6">
        <AnimatePresence initial={false}>
          {toasts.map(({ id, message, type }) => {
            const Icon = ICONS[type]
            return (
              <motion.div
                key={id}
                role="status"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.24 } }}
                exit={{ opacity: 0, transition: { duration: 0.16 } }}
                className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border p-3.5 shadow-lg shadow-navy-900/5 ${TONES[type]}`}
              >
                <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                <p className="flex-1 text-sm font-medium">{message}</p>
                <button onClick={() => dismiss(id)} className="-m-2.5 inline-flex h-11 w-11 items-center justify-center rounded-full opacity-70 hover:opacity-100" aria-label={t("common.close")}>
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
