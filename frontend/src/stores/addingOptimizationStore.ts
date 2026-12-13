import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { del, get, set } from 'idb-keyval'
import type {
  CreateOptimizationPayload,
  PatternPieceDefaults,
  PoolFabric,
  SelectedItem,
  WizardPieceConfig,
} from '@/types/optimization'
import type { PointMm } from '@/types/geometry'
import {
  MAX_CUTTING_ALLOWANCE_CM,
  MAX_SEAM_ALLOWANCE_CM,
  MAX_PIECE_COPIES,
  MAX_TOTAL_COPIES,
  cmToMm,
  isValidAllowanceCm,
  parseCm,
} from '@/utils/optimizationConfig'

let pieceSeq = 0
const nextPieceKey = () => `optimization-piece-${++pieceSeq}`

let fabricSeq = 0
const nextFabricKey = () => `optimization-fabric-${++fabricSeq}`

const STORAGE_DRAFT_KEY = 'adding_optimization_draft'

interface OptimizationDraft {
  pattern: SelectedItem | null
  algorithmId: number | null
  pieces: WizardPieceConfig[]
  piecesPatternId: number | null
  piecePoints: Record<number, PointMm[]>
  fabricPool: PoolFabric[]
  seamAllowanceCm: string
  cuttingAllowanceCm: string
  invalidPieceQuantityValues: Record<string, string>
  submitted?: boolean
}

const updateSequence = (current: number, keys: string[], prefix: string) =>
  keys.reduce((sequence, key) => {
    const value = Number(key.slice(prefix.length))
    return key.startsWith(prefix) && Number.isSafeInteger(value)
      ? Math.max(sequence, value)
      : sequence
  }, current)

export const fabricLabel = (f: PoolFabric) =>
  f.source === 'library' ? f.name : `${f.widthCm} × ${f.heightCm} cm`

