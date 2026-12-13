<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { AlertTriangle, Info } from 'lucide-vue-next'
import GridLayout from '@/components/layouts/GridLayout.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import OptimizationPreview from '@/components/optimizations/preview/OptimizationPreview.vue'
import OptimizationHeaderActions from '@/components/optimizations/OptimizationHeaderActions.vue'
import OptimizationDetailsCard from '@/components/optimizations/OptimizationDetailsCard.vue'
import OptimizationDialogs from '@/components/optimizations/OptimizationDialogs.vue'
import OptimizationStats from '@/components/optimizations/new/OptimizationStats.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { useOptimizationAddingStore } from '@/stores/addingOptimizationStore'
import { useDeleteResource } from '@/composables/resources/useDeleteResource'
import { useOptimizationRun } from '@/composables/optimization/useOptimizationRun'
import { getGeometryBoundsMm } from '@/utils/geometry'
import type { PlacedPieceViewItem } from '@/types/optimization'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()

// the same view serves an unsaved run (/optimizations/run/:runId) and a saved result (/optimizations/:id)
const isSavedRoute = computed(() => route.params.id !== undefined)
const resourceId = computed(() => String(route.params.id ?? route.params.runId ?? ''))

const isCanvasExpanded = ref(false)
const isSaveOpen = ref(false)
const isEditOpen = ref(false)

const {
  confirmOpen,
  successOpen,
  isDeleting,
  error: deleteError,
  request: requestDelete,
  confirm: confirmDelete,
  closeSuccess,
} = useDeleteResource({
  basePath: '/optimizations',
  noun: 'optimization',
  redirectTo: '/optimizations',
  getId: () => String(optimization.value?.id ?? ''),
})

const {
  optimization,
  isFetching,
  showSkeleton,
  error,
  isNotFound,
  isDownloadingPdf,
  isSaving,
  saveError,
  isRenaming,
  renameError,
  canUndo,
  canRedo,
  isLayoutIncomplete,
  clearSkeletonTimer,
  fetchOptimization,
  layoutIssueSummary,
  downloadPdf: handleDownloadPdf,
  saveOptimization,
  renameOptimization,
  movePlacement,
  undoPlacement,
  redoPlacement,
} = useOptimizationRun(isSavedRoute, resourceId)

const normalizedLayout = computed(() => {
  const opt = optimization.value
  if (!opt) {
    return {
      fabricBoundary: [] as [number, number][],
      pieces: [] as PlacedPieceViewItem[],
      coordinateOriginMm: { minX: 0, minY: 0 },
      widthMm: 0,
      heightMm: 0,
    }
  }

  const boundary = opt.fabric.boundary ?? []
  const fabricBoundary: [number, number][] =
    boundary.length >= 3
      ? boundary.map(({ x, y }) => [x, y])
      : [
          [0, 0],
          [opt.fabric.widthMm ?? 0, 0],
          [opt.fabric.widthMm ?? 0, opt.fabric.lengthMm ?? 0],
          [0, opt.fabric.lengthMm ?? 0],
        ]

  const pieceTypeNumberById = new Map<number, number>()
  for (const placement of opt.placements ?? []) {
    if (!pieceTypeNumberById.has(placement.patternPieceId)) {
      pieceTypeNumberById.set(placement.patternPieceId, pieceTypeNumberById.size + 1)
    }
  }

  const pieces: PlacedPieceViewItem[] = (opt.placements ?? []).flatMap((placement, index) => {
    if (!placement.polygon || placement.polygon.length < 3) return []
    const totalRotation =
      ((((placement.rotationAngle ?? 0) + (placement.isFlipped180 ? 180 : 0)) % 360) + 360) % 360

    return [
      {
        id: index + 1,
        index,
        patternPieceId: placement.patternPieceId,
        pieceNumber: pieceTypeNumberById.get(placement.patternPieceId) ?? index + 1,
        isMirrored: placement.isMirrored,
        rotationAngle: totalRotation,
        points: placement.polygon.map(({ x, y }): [number, number] => [x, y]),
      },
    ]
  })

  const fabricBounds = getGeometryBoundsMm([fabricBoundary])
  const bounds =
    fabricBounds.widthMm > 0 && fabricBounds.heightMm > 0
      ? fabricBounds
      : getGeometryBoundsMm([fabricBoundary, ...pieces.map((piece) => piece.points)])

  return {
    fabricBoundary,
    pieces,
    coordinateOriginMm: bounds.originMm,
    widthMm: bounds.widthMm,
    heightMm: bounds.heightMm,
  }
})

