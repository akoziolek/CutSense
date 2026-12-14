import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { useFabricBoundaryAnalysis } from './useFabricWizard'

const apiMock = vi.hoisted(() => vi.fn())
const updateConfigMock = vi.hoisted(() => vi.fn())
const replaceAnalyzedFileMock = vi.hoisted(() => vi.fn())

vi.mock('@/api/client', () => ({
  api: apiMock,
  ApiError: class ApiError extends Error {
    status: number
    body: { statusCode: number; errorCode: string; message: string }
    constructor(status: number, body: { statusCode: number; errorCode: string; message: string }) {
      super(body.message)
      this.status = status
      this.body = body
    }
  },
}))

vi.mock('@/stores/addingFabricStore', () => ({
  useFabricAddingStore: () => ({
    replaceAnalyzedFile: replaceAnalyzedFileMock,
    updateConfig: updateConfigMock,
  }),
}))

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

describe('fabric boundary analysis', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('rejects empty and malformed backend payloads', async () => {
    apiMock.mockResolvedValue({
      shapes: [],
      imageWidth: 100,
      imageHeight: 100,
    })
    const { analyzeBoundary, isAnalyzing, analysisError } = useFabricBoundaryAnalysis()

    await expect(analyzeBoundary(new File(['image'], 'fabric.png', { type: 'image/png' })))
      .resolves.toBeNull()

    expect(isAnalyzing.value).toBe(false)
    expect(analysisError.value).toBe('fabrics.analysisFailed')
    expect(updateConfigMock).not.toHaveBeenCalled()
  })

  it('maps valid payloads into fabric configuration', async () => {
    const shapes = [[
      { pctX: 10, pctY: 10 },
      { pctX: 90, pctY: 10 },
      { pctX: 90, pctY: 90 },
    ]]
    apiMock.mockResolvedValue({
      shapes,
      imageWidth: 800,
      imageHeight: 600,
      pxPerMm: 2,
      arucoDetected: true,
      rectifiedImageBase64: null,
    })
    const { analyzeBoundary } = useFabricBoundaryAnalysis()

    await expect(analyzeBoundary(new File(['image'], 'fabric.png', { type: 'image/png' })))
      .resolves.toEqual(shapes[0])

    expect(updateConfigMock).toHaveBeenCalledWith({
      shapes,
      imageWidth: 800,
      imageHeight: 600,
      pxPerMm: 2,
    })
  })

  it('reports backend ApiError messages and clears loading state', async () => {
    apiMock.mockRejectedValue(new ApiError(422, {
      statusCode: 422,
      errorCode: 'INVALID_IMAGE',
      message: 'Image has no detectable contour',
    }))
    const { analyzeBoundary, isAnalyzing, analysisError } = useFabricBoundaryAnalysis()

    await expect(analyzeBoundary(new File(['image'], 'fabric.png', { type: 'image/png' })))
      .resolves.toBeNull()

    expect(isAnalyzing.value).toBe(false)
    expect(analysisError.value).toBe('Image has no detectable contour')
  })
})
