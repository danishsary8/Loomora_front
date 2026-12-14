import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui'
import { authApi, errorMessage } from '@/lib/api'
import { FormError, FormSuccess } from './FormError'

type Outcome = { kind: 'sent' } | { kind: 'failed'; message: string }

/** Asks the API for a new confirmation email (needs a signed-in user). */
export function ResendVerification() {
  const { t } = useTranslation()
  const [pending, setPending] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | undefined>()

  async function resend() {
    setPending(true)
    setOutcome(undefined)
    try {
      await authApi.resendVerification()
      setOutcome({ kind: 'sent' })
    } catch (error) {
      setOutcome({ kind: 'failed', message: errorMessage(t, error) })
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Button variant="secondary" fullWidth disabled={pending} onClick={() => void resend()}>
        {t(pending ? 'auth.resend.sending' : 'auth.resend.action')}
      </Button>
      {outcome?.kind === 'sent' && <FormSuccess>{t('auth.resend.sent')}</FormSuccess>}
      <FormError message={outcome?.kind === 'failed' ? outcome.message : undefined} />
    </div>
  )
}
