<script setup lang="ts">
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Download, FileText, Loader2, LogIn, Maximize2, Save } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import DetailsActions from '@/components/common/DetailsActions.vue'
import { login, useAuth } from '@/stores/authStore'

defineProps<{
  showDownload: boolean
  isDownloading: boolean
  showSave: boolean
  showDetailsActions: boolean
  isLayoutIncomplete: boolean
  blockedTooltip?: string
}>()

const emit = defineEmits<{
  downloadPdf: [format: 'a4' | 'actual']
  save: []
  edit: []
  delete: []
}>()

const route = useRoute()
const { t } = useI18n()
const { state: auth } = useAuth()
</script>

<template>
  <div class="flex flex-wrap items-center justify-end gap-2.5 font-inter">
    <TooltipProvider v-if="showDownload">
      <Tooltip :disabled="!isLayoutIncomplete">
        <TooltipTrigger as-child>
          <span class="inline-flex">
            <DropdownMenu>
              <DropdownMenuTrigger as-child>
                <Button
                  variant="outline"
                  class="h-9 cursor-pointer gap-2 rounded-lg border-[1.5px] border-foreground bg-background px-4 font-medium text-foreground shadow-2xs hover:bg-muted/20 disabled:cursor-not-allowed disabled:opacity-50"
                  :disabled="isDownloading || isLayoutIncomplete"
                >
                  <Loader2 v-if="isDownloading" class="h-4 w-4 animate-spin" />
                  <Download v-else class="h-4.5 w-4.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                class="w-64 max-w-[calc(100vw-2rem)] border border-foreground/30 p-1.5 shadow-md sm:w-72"
              >
                <DropdownMenuItem
                  :disabled="isLayoutIncomplete"
                  class="cursor-pointer items-start gap-2.5 rounded-md p-2.5"
                  @select="emit('downloadPdf', 'a4')"
                >
                  <FileText class="mt-0.5 h-4 w-4 shrink-0" />
                  <div class="flex flex-col gap-0.5">
                    <span class="font-inter font-medium leading-tight">
                      {{ t('optimizations.downloadPdfA4') }}
                    </span>
                    <span class="text-xs leading-snug text-muted-foreground">
                      {{ t('optimizations.downloadPdfA4Description') }}
                    </span>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  :disabled="isLayoutIncomplete"
                  class="cursor-pointer items-start gap-2.5 rounded-md p-2.5"
                  @select="emit('downloadPdf', 'actual')"
                >
                  <Maximize2 class="mt-0.5 h-4 w-4 shrink-0" />
                  <div class="flex flex-col gap-0.5">
                    <span class="font-inter font-medium leading-tight">
                      {{ t('optimizations.downloadPdfActual') }}
                    </span>
                    <span class="text-xs leading-snug text-muted-foreground">
                      {{ t('optimizations.downloadPdfActualDescription') }}
                    </span>
                  </div>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        </TooltipTrigger>
        <TooltipContent
          v-if="isLayoutIncomplete && blockedTooltip"
          side="bottom"
          align="end"
          class="w-64 border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
        >
          {{ blockedTooltip }}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>

    <TooltipProvider v-if="showSave">
      <Tooltip :disabled="!isLayoutIncomplete">
        <TooltipTrigger as-child>
          <span class="inline-flex">
            <Button
              v-if="auth.user"
              :disabled="isLayoutIncomplete"
              class="h-9 cursor-pointer gap-2 rounded-lg border-[1.5px] border-foreground bg-brand-pink/50 px-4 font-medium text-foreground shadow-2xs hover:bg-brand-pink/80 disabled:cursor-not-allowed disabled:opacity-50"
              @click="emit('save')"
            >
              <Save class="h-4.5 w-4.5" />
              <span>{{ t('optimizations.save') }}</span>
            </Button>
            <Button
              v-else
              variant="outline"
              :disabled="isLayoutIncomplete"
              class="h-9 cursor-pointer gap-2 rounded-lg border-[1.5px] border-foreground bg-background px-4 font-medium text-foreground shadow-2xs hover:bg-muted/20"
              @click="login(route.fullPath)"
            >
              <LogIn class="h-4.5 w-4.5" />
              <span>{{ t('optimizations.signInToSave') }}</span>
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent
          v-if="isLayoutIncomplete && blockedTooltip"
          side="bottom"
          align="end"
          class="w-64 border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
        >
          {{ blockedTooltip }}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>

    <DetailsActions
      v-if="showDetailsActions"
      :edit-label="t('common.actions.edit')"
      @edit="emit('edit')"
      @delete="emit('delete')"
    />
  </div>
</template>