export const useOptimizationAddingStore = defineStore('addingOptimization', () => {
  const pattern = ref<SelectedItem | null>(null)
  const algorithmId = ref<number | null>(null)
  const pieces = ref<WizardPieceConfig[]>([])
  const piecesPatternId = ref<number | null>(null)
  const piecePoints = ref<Record<number, PointMm[]>>({})
  const fabricPool = ref<PoolFabric[]>([])
  const seamAllowanceCm = ref('')
  const cuttingAllowanceCm = ref('')
  const invalidPieceQuantityValues = ref<Record<string, string>>({})
  const isHydrated = ref(false)
  const isSubmitted = ref(false)

  watch(
    [
      pattern,
      algorithmId,
      pieces,
      piecesPatternId,
      piecePoints,
      fabricPool,
      seamAllowanceCm,
      cuttingAllowanceCm,
      invalidPieceQuantityValues,
    ],
    () => {
      if (!isHydrated.value) return
      if (isSubmitted.value) {
        isSubmitted.value = false
        return
      }
      const draft: OptimizationDraft = {
        pattern: pattern.value,
        algorithmId: algorithmId.value,
        pieces: pieces.value,
        piecesPatternId: piecesPatternId.value,
        piecePoints: piecePoints.value,
        fabricPool: fabricPool.value,
        seamAllowanceCm: seamAllowanceCm.value,
        cuttingAllowanceCm: cuttingAllowanceCm.value,
        invalidPieceQuantityValues: invalidPieceQuantityValues.value,
        submitted: false,
      }
      void set(STORAGE_DRAFT_KEY, JSON.parse(JSON.stringify(draft))).catch((error) => {
        console.error('Error saving optimization draft to IndexedDB:', error)
      })
    },
    { deep: true },
  )

  watch(isSubmitted, (submitted) => {
    if (!isHydrated.value) return
    const draft: OptimizationDraft = {
      pattern: pattern.value,
      algorithmId: algorithmId.value,
      pieces: pieces.value,
      piecesPatternId: piecesPatternId.value,
      piecePoints: piecePoints.value,
      fabricPool: fabricPool.value,
      seamAllowanceCm: seamAllowanceCm.value,
      cuttingAllowanceCm: cuttingAllowanceCm.value,
      invalidPieceQuantityValues: invalidPieceQuantityValues.value,
      submitted,
    }
    void set(STORAGE_DRAFT_KEY, JSON.parse(JSON.stringify(draft))).catch((error) => {
      console.error('Error saving optimization draft to IndexedDB:', error)
    })
  })

  const isDirty = computed(
    () =>
      !isSubmitted.value &&
      (pattern.value !== null || fabricPool.value.length > 0 || algorithmId.value !== null),
  )

  function markSubmitted() {
    isSubmitted.value = true
  }

  async function initFromIndexedDB() {
    if (isHydrated.value) return

    try {
      const draft = await get<Partial<OptimizationDraft>>(STORAGE_DRAFT_KEY)
      if (draft?.submitted) {
        void del(STORAGE_DRAFT_KEY).catch((error) => {
          console.error('Error clearing submitted optimization draft from IndexedDB:', error)
        })
      } else if (draft) {
        pattern.value =
          draft.pattern &&
          typeof draft.pattern.id === 'number' &&
          typeof draft.pattern.name === 'string'
            ? draft.pattern
            : null
        algorithmId.value = typeof draft.algorithmId === 'number' ? draft.algorithmId : null
        pieces.value = Array.isArray(draft.pieces) ? draft.pieces : []
        piecesPatternId.value =
          typeof draft.piecesPatternId === 'number' ? draft.piecesPatternId : null
        piecePoints.value =
          draft.piecePoints && typeof draft.piecePoints === 'object' ? draft.piecePoints : {}
        fabricPool.value = Array.isArray(draft.fabricPool) ? draft.fabricPool : []
        seamAllowanceCm.value = draft.seamAllowanceCm ?? ''
        cuttingAllowanceCm.value = draft.cuttingAllowanceCm ?? ''
        invalidPieceQuantityValues.value =
          draft.invalidPieceQuantityValues && typeof draft.invalidPieceQuantityValues === 'object'
            ? draft.invalidPieceQuantityValues
            : {}
        pieceSeq = updateSequence(
          pieceSeq,
          pieces.value.map((piece) => piece.key),
          'optimization-piece-',
        )
        fabricSeq = updateSequence(
          fabricSeq,
          fabricPool.value.map((fabric) => fabric.key),
          'optimization-fabric-',
        )
      }
    } catch (error) {
      console.error('Error reading optimization draft from IndexedDB:', error)
    } finally {
      isHydrated.value = true
    }
  }

  // ---------- validation ----------
  const allowancesValid = computed(
    () =>
      isValidAllowanceCm(seamAllowanceCm.value, MAX_SEAM_ALLOWANCE_CM) &&
      isValidAllowanceCm(cuttingAllowanceCm.value, MAX_CUTTING_ALLOWANCE_CM),
  )

  const piecesValid = computed(
    () =>
      pieces.value.length > 0 &&
      pieces.value.every(
        (p) =>
          Number.isInteger(p.normalCount) &&
          p.normalCount >= 0 &&
          p.normalCount <= MAX_PIECE_COPIES &&
          Number.isInteger(p.mirroredCount) &&
          p.mirroredCount >= 0 &&
          p.mirroredCount <= MAX_PIECE_COPIES,
      ),
  )

  const hasActivePieces = computed(
    () => pieces.value.some((p) => p.normalCount + p.mirroredCount > 0),
  )

  const totalCopiesValid = computed(
    () =>
      pieces.value.reduce(
        (sum, piece) => sum + piece.normalCount + piece.mirroredCount,
        0,
      ) <= MAX_TOTAL_COPIES,
  )

  const quantityFieldsValid = computed(
    () => Object.keys(invalidPieceQuantityValues.value).length === 0,
  )

  const elementsValid = computed(
    () =>
      allowancesValid.value &&
      piecesValid.value &&
      quantityFieldsValid.value &&
      totalCopiesValid.value &&
      hasActivePieces.value,
  )

  const piecesAssigned = computed(
    () =>
      hasActivePieces.value &&
      pieces.value
        .filter((p) => p.normalCount + p.mirroredCount > 0)
        .every((p) => p.fabricKey && fabricPool.value.some((f) => f.key === p.fabricKey)),
  )

  const canSubmit = computed(() => elementsValid.value && piecesAssigned.value)

  const numberedPieces = computed(() => {
    const order = new Map<number, number>()
    const copies = new Map<number, number>()
    return pieces.value.map((piece) => {
      if (!order.has(piece.patternPieceId)) order.set(piece.patternPieceId, order.size + 1)
      const copy = copies.get(piece.patternPieceId) ?? 0
      copies.set(piece.patternPieceId, copy + 1)
      return {
        piece,
        number: order.get(piece.patternPieceId)!,
        copy,
        points: piecePoints.value[piece.patternPieceId] ?? [],
      }
    })
  })

  const piecesPerFabric = computed(() => {
    const map = new Map<string, string[]>()
    for (const p of pieces.value) {
      if (p.fabricKey && p.normalCount + p.mirroredCount > 0) {
        map.set(p.fabricKey, [...(map.get(p.fabricKey) ?? []), p.key])
      }
    }
    return map
  })

  // ---------- pattern / algorithm ----------
  function selectPattern(item: SelectedItem) {
    if (pattern.value?.id !== item.id) {
      pieces.value = []
      piecesPatternId.value = null
      fabricPool.value = []
    }
    pattern.value = item
  }

  function selectAlgorithm(id: number) {
    algorithmId.value = id
  }

  // ---------- pieces ----------
  function initPieces(patternId: number, defaults: PatternPieceDefaults[]) {
    invalidPieceQuantityValues.value = {}
    piecesPatternId.value = patternId
    piecePoints.value = Object.fromEntries(defaults.map((piece) => [piece.id, piece.points]))
    fabricPool.value = []
    pieces.value = defaults.map((piece) => ({
      key: nextPieceKey(),
      patternPieceId: piece.id,
      normalCount: piece.normalCount,
      mirroredCount: piece.mirroredCount,
      direction: 0,
      twoWay: false,
      fabricKey: null,
    }))
  }

  function updatePiece(
    key: string,
    partial: Partial<Omit<WizardPieceConfig, 'key' | 'fabricKey'>>,
  ) {
    const piece = pieces.value.find((p) => p.key === key)
    if (!piece) return

    const invalidId = (field: 'normalCount' | 'mirroredCount') => `${key}:${field}`

    for (const field of ['normalCount', 'mirroredCount'] as const) {
      if (!(field in partial)) continue
      const value = partial[field]
      const valid =
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= MAX_PIECE_COPIES
      const nextValues = { ...invalidPieceQuantityValues.value }
      if (!valid) {
        nextValues[invalidId(field)] = String(value)
        invalidPieceQuantityValues.value = nextValues
        continue
      }
      delete nextValues[invalidId(field)]
      invalidPieceQuantityValues.value = nextValues
      piece[field] = value
    }

    const otherFields = { ...partial } as Partial<typeof piece>
    delete otherFields.normalCount
    delete otherFields.mirroredCount
    Object.assign(piece, otherFields)
  }

  function duplicatePiece(key: string) {
    const index = pieces.value.findIndex((p) => p.key === key)
    const source = pieces.value[index]
    if (!source) return
    pieces.value.splice(index + 1, 0, {
      ...source,
      key: nextPieceKey(),
      normalCount: 1,
      mirroredCount: 0,
    })
  }

  function removePiece(key: string) {
    if (pieces.value.length <= 1) return
    pieces.value = pieces.value.filter((p) => p.key !== key)
    invalidPieceQuantityValues.value = Object.fromEntries(
      Object.entries(invalidPieceQuantityValues.value).filter(([id]) => !id.startsWith(`${key}:`)),
    )
    pruneFabrics()
  }

  // ---------- fabrics ----------
  // a fabric only exists while at least one piece uses it
  function pruneFabrics() {
    const used = new Set(pieces.value.map((p) => p.fabricKey))
    fabricPool.value = fabricPool.value.filter((f) => used.has(f.key))
  }

  function addCustomFabric(widthCm: string, heightCm: string, grainline: number): string {
    const key = nextFabricKey()
    fabricPool.value.push({ key, source: 'custom', widthCm, heightCm, grainline })
    return key
  }

  // one library fabric is always one layout, so reuse it when it is already in the pool
  function addLibraryFabric(item: SelectedItem): string {
    const existing = fabricPool.value.find((f) => f.source === 'library' && f.fabricId === item.id)
    if (existing) return existing.key
    const key = nextFabricKey()
    fabricPool.value.push({ key, source: 'library', fabricId: item.id, name: item.name })
    return key
  }

  function assignPieces(pieceKeys: string[], fabricKey: string | null) {
    const keys = new Set(pieceKeys)
    pieces.value.forEach((p) => {
      if (keys.has(p.key)) p.fabricKey = fabricKey
    })
    pruneFabrics()
  }

  function toPayloads(): CreateOptimizationPayload[] | null {
    if (!pattern.value || algorithmId.value === null || !canSubmit.value) return null

    const seam = parseCm(seamAllowanceCm.value)
    const cutting = parseCm(cuttingAllowanceCm.value)
    if (seam === null || cutting === null) return null

    const payloads: CreateOptimizationPayload[] = []

    for (const fabric of fabricPool.value) {
      const keys = new Set(piecesPerFabric.value.get(fabric.key) ?? [])
      if (keys.size === 0) continue

      const base = {
        patternId: pattern.value.id,
        algorithmId: algorithmId.value,
        seamAllowanceMm: cmToMm(seam),
        cuttingAllowanceMm: cmToMm(cutting),
        pieces: pieces.value
          .filter((p) => keys.has(p.key) && p.normalCount + p.mirroredCount > 0)
          .map(({ key: _key, fabricKey: _fabricKey, ...piece }) => piece),
      }

      if (fabric.source === 'library') {
        payloads.push({ ...base, fabricId: fabric.fabricId })
        continue
      }

      const width = parseCm(fabric.widthCm)
      const height = parseCm(fabric.heightCm)
      if (width === null || height === null) return null
      payloads.push({
        ...base,
        fabricWidthMm: cmToMm(width),
        fabricLengthMm: cmToMm(height),
        fabricGrainline: fabric.grainline,
      })
    }

    return payloads.length ? payloads : null
  }

  function setPieceQuantityInvalid(
    pieceKey: string,
    field: 'normalCount' | 'mirroredCount',
    invalid: boolean,
    rawValue?: string,
  ) {
    const id = `${pieceKey}:${field}`
    const nextValues = { ...invalidPieceQuantityValues.value }
    if (invalid) {
      nextValues[id] = rawValue ?? ''
    } else {
      delete nextValues[id]
    }
    invalidPieceQuantityValues.value = nextValues
  }

  function getPieceQuantityRaw(
    pieceKey: string,
    field: 'normalCount' | 'mirroredCount',
  ): string | null {
    return invalidPieceQuantityValues.value[`${pieceKey}:${field}`] ?? null
  }

  function reset() {
    isHydrated.value = false
    isSubmitted.value = false
    pattern.value = null
    algorithmId.value = null
    pieces.value = []
    piecesPatternId.value = null
    piecePoints.value = {}
    fabricPool.value = []
    seamAllowanceCm.value = ''
    cuttingAllowanceCm.value = ''
    invalidPieceQuantityValues.value = {}
    void del(STORAGE_DRAFT_KEY).catch((error) => {
      console.error('Error clearing optimization draft from IndexedDB:', error)
    })
  }

  return {
    pattern,
    algorithmId,
    pieces,
    piecesPatternId,
    fabricPool,
    seamAllowanceCm,
    cuttingAllowanceCm,
    isHydrated,
    isDirty,
    isSubmitted,
    allowancesValid,
    piecesValid,
    totalCopiesValid,
    quantityFieldsValid,
    elementsValid,
    piecesAssigned,
    hasActivePieces,
    canSubmit,
    numberedPieces,
    piecesPerFabric,
    markSubmitted,
    initFromIndexedDB,
    selectPattern,
    selectAlgorithm,
    initPieces,
    updatePiece,
    duplicatePiece,
    removePiece,
    setPieceQuantityInvalid,
    getPieceQuantityRaw,
    addCustomFabric,
    addLibraryFabric,
    assignPieces,
    toPayloads,
    reset,
  }
})
