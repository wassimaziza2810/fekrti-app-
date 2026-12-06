import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from '../../context/ToastContext'
import { paymentService } from '../../services/paymentService'

/**
 * PlanCards onSelect: start the card checkout. The plan changes only after the payment is verified.
 * Owner Basic is free, so only the paid plans are bought; investor Basic is a paid subscription like the others.
 */
export function usePlanSelect(role = 'owner') {
  const { t } = useTranslation()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const select = async (plan) => {
    if (plan === 'basic' && role === 'owner') return
    setBusy(true)
    try {
      await paymentService.payPlan(plan) // leaves the page for the checkout
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
      setBusy(false)
    }
  }
  return { select, busy }
}
