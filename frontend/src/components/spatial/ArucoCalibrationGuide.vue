<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Download, Loader2, Printer, Ruler, ScanLine, Upload } from 'lucide-vue-next'
import { useArucoCalibrationPdf } from '@/composables/spatial/useArucoCalibrationPdf'

const { t } = useI18n()
const { isDownloading, downloadPdf } = useArucoCalibrationPdf()
const isGuideOpen = ref(false)
</script>

<template>
  <div
    class="w-full max-w-4xl mx-auto px-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted-foreground font-inter"
  >
    <div class="flex items-center gap-2 min-w-0">
      <Ruler class="w-3.5 h-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />
      <span class="leading-snug">{{ t('spatial.arucoDescription') }}</span>
    </div>

    <div class="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
      <button
        type="button"
        class="text-muted-foreground hover:text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground transition-colors cursor-pointer"
        @click="isGuideOpen = true"
      >
        {{ t('spatial.arucoHowItWorks') }}
      </button>

      <span class="text-border select-none" aria-hidden="true">·</span>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
        :disabled="isDownloading"
        @click="downloadPdf"
      >
        <Loader2 v-if="isDownloading" class="w-3.5 h-3.5 animate-spin" />
        <Download v-else class="w-3.5 h-3.5" />
        <span>{{ t('spatial.arucoDownloadPdf') }}</span>
      </button>
    </div>
  </div>

  <Dialog v-model:open="isGuideOpen">
    <DialogContent class="sm:max-w-md font-inter">
      <DialogHeader>
        <DialogTitle>{{ t('spatial.arucoTitle') }}</DialogTitle>
      </DialogHeader>

      <ul class="space-y-4 py-2">
        <li class="flex items-start gap-3">
          <div class="p-2 rounded-lg bg-muted/50 text-primary shrink-0" aria-hidden="true">
            <Printer class="w-4 h-4" />
          </div>
          <div class="space-y-0.5">
            <p class="text-sm font-medium text-foreground">{{ t('spatial.arucoStep1Title') }}</p>
            <p class="text-xs text-muted-foreground font-glegoo leading-relaxed">
              {{ t('spatial.arucoStep1Desc') }}
            </p>
          </div>
        </li>

        <li class="flex items-start gap-3">
          <div class="p-2 rounded-lg bg-muted/50 text-primary shrink-0" aria-hidden="true">
            <ScanLine class="w-4 h-4" />
          </div>
          <div class="space-y-0.5">
            <p class="text-sm font-medium text-foreground">{{ t('spatial.arucoStep2Title') }}</p>
            <p class="text-xs text-muted-foreground font-glegoo leading-relaxed">
              {{ t('spatial.arucoStep2Desc') }}
            </p>
          </div>
        </li>

        <li class="flex items-start gap-3">
          <div class="p-2 rounded-lg bg-muted/50 text-primary shrink-0" aria-hidden="true">
            <Upload class="w-4 h-4" />
          </div>
          <div class="space-y-0.5">
            <p class="text-sm font-medium text-foreground">{{ t('spatial.arucoStep3Title') }}</p>
            <p class="text-xs text-muted-foreground font-glegoo leading-relaxed">
              {{ t('spatial.arucoStep3Desc') }}
            </p>
          </div>
        </li>
      </ul>

      <p class="text-xs text-muted-foreground font-glegoo leading-relaxed border-t border-border/60 pt-3">
        {{ t('spatial.arucoStepFallback') }}
      </p>

      <DialogFooter>
        <Button
          type="button"
          class="w-full sm:w-auto gap-2 cursor-pointer"
          :disabled="isDownloading"
          @click="downloadPdf"
        >
          <Loader2 v-if="isDownloading" class="w-4 h-4 animate-spin" />
          <Download v-else class="w-4 h-4" />
          <span>{{ t('spatial.arucoDownloadPdf') }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
