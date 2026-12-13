import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, apiBlob, UNAUTHORIZED_EVENT } from './client'

describe('api client', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('adds JSON headers and maps a successful payload', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ id: 7 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await expect(api<{ id: number }>('/patterns/7')).resolves.toEqual({ id: 7 })
  })

  it('does not set JSON content type for FormData', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ id: 7 }), { status: 200 }))
    const body = new FormData()
    body.append('name', 'Dress')

    await api<{ id: number }>('/patterns', { method: 'POST', body })

    const init = vi.mocked(fetch).mock.calls[0]?.[1]
    expect(init?.body).toBe(body)
    expect(new Headers(init?.headers).has('Content-Type')).toBe(false)
  })

  it('returns undefined for 204 responses', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 204 }))
    await expect(api<undefined>('/patterns/7')).resolves.toBeUndefined()
  })

  it('maps API errors and dispatches the unauthorized event on 401', async () => {
    const unauthorizedListener = vi.fn()
    window.addEventListener(UNAUTHORIZED_EVENT, unauthorizedListener)
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({
        statusCode: 401,
        errorCode: 'UNAUTHORIZED',
        message: 'Login required',
      }), { status: 401 }),
    )

    await expect(api('/private')).rejects.toMatchObject({
      status: 401,
      body: { message: 'Login required' },
    })
    expect(unauthorizedListener).toHaveBeenCalledTimes(1)
    window.removeEventListener(UNAUTHORIZED_EVENT, unauthorizedListener)
  })

  it('uses a fallback error body when error JSON is invalid', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('not json', { status: 503 }))

    await expect(api('/patterns')).rejects.toMatchObject({
      status: 503,
      body: {
        statusCode: 503,
        errorCode: 'INTERNAL_ERROR',
        message: 'Unexpected error',
      },
    })
  })

  it('returns a blob for successful apiBlob requests', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response('pdf', {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      }),
    )

    const blob = await apiBlob('/patterns/export')
    expect(blob.type).toBe('application/pdf')
  })
})
