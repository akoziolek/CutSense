<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Layers, Ruler } from 'lucide-vue-next'
import type { Point2D } from '@/types/geometry'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import SidebarThreadDirection from '@/components/spatial/sidebar/SidebarThreadDirection.vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import FormFloatingActions from '@/components/forms/FormFloatingActions.vue'
import PieceSelectCard from '@/components/optimizations/new/PieceSelectCard.vue'
import FabricGroupsPanel from '@/components/optimizations/new/FabricGroupsPanel.vue'
import FabricLibraryPicker from '@/components/optimizations/new/FabricLibraryPicker.vue'
import { useOptimizationSetup } from '@/composables/wizards/useOptimizationWizard'
import { useAuth } from '@/stores/authStore'
import { fabricLabel, useOptimizationAddingStore } from '@/stores/addingOptimizationStore'
import type { SelectedItem } from '@/types/optimization'
import { toImagePercent } from '@/utils/geometry'
import {
  MAX_FABRIC_SIDE_CM,
  MIN_FABRIC_SIDE_CM,
  isValidFabricSideCm,
  parseCm,
} from '@/utils/optimizationConfig'

const emit = defineEmits<{
  (e: 'next'): void
  (e: 'cancel'): void
}>()

const store = useOptimizationAddingStore()
const { state } = useAuth()
const { t } = useI18n()
const isLoggedIn = computed(() => state.user !== null)
const { patternPieces, patternDetails, load, loadError: patternLoadError } = useOptimizationSetup()

const previewsById = computed(() => {
  if (!patternDetails.value) return new Map()

  const imagesById = new Map(patternDetails.value.images.map((image) => [image.id, image]))
  const shapesByImage = new Map<number, Point2D[][]>()
  const shapeIndexes = new Map<number, number>()

  for (const piece of patternPieces.value) {
    const image = imagesById.get(piece.patternImageId)
    if (!image) continue

    const imageWidth = image.imageWidthMm || 1
    const imageHeight = image.imageHeightMm || 1
    const points = piece.points.map((point) => toImagePercent(point, imageWidth, imageHeight))
    const imageShapes = shapesByImage.get(image.id) ?? []

    shapeIndexes.set(piece.id, imageShapes.length)
    imageShapes.push(points)
    shapesByImage.set(image.id, imageShapes)
  }

  return new Map(
    patternPieces.value.flatMap((piece) => {
      const image = imagesById.get(piece.patternImageId)
      const shapeIndex = shapeIndexes.get(piece.id)
      const allShapes = shapesByImage.get(piece.patternImageId)
      if (!image || shapeIndex === undefined || !allShapes) return []

      return [
        [
          piece.id,
          {
            imageUrl: image.url,
            points: allShapes[shapeIndex]!,
            shapeIndex,
            allShapes,
          },
        ],
      ]
    }),
  )
})

// ---------- 1. pieces ----------
const selected = ref<string[]>([])
const activeFabricKey = ref<string | null>(null)
const hasSelection = computed(() => selected.value.length > 0)
const isSelected = (key: string) => selected.value.includes(key)
const toggle = (key: string) => {
  if (activeFabricKey.value) {
    const piece = store.pieces.find((item) => item.key === key)
    if (!piece) return
    const fabricKey = activeFabricKey.value
    store.assignPieces([key], piece.fabricKey === fabricKey ? null : fabricKey)
    if (!store.fabricPool.some((fabric) => fabric.key === fabricKey)) {
      activeFabricKey.value = null
    }
    return
  }
  selected.value = isSelected(key)
    ? selected.value.filter((k) => k !== key)
    : [...selected.value, key]
}
const selectFabric = (fabricKey: string) => {
  activeFabricKey.value = activeFabricKey.value === fabricKey ? null : fabricKey
  if (activeFabricKey.value) clearSelection()
}
const activePieces = computed(() =>
  store.pieces.filter((p) => p.normalCount + p.mirroredCount > 0),
)
const selectAll = () => (selected.value = activePieces.value.map((p) => p.key))
const selectUnassigned = () =>
  (selected.value = activePieces.value.filter((p) => !p.fabricKey).map((p) => p.key))
