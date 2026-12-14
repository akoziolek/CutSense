<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import PatternPiecePreview from '@/components/patterns/PatternPiecePreview.vue'
import type { Point2D, PointMm } from '@/types/geometry'

const props = defineProps<{
  label: string
  points: PointMm[]
  preview?: {
    imageUrl: string
    points: Point2D[]
    shapeIndex: number
    allShapes: Point2D[][]
  }
  normalCount: number
  mirroredCount: number
  fabricLabel?: string
  fabricPillClass?: string
  selected: boolean
  activeFabricMatch?: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle'): void
  (e: 'unassign'): void
}>()
const { t } = useI18n()

const shape = computed(() => {
  const pts = props.points
  if (!pts.length) return { viewBox: '0 0 1 1', polygon: '' }

  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const w = maxX - minX || 1
  const h = maxY - minY || 1
  const pad = Math.max(w, h) * 0.08

  return {
    viewBox: `${minX - pad} ${-maxY - pad} ${w + pad * 2} ${h + pad * 2}`,
    polygon: pts.map((p) => `${p.x},${-p.y}`).join(' '),
  }
})
</script>

<template>
  <div
    data-fabric-piece-card
    role="button"
    tabindex="0"
    class="group block w-full cursor-pointer rounded-xl text-left focus-visible:outline-none"
    :aria-pressed="selected"
    @click="emit('toggle')"
    @keydown.enter.prevent="emit('toggle')"
    @keydown.space.prevent="emit('toggle')"
  >
    <Card
      class="relative gap-2 p-3 transition-all group-focus-visible:ring-2 group-focus-visible:ring-ring"
      :class="
        selected
          ? 'ml-1 border-2 !border-primary shadow-lg'
          : activeFabricMatch
            ? 'border-2 !border-primary bg-primary/5 shadow-md'
          : 'border-muted shadow-xs hover:shadow-md'
      "
    >
      <div class="absolute right-1 top-1 z-50 p-1">
        <Checkbox :model-value="selected" class="pointer-events-none bg-background" tabindex="-1" />
      </div>

      <div class="aspect-square overflow-hidden rounded-md bg-muted/20">
        <PatternPiecePreview
          v-if="preview"
          fill
          :interactive="false"
          :image-url="preview.imageUrl"
          :points="preview.points"
          :shape-index="preview.shapeIndex"
          :all-shapes="preview.allShapes"
        />
        <svg
          v-else
          :viewBox="shape.viewBox"
          class="h-full w-full p-3"
          role="img"
          :aria-label="label"
        >
          <polygon
            :points="shape.polygon"
            class="fill-brand-violet/40 stroke-foreground"
            stroke-width="2"
            stroke-linejoin="round"
            vector-effect="non-scaling-stroke"
          />
        </svg>
      </div>

      <div class="space-y-1">
        <p class="truncate text-xs font-bold font-inter">{{ label }}</p>
        <p class="text-xs text-muted-foreground">
          {{ t('optimizations.pieceNormalCount', { count: normalCount }) }}
          ·
          {{ t('optimizations.pieceMirroredCount', { count: mirroredCount }) }}
        </p>
        <Badge
          v-if="fabricLabel"
          variant="secondary"
          class="max-w-full gap-1 rounded-md pr-1 font-normal"
          :class="fabricPillClass"
        >
          <span class="truncate">{{ fabricLabel }}</span>
          <button
            type="button"
            class="grid size-4 shrink-0 cursor-pointer place-items-center rounded-sm transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            :title="t('optimizations.unassign')"
            :aria-label="`${t('optimizations.unassign')}: ${fabricLabel}`"
            @click.stop.prevent="emit('unassign')"
            @keydown.enter.stop.prevent="emit('unassign')"
            @keydown.space.stop.prevent="emit('unassign')"
          >
            <X class="size-3" />
          </button>
        </Badge>
        <Badge
          v-else
          variant="outline"
          class="rounded-md text-xs font-semibold border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
        >
          {{ t('optimizations.noFabric') }}
        </Badge>
      </div>
    </Card>
  </div>
</template>
