import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DrizzleDB } from '../../db/drizzle.provider.js';
import type { EngineResult } from '../optimizer-engine/optimizer-engine.types.js';
import type { OptimizerInputDto } from './dto/optimizer-input.dto.js';
import { OptimizationRunsStore } from './optimization-runs.store.js';

const sampleInput = { patternId: 1 } as unknown as OptimizerInputDto;
const sampleResult = {
  wasSuccessful: true,
  executionTime: 10,
  positions: [],
} as unknown as EngineResult;

describe('OptimizationRunsStore', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('put generates a UUID and stores a 1-hour TTL expiresAt', async () => {
    vi.useFakeTimers();
    const now = new Date('2026-11-29T12:00:00.000Z');
    vi.setSystemTime(now);

    const values = vi.fn().mockResolvedValue(undefined);
    const db = { insert: () => ({ values }) } as unknown as DrizzleDB;
    const store = new OptimizationRunsStore(db);

    const id = await store.put({
      userId: 7,
      input: sampleInput,
      result: sampleResult,
    });

    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(values).toHaveBeenCalledWith({
      id,
      userId: 7,
      input: sampleInput,
      result: sampleResult,
      expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
    });
  });

  it('get returns undefined when missing and converts null savedId/savedName and Date expiresAt', async () => {
    const expiresAt = new Date('2026-11-29T13:00:00.000Z');
    const limit = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 'run-1',
          userId: null,
          input: sampleInput,
          result: sampleResult,
          expiresAt,
          savedId: null,
          savedName: null,
        },
      ]);
    const db = {
      select: () => ({ from: () => ({ where: () => ({ limit }) }) }),
    } as unknown as DrizzleDB;
    const store = new OptimizationRunsStore(db);

    await expect(store.get('missing')).resolves.toBeUndefined();
    await expect(store.get('run-1')).resolves.toEqual({
      id: 'run-1',
      userId: null,
      input: sampleInput,
      result: sampleResult,
      expiresAt: expiresAt.getTime(),
      savedId: undefined,
      savedName: undefined,
    });
  });

  it('evictExpired returns deleted row count and falls back to 0 on DB error', async () => {
    const returning = vi
      .fn()
      .mockResolvedValueOnce([{ id: 'r1' }, { id: 'r2' }])
      .mockRejectedValueOnce(new Error('db down'));
    const db = {
      delete: () => ({ where: () => ({ returning }) }),
    } as unknown as DrizzleDB;
    const store = new OptimizationRunsStore(db);

    await expect(store.evictExpired()).resolves.toBe(2);
    await expect(store.evictExpired()).resolves.toBe(0);
  });
});