const clearSelection = () => (selected.value = [])
const handleOutsidePointerDown = (event: PointerEvent) => {
  if (fabricDialogOpen.value) return
  const target = event.target
  if (!(target instanceof Element)) {
    clearSelection()
    activeFabricKey.value = null
    return
  }
  if (target.closest('[data-fabric-piece-card], [data-fabric-groups-panel]')) return
  clearSelection()
  activeFabricKey.value = null
}

onMounted(() => {
  void load()
  document.addEventListener('pointerdown', handleOutsidePointerDown)
})

const unassignedCount = computed(
  () => activePieces.value.filter((p) => !p.fabricKey).length,
)
const assignedSelectedCount = computed(
  () => {
    if (activeFabricKey.value) {
      return store.piecesPerFabric.get(activeFabricKey.value)?.length ?? 0
    }
    return activePieces.value.filter((p) => isSelected(p.key) && p.fabricKey !== null).length
  },
)
const unassignSelected = () => {
  if (activeFabricKey.value) {
    unassignFabric(activeFabricKey.value)
    return
  }
  store.assignPieces(
    selected.value.filter((key) =>
      activePieces.value.some((piece) => piece.key === key && piece.fabricKey !== null),
    ),
    null,
  )
}
const unassignFabric = (fabricKey: string) => {
  store.assignPieces(store.piecesPerFabric.get(fabricKey) ?? [], null)
  if (activeFabricKey.value === fabricKey) activeFabricKey.value = null
}
const unassignPiece = (pieceKey: string) => {
  store.assignPieces([pieceKey], null)
  if (activeFabricKey.value && !store.fabricPool.some((fabric) => fabric.key === activeFabricKey.value)) {
    activeFabricKey.value = null
  }
}

const labelOfFabric = (fabricKey: string | null) => {
  const fabric = store.fabricPool.find((f) => f.key === fabricKey)
  return fabric ? fabricLabel(fabric) : undefined
}

const FABRIC_PILL_CLASSES = [
  'bg-brand-green text-brand-green-foreground',
  'bg-brand-pink text-brand-pink-foreground',
  'bg-brand-violet text-brand-violet-foreground',
  'bg-brand-grey text-brand-grey-foreground',
] as const

const fabricPillClass = (fabricKey: string | null) => {
  if (!fabricKey) return ''
  const index = store.fabricPool.findIndex((fabric) => fabric.key === fabricKey)
  return index >= 0 ? FABRIC_PILL_CLASSES[index % FABRIC_PILL_CLASSES.length]! : ''
}

// ---------- 2. fabric ----------
const assign = (fabricKey: string) => {
  store.assignPieces(selected.value, fabricKey)
  clearSelection()
  activeFabricKey.value = fabricKey
}

const size = reactive({ width: '', height: '' })
const customGrainline = ref(0)
const sizeFields = [
  {
    id: 'fabric-height',
    labelKey: 'optimizations.height',
    key: 'height',
    placeholderKey: 'optimizations.heightPlaceholder',
  },
  {
    id: 'fabric-width',
    labelKey: 'optimizations.width',
    key: 'width',
    placeholderKey: 'optimizations.widthPlaceholder',
  },
] as const

const sizeInvalid = computed(
  () =>
    (size.width !== '' && !isValidFabricSideCm(size.width)) ||
    (size.height !== '' && !isValidFabricSideCm(size.height)),
)
const customPreview = computed(() => {
  if (!isValidFabricSideCm(size.width) || !isValidFabricSideCm(size.height)) return null
  const w = parseCm(size.width)
  const h = parseCm(size.height)
  if (w === null || h === null) return null
  return { w, h }
})
const canAddCustom = computed(
  () =>
    hasSelection.value &&
    isValidFabricSideCm(size.width) &&
    isValidFabricSideCm(size.height),
)
const assignCustom = () => {
  if (!canAddCustom.value) return
  assign(store.addCustomFabric(size.width, size.height, customGrainline.value))
  size.width = size.height = ''
  customGrainline.value = 0
  closeFabricDialog()
}

