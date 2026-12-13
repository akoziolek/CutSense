<script setup lang="ts">
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Trash2, Info } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import SidebarThreadDirection from '@/components/spatial/sidebar/SidebarThreadDirection.vue'
import PatternPiecePreview from '@/components/patterns/PatternPiecePreview.vue'
import type { PieceImageSource, Point2D } from '@/types/geometry'
import type { OptimizationPieceConfig } from '@/types/optimization'
import { MAX_PIECE_COPIES } from '@/utils/optimizationConfig'
import { useOptimizationAddingStore } from '@/stores/addingOptimizationStore'

const props = defineProps<{
  piece: OptimizationPieceConfig
  label: string
  points: Point2D[]
  imageUrl?: string
  shapeIndex: number
  allShapes: Point2D[][]
  image?: PieceImageSource
  canDelete: boolean
}>()

const emit = defineEmits<{
  (e: 'update', partial: Partial<Omit<OptimizationPieceConfig, 'key'>>): void
  (
    e: 'quantityInvalid',
    key: 'normalCount' | 'mirroredCount',
    invalid: boolean,
    rawValue?: string,
  ): void
  (e: 'duplicate'): void
  (e: 'remove'): void
}>()
const { t } = useI18n()
const store = useOptimizationAddingStore()

const initialRaw = (key: 'normalCount' | 'mirroredCount') =>
  store.getPieceQuantityRaw(props.piece.key, key) ?? String(props.piece[key])

const rawValues = reactive<Record<'normalCount' | 'mirroredCount', string>>({
  normalCount: initialRaw('normalCount'),
  mirroredCount: initialRaw('mirroredCount'),
})

const isFieldInvalid = (key: 'normalCount' | 'mirroredCount') =>
  store.getPieceQuantityRaw(props.piece.key, key) !== null
const isSkipped = computed(
  () => props.piece.normalCount + props.piece.mirroredCount === 0,
)

const quantityFields = [
  { key: 'normalCount', label: 'normal' },
  { key: 'mirroredCount', label: 'mirrored' },
] as const

const onQuantity = (key: (typeof quantityFields)[number]['key'], raw: string | number) => {
  rawValues[key] = String(raw)
  if (raw === '') {
    emit('quantityInvalid', key, true, '')
    return
  }
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_PIECE_COPIES) {
    emit('quantityInvalid', key, true, String(raw))
    return
  }
  emit('quantityInvalid', key, false, String(parsed))
  emit('update', { [key]: parsed })
}
</script>

