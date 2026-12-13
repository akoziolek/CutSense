<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { localizedText } from '@/utils/localizedText'
import { validateAllPiecesPlacement } from '@/utils/geometry'
import { toast } from 'vue-sonner'
import {
  Download,
  FileText,
  Layers,
  Loader2,
  LogIn,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCw,
  RulerDimensionLine,
  Save,
  Scissors,
  Shapes,
  Sparkles,
  Timer,
} from 'lucide-vue-next'
import GridLayout from '@/components/layouts/GridLayout.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import DetailsCard from '@/components/common/DetailsCard.vue'
import DetailsActions from '@/components/common/DetailsActions.vue'
import DeleteDialogs from '@/components/common/DeleteDialogs.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import StatCard from '@/components/optimizations/StatCard.vue'
import OptimizationPreview from '@/components/optimizations/preview/OptimizationPreview.vue'
import SaveOptimizationModal from '@/components/optimizations/SaveOptimizationModal.vue'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppImage from '@/components/common/AppImage.vue'
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { login, useAuth } from '@/stores/authStore'
import { useOptimizationAddingStore } from '@/stores/addingOptimizationStore'
import { useDeleteResource } from '@/composables/resources/useDeleteResource'
import {
  useOptimizationGroup,
  type GroupSource,
} from '@/composables/optimization/useOptimizationGroup'
import { toPreviewLayout } from '@/utils/optimizationLayout'
import type { MetaItem } from '@/types/details'
import type { OptimizationView } from '@/types/optimization'

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const { state: auth } = useAuth()

const split = (value: unknown) =>
  typeof value === 'string' ? value.split(',').filter(Boolean) : []

// ?runs=... : fresh runs, ?ids=... : saved optimizations
const source = computed<GroupSource>(() => {
  const runs = split(route.query.runs)
  return runs.length ? { kind: 'runs', ids: runs } : { kind: 'saved', ids: split(route.query.ids) }
})
const isSavedGroup = computed(() => source.value.kind === 'saved')

const {
  items,
  isFetching,
  error,
  isNotFound,
  groupName,
  allSaved,
  totals,
  isSaving,
  saveError,
  isRenaming,
  renameError,
  downloadingKey,
  canUndo,
  canRedo,
  movePlacement,
  undoPlacement,
  redoPlacement,
  fetchAll,
  saveAll,
  rename,
  downloadPdf,
} = useOptimizationGroup(source)

const activeTab = ref('0')
const isFabricSidebarCollapsed = ref(true)
const placementPreviewRef = ref<HTMLElement | null>(null)
const { height: placementPreviewHeight } = useElementSize(placementPreviewRef, {
  width: 0,
  height: 536,
})
const isSaveOpen = ref(false)
const isEditOpen = ref(false)
const isExpanded = ref(false)
const isDownloadingAll = ref(false)

const downloadAllPdfs = async (format: 'a4' | 'actual') => {
  if (isDownloadingAll.value || downloadingKey.value !== null) return
  if (isLayoutIncomplete.value) {
    toast.warning(t('optimizations.incompleteLayoutWarning'))
    return
  }

  isDownloadingAll.value = true
  try {
    for (const [index, optimization] of items.value.entries()) {
      if (optimization.wasSuccessful) {
        await downloadPdf(optimization, format, `fabric-${index + 1}`)
      }
    }
  } finally {
    isDownloadingAll.value = false
  }
}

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
  getId: () => source.value.ids[0] ?? '',
})

const layouts = computed(() => items.value.map(toPreviewLayout))

const isLayoutIncomplete = computed(() =>
  layouts.value.some((layout, index) => {
    const opt = items.value[index]
    if (!opt || opt.isSaved) return false
    if (layout.pieces.length === 0 || layout.fabricBoundary.length < 3) return false
    return validateAllPiecesPlacement({
      piecesPoints: layout.pieces.map((piece) => piece.points),
      fabricBoundary: layout.fabricBoundary,
      totalAllowanceMm: opt.seamAllowanceMm + opt.cuttingAllowanceMm,
    }).some((result) => !result.valid)
  }),
)