const blockedActionTooltip = computed(() => {
  if (!isLayoutIncomplete.value) return undefined
  const { outOfBoundsCount, overlapCount } = layoutIssueSummary.value
  const parts: string[] = []
  if (outOfBoundsCount > 0) {
    parts.push(t('optimizations.blockedOutOfBounds', { count: outOfBoundsCount }))
  }
  if (overlapCount > 0) {
    parts.push(t('optimizations.blockedOverlap', { count: overlapCount }))
  }
  return t('optimizations.incompleteLayoutTooltip', { reasons: parts.join(', ') })
})

const openSave = () => {
  if (isLayoutIncomplete.value) {
    toast.warning(blockedActionTooltip.value ?? t('optimizations.incompleteLayoutWarning'))
    return
  }
  saveError.value = ''
  isSaveOpen.value = true
}

const handleSave = async (name: string) => {
  const id = await saveOptimization(name)
  if (id !== null) {
    useOptimizationAddingStore().reset()
    isSaveOpen.value = false
    await router.replace({ name: 'OptimizationDetails', params: { id } })
  }
}

const openEdit = () => {
  renameError.value = ''
  isEditOpen.value = true
}

const handleRename = async (name: string) => {
  if (await renameOptimization(name)) isEditOpen.value = false
}

const handleMovePiece = async ({
  index,
  deltaXMm,
  deltaYMm,
}: {
  index: number
  deltaXMm: number
  deltaYMm: number
}) => {
  const current = optimization.value?.placements?.[index]
  if (!current || optimization.value?.isSaved) return

  const nextX = Number((current.x + deltaXMm).toFixed(3))
  const nextY = Number((current.y + deltaYMm).toFixed(3))
  await movePlacement(index, nextX, nextY)
}

watch(
  [isSavedRoute, resourceId],
  ([, id], _, onCleanup) => {
    if (!id) return
    const activeSignal = { active: true }
    onCleanup(() => {
      activeSignal.active = false
      clearSkeletonTimer()
    })
    fetchOptimization(activeSignal)
  },
  { immediate: true },
)
</script>

