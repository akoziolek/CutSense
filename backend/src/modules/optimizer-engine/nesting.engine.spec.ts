import { ServiceUnavailableException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExternalServiceException } from '../../common/exceptions/external-service.exception.js';
import type {
  EngineFabric,
  EnginePiece,
  EnginePosition,
  EngineResult,
  NestingStats,
} from './optimizer-engine.types.js';

const nativeAddon = vi.hoisted(() => ({
  execute: vi.fn(),
  calcMinimum: vi.fn(),
  calculateStatsFor: vi.fn(),
}));

vi.mock('node:module', () => ({
  createRequire: () => () => nativeAddon,
}));

import { NestingEngine } from './nesting.engine.js';

const sampleFabric: EngineFabric = { width: 1000, length: 2000 };
const samplePieces: EnginePiece[] = [
  {
    id: 1,
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ],
    constraints: [
      {
        rotationAngle: 0,
        isMirrored: false,
        requiredQuantity: 1,
        twoWay: false,
      },
    ],
    seamAllowance: 0,
    cuttingAllowance: 0,
  },
];

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('NestingEngine', () => {
  let engine: NestingEngine;

  beforeEach(() => {
    vi.clearAllMocks();
    engine = new NestingEngine();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('delegates run, calcMinimum, and calculateStats to the native addon', async () => {
    const engineResult: EngineResult = {
      wasSuccessful: true,
      executionTime: 12,
      stats: null,
      positions: [],
    };
    const placements: EnginePosition[] = [
      {
        id: 1,
        x: 0,
        y: 0,
        rotationAngle: 0,
        isMirrored: false,
        isFlipped180: false,
      },
    ];
    const stats: NestingStats = {
      usableScrapCount: 1,
      usableScrapsArea: 100,
      usableScrapsPercentage: 10,
      remainingFabricLength: 500,
      remainingFabricArea: 500000,
      remainingFabricPercentage: 50,
      wasteArea: 5000,
      wastePercentage: 5,
    };

    nativeAddon.execute.mockResolvedValueOnce(engineResult);
    nativeAddon.calcMinimum.mockResolvedValueOnce(420);
    nativeAddon.calculateStatsFor.mockResolvedValueOnce(stats);

    await expect(
      engine.run({ fabric: sampleFabric, pieces: samplePieces, algorithmId: 3 }),
    ).resolves.toBe(engineResult);
    expect(nativeAddon.execute).toHaveBeenCalledWith(
      sampleFabric,
      samplePieces,
      3,
    );

    await expect(
      engine.calcMinimum({ width: 1400, pieces: samplePieces }),
    ).resolves.toBe(420);
    expect(nativeAddon.calcMinimum).toHaveBeenCalledWith(1400, samplePieces);

    await expect(
      engine.calculateStats({
        fabric: sampleFabric,
        pieces: samplePieces,
        placements,
      }),
    ).resolves.toBe(stats);
    expect(nativeAddon.calculateStatsFor).toHaveBeenCalledWith(
      sampleFabric,
      samplePieces,
      placements,
    );
  });

  it('caps concurrent native executions at 2 via p-limit', async () => {
    let active = 0;
    let maxActive = 0;
    const gates = [
      deferred<number>(),
      deferred<number>(),
      deferred<number>(),
      deferred<number>(),
    ];
    let idx = 0;

    nativeAddon.calcMinimum.mockImplementation(async () => {
      const gate = gates[idx++]!;
      active += 1;
      maxActive = Math.max(maxActive, active);
      try {
        return await gate.promise;
      } finally {
        active -= 1;
      }
    });

    const p1 = engine.calcMinimum({ width: 1000, pieces: samplePieces });
    const p2 = engine.calcMinimum({ width: 1000, pieces: samplePieces });
    const p3 = engine.calcMinimum({ width: 1000, pieces: samplePieces });
    const p4 = engine.calcMinimum({ width: 1000, pieces: samplePieces });

    await Promise.resolve();
    expect(maxActive).toBe(2);
    expect(nativeAddon.calcMinimum).toHaveBeenCalledTimes(2);

    gates.forEach((g, i) => g.resolve(i));
    await expect(Promise.all([p1, p2, p3, p4])).resolves.toEqual([0, 1, 2, 3]);
    expect(maxActive).toBe(2);
  });

  it('rejects with ServiceUnavailableException when 10 tasks are already queued, and recovers after drain', async () => {
    const gates = Array.from({ length: 12 }, () => deferred<number>());
    let callIdx = 0;
    nativeAddon.calcMinimum.mockImplementation(
      () => gates[callIdx++]!.promise,
    );

    // 2 active + 10 queued = 12 in-flight
    const inFlight = Array.from({ length: 12 }, () =>
      engine.calcMinimum({ width: 1000, pieces: samplePieces }),
    );

    // 13th hits pendingCount >= 10
    await expect(
      engine.calcMinimum({ width: 1000, pieces: samplePieces }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(nativeAddon.calcMinimum).toHaveBeenCalledTimes(2);

    gates.forEach((g) => g.resolve(100));
    await Promise.all(inFlight);

    nativeAddon.calcMinimum.mockResolvedValueOnce(250);
    await expect(
      engine.calcMinimum({ width: 1000, pieces: samplePieces }),
    ).resolves.toBe(250);
  });

  it('rejects with ExternalServiceException("Optimizer timed out.") after 60s and clears timer on fast completion', async () => {
    vi.useFakeTimers();

    nativeAddon.execute.mockImplementationOnce(
      () => new Promise<EngineResult>(() => {}),
    );

    const timedOutPromise = engine.run({
      fabric: sampleFabric,
      pieces: samplePieces,
      algorithmId: 1,
    });
    const assertion = expect(timedOutPromise).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ExternalServiceException);
      expect((err as ExternalServiceException).message).toBe(
        'Optimizer timed out.',
      );
      return true;
    });

    await vi.advanceTimersByTimeAsync(60_000);
    await assertion;

    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');
    nativeAddon.calcMinimum.mockResolvedValueOnce(300);
    await expect(
      engine.calcMinimum({ width: 1000, pieces: samplePieces }),
    ).resolves.toBe(300);
    expect(clearSpy).toHaveBeenCalled();
  });

  it('maps native errors to ExternalServiceException and frees the pool slot for later calls', async () => {
    nativeAddon.execute.mockRejectedValueOnce(new Error('segfault'));
    nativeAddon.execute.mockRejectedValueOnce('non-error failure');
    nativeAddon.calcMinimum.mockResolvedValueOnce(555);

    await expect(
      engine.run({ fabric: sampleFabric, pieces: samplePieces, algorithmId: 1 }),
    ).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ExternalServiceException);
      expect((err as ExternalServiceException).message).toBe(
        'The optimizer failed to compute a layout.',
      );
      return true;
    });

    await expect(
      engine.run({ fabric: sampleFabric, pieces: samplePieces, algorithmId: 1 }),
    ).rejects.toBeInstanceOf(ExternalServiceException);

    await expect(
      engine.calcMinimum({ width: 1000, pieces: samplePieces }),
    ).resolves.toBe(555);
  });
});
