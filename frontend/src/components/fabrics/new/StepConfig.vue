<script setup lang="ts">
import { computed, onMounted, ref, watch, nextTick } from 'vue'
import { toast } from 'vue-sonner'
import { useFabricAddingStore } from '@/stores/addingFabricStore'
import { useSpatialWorkspace } from '@/composables/spatial/useSpatialWorkspace'
import FabricConfigSidebar from '@/components/fabrics/new/FabricConfigSidebar.vue'
import SpatialWorkspace from '@/components/spatial/SpatialWorkspace.vue'
import FormFloatingActions from '@/components/forms/FormFloatingActions.vue'
import { Skeleton } from '@/components/ui/skeleton'
import BaseModal from '@/components/common/BaseModal.vue'
import { useI18n } from 'vue-i18n'
import { useFabricBoundaryAnalysis } from '@/composables/wizards/useFabricWizard'
import { isPolygonSelfIntersecting } from '@/utils/geometry'

const emit = defineEmits<{
  (e: 'next'): void
  (e: 'cancel'): void
}>()

const fabricStore = useFabricAddingStore()
const { isAnalyzing, analysisError, analyzeBoundary } = useFabricBoundaryAnalysis()

const workspaceRef = ref<InstanceType<typeof SpatialWorkspace> | null>(null)

const isErrorModalOpen = ref(false)
let isSyncing = false
const { t } = useI18n()

const {
  points,
  edges,
  selectedEdgeIndex,
  selectedPointIndex,
  selectedLineDistance,
  canDelete,
  previewPoint,
  previewNeighbors,
  isInteractiveDragging,
  pxPerMm,
  zoomLevel,
  imageRotation,
  threadAngle,
  activeTool,
  canvasOffset,
  isMoveMode,
  isDraggingCanvas,
  handleEdgeMouseDown,
  handleRotate,
  handleCalibrateLine,
  startCanvasDrag,
  startDragPoint,
  resetCanvasPosition,
  deleteSelected,
  resetAll,
  updateOriginalPoints,
  setImageDimensions,
} = useSpatialWorkspace({
  workspaceRef,
  initialPxPerMm: fabricStore.config.pxPerMm,
  initialPoints: fabricStore.config.shapes[0],
  currentThreadAngle: ref(fabricStore.config.threadAngle),
  allowMultipleShapes: false,
})

const hasInvalidShape = computed(() =>
  points.value.length >= 3 && isPolygonSelfIntersecting(points.value),
)

const loadSavedConfig = () => {
  if (!fabricStore.isHydrated) return
  isSyncing = true

  const savedShape = fabricStore.config.shapes[0]
  if (savedShape && savedShape.length >= 3) {
    const savedPoints = JSON.parse(JSON.stringify(savedShape))
    points.value = savedPoints
    updateOriginalPoints(savedPoints)
  }
  if (fabricStore.config.pxPerMm) {
    pxPerMm.value = fabricStore.config.pxPerMm
  }
  if (typeof fabricStore.config.threadAngle === 'number') {
    threadAngle.value = fabricStore.config.threadAngle
  }
  if (typeof fabricStore.config.rotation === 'number') {
    imageRotation.value = fabricStore.config.rotation
  }

  void nextTick(() => {
    isSyncing = false
  })
}

const detectFabricBoundary = async () => {
  const picture = fabricStore.file
  if (!picture) {
    analysisError.value = t('fabrics.missingPhoto')
    isErrorModalOpen.value = true
    return
  }

  isSyncing = true
  try {
    const shape = await analyzeBoundary(picture)
    if (!shape) {
      isErrorModalOpen.value = true
      return
    }
    points.value = shape
    updateOriginalPoints(shape)
    if (fabricStore.config.pxPerMm && fabricStore.config.pxPerMm > 0) {
      pxPerMm.value = fabricStore.config.pxPerMm
    }
  } finally {
    void nextTick(() => {
      isSyncing = false
    })
  }
}

const handleImageLoaded = (image?: HTMLImageElement) => {
  if (!image) return

  const realWidth = image.naturalWidth || image.clientWidth
  const realHeight = image.naturalHeight || image.clientHeight

  setImageDimensions(realWidth, realHeight)

  void fabricStore
    .updateConfig({ imageWidth: realWidth, imageHeight: realHeight })
    .catch((error: unknown) => {
      console.error('Failed to persist fabric image dimensions:', error)
    })
}

const handleSubmit = async () => {
  if (hasInvalidShape.value) return

  if (!fabricStore.file) {
    toast.error(t('fabrics.photoNotReady'))
    return
  }

  try {
    await fabricStore.updateConfig(
      {
        shapes: [JSON.parse(JSON.stringify(points.value))],
        pxPerMm: pxPerMm.value,
        threadAngle: threadAngle.value,
        rotation: imageRotation.value,
      },
      true,
    )
    emit('next')
  } catch {
    toast.error(t('fabrics.configSaveError'))
  }
}

