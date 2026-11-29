import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { apiBlob } from '@/api/client'

export function useArucoCalibrationPdf() {
  const { t, locale } = useI18n()
  const isDownloading = ref(false)

  const downloadPdf = async () => {
    if (isDownloading.value) return
    isDownloading.value = true
    try {
      const lang = locale.value === 'pl' ? 'pl' : 'en'
      const blob = await apiBlob(`/calibration/aruco-pdf?lang=${lang}`)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `aruco-calibration-a4-${lang}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch {
      toast.error(t('spatial.arucoDownloadError'))
    } finally {
      isDownloading.value = false
    }
  }

  return {
    isDownloading,
    downloadPdf,
  }
}