<template>
  <article
    :class="isSkipped ? 'opacity-60' : ''"
    class="flex flex-col items-center gap-5 overflow-hidden rounded-md border border-muted bg-card p-4 shadow-xs transition-all hover:shadow-md sm:p-5 xl:flex-row xl:items-start"
  >
    <PatternPiecePreview
      :image-url="image?.url ?? imageUrl"
      :points="points"
      :shape-index="shapeIndex"
      :all-shapes="allShapes"
      :image-width-mm="image?.imageWidthMm"
      :image-height-mm="image?.imageHeightMm"
    />

    <div class="flex w-full min-w-0 flex-1 flex-col py-0.5">
      <div
        class="mb-4 flex items-center justify-between gap-4 border-b border-border/60 dark:border-muted pb-2"
      >
        <div class="flex min-w-0 items-center gap-2">
          <h2 class="truncate text-xl font-bold font-inter tracking-tight text-foreground">
            {{ label }}
          </h2>
          <span
            v-if="isSkipped"
            class="shrink-0 rounded-full border border-muted bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
          >
            {{ $t('optimizations.skipped') }}
          </span>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            class="h-8 w-8 cursor-pointer rounded-lg"
            :title="$t('optimizations.duplicatePieceDescription')"
            @click="emit('duplicate')"
          >
            <Copy class="h-4 w-4" />
            <span class="sr-only">{{ $t('optimizations.duplicatePiece') }}</span>
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            class="h-8 w-8 cursor-pointer rounded-lg bg-destructive/15! text-destructive! transition-colors hover:bg-destructive/20! hover:text-destructive! disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="!canDelete"
            :title="$t('optimizations.removePiece')"
            @click="emit('remove')"
          >
            <Trash2 class="h-4 w-4" />
            <span class="sr-only">{{ $t('optimizations.removePiece') }}</span>
          </Button>
        </div>
      </div>

      <div class="flex flex-col gap-4 md:flex-row xl:items-start xl:gap-8">
        <div class="shrink-0 space-y-2">
          <div class="flex items-center gap-2">
            <Copy class="h-4 w-4 text-foreground" />
            <h3 class="text-xs font-bold font-inter uppercase tracking-wider text-foreground">
              {{ $t('optimizations.numberOfPieces') }}
            </h3>
          </div>
          <div class="flex items-center gap-3 pt-0.5 text-xs sm:gap-4">
            <label
              v-for="field in quantityFields"
              :key="field.key"
              class="flex items-center gap-2 font-medium"
            >
              <span class="text-muted-foreground">{{ $t(`patterns.${field.label}`) }}</span>
              <Input
                type="number"
                min="0"
                :max="MAX_PIECE_COPIES"
                :aria-invalid="isFieldInvalid(field.key)"
                :model-value="rawValues[field.key]"
                :class="
                  isFieldInvalid(field.key)
                    ? 'border-destructive focus-visible:ring-destructive'
                    : ''
                "
                class="h-8 w-14 border border-border bg-background text-center font-mono text-xs font-semibold focus-visible:ring-2 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                @input="
                  (e: Event) => {
                    const target = e.target as HTMLInputElement
                    onQuantity(field.key, target.value)
                  }
                "
                @blur="
                  (e: Event) => {
                    const target = e.target as HTMLInputElement
                    if (target.value === '') {
                      rawValues[field.key] = '0'
                      emit('update', { [field.key]: 0 })
                      emit('quantityInvalid', field.key, false)
                      target.value = '0'
                    }
                  }
                "
              />
            </label>
          </div>
          <p
            v-for="field in quantityFields"
            v-show="isFieldInvalid(field.key)"
            :key="`error-${field.key}`"
            class="text-[11px] text-destructive leading-tight"
            role="alert"
          >
            {{ t('optimizations.pieceCopyRangeError', { min: 0, max: MAX_PIECE_COPIES }) }}
          </p>
        </div>

        <div class="hidden h-10 w-px shrink-0 self-center bg-border/60 xl:block" />

        <div
          class="w-full max-w-[260px] shrink-0 space-y-3 [&_div.bg-card]:border-none [&_div.bg-card]:p-0 [&_div.bg-card]:shadow-none [&_div.border-b]:mb-2 [&_div.border-b]:border-b-0"
        >
          <SidebarThreadDirection
            :thread-angle="piece.direction"
            @update:thread-angle="(value: number) => emit('update', { direction: value })"
          />

          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <Label
                :for="`two-way-${piece.key}`"
                class="cursor-pointer text-xs font-medium text-muted-foreground"
              >
                {{ $t('optimizations.twoWay') }}
              </Label>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger as-child>
                    <button
                      type="button"
                      class="cursor-help text-muted-foreground transition-colors hover:text-foreground focus:outline-hidden"
                    >
                      <Info class="h-3.5 w-3.5" />
                      <span class="sr-only">{{ $t('optimizations.twoWay') }}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="bottom"
                    align="start"
                    :side-offset="8"
                    class="max-w-[240px] text-pretty text-xs text-popover-foreground bg-popover/95 border border-border p-3 rounded-xl"
                  >
                    {{ $t('optimizations.allow180Rotation') }}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>

            <Switch
              :id="`two-way-${piece.key}`"
              :model-value="piece.twoWay"
              @update:model-value="(value: boolean) => emit('update', { twoWay: value })"
            />
          </div>
        </div>
      </div>
    </div>
  </article>
</template>