const libraryPick = ref<SelectedItem | null>(null)
const fabricDialogView = ref<'source' | 'custom' | 'library' | null>(null)
const fabricDialogOpen = ref(false)
let fabricDialogCloseTimer: ReturnType<typeof setTimeout> | null = null
const clearFabricDialogCloseTimer = () => {
  if (fabricDialogCloseTimer) {
    clearTimeout(fabricDialogCloseTimer)
    fabricDialogCloseTimer = null
  }
}
const closeFabricDialog = () => {
  clearFabricDialogCloseTimer()
  fabricDialogOpen.value = false
  fabricDialogCloseTimer = setTimeout(() => {
    fabricDialogView.value = null
    fabricDialogCloseTimer = null
  }, 200)
}
const openFabricDialog = () => {
  if (!hasSelection.value) return
  clearFabricDialogCloseTimer()
  fabricDialogView.value = isLoggedIn.value ? 'source' : 'custom'
  fabricDialogOpen.value = true
}
const setFabricDialogOpen = (open: boolean) => {
  if (open) {
    openFabricDialog()
  } else {
    closeFabricDialog()
  }
}
const assignLibrary = () => {
  if (!libraryPick.value || !hasSelection.value) return
  assign(store.addLibraryFabric(libraryPick.value))
  libraryPick.value = null
  closeFabricDialog()
}
onBeforeUnmount(() => {
  clearFabricDialogCloseTimer()
  document.removeEventListener('pointerdown', handleOutsidePointerDown)
})
const handleLibraryEnter = (event: KeyboardEvent) => {
  if (fabricDialogView.value !== 'library') return
  const target = event.target instanceof HTMLElement ? event.target : null
  if (
    !target ||
    target.closest(
      'input, textarea, select, button, [contenteditable="true"], [role="combobox"], [role="option"], [role="menuitem"]',
    )
  )
    return
  if (!libraryPick.value || !hasSelection.value) return

  event.preventDefault()
  assignLibrary()
}
</script>

