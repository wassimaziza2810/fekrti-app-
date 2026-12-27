import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'motion/react'
import { Mail, Phone, MessageCircle, LifeBuoy, X } from 'lucide-react'

// Brand glyphs are not in lucide; small inline SVG marks keep us emoji-free.
const Brand = ({ d }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
    <path d={d} />
  </svg>
)
const FACEBOOK = 'M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v9h4v-9h3l.5-4h-3.5V9c0-.6.4-1 1-1z'
const INSTAGRAM = 'M12 7.2A4.8 4.8 0 1 0 12 16.8 4.8 4.8 0 0 0 12 7.2zm0 7.8a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM17.3 5.6a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2zM12 2.5c-2.6 0-2.9 0-3.9.1C4.6 2.7 2.7 4.6 2.6 8.1 2.5 9.1 2.5 9.4 2.5 12s0 2.9.1 3.9c.1 3.5 2 5.4 5.5 5.5 1 .1 1.3.1 3.9.1s2.9 0 3.9-.1c3.5-.1 5.4-2 5.5-5.5.1-1 .1-1.3.1-3.9s0-2.9-.1-3.9c-.1-3.5-2-5.4-5.5-5.5-1-.1-1.3-.1-3.9-.1z'
const LINKEDIN = 'M4.5 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM3 9h3v12H3zM9 9h3v1.7c.5-.9 1.7-1.9 3.6-1.9 3.2 0 4.4 2 4.4 5.4V21h-3v-6.1c0-1.6-.3-3-2.1-3S12 13.2 12 14.8V21H9z'

// ponytail: contact handles are constants; move to a CMS/settings endpoint when the team has real accounts.
export const CHANNELS = [
  { key: 'whatsapp', href: 'https://wa.me/21670000000', icon: <MessageCircle className="h-5 w-5" aria-hidden />, tone: 'hover:bg-emerald-600' },
  { key: 'facebook', href: 'https://facebook.com/', icon: <Brand d={FACEBOOK} />, tone: 'hover:bg-navy-700' },
  { key: 'instagram', href: 'https://instagram.com/', icon: <Brand d={INSTAGRAM} />, tone: 'hover:bg-terracotta-600' },
  { key: 'linkedin', href: 'https://linkedin.com/', icon: <Brand d={LINKEDIN} />, tone: 'hover:bg-navy-800' },
  { key: 'email', href: 'mailto:contact@fekrti.tn', icon: <Mail className="h-5 w-5" aria-hidden />, tone: 'hover:bg-sand-700' },
  { key: 'phone', href: 'tel:+21670000000', icon: <Phone className="h-5 w-5" aria-hidden />, tone: 'hover:bg-emerald-700' },
]

/** Dock of icon buttons (WhatsApp, Facebook, Instagram, LinkedIn, email, phone). */
export function ContactDock({ dark = false }) {
  const { t } = useTranslation()
  return (
    <ul className="flex flex-wrap gap-2">
      {CHANNELS.map((c) => (
        <li key={c.key}>
          <a
            href={c.href}
            target={c.href.startsWith('http') ? '_blank' : undefined}
            rel="noreferrer"
            aria-label={t(`ui.contact.${c.key}`)}
            title={t(`ui.contact.${c.key}`)}
            className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl transition-colors duration-200 hover:text-white ${c.tone} ${dark ? 'bg-white/10 text-white' : 'bg-white text-navy-900 ring-1 ring-ink-100'}`}
          >
            {c.icon}
          </a>
        </li>
      ))}
    </ul>
  )
}

/** Floating help button on every logged-in page: opens the contact channels. */
export function FloatingHelp() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <div className="fixed bottom-24 end-4 z-30 md:bottom-6 md:end-6">
      <AnimatePresence>
        {open && (
          <motion.div
            id="help-panel"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.2 } }}
            exit={{ opacity: 0, y: 6, transition: { duration: 0.14 } }}
            className="absolute bottom-16 end-0 w-72 rounded-3xl border border-white/60 bg-white/80 p-4 shadow-lift backdrop-blur-2xl"
          >
            <p className="font-semibold text-navy-900">{t('ui.contact.title')}</p>
            <p className="mb-3 mt-1 text-sm text-ink-600">{t('ui.contact.text')}</p>
            <ContactDock />
          </motion.div>
        )}
      </AnimatePresence>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="help-panel"
        aria-label={open ? t('common.close') : t('ui.contact.help')}
        className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-white shadow-lg shadow-navy-900/30 hover:bg-navy-800"
      >
        {open ? <X className="h-6 w-6" aria-hidden /> : <LifeBuoy className="h-6 w-6" aria-hidden />}
      </button>
    </div>
  )
}
