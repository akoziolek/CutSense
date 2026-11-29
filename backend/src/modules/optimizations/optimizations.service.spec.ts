import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../optimizer-engine/nesting.engine.js', () => ({
  NestingEngine: class {},
}));

import type { DrizzleDB } from '../../db/drizzle.provider.js';
import { RequestValidationException } from '../../common/exceptions/request-validation.exception.js';
import { ResourceNotFoundException } from '../../common/exceptions/resource-not-found.exception.js';
import type { FabricService } from '../fabrics/fabrics.service.js';
import type { OptimizerEngine } from '../optimizer-engine/optimizer-engine.types.js';
import type { PatternsService } from '../patterns/patterns.service.js';
import type { CreateOptimizationDto } from './dto/create-optimization.dto.js';
import type { OptimizationRunsStore, StoredRun } from './optimization-runs.store.js';
import { OptimizationsService } from './optimizations.service.js';

const baseCreateDto = (
  overrides: Partial<CreateOptimizationDto> = {},
): CreateOptimizationDto => ({
  patternId: 17,
  algorithmId: 1,
  fabricWidthMm: 1400,
  fabricLengthMm: 2000,
  seamAllowanceMm: 5,
  cuttingAllowanceMm: 20,
  pieces: [
    {
      patternPieceId: 101,
      normalCount: 1,
      mirroredCount: 0,
      direction: 0,
      twoWay: false,
    },
  ],
  ...overrides,
});

const makeStoredRun = (overrides: Partial<StoredRun> = {}): StoredRun => ({
  id: 'run-uuid',
  userId: 3,
  expiresAt: Date.now() + 60_000,
  input: {
    patternId: 17,
    algorithmId: 1,
    algorithmName: 'Bottom-Left Decreasing',
    fabric: {
      widthMm: 1400,
      lengthMm: 2000,
      grainline: 0,
      boundary: [
        { x: 0, y: 0 },
        { x: 1400, y: 0 },
        { x: 1400, y: 2000 },
        { x: 0, y: 2000 },
      ],
    },
    seamAllowanceMm: 5,
    cuttingAllowanceMm: 20,
    pieces: [
      {
        patternPieceId: 101,
        boundary: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 100 },
        ],
        grainline: 0,
        normalCount: 1,
        mirroredCount: 0,
        direction: 0,
        twoWay: false,
      },
    ],
  },
  result: {
    wasSuccessful: true,
    executionTime: 15.4,
    stats: {
      usableScrapCount: 1,
      usableScrapsArea: 100,
      usableScrapsPercentage: 10,
      remainingFabricLength: 1000,
      remainingFabricArea: 100000,
      remainingFabricPercentage: 50,
      wasteArea: 2000,
      wastePercentage: 5,
    },
    positions: [
      {
        id: 101,
        x: 0,
        y: 0,
        rotationAngle: 0,
        isMirrored: false,
        isFlipped180: false,
      },
    ],
  },
  ...overrides,
});

