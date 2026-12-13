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

  it('blocks piece quantities above the limit', () => {
    const store = useOptimizationAddingStore()
    store.initPieces(12, [
      {
        id: 21,
        patternImageId: 12,
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }],
        normalCount: 1,
        mirroredCount: 0,
      },
    ])

    const key = store.pieces[0]!.key
    store.setPieceQuantityInvalid(key, 'normalCount', true)

    expect(store.quantityFieldsValid).toBe(false)
    expect(store.elementsValid).toBe(false)

    store.setPieceQuantityInvalid(key, 'normalCount', false)
    expect(store.quantityFieldsValid).toBe(true)
  })

  it('rejects an out-of-range update instead of storing a clamped count', () => {
    const store = useOptimizationAddingStore()
    store.initPieces(12, [
      {
        id: 21,
        patternImageId: 12,
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }],
        normalCount: 1,
        mirroredCount: 0,
      },
    ])

    const key = store.pieces[0]!.key
    store.updatePiece(key, { normalCount: 100 })

    expect(store.pieces[0]?.normalCount).toBe(1)
    expect(store.quantityFieldsValid).toBe(false)
    expect(store.elementsValid).toBe(false)
  })

  it('blocks navigation when an element count is empty', () => {
    const store = useOptimizationAddingStore()
    store.initPieces(12, [
      {
        id: 21,
        patternImageId: 12,
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }],
        normalCount: 1,
        mirroredCount: 0,
      },
    ])

    const key = store.pieces[0]!.key
    store.setPieceQuantityInvalid(key, 'normalCount', true)

    expect(store.elementsValid).toBe(false)
  })

  it('unassigns pieces and removes the unused fabric from the pool', () => {
    const store = useOptimizationAddingStore()
    store.initPieces(12, [
      {
        id: 21,
        patternImageId: 12,
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }],
        normalCount: 1,
        mirroredCount: 0,
      },
    ])

    const pieceKey = store.pieces[0]!.key
    const fabricKey = store.addCustomFabric('100', '150', 0)
    store.assignPieces([pieceKey], fabricKey)

    expect(store.pieces[0]?.fabricKey).toBe(fabricKey)
    expect(store.fabricPool).toHaveLength(1)

    store.assignPieces([pieceKey], null)

    expect(store.pieces[0]?.fabricKey).toBeNull()
    expect(store.fabricPool).toHaveLength(0)
    expect(store.piecesAssigned).toBe(false)
  })

  it('blocks more than 500 total element copies', () => {
    const store = useOptimizationAddingStore()
    store.initPieces(12, [
      {
        id: 21,
        patternImageId: 12,
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }],
        normalCount: 99,
        mirroredCount: 99,
      },
      {
        id: 22,
        patternImageId: 12,
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }],
        normalCount: 99,
        mirroredCount: 99,
      },
      {
        id: 23,
        patternImageId: 12,
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }],
        normalCount: 99,
        mirroredCount: 99,
      },
    ])

    expect(store.totalCopiesValid).toBe(false)
    expect(store.elementsValid).toBe(false)

    store.updatePiece(store.pieces[0]!.key, { normalCount: 99, mirroredCount: 99 })
    store.updatePiece(store.pieces[1]!.key, { normalCount: 99, mirroredCount: 99 })
    store.updatePiece(store.pieces[2]!.key, { normalCount: 99, mirroredCount: 5 })
    expect(store.totalCopiesValid).toBe(true)

    store.updatePiece(store.pieces[2]!.key, { mirroredCount: 6 })
    expect(store.totalCopiesValid).toBe(false)
  })

  it('allows zero-copy pieces to be skipped', () => {
    const store = useOptimizationAddingStore()
    store.selectPattern({ id: 12, name: 'Jacket' })
    store.selectAlgorithm(1)
    store.initPieces(12, [
      {
        id: 21,
        patternImageId: 12,
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }],
        normalCount: 1,
        mirroredCount: 0,
      },
      {
        id: 22,
        patternImageId: 12,
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }],
        normalCount: 0,
        mirroredCount: 0,
      },
    ])
    store.seamAllowanceCm = '1'
    store.cuttingAllowanceCm = '1'

    const activeKey = store.pieces[0]!.key
    const fabricKey = store.addCustomFabric('100', '100', 0)
    store.assignPieces([activeKey], fabricKey)

    expect(store.hasActivePieces).toBe(true)
    expect(store.piecesAssigned).toBe(true)
    expect(store.elementsValid).toBe(true)

    const payloads = store.toPayloads()
    expect(payloads).not.toBeNull()
    expect(payloads![0]!.pieces).toHaveLength(1)
    expect(payloads![0]!.pieces[0]).not.toHaveProperty('key')
  })

  it('blocks only when every piece is skipped', () => {
    const store = useOptimizationAddingStore()
    store.initPieces(12, [
      {
        id: 21,
        patternImageId: 12,
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }],
        normalCount: 0,
        mirroredCount: 0,
      },
    ])

    expect(store.hasActivePieces).toBe(false)
    expect(store.elementsValid).toBe(false)
  })

  it('restores an invalid element quantity after URL reload', async () => {
    storage.set(draftKey, {
      pattern: { id: 12, name: 'Jacket' },
      pieces: [
        {
          key: 'optimization-piece-4',
          patternPieceId: 21,
          normalCount: 22,
          mirroredCount: 0,
          direction: 0,
          twoWay: false,
          fabricKey: null,
        },
      ],
      invalidPieceQuantityValues: {
        'optimization-piece-4:normalCount': '222',
      },
      seamAllowanceCm: '1',
      cuttingAllowanceCm: '1',
    })

    const store = useOptimizationAddingStore()
    await store.initFromIndexedDB()

    expect(store.quantityFieldsValid).toBe(false)
    expect(store.elementsValid).toBe(false)
    expect(
      store.getPieceQuantityRaw('optimization-piece-4', 'normalCount'),
    ).toBe('222')
  })
})
