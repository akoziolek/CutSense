import { computed, ref, type ComputedRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { api, apiBlob, ApiError } from '@/api/client'
import type { OptimizationView } from '@/types/optimization'
import { polygonAreaMm2, validateAllPiecesPlacement } from '@/utils/geometry'
import { useSpatialHistory } from '@/composables/spatial/useSpatialHistory'
import { syncOptimizationPlacement } from './syncOptimizationPlacement'

export interface GroupSource {
  kind: 'runs' | 'saved'
  ids: string[]
}

export function useOptimizationGroup(source: ComputedRef<GroupSource>) {
  const { t } = useI18n()

  const items = ref<OptimizationView[]>([])
  const isFetching = ref(true)
  const error = ref('')
  const isNotFound = ref(false)

  const isSaving = ref(false)
  const saveError = ref('')
  const isRenaming = ref(false)
  const renameError = ref('')
  const downloadingKey = ref<string | null>(null)
  const placementHistories = new Map<
    string,
    ReturnType<typeof useSpatialHistory>
  >()
  let placementSyncQueue: Promise<void> = Promise.resolve()

  const itemHistoryKey = (itemIndex: number) => {
    const opt = items.value[itemIndex]
    return opt ? String(opt.runId ?? opt.id ?? itemIndex) : String(itemIndex)
  }

  const historyFor = (itemIndex: number) => {
    const key = itemHistoryKey(itemIndex)
    if (!placementHistories.has(key)) placementHistories.set(key, useSpatialHistory())
    return placementHistories.get(key)!
  }

  const clearPlacementHistory = () => {
    placementHistories.forEach((history) => history.clear())
  }

  const canUndo = (itemIndex: number) => historyFor(itemIndex).canUndo
  const canRedo = (itemIndex: number) => historyFor(itemIndex).canRedo

  const pathFor = (kind: GroupSource['kind'], id: string) =>
    kind === 'runs'
      ? `/optimizations/runs/${encodeURIComponent(id)}`
      : `/optimizations/${encodeURIComponent(id)}`

  const fetchAll = async (signal = { active: true }) => {
    error.value = ''
    isNotFound.value = false
    isFetching.value = true
    try {
      const { kind, ids } = source.value
      const result = await Promise.all(ids.map((id) => api<OptimizationView>(pathFor(kind, id))))
      if (signal.active) {
        clearPlacementHistory()
        items.value = result
      }
    } catch (e) {
      if (signal.active) {
        isNotFound.value = e instanceof ApiError && e.status === 404
        error.value = e instanceof ApiError ? e.body.message : t('optimizations.loadFailed')
      }
    } finally {
      if (signal.active) isFetching.value = false
    }
  }

  const groupName = computed(() => items.value[0]?.name)
  const allSaved = computed(() => items.value.length > 0 && items.value.every((o) => o.isSaved))

  // combined statistics; percentages are relative to the total area of all fabrics
  const totals = computed(() => {
    const list = items.value
    const sum = (pick: (o: OptimizationView) => number) => list.reduce((s, o) => s + pick(o), 0)
    const fabricArea = sum((o) => polygonAreaMm2(o.fabric.boundary))
    const statsAvailable = list.length > 0 && list.every((o) => o.stats != null)
    const pct = (area: number) =>
      fabricArea > 0 ? Number(((area / fabricArea) * 100).toFixed(1)) : 0

    const usable = sum((o) => o.stats?.usableScrapsArea ?? 0)
    const waste = sum((o) => o.stats?.wasteArea ?? 0)
    const remaining = sum((o) => o.stats?.remainingFabricArea ?? 0)

    return {
      wasSuccessful: list.length > 0 && list.every((o) => o.wasSuccessful),
      executionTime: sum((o) => o.executionTime),
      statsAvailable,
      usable,
      usablePct: pct(usable),
      waste,
      wastePct: pct(waste),
      remaining,
      remainingPct: pct(remaining),
    }
  })

  const saveAll = async (name: string): Promise<number[] | null> => {
    if (isSaving.value || source.value.kind !== 'runs') return null
    isSaving.value = true
    saveError.value = ''
    try {
      const { ids } = await api<{ id: number; ids: number[] }>('/optimizations/runs/save-group', {
        method: 'POST',
        body: JSON.stringify({ runIds: source.value.ids, name }),
      })
      toast.success(t('optimizations.savedToast'))
      return ids
    } catch (e) {
      saveError.value = e instanceof ApiError ? e.body.message : t('optimizations.saveFailed')
      return null
    } finally {
      isSaving.value = false
    }
  }

  const rename = async (name: string): Promise<boolean> => {
    const firstId = source.value.ids[0]
    if (!firstId || isRenaming.value) return false
    isRenaming.value = true
    renameError.value = ''
    try {
      await api(`/optimizations/${encodeURIComponent(firstId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      })
      items.value.forEach((o) => (o.name = name))
      toast.success(t('optimizations.updatedToast'))
      return true
    } catch (e) {
      renameError.value = e instanceof ApiError ? e.body.message : t('optimizations.updateFailed')
      return false
    } finally {
      isRenaming.value = false
    }
  }

  const applyAndSyncPlacement = (
    itemIndex: number,
    index: number,
    x: number,
    y: number,
  ): Promise<boolean> => {
    const opt = items.value[itemIndex]
    if (!opt || source.value.kind !== 'runs' || opt.isSaved) return Promise.resolve(false)

    const target = opt.placements[index]
    if (!target) return Promise.resolve(false)

    const runId = opt.runId
    if (!runId) return Promise.resolve(false)

    const task = placementSyncQueue.then(async () => {
      const result = await syncOptimizationPlacement({
        optimization: opt,
        runId,
        index,
        x,
        y,
        isValid: (updatedOptimization) => {
          const boundary = updatedOptimization.fabric.boundary ?? []
          const width =
            updatedOptimization.fabric.widthMm ??
            updatedOptimization.fabric.imageWidthMm ??
            0
          const height =
            updatedOptimization.fabric.lengthMm ??
            updatedOptimization.fabric.imageHeightMm ??
            0
          const fabricBoundary: [number, number][] =
            boundary.length >= 3
              ? boundary.map(({ x, y }) => [x, y])
              : [
                  [0, 0],
                  [width, 0],
                  [width, height],
                  [0, height],
                ]
          const piecesPoints = updatedOptimization.placements
            .filter((piece) => piece.polygon.length >= 3)
            .map((piece) =>
              piece.polygon.map(({ x: px, y: py }) => [px, py] as [number, number]),
            )
          return validateAllPiecesPlacement({
            piecesPoints,
            fabricBoundary,
            totalAllowanceMm:
              updatedOptimization.seamAllowanceMm +
              updatedOptimization.cuttingAllowanceMm,
          }).every((result) => result.valid)
        },
      })
      if (result.ok) {
        if (items.value[itemIndex]) items.value[itemIndex] = result.updated!
        return true
      }
      if (items.value[itemIndex]) items.value[itemIndex] = result.previous
      toast.error(
        result.error instanceof ApiError ? result.error.body.message : t('optimizations.updateFailed'),
      )
      return false
    })

    placementSyncQueue = task.then(() => undefined)
    return task
  }

  const movePlacement = async (
    itemIndex: number,
    index: number,
    nextX: number,
    nextY: number,
  ): Promise<boolean> => {
    const target = items.value[itemIndex]?.placements[index]
    if (!target) return false

    const prevX = target.x
    const prevY = target.y
    if (prevX === nextX && prevY === nextY) return true

    const ok = await applyAndSyncPlacement(itemIndex, index, nextX, nextY)
    if (ok) {
      historyFor(itemIndex).recordAction({
        undo: () => {
          void applyAndSyncPlacement(itemIndex, index, prevX, prevY)
        },
        redo: () => {
          void applyAndSyncPlacement(itemIndex, index, nextX, nextY)
        },
      })
    }
    return ok
  }

  const undoPlacement = (itemIndex: number) => historyFor(itemIndex).undo()
  const redoPlacement = (itemIndex: number) => historyFor(itemIndex).redo()

  // prints one fabric only
  const downloadPdf = async (
    opt: OptimizationView,
    format: 'a4' | 'actual',
    filenameSuffix?: string,
  ) => {
    const basePath =
      opt.isSaved && opt.id !== undefined
        ? `/optimizations/${opt.id}/pdf`
        : opt.runId
          ? `/optimizations/runs/${encodeURIComponent(opt.runId)}/pdf`
          : null
    if (!basePath || downloadingKey.value) return

    downloadingKey.value = String(opt.runId ?? opt.id)
    try {
      const blob = await apiBlob(`${basePath}?format=${format}`)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      const baseName = `${
        opt.name ?? opt.fabric.name ?? opt.pattern?.name ?? 'optimization'
      }${filenameSuffix ? `-${filenameSuffix}` : ''}`
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
      link.href = url
      link.download = `${baseName}-${format === 'actual' ? '1-to-1' : 'a4'}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.body.message : t('optimizations.downloadPdfFailed'))
    } finally {
      downloadingKey.value = null
    }
  }

  return {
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
    clearPlacementHistory,
    movePlacement,
    undoPlacement,
    redoPlacement,
    fetchAll,
    saveAll,
    rename,
    downloadPdf,
  }
}