<template>
  <GridLayout>
    <div class="mx-auto w-full max-w-screen-2xl space-y-6 px-4 py-6 sm:px-12 sm:py-10 lg:px-14">
      <PageHeader :show-back="false">
        <span class="[word-spacing:0.15em]">
          {{
            optimization
              ? (optimization.name ?? t('optimizations.resultsTitle'))
              : isFetching
                ? ''
                : t('optimizations.details')
          }}
        </span>
        <template #actions>
          <OptimizationHeaderActions
            v-if="optimization && optimization.wasSuccessful"
            :show-download="true"
            :is-downloading="isDownloadingPdf"
            :show-save="!optimization.isSaved"
            :show-details-actions="optimization.isSaved"
            :is-layout-incomplete="isLayoutIncomplete"
            :blocked-tooltip="blockedActionTooltip"
            @download-pdf="handleDownloadPdf"
            @save="openSave"
            @edit="openEdit"
            @delete="requestDelete"
          />
        </template>
      </PageHeader>

      <Transition
        mode="out-in"
        enter-active-class="transition-opacity duration-150 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition-opacity duration-150 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <main
          v-if="showSkeleton"
          key="skeleton"
          class="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:items-start"
        >
          <div class="w-full space-y-3">
            <Skeleton class="h-7 w-44" />
            <Skeleton class="h-[460px] w-full rounded-md" />
          </div>
          <div class="space-y-7">
            <div class="space-y-3">
              <Skeleton class="h-7 w-48" />
              <Skeleton class="h-44 w-full rounded-md" />
            </div>
            <div class="space-y-3">
              <Skeleton class="h-7 w-32" />
              <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Skeleton class="h-24 w-full rounded-md" />
                <Skeleton class="h-24 w-full rounded-md" />
                <Skeleton class="h-24 w-full rounded-md" />
                <Skeleton class="h-24 w-full rounded-md" />
              </div>
            </div>
          </div>
        </main>

        <main v-else-if="error" key="error">
          <ErrorState
            :title="t(isNotFound ? 'optimizations.notFound' : 'optimizations.unableToLoad')"
            :message="isNotFound ? t('optimizations.notFoundMessage') : error"
            :code="t(isNotFound ? 'common.errors.notFoundCode' : 'common.errors.errorCode')"
            :retry-label="isNotFound ? undefined : t('common.actions.tryAgain')"
            retry-button-class="border-brand-green/40 text-foreground hover:bg-brand-green hover:text-brand-green-foreground"
            :back-label="t('optimizations.newOptimization')"
            back-button-class="bg-brand-green text-brand-green-foreground hover:bg-brand-green/80"
            :back-to="{ name: 'OptimizationNew' }"
            @retry="fetchOptimization()"
          />
        </main>

        <main v-else-if="optimization" key="content">
          <ErrorState
            v-if="!optimization.wasSuccessful"
            variant="info"
            :message="t('optimizations.failedDescription')"
            :back-label="t('optimizations.newOptimization')"
            :back-to="{ name: 'OptimizationNew' }"
          />

          <div v-else class="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:items-start">
            <div
              :class="isCanvasExpanded ? 'lg:col-span-2' : 'lg:col-span-1'"
              class="w-full space-y-3"
            >
              <div class="flex min-h-7 items-center justify-between gap-3">
                <h2 class="text-xl font-bold font-inter tracking-tight text-foreground">
                  {{ t('optimizations.placementOfPieces') }}
                </h2>

                <div class="flex shrink-0 items-center gap-2">
                  <span
                    v-if="isLayoutIncomplete"
                    :title="blockedActionTooltip"
                    class="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-foreground"
                  >
                    <AlertTriangle class="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span class="font-inter">
                      {{ t('optimizations.incompleteLayoutBadge') }}
                    </span>
                  </span>

                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger as-child>
                        <button
                          type="button"
                          class="cursor-help text-muted-foreground transition-colors hover:text-foreground focus:outline-hidden"
                          :aria-label="t('optimizations.placementInfoLabel')"
                        >
                          <Info class="h-4 w-4" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent
                        side="bottom"
                        align="end"
                        :side-offset="8"
                        class="max-w-[240px] rounded-xl border border-border bg-popover/95 p-3 text-pretty text-xs text-popover-foreground"
                      >
                        {{
                          optimization.isSaved
                            ? t('optimizations.placementInfoSaved')
                            : t('optimizations.runEditableDescription')
                        }}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
              </div>

              <OptimizationPreview
                v-model:is-expanded="isCanvasExpanded"
                :editable="!optimization.isSaved"
                :can-undo="canUndo"
                :can-redo="canRedo"
                :fabric-shape="normalizedLayout.fabricBoundary"
                :pieces="normalizedLayout.pieces"
                :coordinate-origin-mm="normalizedLayout.coordinateOriginMm"
                :canvas-width-mm="normalizedLayout.widthMm"
                :canvas-height-mm="normalizedLayout.heightMm"
                :seam-allowance-mm="optimization.seamAllowanceMm"
                :cutting-allowance-mm="optimization.cuttingAllowanceMm"
                :photo-url="optimization.fabric.pictureUrl ?? null"
                :photo-width-mm="optimization.fabric.imageWidthMm ?? null"
                :photo-height-mm="optimization.fabric.imageHeightMm ?? null"
                @move-piece="handleMovePiece"
                @undo="undoPlacement"
                @redo="redoPlacement"
              />
            </div>

            <div
              :class="
                isCanvasExpanded
                  ? 'grid grid-cols-1 gap-8 pt-2 lg:col-span-2 lg:grid-cols-2'
                  : 'space-y-7 lg:col-span-1'
              "
            >
              <OptimizationDetailsCard :optimization="optimization" />

              <OptimizationStats
                :stats="optimization.stats"
                :execution-time="optimization.executionTime"
                :is-layout-incomplete="isLayoutIncomplete"
                :unavailable-tooltip="isLayoutIncomplete ? blockedActionTooltip : undefined"
              />
            </div>
          </div>
        </main>
      </Transition>
    </div>

    <OptimizationDialogs
      v-model:save-open="isSaveOpen"
      v-model:edit-open="isEditOpen"
      :resource-name="optimization?.name"
      :is-saving="isSaving"
      :save-error="saveError"
      :is-renaming="isRenaming"
      :rename-error="renameError"
      :confirm-delete-open="confirmOpen"
      :success-delete-open="successOpen"
      :is-deleting="isDeleting"
      :delete-error="deleteError"
      @save="handleSave"
      @rename="handleRename"
      @confirm-delete="confirmDelete"
      @cancel-delete="confirmOpen = false"
      @close-delete-success="closeSuccess"
    />
  </GridLayout>
</template>
