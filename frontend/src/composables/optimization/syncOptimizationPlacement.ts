import { toRaw } from 'vue'
import { api } from '@/api/client'
import type { OptimizationView } from '@/types/optimization'

export interface SyncOptimizationPlacementOptions {
  optimization: OptimizationView
  runId: string
  index: number
  x: number
  y: number
  isValid: boolean | ((optimization: OptimizationView) => boolean)
}

export interface SyncOptimizationPlacementResult {
  ok: boolean
  previous: OptimizationView
  updated?: OptimizationView
  error?: unknown
}

export async function syncOptimizationPlacement({
  optimization,
  runId,
  index,
  x,
  y,
  isValid,
}: SyncOptimizationPlacementOptions): Promise<SyncOptimizationPlacementResult> {
  const previous = structuredClone(toRaw(optimization))
  const target = optimization.placements[index]
  if (!target) return { ok: false, previous }

  const dx = x - target.x
  const dy = y - target.y

  target.x = x
  target.y = y
  target.polygon = target.polygon.map((pt) => ({
    x: pt.x + dx,
    y: pt.y + dy,
  }))

  const resolvedIsValid =
    typeof isValid === 'function' ? isValid(optimization) : isValid
  if (!resolvedIsValid) optimization.stats = null

  try {
    const updated = await api<OptimizationView>(
      `/optimizations/runs/${encodeURIComponent(runId)}/placements`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          placements: [{ index, x, y }],
          isValid: resolvedIsValid,
        }),
      },
    )
    return { ok: true, previous, updated }
  } catch (error) {
    return { ok: false, previous, error }
  }
}