const blockedActionTooltip = computed(() => {
  if (!isLayoutIncomplete.value) return undefined

  let outOfBoundsCount = 0
  let overlapCount = 0
  layouts.value.forEach((layout, index) => {
    const opt = items.value[index]
    if (!opt || opt.isSaved || layout.pieces.length === 0) return
    const validations = validateAllPiecesPlacement({
      piecesPoints: layout.pieces.map((piece) => piece.points),
      fabricBoundary: layout.fabricBoundary,
      totalAllowanceMm: opt.seamAllowanceMm + opt.cuttingAllowanceMm,
    })
    for (const result of validations) {
      if (!result.valid) {
        if (result.reason === 'out_of_bounds') outOfBoundsCount++
        else overlapCount++
      }
    }
  })

  const parts: string[] = []
  if (outOfBoundsCount > 0) {
    parts.push(t('optimizations.blockedOutOfBounds', { count: outOfBoundsCount }))
  }
  if (overlapCount > 0) {
    parts.push(t('optimizations.blockedOverlap', { count: overlapCount }))
  }
  return t('optimizations.incompleteLayoutTooltip', { reasons: parts.join(', ') })
})

const handleMovePiece = async (
  itemIndex: number,
  payload: { index: number; deltaXMm: number; deltaYMm: number },
) => {
  const current = items.value[itemIndex]?.placements[payload.index]
  if (!current || items.value[itemIndex]?.isSaved) return

  const nextX = Number((current.x + payload.deltaXMm).toFixed(3))
  const nextY = Number((current.y + payload.deltaYMm).toFixed(3))
  await movePlacement(itemIndex, payload.index, nextX, nextY)
}

const formatAreaM2 = (mm2: number) => `${(mm2 / 1_000_000).toFixed(2).replace('.', ',')} m²`
const fabricWidthMm = (o: OptimizationView) =>
  o.fabric.widthMm ?? o.fabric.imageWidthMm ?? 0
const fabricLengthMm = (o: OptimizationView) =>
  o.fabric.lengthMm ?? o.fabric.imageHeightMm ?? 0

const fabricTitle = (o: OptimizationView, index: number) =>
  `${index + 1}. ${o.fabric.name ?? `${fabricWidthMm(o) / 10} × ${fabricLengthMm(o) / 10} cm`}`

const metaItems = (o: OptimizationView): MetaItem[] => [
  {
    icon: Sparkles,
    label: t('optimizations.algorithm'),
    value: localizedText(o.algorithmName, locale.value),
  },
  {
    icon: Scissors,
    label: t('optimizations.allowances'),
    value: `${o.seamAllowanceMm} mm / ${o.cuttingAllowanceMm} mm`,
  },
]

const handleSave = async (name: string) => {
  const ids = await saveAll(name)
  if (!ids) return
  useOptimizationAddingStore().reset()
  isSaveOpen.value = false
  // from now on the page is addressed by the saved ids, so it survives a reload
  await router.replace({ name: 'OptimizationGroup', query: { ids: ids.join(',') } })
}

const handleRename = async (name: string) => {
  if (await rename(name)) isEditOpen.value = false
}

watch(
  () => route.fullPath,
  (_, __, onCleanup) => {
    const signal = { active: true }
    onCleanup(() => {
      signal.active = false
    })
    activeTab.value = '0'
    void fetchAll(signal)
  },
  { immediate: true },
)
</script>

