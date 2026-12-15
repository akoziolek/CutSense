import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useFabricAddingStore } from './addingFabricStore'

const storage = vi.hoisted(() => new Map<string, unknown>())

vi.mock('idb-keyval', () => ({
  get: async (key: string) => storage.get(key),
  set: async (key: string, value: unknown) => storage.set(key, value),
  del: async (key: string) => storage.delete(key),
}))

describe('fabric adding store', () => {
  beforeEach(() => {
    storage.clear()
    setActivePinia(createPinia())
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:fabric'),
      revokeObjectURL: vi.fn(),
    })
  })

  it('starts with an empty configuration and becomes loaded after setFile', async () => {
    const store = useFabricAddingStore()
    const file = new File(['image'], 'fabric.png', { type: 'image/png' })

    await store.setFile(file)

    expect(store.isFileLoaded).toBe(true)
    expect(store.file).toBe(file)
    expect(store.previewUrl).toBe('blob:fabric')
    expect(store.config.shapes).toEqual([])
  })

  it('requires persisted valid shape, scale, dimensions, and confirmation', async () => {
    const store = useFabricAddingStore()
    await store.setFile(new File(['image'], 'fabric.png', { type: 'image/png' }))

    await store.updateConfig({
      shapes: [[
        { pctX: 0, pctY: 0 },
        { pctX: 100, pctY: 0 },
        { pctX: 100, pctY: 100 },
      ]],
      pxPerMm: 2,
      imageWidth: 100,
      imageHeight: 50,
    }, true)

    expect(store.isShapeConfigured).toBe(true)
  })

  it('rejects invalid shape or scale after persisted configuration', async () => {
    const store = useFabricAddingStore()
    await store.setFile(new File(['image'], 'fabric.png', { type: 'image/png' }))
    await store.updateConfig({
      shapes: [[{ pctX: 0, pctY: 0 }, { pctX: 100, pctY: 100 }]],
      pxPerMm: 0,
      imageWidth: 0,
      imageHeight: 0,
    }, true)

    expect(store.isShapeConfigured).toBe(false)
  })

  it('detects a persisted self-intersecting fabric shape', async () => {
    const store = useFabricAddingStore()
    await store.setFile(new File(['image'], 'fabric.png', { type: 'image/png' }))
    await store.updateConfig({
      shapes: [[
        { pctX: 10, pctY: 10 },
        { pctX: 90, pctY: 90 },
        { pctX: 10, pctY: 90 },
        { pctX: 90, pctY: 10 },
      ]],
      pxPerMm: 2,
      imageWidth: 100,
      imageHeight: 50,
    }, true)

    expect(store.hasInvalidShape).toBe(true)
    expect(store.isShapeConfigured).toBe(false)
  })

  it('restores legacy points and reset removes all state', async () => {
    storage.set('adding_fabric_file', new File(['image'], 'fabric.png', { type: 'image/png' }))
    storage.set('adding_fabric_config', {
      points: [{ pctX: 10, pctY: 10 }, { pctX: 90, pctY: 10 }, { pctX: 50, pctY: 90 }],
      isConfigured: true,
      pxPerMm: 2,
    })
    storage.set('adding_fabric_details', { name: 'Linen', tags: [] })

    const store = useFabricAddingStore()
    await store.initFromIndexedDB()

    expect(store.config.shapes).toHaveLength(1)
    expect(store.details.name).toBe('Linen')

    await store.resetWizard()
    expect(store.file).toBeNull()
    expect(store.details.name).toBe('')
    expect(storage.size).toBe(0)
  })
})