<template>
  <div class="space-y-6 pb-24">
    <p class="text-sm text-muted-foreground">
      {{ t('optimizations.fabricSelectionDescription') }}
    </p>

    <section
      class="grid grid-cols-1 gap-x-6 gap-y-3 lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 lg:col-start-1 lg:row-start-1">
        <h2 class="text-base font-bold font-inter">
          {{ t('optimizations.selectPieces') }}
          <span class="ml-2 text-xs font-normal text-muted-foreground">
            {{
              t('optimizations.selectedAndUnassigned', {
                selected: selected.length,
                unassigned: unassignedCount,
              })
            }}
          </span>
        </h2>

        <div class="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="h-7 px-2.5 text-xs bg-muted/35 text-foreground/80 hover:bg-muted/60 hover:text-foreground cursor-pointer"
            @click="selectAll"
          >
            {{ t('optimizations.selectAll') }}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="h-7 px-2.5 text-xs bg-muted/35 text-foreground/80 hover:bg-muted/60 hover:text-foreground cursor-pointer"
            :disabled="!unassignedCount"
            @click="selectUnassigned"
          >
            {{ t('optimizations.selectUnassigned') }}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="h-7 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            :disabled="!hasSelection"
            @click="clearSelection"
          >
            {{ t('common.actions.clear') }}
          </Button>
        </div>
      </div>

      <div class="w-full min-w-0 space-y-3 lg:col-start-1 lg:row-start-2">
        <div class="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          <PieceSelectCard
            v-for="item in store.numberedPieces.filter(
              (item) => item.piece.normalCount + item.piece.mirroredCount > 0,
            )"
            :key="item.piece.key"
            :label="
              t('optimizations.pieceLabel', {
                number: item.number,
                copy: item.copy ? `.${item.copy}` : '',
              })
            "
            :points="item.points"
            :preview="previewsById.get(item.piece.patternPieceId)"
            :normal-count="item.piece.normalCount"
            :mirrored-count="item.piece.mirroredCount"
            :fabric-label="labelOfFabric(item.piece.fabricKey)"
            :fabric-pill-class="fabricPillClass(item.piece.fabricKey)"
            :selected="
              activeFabricKey
                ? item.piece.fabricKey === activeFabricKey
                : isSelected(item.piece.key)
            "
            :active-fabric-match="
              activeFabricKey !== null && item.piece.fabricKey === activeFabricKey
            "
            @toggle="toggle(item.piece.key)"
            @unassign="unassignPiece(item.piece.key)"
          />
        </div>
        <p v-if="patternLoadError" class="text-xs text-destructive" role="alert">
          {{ patternLoadError }}
        </p>
      </div>

      <FabricGroupsPanel
        class="lg:col-start-2 lg:row-start-2"
        :can-add-fabric="hasSelection"
        :can-unassign-selected="assignedSelectedCount > 0"
        :active-fabric-key="activeFabricKey"
        @select-fabric="selectFabric"
        @add-fabric="openFabricDialog"
        @unassign-selected="unassignSelected"
        @unassign-fabric="unassignFabric"
      />
    </section>

    <Dialog :open="fabricDialogOpen" @update:open="setFabricDialogOpen">
      <DialogContent
        @keydown.enter="handleLibraryEnter"
        :class="
          fabricDialogView === 'source'
            ? 'max-w-lg'
            : 'h-[85vh] w-[96vw] max-h-[calc(100vh-2rem)] max-w-none sm:max-w-8xl grid-rows-[auto_minmax(0,1fr)] overflow-hidden'
        "
      >
        <DialogHeader>
          <DialogTitle class="font-inter">
            <template v-if="fabricDialogView === 'source'">
              {{ t('optimizations.addFabric') }}
            </template>
            <template v-else-if="fabricDialogView === 'custom'">
              {{
                t('optimizations.customDimensionsForPieces', {
                  count: selected.length,
                })
              }}
            </template>
            <template v-else>
              {{
                t('optimizations.chooseFabricForPieces', {
                  count: selected.length,
                })
              }}
            </template>
          </DialogTitle>
          <DialogDescription v-if="fabricDialogView === 'source'">
            {{ t('optimizations.addFabricDescription') }}
          </DialogDescription>
          <DialogDescription v-else-if="fabricDialogView === 'custom'">
            {{ t('optimizations.customFabricDescription') }}
          </DialogDescription>
          <DialogDescription v-else>
            {{ t('optimizations.chooseLibraryFabricDescription') }}
          </DialogDescription>
        </DialogHeader>

        <div v-if="fabricDialogView === 'source'" class="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            :class="[
              'flex w-full min-w-0 flex-col justify-start space-y-3 rounded-md border border-muted bg-card p-4 text-left shadow-xs transition-colors hover:border-border hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
              !isLoggedIn ? 'sm:col-span-2' : '',
            ]"
            @click="fabricDialogView = 'custom'"
          >
            <div
              class="flex w-full items-center gap-2 border-b border-border/60 pb-2 dark:border-muted"
            >
              <Ruler class="h-4 w-4 shrink-0 text-foreground" />
              <span class="font-inter text-xs font-bold uppercase tracking-wider text-foreground">
                {{ t('optimizations.customDimensions') }}
              </span>
            </div>
            <p class="whitespace-normal break-words text-xs font-medium text-muted-foreground">
              {{ t('optimizations.enterCustomFabricDescription') }}
            </p>
          </button>
          <button
            v-if="isLoggedIn"
            type="button"
            class="flex w-full min-w-0 flex-col justify-start space-y-3 rounded-md border border-muted bg-card p-4 text-left shadow-xs transition-colors hover:border-border hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            @click="fabricDialogView = 'library'"
          >
            <div
              class="flex w-full items-center gap-2 border-b border-border/60 pb-2 dark:border-muted"
            >
              <Layers class="h-4 w-4 shrink-0 text-foreground" />
              <span class="font-inter text-xs font-bold uppercase tracking-wider text-foreground">
                {{ t('optimizations.fabricLibrary') }}
              </span>
            </div>
            <p class="whitespace-normal break-words text-xs font-medium text-muted-foreground">
              {{ t('optimizations.chooseExistingLibraryFabric') }}
            </p>
          </button>
        </div>

        <div
          v-else-if="fabricDialogView === 'custom'"
          class="flex min-h-0 flex-col gap-5 overflow-hidden"
        >
          <div class="grid min-h-0 flex-1 gap-6 sm:grid-cols-2 sm:items-stretch">
            <div class="space-y-3">
              <div v-for="field in sizeFields" :key="field.id" class="space-y-1">
                <Label :for="field.id" class="text-xs font-medium text-muted-foreground">
                  {{ t(field.labelKey) }}
                </Label>
                <div class="relative">
                  <Input
                    :id="field.id"
                    type="number"
                    step="0.1"
                    :min="MIN_FABRIC_SIDE_CM"
                    :max="MAX_FABRIC_SIDE_CM"
                    :placeholder="t(field.placeholderKey)"
                    :model-value="size[field.key]"
                    class="h-9 pr-10 text-sm"
                    @update:model-value="
                      (v: string | number) => (size[field.key] = String(v ?? ''))
                    "
                    @keyup.enter="assignCustom"
                  />
                  <span
                    class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground"
                    >{{ t('optimizations.centimeters') }}</span
                  >
                </div>
              </div>
              <SidebarThreadDirection
                :thread-angle="customGrainline"
                :title="t('optimizations.fabricGrainline')"
                readonly
                @update:thread-angle="(angle: number) => (customGrainline = angle)"
              />
              <p v-if="sizeInvalid" class="text-xs text-destructive" role="alert">
                {{
                  t('optimizations.sizeRangeError', {
                    min: MIN_FABRIC_SIDE_CM,
                    max: MAX_FABRIC_SIDE_CM,
                  })
                }}
              </p>
            </div>

            <div
              class="flex min-h-0 items-center justify-center rounded-md border border-muted bg-muted/20 p-4"
            >
              <svg
                v-if="customPreview"
                :viewBox="`0 0 ${customPreview.w} ${customPreview.h}`"
                preserveAspectRatio="xMidYMid meet"
                class="h-full w-full"
                role="img"
                :aria-label="
                  t('optimizations.fabricPreview', {
                    width: customPreview.w,
                    height: customPreview.h,
                  })
                "
              >
                <rect
                  x="0"
                  y="0"
                  :width="customPreview.w"
                  :height="customPreview.h"
                  class="fill-muted stroke-foreground"
                  stroke-width="2"
                  vector-effect="non-scaling-stroke"
                />
              </svg>
              <p v-else class="text-xs text-muted-foreground">
                {{ t('optimizations.enterFabricSize') }}
              </p>
            </div>
          </div>

          <div class="flex justify-between gap-2 font-inter">
            <Button
              type="button"
              variant="outline"
              class="border-black"
              @click="fabricDialogView = 'source'"
            >
              {{ t('common.actions.back') }}
            </Button>
            <Button type="button" class="font-inter" :disabled="!canAddCustom" @click="assignCustom">
              {{ t('optimizations.ok') }}
            </Button>
          </div>
        </div>

        <div
          v-else-if="fabricDialogView === 'library'"
          class="flex min-h-0 flex-col gap-4 overflow-hidden"
        >
          <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
            <FabricLibraryPicker
              :selected-id="libraryPick?.id ?? null"
              @select="(fabric) => (libraryPick = fabric)"
            />
          </div>
          <div class="flex justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              class="border-black font-inter"
              @click="fabricDialogView = 'source'"
            >
              {{ t('common.actions.back') }}
            </Button>
            <Button
              type="button"
              class="font-inter"
              :disabled="!libraryPick || !hasSelection"
              @click="assignLibrary"
            >
              {{ t('optimizations.ok') }}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <FormFloatingActions
      :cancel-label="t('common.actions.cancel')"
      :next-label="t('common.actions.next')"
      :disabled="!store.piecesAssigned"
      @cancel="emit('cancel')"
      @next="emit('next')"
    />
  </div>
</template>