const handleConfirm = () => {
  isErrorModalOpen.value = false
}

const initializeBoundary = async () => {
  if (!fabricStore.isHydrated) return

  if (fabricStore.config.shapes[0] && fabricStore.config.shapes[0].length >= 3) {
    loadSavedConfig()
    return
  }

  await detectFabricBoundary()
}

watch(
  () => fabricStore.isHydrated,
  (hydrated) => {
    if (hydrated) {
      void initializeBoundary()
    }
  },
  { immediate: true },
)

watch(
  [points, pxPerMm, threadAngle, imageRotation, isInteractiveDragging],
  () => {
    if (!fabricStore.isHydrated || isSyncing || isInteractiveDragging.value) return
    void fabricStore
      .updateConfig({
        shapes: [JSON.parse(JSON.stringify(points.value))],
        pxPerMm: pxPerMm.value,
        threadAngle: threadAngle.value,
        rotation: imageRotation.value,
      })
      .catch((error: unknown) => {
        console.error('Failed to persist fabric configuration:', error)
      })
  },
  { deep: true },
)

onMounted(() => {
  if (fabricStore.isHydrated) {
    void initializeBoundary()
  }
})
</script>

<template>
  <div>
    <div v-if="isAnalyzing" role="status" aria-live="polite">
      <p class="mb-3 text-sm text-muted-foreground">{{ $t('fabrics.detectingOutline') }}</p>
      <div class="flex flex-col lg:flex-row items-start gap-6">
        <Skeleton class="w-full h-[520px] rounded-md" />
        <div class="w-full lg:w-80 space-y-4">
          <Skeleton class="h-24 w-full" />
          <Skeleton class="h-24 w-full" />
          <Skeleton class="h-36 w-full" />
        </div>
      </div>
    </div>

    <div v-else>
      <div class="flex flex-col lg:flex-row items-start gap-6">
        <div class="flex-1 w-full">
          <SpatialWorkspace
            ref="workspaceRef"
            v-model:active-tool="activeTool"
            v-model:zoom-level="zoomLevel"
            v-model:canvas-offset="canvasOffset"
            :image-url="fabricStore.previewUrl"
            :shapes="[points]"
            :all-shapes-edges="[edges]"
            :preview-point="previewPoint"
            :preview-neighbors="previewNeighbors"
            :selected-edge-index="selectedEdgeIndex"
            :selected-point-index="selectedPointIndex"
            :can-delete="canDelete"
            :rotation="imageRotation"
            :is-move-mode="isMoveMode"
            :is-dragging-canvas="isDraggingCanvas"
            :is-interactive-dragging="isInteractiveDragging"
            :invalid-shape-indexes="hasInvalidShape ? [0] : []"
            @activate-and-select-edge="({ edgeIndex, event }) => handleEdgeMouseDown(edgeIndex, event)"
            @select-point="
              (idx) => {
                selectedPointIndex = idx
                selectedEdgeIndex = null
              }
            "
            @activate-and-drag-point="({ pointIndex, event }) => startDragPoint(pointIndex, event)"
            @delete-selected="deleteSelected"
            @image-loaded="handleImageLoaded"
            @canvas-drag-start="startCanvasDrag"
            @reset-canvas="resetCanvasPosition"
          />
          <p
            v-if="hasInvalidShape"
            role="alert"
            class="mt-2 text-sm text-red-600 text-left"
          >
            {{ $t('spatial.selfIntersectingShape') }}
          </p>
        </div>

      <FabricConfigSidebar
        v-model:zoomLevel="zoomLevel"
        v-model:threadAngle="threadAngle"
        :selected-line-distance="selectedLineDistance"
        :has-selected-line="selectedEdgeIndex !== null"
        @calibrateLine="handleCalibrateLine"
        @rotate="handleRotate"
        @resetLines="resetAll"
      />
    </div>
    </div>

    <FormFloatingActions
      :cancel-label="$t('common.actions.cancel')"
      :next-label="$t('common.actions.next')"
      :disabled="isAnalyzing || pxPerMm <= 0 || hasInvalidShape"
      @cancel="emit('cancel')"
      @next="handleSubmit"
    />

    <BaseModal
      :title="$t('fabrics.imageProcessError')"
      :description="$t('fabrics.imageProcessDescription')"
      :open="isErrorModalOpen"
      :confirmLabel="$t('common.actions.gotIt')"
      fullWidthButton
      @confirm="handleConfirm"
    />
  </div>
</template>