describe('OptimizationsService', () => {
  let findAlgorithm: ReturnType<typeof vi.fn>;
  let transaction: ReturnType<typeof vi.fn>;
  let dbUpdateReturning: ReturnType<typeof vi.fn>;
  let dbDeleteReturning: ReturnType<typeof vi.fn>;
  let engine: {
    run: ReturnType<typeof vi.fn>;
    calcMinimum: ReturnType<typeof vi.fn>;
    calculateStats: ReturnType<typeof vi.fn>;
  };
  let runs: {
    put: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    updateResult: ReturnType<typeof vi.fn>;
  };
  let fabricsService: {
    getOwnedFabricGeometry: ReturnType<typeof vi.fn>;
    getOwnedFabricSummary: ReturnType<typeof vi.fn>;
  };
  let patternsService: {
    getAccessiblePatternPieces: ReturnType<typeof vi.fn>;
    getPatternSummary: ReturnType<typeof vi.fn>;
    getPatternCovers: ReturnType<typeof vi.fn>;
    getPiecesGeometryByIds: ReturnType<typeof vi.fn>;
  };
  let service: OptimizationsService;

  beforeEach(() => {
    findAlgorithm = vi.fn().mockResolvedValue({
      id: 1,
      name: { en: 'Bottom-Left Decreasing', pl: 'BLD' },
    });
    transaction = vi.fn();
    dbUpdateReturning = vi.fn().mockResolvedValue([]);
    dbDeleteReturning = vi.fn().mockResolvedValue([]);

    const db = {
      query: {
        algorithmTypes: { findFirst: findAlgorithm, findMany: vi.fn() },
        optimizationResults: { findFirst: vi.fn() },
      },
      transaction,
      update: () => ({
        set: () => ({
          where: () => ({ returning: dbUpdateReturning }),
        }),
      }),
      delete: () => ({
        where: () => ({ returning: dbDeleteReturning }),
      }),
    } as unknown as DrizzleDB;

    engine = {
      run: vi.fn(),
      calcMinimum: vi.fn(),
      calculateStats: vi.fn(),
    };
    runs = {
      put: vi.fn().mockResolvedValue('run-uuid'),
      get: vi.fn(),
      updateResult: vi.fn().mockResolvedValue(undefined),
    };
    fabricsService = {
      getOwnedFabricGeometry: vi.fn(),
      getOwnedFabricSummary: vi.fn(),
    };
    patternsService = {
      getAccessiblePatternPieces: vi.fn().mockResolvedValue([
        {
          id: 101,
          grainline: 0,
          boundary: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 100 },
          ],
        },
      ]),
      getPatternSummary: vi.fn().mockResolvedValue({
        id: 17,
        name: 'Shirt',
        size: 'M',
        createdAt: '2026-01-01T00:00:00.000Z',
      }),
      getPatternCovers: vi.fn().mockResolvedValue([]),
      getPiecesGeometryByIds: vi.fn().mockResolvedValue([]),
    };

    service = new OptimizationsService(
      db,
      engine as unknown as OptimizerEngine,
      runs as unknown as OptimizationRunsStore,
      fabricsService as unknown as FabricService,
      patternsService as unknown as PatternsService,
    );
  });

  describe('prepareOptimization', () => {
    it('rejects unavailable algorithm', async () => {
      findAlgorithm.mockResolvedValueOnce(undefined);

      await expect(
        service.prepareOptimization(baseCreateDto({ algorithmId: 99 })),
      ).rejects.toBeInstanceOf(RequestValidationException);
    });

    it('rejects piece IDs not belonging to the selected pattern', async () => {
      await expect(
        service.prepareOptimization(
          baseCreateDto({
            pieces: [
              {
                patternPieceId: 999,
                normalCount: 1,
                mirroredCount: 0,
                direction: 0,
                twoWay: false,
              },
            ],
          }),
        ),
      ).rejects.toBeInstanceOf(RequestValidationException);
    });
  });

  describe('getRun', () => {
    it('throws ResourceNotFoundException when run is missing or owned by another user', async () => {
      runs.get.mockResolvedValueOnce(undefined);
      await expect(service.getRun('missing', 3)).rejects.toBeInstanceOf(
        ResourceNotFoundException,
      );

      runs.get.mockResolvedValueOnce(makeStoredRun({ userId: 99 }));
      await expect(service.getRun('run-uuid', 3)).rejects.toBeInstanceOf(
        ResourceNotFoundException,
      );
    });

    it('allows guest access to anonymous runs (userId: null)', async () => {
      runs.get.mockResolvedValueOnce(makeStoredRun({ userId: null }));

      const view = await service.getRun('run-uuid', undefined);
      expect(view.runId).toBe('run-uuid');
      expect(view.isSaved).toBe(false);
    });
  });

  describe('updateRunPlacements', () => {
    it('rejects already-saved or unsuccessful runs', async () => {
      runs.get.mockResolvedValueOnce(makeStoredRun({ savedId: 55 }));
      await expect(
        service.updateRunPlacements(
          'run-uuid',
          { placements: [{ index: 0, x: 1, y: 2 }] },
          3,
        ),
      ).rejects.toBeInstanceOf(RequestValidationException);

      const failedRun = makeStoredRun();
      failedRun.result.wasSuccessful = false;
      runs.get.mockResolvedValueOnce(failedRun);
      await expect(
        service.updateRunPlacements(
          'run-uuid',
          { placements: [{ index: 0, x: 1, y: 2 }] },
          3,
        ),
      ).rejects.toBeInstanceOf(RequestValidationException);
    });

    it('rejects duplicate or out-of-bounds placement indices', async () => {
      runs.get.mockResolvedValue(makeStoredRun());

      await expect(
        service.updateRunPlacements(
          'run-uuid',
          {
            placements: [
              { index: 0, x: 1, y: 1 },
              { index: 0, x: 2, y: 2 },
            ],
          },
          3,
        ),
      ).rejects.toBeInstanceOf(RequestValidationException);

      await expect(
        service.updateRunPlacements(
          'run-uuid',
          { placements: [{ index: 5, x: 1, y: 1 }] },
          3,
        ),
      ).rejects.toBeInstanceOf(RequestValidationException);
    });

    it('recalculates stats via engine when isValid is true and clears stats when isValid is false', async () => {
      const stored = makeStoredRun();
      runs.get.mockResolvedValue(stored);
      const newStats = { ...stored.result.stats!, wasteArea: 123 };
      engine.calculateStats.mockResolvedValueOnce(newStats);

      await service.updateRunPlacements(
        'run-uuid',
        { placements: [{ index: 0, x: 50, y: 60 }], isValid: true },
        3,
      );

      expect(engine.calculateStats).toHaveBeenCalledTimes(1);
      expect(runs.updateResult).toHaveBeenCalledWith(
        'run-uuid',
        expect.objectContaining({
          stats: newStats,
          positions: [expect.objectContaining({ x: 50, y: 60 })],
        }),
      );

      await service.updateRunPlacements(
        'run-uuid',
        { placements: [{ index: 0, x: 70, y: 80 }], isValid: false },
        3,
      );
      expect(engine.calculateStats).toHaveBeenCalledTimes(1);
      expect(runs.updateResult).toHaveBeenLastCalledWith(
        'run-uuid',
        expect.objectContaining({ stats: null }),
      );
    });
  });

  describe('save', () => {
    it('returns existing savedId idempotently without starting a transaction', async () => {
      runs.get.mockResolvedValueOnce(makeStoredRun({ savedId: 88 }));

      await expect(
        service.save('run-uuid', { name: 'My Layout' }, 3),
      ).resolves.toEqual({ id: 88 });
      expect(transaction).not.toHaveBeenCalled();
    });

    it('rejects unsuccessful or stats-less runs', async () => {
      const badRun = makeStoredRun();
      badRun.result.wasSuccessful = false;
      runs.get.mockResolvedValueOnce(badRun);

      await expect(
        service.save('run-uuid', { name: 'My Layout' }, 3),
      ).rejects.toBeInstanceOf(RequestValidationException);
    });

    it('maps Postgres 23503 foreign key violation to ResourceNotFoundException(Pattern)', async () => {
      runs.get.mockResolvedValueOnce(makeStoredRun());
      transaction.mockRejectedValueOnce({ cause: { code: '23503' } });

      await expect(
        service.save('run-uuid', { name: 'My Layout' }, 3),
      ).rejects.toBeInstanceOf(ResourceNotFoundException);
    });
  });

  describe('rename, delete, deleteOptimizations', () => {
    it('throws ResourceNotFoundException on rename or delete when no owned row matches', async () => {
      await expect(service.rename(9, 'New Name', 3)).rejects.toBeInstanceOf(
        ResourceNotFoundException,
      );
      await expect(service.delete(9, 3)).rejects.toBeInstanceOf(
        ResourceNotFoundException,
      );
    });

    it('returns deletedIds from deleteOptimizations', async () => {
      dbDeleteReturning.mockResolvedValueOnce([{ id: 1 }, { id: 3 }]);

      await expect(
        service.deleteOptimizations([1, 2, 3], 7),
      ).resolves.toEqual({ deletedIds: [1, 3] });
    });
  });
});
