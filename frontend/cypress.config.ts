import { defineConfig } from 'cypress'
import { createHmac } from 'node:crypto'
import { deflateSync } from 'node:zlib'

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64url')

function signJwt(payload: Record<string, unknown>, secret: string, expiresInSec: number): string {
  const now = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = b64url(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSec }))
  const sig = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url')
  return `${header}.${body}.${sig}`
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff
  for (const byte of buf) {
    let c = (crc ^ byte) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}

function makePng(width: number, height: number): string {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(td))
    return Buffer.concat([len, td, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const stride = width * 3 + 1
  const raw = Buffer.alloc(stride * height, 0xe6)
  for (let y = 0; y < height; y++) raw[y * stride] = 0
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]).toString('base64')
}

export default defineConfig({
  expose: {
    apiUrl: 'http://localhost:3000/v1',
  },
  e2e: {
    baseUrl: process.env.CYPRESS_BASE_URL ?? 'http://localhost:4173',
    specPattern: 'cypress/e2e/**/*.cy.{js,ts}',
    supportFile: 'cypress/support/e2e.ts',
    viewportWidth: 1280,
    viewportHeight: 900,
    defaultCommandTimeout: 8000,
    video: false,
    retries: { runMode: 1, openMode: 0 },
    setupNodeEvents(on, config) {
      const secret = () => {
        const s = (config.env.JWT_SECRET ?? process.env.CYPRESS_JWT_SECRET) as string | undefined
        if (!s) throw new Error('Set CYPRESS_JWT_SECRET to the backend JWT_SECRET')
        return s
      }
      on('task', {
        signSession: (userId: number) =>
          signJwt({ sub: String(userId), purpose: 'session' }, secret(), 3600),
        signRegistration: (profile: { googleId: string; email: string; name: string }) =>
          signJwt({ ...profile, purpose: 'registration' }, secret(), 900),
        png: ({ width, height }: { width: number; height: number }) => makePng(width, height),
      })
      return config
    },
  },
})