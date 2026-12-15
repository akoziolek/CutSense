import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { get, set, del } from 'idb-keyval'
import type { Point2D } from '@/types/geometry'
import type { FabricDetails, FabricConfig } from '@/types/fabric'
import { isPolygonSelfIntersecting } from '@/utils/geometry'

const STORAGE_FILE_KEY = 'adding_fabric_file'
const STORAGE_CONFIG_KEY = 'adding_fabric_config'
const STORAGE_DETAILS_KEY = 'adding_fabric_details'

const DEFAULT_DETAILS: FabricDetails = {
  name: '',
  description: '',
  tags: [],
}

// TODO remove later, for dev purpose
const DEFAULT_CONFIG: FabricConfig = {
  shapes: [],
  pxPerMm: 0,
  threadAngle: 0,
  rotation: 0,
  imageWidth: 0,
  imageHeight: 0,
  isConfigured: false,
}

export const useFabricAddingStore = defineStore('addingFabric', () => {
  const file = ref<File | null>(null)
  const previewUrl = ref<string | null>(null)
  const config = ref<FabricConfig>({ ...DEFAULT_CONFIG })
  const details = ref<FabricDetails>({
    ...DEFAULT_DETAILS,
    tags: [...DEFAULT_DETAILS.tags],
  })
  const isHydrated = ref(false) // will be false after each F5 => file will be read from IndexDB
  const isConfigPersisted = ref(false)

  const persistConfig = () => set(STORAGE_CONFIG_KEY, JSON.parse(JSON.stringify(config.value)))
  const persistDetails = () => set(STORAGE_DETAILS_KEY, JSON.parse(JSON.stringify(details.value)))

  async function setFile(newFile: File) {
    if (previewUrl.value) {
      URL.revokeObjectURL(previewUrl.value)
    }

    file.value = newFile
    previewUrl.value = URL.createObjectURL(newFile)

    // pinia reset configuration options
    config.value = { ...DEFAULT_CONFIG }
    isConfigPersisted.value = false
    details.value = {
      ...DEFAULT_DETAILS,
      tags: [...DEFAULT_DETAILS.tags],
    }

    await Promise.all([
      set(STORAGE_FILE_KEY, newFile),
      del(STORAGE_CONFIG_KEY),
      del(STORAGE_DETAILS_KEY),
    ])
  }

  async function replaceAnalyzedFile(newFile: File) {
    if (previewUrl.value) {
      URL.revokeObjectURL(previewUrl.value)
    }
    file.value = newFile
    previewUrl.value = URL.createObjectURL(newFile)
    await set(STORAGE_FILE_KEY, newFile)
  }

  async function updateDetails(partialDetails: Partial<FabricDetails>) {
    details.value = {
      ...details.value,
      ...partialDetails,
      tags: partialDetails.tags ? [...partialDetails.tags] : [...details.value.tags],
    }

    try {
      await persistDetails()
    } catch (error) {
      console.error('Error saving fabric details to IndexedDB:', error)
    }
  }

  async function updateConfig(partialConfig: Partial<FabricConfig>, confirmConfiguration = false) {
    config.value = {
      ...config.value,
      ...partialConfig,
      isConfigured: confirmConfiguration || config.value.isConfigured,
    }
    isConfigPersisted.value = false

    try {
      await persistConfig()
      isConfigPersisted.value = true
    } catch (error) {
      isConfigPersisted.value = false
      console.error('Error saving config to IndexedDB:', error)
      throw error
    }
  }

  async function initFromIndexedDB() {
    if (isHydrated.value) return

    try {
      type StoredFabricConfig = Partial<FabricConfig> & { points?: Point2D[] }
      const [savedFile, savedConfig, savedDetails] = await Promise.all([
        get<File>(STORAGE_FILE_KEY),
        get<StoredFabricConfig>(STORAGE_CONFIG_KEY),
        get<FabricDetails>(STORAGE_DETAILS_KEY),
      ])

      if (savedFile) {
        file.value = savedFile
        previewUrl.value = URL.createObjectURL(savedFile)
      }

      if (savedConfig) {
        const { points: legacyPoints, ...storedConfig } = savedConfig
        config.value = {
          ...DEFAULT_CONFIG,
          ...storedConfig,
          shapes: storedConfig.shapes ?? (legacyPoints ? [legacyPoints] : []),
        }
        isConfigPersisted.value = Boolean(config.value.isConfigured)
      }

      if (savedDetails) {
        details.value = {
          ...DEFAULT_DETAILS,
          ...savedDetails,
          tags: Array.isArray(savedDetails.tags) ? [...savedDetails.tags] : [],
        }
      }
    } catch (error) {
      console.error('Error reading from IndexedDB:', error)
    } finally {
      isHydrated.value = true
    }
  }

  async function reset() {
    if (previewUrl.value) {
      URL.revokeObjectURL(previewUrl.value)
    }

    file.value = null
    previewUrl.value = null
    config.value = { ...DEFAULT_CONFIG }
    isConfigPersisted.value = false
    details.value = {
      ...DEFAULT_DETAILS,
      tags: [...DEFAULT_DETAILS.tags],
    }

    try {
      await Promise.all([del(STORAGE_FILE_KEY), del(STORAGE_CONFIG_KEY), del(STORAGE_DETAILS_KEY)])
    } catch (error) {
      console.error('Error clearing IndexedDB:', error)
    }
  }

  const isFileLoaded = computed(() => !!file.value)

  const isShapeConfigured = computed(() => {
    if (!isFileLoaded.value) return false

    const hasValidShape =
      Array.isArray(config.value.shapes) &&
      Array.isArray(config.value.shapes[0]) &&
      config.value.shapes[0].length >= 3 &&
      !isPolygonSelfIntersecting(config.value.shapes[0])
    const hasValidScale = typeof config.value.pxPerMm === 'number' && config.value.pxPerMm > 0

    const hasImageDimensions = config.value.imageWidth > 0 && config.value.imageHeight > 0

    return (
      isConfigPersisted.value &&
      config.value.isConfigured &&
      hasValidShape &&
      hasValidScale &&
      hasImageDimensions
    )
  })
  const hasInvalidShape = computed(() => {
    const shape = config.value.shapes[0]
    return Boolean(
      Array.isArray(shape) &&
        shape.length >= 3 &&
        isPolygonSelfIntersecting(shape),
    )
  })

  return {
    file,
    previewUrl,
    config,
    details,
    isHydrated,
    isFileLoaded,
    isShapeConfigured,
    hasInvalidShape,
    setFile,
    replaceAnalyzedFile,
    updateDetails,
    updateConfig,
    initFromIndexedDB,
    resetWizard: reset,
  }
})
