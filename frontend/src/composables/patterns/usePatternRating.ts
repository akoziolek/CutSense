import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { api, ApiError } from '@/api/client'
import { login } from '@/stores/authStore'
import type { PatternRatingState } from '@/types/pattern'

export function usePatternRating() {
  const { t } = useI18n()
  const pending = ref(false)
  const signIn = () => login(window.location.pathname + window.location.search)

  const rate = async (
    patternId: number,
    value: number,
    currentRating: number | null,
  ): Promise<PatternRatingState | null> => {
    if (pending.value || value === currentRating) return null

    pending.value = true
    try {
      const result = await api<PatternRatingState>(`/patterns/${patternId}/rating`, {
        method: 'PUT',
        body: JSON.stringify({ rating: value }),
      })
      toast.success(
        currentRating !== null ? t('patterns.ratingUpdated') : t('patterns.ratingSaved'),
      )
      return result
    } catch (e) {
      toast.error(t('patterns.ratingSaveError'), {
        description: e instanceof ApiError ? e.body.message : t('patterns.ratingTryAgain'),
      })
      return null
    } finally {
      pending.value = false
    }
  }

  return { pending, rate, signIn }
}
