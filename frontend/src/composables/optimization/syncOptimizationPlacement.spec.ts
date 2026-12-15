import { describe, expect, it, vi } from 'vitest'
import type { OptimizationView } from '@/types/optimization'

const apiMock = vi.hoisted(() => vi.fn())

vi.mock('@/api/client', () => ({
  api: apiMock,
}))

import { syncOptimizationPlacement } from './syncOptimizationPlacement'

describe('syncOptimizationPlacement', () => {
  it('evaluates isValid after applying the proposed coordinates', async () => {
    const optimization: OptimizationView = {
      runId: 'run-1',
      isSaved: false,
      algorithmName: { pl: 'Test', en: 'Test' },
      fabric: {
        widthMm: 100,
        lengthMm: 100,
        grainline: 0,
        boundary: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 100 },
          { x: 0, y: 100 },
        ],
      },
      seamAllowanceMm: 0,
      cuttingAllowanceMm: 0,
      wasSuccessful: true,
      executionTime: 1,
      stats: null,
      placements: [
        {
          patternPieceId: 1,
          isMirrored: false,
          rotationAngle: 0,
          isFlipped180: false,
          x: 0,
          y: 0,
          polygon: [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 10, y: 10 },
            { x: 0, y: 10 },
          ],
        },
      ],
    }

    apiMock.mockResolvedValue(optimization)
    const isValid = vi.fn((updated: OptimizationView) => updated.placements[0]?.x === 20)

    const result = await syncOptimizationPlacement({
      optimization,
      runId: 'run-1',
      index: 0,
      x: 20,
      y: 5,
      isValid,
    })

    expect(result.ok).toBe(true)
    expect(isValid).toHaveBeenCalledOnce()
    expect(isValid).toHaveReturnedWith(true)
    expect(apiMock).toHaveBeenCalledWith(
      '/optimizations/runs/run-1/placements',
      expect.objectContaining({
        body: JSON.stringify({
          placements: [{ index: 0, x: 20, y: 5 }],
          isValid: true,
        }),
      }),
    )
  })
})
