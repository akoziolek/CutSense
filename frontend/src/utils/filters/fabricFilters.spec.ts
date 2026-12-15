import { describe, expect, it } from 'vitest'
import {
  areaRangeError,
  emptyFilters,
  filtersFromQuery,
  filtersToApiParams,
} from './fabricFilters'

describe('fabric filters', () => {
  it('converts m² bounds to the square-millimeter API unit', () => {
    const filters = {
      ...emptyFilters(),
      areaMin: '0.5',
      areaMax: '3',
    }

    expect(filtersToApiParams(filters)).toMatchObject({
      areaMin: '500000',
      areaMax: '3000000',
    })
  })

  it('preserves area bounds in the URL query', () => {
    const filters = {
      ...emptyFilters(),
      areaMin: '0.25',
      areaMax: '1.5',
    }
    const query = {
      areaMin: '0.25',
      areaMax: '1.5',
    }

    expect(filtersFromQuery(query)).toMatchObject({
      areaMin: '0.25',
      areaMax: '1.5',
    })
  })

  it('rejects an inverted area range', () => {
    expect(
      areaRangeError({
        ...emptyFilters(),
        areaMin: '2',
        areaMax: '1',
      }),
    ).not.toBe('')
  })
})
