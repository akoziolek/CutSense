import { describe, expect, it } from 'vitest'
import {
  cmToMm,
  isValidAllowanceCm,
  isValidFabricSideCm,
  parseCm,
} from './optimizationConfig'

describe('optimization input parsing', () => {
  it.each([
    ['1.25', 1.25],
    ['1,25', 1.25],
    ['  2  ', 2],
    [0, 0],
  ])('parses %p as %p', (raw, expected) => {
    expect(parseCm(raw)).toBe(expected)
  })

  it.each([null, undefined, '', ' ', 'NaN', 'Infinity', 'abc'])(
    'rejects invalid value %p',
    (raw) => {
      expect(parseCm(raw)).toBeNull()
    },
  )

  it('validates fabric side boundaries and decimal comma input', () => {
    expect(isValidFabricSideCm('0.1')).toBe(true)
    expect(isValidFabricSideCm('10000')).toBe(true)
    expect(isValidFabricSideCm('0,099')).toBe(false)
    expect(isValidFabricSideCm('10000.1')).toBe(false)
  })

  it('validates allowances including zero and upper bounds', () => {
    expect(isValidAllowanceCm('0', 20)).toBe(true)
    expect(isValidAllowanceCm('20', 20)).toBe(true)
    expect(isValidAllowanceCm('-0.1', 20)).toBe(false)
    expect(isValidAllowanceCm('20.1', 20)).toBe(false)
  })

  it('converts centimeters to rounded millimeters', () => {
    expect(cmToMm(1.25)).toBe(13)
    expect(cmToMm(0)).toBe(0)
  })
})
