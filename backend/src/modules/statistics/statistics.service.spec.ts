import type { SQL } from 'drizzle-orm';
import { PgDialect, type AnyPgTable } from 'drizzle-orm/pg-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DrizzleDB } from '../../db/drizzle.provider.js';
import {
  fabrics,
  optimizationResults,
  patterns,
} from '../../db/schema/schema.js';
import { StatisticsService } from './statistics.service.js';

interface SelectFields {
  total: unknown;
  thisWeek: SQL<number>;
}

const makeMockDb = (
  rowsByTable: Map<AnyPgTable, Array<{ total: number; thisWeek: number }>>,
) => {
  const captured: Array<{
    table: AnyPgTable;
    fields: SelectFields;
    where: SQL;
  }> = [];

  const db = {
    select: (fields: SelectFields) => ({
      from: (table: AnyPgTable) => ({
        where: vi.fn((where: SQL) => {
          captured.push({ table, fields, where });
          return Promise.resolve(rowsByTable.get(table) ?? []);
        }),
      }),
    }),
  } as unknown as DrizzleDB;

  return { db, captured };
};

describe('StatisticsService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('queries optimizations, fabrics, and patterns scoped to userId and maps results per table', async () => {
    const rows = new Map<AnyPgTable, Array<{ total: number; thisWeek: number }>>([
      [optimizationResults, [{ total: 12, thisWeek: 3 }]],
      [fabrics, [{ total: 8, thisWeek: 1 }]],
      [patterns, [{ total: 25, thisWeek: 5 }]],
    ]);
    const { db, captured } = makeMockDb(rows);
    const service = new StatisticsService(db);

    const result = await service.getUserStatistics(42);

    expect(result).toEqual({
      optimizations: { total: 12, thisWeek: 3 },
      fabrics: { total: 8, thisWeek: 1 },
      patterns: { total: 25, thisWeek: 5 },
    });

    expect(captured).toHaveLength(3);
    const dialect = new PgDialect();
    for (const call of captured) {
      expect(dialect.sqlToQuery(call.where).params).toEqual([42]);
    }
  });

  it('defaults total and thisWeek to 0 when a query returns no row', async () => {
    const rows = new Map<AnyPgTable, Array<{ total: number; thisWeek: number }>>([
      [optimizationResults, []],
      [fabrics, []],
      [patterns, [{ total: 4, thisWeek: 0 }]],
    ]);
    const { db } = makeMockDb(rows);

    await expect(new StatisticsService(db).getUserStatistics(7)).resolves.toEqual(
      {
        optimizations: { total: 0, thisWeek: 0 },
        fabrics: { total: 0, thisWeek: 0 },
        patterns: { total: 4, thisWeek: 0 },
      },
    );
  });

  it('propagates database errors from parallel queries', async () => {
    const dbError = new Error('db connection lost');
    const db = {
      select: () => ({
        from: (table: AnyPgTable) => ({
          where: () =>
            table === fabrics
              ? Promise.reject(dbError)
              : Promise.resolve([{ total: 1, thisWeek: 0 }]),
        }),
      }),
    } as unknown as DrizzleDB;

    await expect(new StatisticsService(db).getUserStatistics(7)).rejects.toBe(
      dbError,
    );
  });

  it.each([
    ['Monday', '2026-11-23T23:59:59.999Z', '2026-11-23T00:00:00.000Z'],
    ['mid-week Wednesday', '2026-11-25T15:30:00.000Z', '2026-11-23T00:00:00.000Z'],
    ['Sunday (diffToMonday = -6)', '2026-11-29T23:59:59.000Z', '2026-11-23T00:00:00.000Z'],
    ['Sunday across month boundary', '2026-03-01T12:00:00.000Z', '2026-02-23T00:00:00.000Z'],
  ])(
    'computes UTC Monday 00:00:00Z weekStart on %s',
    async (_label, nowIso, expectedMondayIso) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(nowIso));

      const { db, captured } = makeMockDb(new Map());
      await new StatisticsService(db).getUserStatistics(1);

      const dialect = new PgDialect();
      const { params } = dialect.sqlToQuery(captured[0].fields.thisWeek);
      expect(params).toEqual([new Date(expectedMondayIso)]);
    },
  );
});
