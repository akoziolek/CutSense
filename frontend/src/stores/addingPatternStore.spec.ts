import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PATTERN_SIZE } from '@/types/pattern'
import { usePatternAddingStore } from './addingPatternStore'

const storage = vi.hoisted(() => new Map<string, unknown>())

vi.mock('idb-keyval', () => ({
  get: async (key: string) => storage.get(key),
  set: async (key: string, value: unknown) => storage.set(key, value),
  del: async (key: string) => storage.delete(key),
}))

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))

describe('pattern adding store', () => {
  beforeEach(() => {
    storage.clear()
    setActivePinia(createPinia())
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:pattern'),
      revokeObjectURL: vi.fn(),
    })
  })

  it('creates default shapes and pieces, then synchronizes additions and removals', async () => {
    const store = usePatternAddingStore()
    const photo = new File(['image'], 'pattern.png', { type: 'image/png' })

    await store.setPhotos([photo])
    expect(store.hasPhotos).toBe(true)
    expect(store.photoConfigs[0]?.shapes).toHaveLength(1)

    const shapeIndex = store.addShape(0, [
      { pctX: 10, pctY: 10 },
      { pctX: 30, pctY: 10 },
      { pctX: 30, pctY: 30 },
    ], 'shape-2')

    expect(shapeIndex).toBe(1)
    expect(store.photoConfigs[0]?.shapeIds).toContain('shape-2')
    expect(store.pieces).toHaveLength(2)

    store.removeShapeById(0, 'shape-2')
    expect(store.photoConfigs[0]?.shapes).toHaveLength(1)
    expect(store.pieces).toHaveLength(1)
  })

  it('rejects degenerate shapes and non-positive scales or dimensions', async () => {
    const store = usePatternAddingStore()
    await store.setPhotos([new File(['image'], 'pattern.png', { type: 'image/png' })])

    expect(store.addShape(0, [{ pctX: 10, pctY: 10 }], 'bad')).toBeNull()

    await store.updatePhotoScale(0, 0)
    await store.updatePhotoDimensions(0, 0, -10)

    expect(store.photoConfigs[0]?.pxPerMm).not.toBe(0)
    expect(store.photoConfigs[0]?.imageWidth).toBe(0)
    expect(store.photoConfigs[0]?.imageHeight).toBe(0)
  })

  it('detects a self-intersecting shape across all pattern photos', async () => {
    const store = usePatternAddingStore()
    await store.setPhotos([new File(['image'], 'pattern.png', { type: 'image/png' })])

    store.setPhotoShapes(0, [[
      { pctX: 10, pctY: 10 },
      { pctX: 90, pctY: 90 },
      { pctX: 10, pctY: 90 },
      { pctX: 90, pctY: 10 },
    ]])

    expect(store.hasInvalidShape).toBe(true)
  })

  it('preserves existing shape configuration when the same photo is reused', async () => {
    const store = usePatternAddingStore()
    const photo = new File(['image'], 'pattern.png', { type: 'image/png' })
    await store.setPhotos([photo])
    store.setPhotoShapes(0, [[
      { pctX: 20, pctY: 20 },
      { pctX: 80, pctY: 20 },
      { pctX: 50, pctY: 80 },
    ]])

    await store.setPhotos([photo])
    expect(store.photoConfigs[0]?.shapes).toEqual([[
      { pctX: 20, pctY: 20 },
      { pctX: 80, pctY: 20 },
      { pctX: 50, pctY: 80 },
    ]])
  })

  it('reset clears photos, pieces, configs, and details', async () => {
    const store = usePatternAddingStore()
    await store.setPhotos([new File(['image'], 'pattern.png', { type: 'image/png' })])
    store.updateDetails({ name: 'Dress', size: PATTERN_SIZE.M })

    await store.resetWizard()

    expect(store.photos).toEqual([])
    expect(store.pieces).toEqual([])
    expect(store.photoConfigs).toEqual([])
    expect(store.details.name).toBe('')
  })
})
