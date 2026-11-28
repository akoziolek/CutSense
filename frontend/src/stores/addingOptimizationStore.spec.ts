import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useOptimizationAddingStore } from './addingOptimizationStore'

const storage = vi.hoisted(() => new Map<string, unknown>())

vi.mock('idb-keyval', () => ({
  get: async (key: string) => storage.get(key),
  set: async (key: string, value: unknown) => {
    storage.set(key, value)
  },
  del: async (key: string) => {
    storage.delete(key)
  },
}))

const draftKey = 'adding_optimization_draft'

describe('optimization adding store draft', () => {
  beforeEach(() => {
    storage.clear()
    setActivePinia(createPinia())
  })

  it('restores selected configuration and persists subsequent edits', async () => {
    storage.set(draftKey, {
      pattern: { id: 12, name: 'Jacket' },
      algorithmId: 3,
      pieces: [
        {
          key: 'optimization-piece-4',
          patternPieceId: 21,
          normalCount: 2,
          mirroredCount: 1,
          direction: 90,
          twoWay: true,
          fabricKey: 'optimization-fabric-2',
        },
      ],
      piecesPatternId: 12,
      piecePoints: { 21: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }] },
      fabricPool: [
        {
          key: 'optimization-fabric-2',
          source: 'library',
          fabricId: 7,
          name: 'Cotton',
        },
      ],
      seamAllowanceCm: '1.5',
      cuttingAllowanceCm: '2',
    })

    const store = useOptimizationAddingStore()
    await store.initFromIndexedDB()

    expect(store.pattern).toEqual({ id: 12, name: 'Jacket' })
    expect(store.algorithmId).toBe(3)
    expect(store.pieces[0]).toMatchObject({
      direction: 90,
      mirroredCount: 1,
      fabricKey: 'optimization-fabric-2',
    })
    expect(store.fabricPool[0]).toMatchObject({ fabricId: 7, name: 'Cotton' })
    expect(store.seamAllowanceCm).toBe('1.5')

    store.duplicatePiece('optimization-piece-4')
    store.cuttingAllowanceCm = '2.5'
    await nextTick()

    expect(store.pieces[1]?.key).toBe('optimization-piece-5')
    expect(storage.get(draftKey)).toMatchObject({
      cuttingAllowanceCm: '2.5',
      pieces: [{ key: 'optimization-piece-4' }, { key: 'optimization-piece-5' }],
    })
  })
})