<template>
  <GridLayout>
    <div class="mx-auto w-full max-w-screen-2xl space-y-8 px-4 py-6 sm:px-12 sm:py-10 lg:px-14">
      <PageHeader :show-back="false">
        <span class="[word-spacing:0.15em]">
          {{ groupName ?? t('optimizations.resultsTitle') }}
        </span>
        <template #actions>
          <div class="flex flex-wrap items-center justify-end gap-2.5 font-inter">
            <TooltipProvider v-if="items.some((optimization) => optimization.wasSuccessful)">
              <Tooltip :disabled="!isLayoutIncomplete">
                <TooltipTrigger as-child>
                  <span class="inline-flex">
                    <DropdownMenu>
                      <DropdownMenuTrigger as-child>
                        <Button
                          variant="outline"
                          class="h-9 gap-2 rounded-lg border border-foreground bg-background px-4 font-medium text-foreground shadow-2xs hover:bg-muted/20"
                          :disabled="isDownloadingAll || downloadingKey !== null || isLayoutIncomplete"
                        >
                          <Loader2
                            v-if="isDownloadingAll || downloadingKey !== null"
                            class="h-4 w-4 animate-spin"
                          />
                          <Download v-else class="h-4.5 w-4.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        class="w-64 max-w-[calc(100vw-2rem)] border border-foreground/30 p-1.5 shadow-md sm:w-72"
                      >
                        <DropdownMenuItem
                          class="cursor-pointer items-start gap-2.5 rounded-md p-2.5"
                          :disabled="isLayoutIncomplete"
                          @select="downloadAllPdfs('a4')"
                        >
                          <FileText class="mt-0.5 h-4 w-4 shrink-0" />
                          <div class="flex flex-col gap-0.5">
                            <span class="font-medium leading-tight">
                              {{ t('optimizations.downloadPdfA4') }}
                            </span>
                            <span class="text-xs leading-snug text-muted-foreground">
                              {{ t('optimizations.downloadPdfA4Description') }}
                            </span>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          class="cursor-pointer items-start gap-2.5 rounded-md p-2.5"
                          :disabled="isLayoutIncomplete"
                          @select="downloadAllPdfs('actual')"
                        >
                          <Maximize2 class="mt-0.5 h-4 w-4 shrink-0" />
                          <div class="flex flex-col gap-0.5">
                            <span class="font-medium leading-tight">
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
                  v-if="isLayoutIncomplete && blockedActionTooltip"
                  side="bottom"
                  align="end"
                  class="w-64 border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
                >
                  {{ blockedActionTooltip }}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <template v-if="items.length && totals.wasSuccessful && !isSavedGroup && !allSaved">
              <TooltipProvider>
                <Tooltip :disabled="!isLayoutIncomplete">
                  <TooltipTrigger as-child>
                    <span class="inline-flex">
                      <Button
                        v-if="auth.user"
                        class="h-9 cursor-pointer gap-2 rounded-lg border-foreground bg-brand-pink/50 px-4 font-medium text-foreground shadow-2xs hover:bg-brand-pink/80"
                        :disabled="isLayoutIncomplete"
                        @click="isSaveOpen = true"
                      >
                        <Save class="h-4.5 w-4.5" />
                        Save
                      </Button>
                      <Button
                        v-else
                        variant="outline"
                        class="h-9 gap-2 rounded-lg border border-foreground px-4 font-medium"
                        :disabled="isLayoutIncomplete"
                        @click="login(route.fullPath)"
                      >
                        <LogIn class="h-4.5 w-4.5" />
                        {{ t('optimizations.signInToSave') }}
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent
                    v-if="isLayoutIncomplete && blockedActionTooltip"
                    side="bottom"
                    align="end"
                    class="w-64 border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
                  >
                    {{ blockedActionTooltip }}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </template>

            <DetailsActions
              v-if="isSavedGroup && items.length"
              :edit-label="t('common.actions.edit')"
              @edit="isEditOpen = true"
              @delete="requestDelete"
            />
          </div>
        </template>
      </PageHeader>

      <div v-if="isFetching" class="space-y-6">
        <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton v-for="n in 6" :key="n" class="h-24 w-full rounded-md" />
        </div>
        <Skeleton class="h-[460px] w-full rounded-md" />
      </div>

      <ErrorState
        v-else-if="error"
        :title="t(isNotFound ? 'optimizations.notFound' : 'optimizations.unableToLoad')"
        :message="isNotFound ? t('optimizations.notFoundMessage') : error"
        :code="t(isNotFound ? 'common.errors.notFoundCode' : 'common.errors.errorCode')"
        :retry-label="isNotFound ? undefined : t('common.actions.tryAgain')"
        :back-label="t('optimizations.newOptimization')"
        :back-to="{ name: 'OptimizationNew' }"
        @retry="fetchAll()"
      />

      <template v-else-if="items.length">
        <Tabs
          v-model="activeTab"
          orientation="vertical"
          class="grid grid-cols-1 gap-4 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start"
        >
          <aside
            class="flex h-auto w-full shrink-0 flex-col gap-2 rounded-md border border-muted bg-card p-3 shadow-xs lg:sticky lg:top-6 lg:mt-10 lg:h-[var(--placement-preview-height)]"
            :style="{ '--placement-preview-height': `${placementPreviewHeight}px` }"
            :class="isFabricSidebarCollapsed ? 'lg:w-[74px]' : 'lg:w-60'"
          >
            <div
              class="flex w-full shrink-0 items-center justify-between border-b border-border/60 pb-2.5 lg:h-8"
              :class="isFabricSidebarCollapsed ? 'lg:justify-center' : 'px-0.5'"
            >
              <h3
                class="truncate text-xs font-bold font-inter uppercase tracking-wider text-foreground"
                :class="isFabricSidebarCollapsed ? 'lg:hidden' : ''"
              >
                {{ t('optimizations.fabricsInRun') }}
              </h3>
              <button
                type="button"
                class="hidden rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:flex"
                :title="
                  t(
                    isFabricSidebarCollapsed
                      ? 'patterns.expandSidebar'
                      : 'patterns.collapseSidebar',
                  )
                "
                @click="isFabricSidebarCollapsed = !isFabricSidebarCollapsed"
              >
                <PanelLeftOpen v-if="isFabricSidebarCollapsed" class="h-4 w-4" />
                <PanelLeftClose v-else class="h-4 w-4" />
              </button>
            </div>

            <TabsList
              class="flex min-h-0 w-full flex-1 flex-row items-stretch justify-start gap-2 overflow-x-auto rounded-none bg-transparent p-0 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto"
            >
              <TabsTrigger
                v-for="(o, i) in items"
                :key="i"
                :value="String(i)"
                :aria-label="fabricTitle(o, i)"
                :title="fabricTitle(o, i)"
                class="h-11 min-h-0 w-56 flex-none shrink-0 justify-start gap-2.5 overflow-hidden rounded-lg border border-border/30 bg-muted/20 p-0 text-left text-foreground transition-colors hover:bg-muted/40 data-[state=active]:border-foreground/25 data-[state=active]:!bg-brand-violet/40 data-[state=active]:font-semibold data-[state=active]:text-foreground"
                :class="isFabricSidebarCollapsed ? 'lg:w-11' : 'lg:w-full'"
              >
              <div
                class="flex h-full aspect-square shrink-0 items-center justify-center overflow-hidden bg-muted"
              >
                <AppImage
                  v-if="o.fabric.pictureUrl"
                  :src="o.fabric.pictureUrl"
                  :alt="o.fabric.name ?? fabricTitle(o, i)"
                  :show-message="false"
                  class="size-full"
                  img-class="h-full w-full rounded-md object-cover"
                />
                <svg
                  v-else
                  :viewBox="`0 0 ${Math.max(fabricWidthMm(o), 1)} ${Math.max(fabricLengthMm(o), 1)}`"
                  preserveAspectRatio="xMidYMid meet"
                  overflow="visible"
                  class="block size-5"
                  aria-hidden="true"
                >
                  <rect
                    x="0"
                    y="0"
                    :width="Math.max(fabricWidthMm(o), 1)"
                    :height="Math.max(fabricLengthMm(o), 1)"
                    class="fill-brand-violet/30 stroke-foreground"
                    stroke-width="2"
                    vector-effect="non-scaling-stroke"
                  />
                </svg>
              </div>

                <span
                  class="min-w-0 flex-1 pr-2 lg:block"
                  :class="isFabricSidebarCollapsed ? 'lg:hidden' : ''"
                >
                  <span class="block truncate text-xs font-semibold leading-tight">
                    {{ fabricTitle(o, i) }}
                  </span>
                  <span
                    v-if="!o.fabric.fabricId"
                    class="block truncate text-[10px] font-mono leading-tight text-muted-foreground"
                  >
                    {{ fabricWidthMm(o) }} × {{ fabricLengthMm(o) }} mm
                  </span>
                </span>
              </TabsTrigger>
            </TabsList>
          </aside>

          <div class="min-w-0">
            <TabsContent
              v-for="(o, i) in items"
              :key="i"
              :value="String(i)"
              class="mt-0 min-w-0"
            >
              <template v-if="activeTab === String(i)">
                <div class="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-start">
                  <div
                    :class="isExpanded ? 'lg:col-span-2' : 'lg:col-span-1'"
                    class="w-full min-w-0 space-y-3"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <h2 class="text-xl font-bold font-inter tracking-tight">
                        {{ t('optimizations.placementOfPieces') }}
                      </h2>
                    </div>

                    <ErrorState
                      v-if="!o.wasSuccessful"
                      variant="info"
                      :message="t('optimizations.failedDescription')"
                    />
                    <div v-else ref="placementPreviewRef" class="min-w-0 overflow-hidden">
                      <OptimizationPreview
                        :key="`${i}-${isFabricSidebarCollapsed}`"
                        v-model:is-expanded="isExpanded"
                        :editable="!o.isSaved"
                        :can-undo="canUndo(i).value"
                        :can-redo="canRedo(i).value"
                        :fabric-shape="layouts[i]!.fabricBoundary"
                        :pieces="layouts[i]!.pieces"
                        :coordinate-origin-mm="layouts[i]!.coordinateOriginMm"
                        :canvas-width-mm="layouts[i]!.widthMm"
                        :canvas-height-mm="layouts[i]!.heightMm"
                        :seam-allowance-mm="o.seamAllowanceMm"
                        :cutting-allowance-mm="o.cuttingAllowanceMm"
                        :photo-url="o.fabric.pictureUrl ?? null"
                        :photo-width-mm="o.fabric.imageWidthMm ?? null"
                        :photo-height-mm="o.fabric.imageHeightMm ?? null"
                        @move-piece="handleMovePiece(i, $event)"
                        @undo="undoPlacement(i)"
                        @redo="redoPlacement(i)"
                      />
                    </div>
                  </div>

                  <div
                    :class="
                      isExpanded
                        ? 'grid grid-cols-1 gap-8 pt-2 lg:col-span-2 lg:grid-cols-2'
                        : 'min-w-0 space-y-7 lg:col-span-1'
                    "
                  >
                    <section class="space-y-3">
                      <h2 class="text-xl font-bold font-inter tracking-tight">
                        {{ t('optimizations.detailsTitle') }}
                      </h2>
                      <DetailsCard :meta-items="metaItems(o)">
                        <div class="space-y-3 text-sm">
                          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <Layers class="h-4 w-4 shrink-0" />
                            <RouterLink
                              v-if="o.fabric.fabricId"
                              :to="`/fabrics/${o.fabric.fabricId}`"
                              class="font-bold font-inter hover:underline"
                            >
                              {{
                                o.fabric.name ??
                                `${t('optimizations.libraryFabric')} #${o.fabric.fabricId}`
                              }}
                            </RouterLink>
                            <span v-else class="font-bold font-inter">
                              {{ t('optimizations.customFabric') }}
                            </span>
                            <span class="text-xs text-muted-foreground">
                              {{ fabricWidthMm(o) }} × {{ fabricLengthMm(o) }} mm
                            </span>
                          </div>

                          <div v-if="o.pattern" class="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <Shapes class="h-4 w-4 shrink-0" />
                            <RouterLink
                              :to="`/patterns/${o.pattern.id}`"
                              class="font-bold font-inter hover:underline"
                            >
                              {{ o.pattern.name }}
                            </RouterLink>
                            <span class="text-xs text-muted-foreground">
                              {{ t('common.details.size') }}: {{ o.pattern.size }}
                            </span>
                          </div>
                        </div>
                      </DetailsCard>
                    </section>

                    <section class="space-y-3">
                      <h2 class="text-xl font-bold font-inter tracking-tight">
                        {{ t('optimizations.statistics') }}
                      </h2>
                      <p v-if="!totals.wasSuccessful" class="text-sm text-muted-foreground">
                        {{ t('optimizations.failedDescription') }}
                      </p>

                      <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                        <StatCard label="Fabrics" :value="items.length" :icon="Layers" />
                        <StatCard
                          :label="t('optimizations.remainingFabric')"
                          :value="totals.statsAvailable ? formatAreaM2(totals.remaining) : '—'"
                          :subtext="
                            totals.statsAvailable
                              ? `${totals.remainingPct}% ${t('optimizations.ofTotalFabric')}`
                              : undefined
                          "
                          :icon="RulerDimensionLine"
                        />
                        <StatCard
                          :label="t('optimizations.waste')"
                          :value="totals.statsAvailable ? formatAreaM2(totals.waste) : '—'"
                          :icon="Scissors"
                        >
                          <template #subtext>
                            <template v-if="totals.statsAvailable">
                              <span class="font-semibold text-destructive">
                                {{ totals.wastePct }}%
                              </span>
                              {{ t('optimizations.ofTotalFabric') }}
                            </template>
                            <span v-else class="invisible" aria-hidden="true">—</span>
                          </template>
                        </StatCard>
                        <StatCard
                          :label="t('optimizations.usableScraps')"
                          :value="totals.statsAvailable ? formatAreaM2(totals.usable) : '—'"
                          :icon="RotateCw"
                        >
                          <template #subtext>
                            <template v-if="totals.statsAvailable">
                              <span class="font-semibold text-brand-green-foreground">
                                {{ totals.usablePct }}%
                              </span>
                              {{ t('optimizations.ofTotalFabric') }}
                            </template>
                            <span v-else class="invisible" aria-hidden="true">—</span>
                          </template>
                        </StatCard>
                        <StatCard
                          :label="t('optimizations.executionTime')"
                          :value="`${totals.executionTime} ms`"
                          :icon="Timer"
                        />
                      </div>
                    </section>
                  </div>
                </div>
              </template>
            </TabsContent>
          </div>
        </Tabs>
      </template>
    </div>

    <SaveOptimizationModal
      v-model:open="isSaveOpen"
      :loading="isSaving"
      :error="saveError"
      @save="handleSave"
    />
    <SaveOptimizationModal
      v-model:open="isEditOpen"
      :initial-name="groupName"
      :loading="isRenaming"
      :error="renameError"
      :title="t('optimizations.editTitle')"
      :description="t('optimizations.editDescription')"
      :confirm-label="t('common.actions.save')"
      @save="handleRename"
    />
    <DeleteDialogs
      :confirm-open="confirmOpen"
      :success-open="successOpen"
      :is-deleting="isDeleting"
      :error="deleteError"
      :title="
        t('optimizations.list.deleteTitle', {
          name: groupName ?? t('optimizations.list.thisOptimization'),
        })
      "
      :description="t('optimizations.list.deleteDescription')"
      :success-title="t('optimizations.list.deleted')"
      :success-description="t('optimizations.list.deletedDescription')"
      @confirm="confirmDelete"
      @cancel="confirmOpen = false"
      @close-success="closeSuccess"
    />
  </GridLayout>
</template>