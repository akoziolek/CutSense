import { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../optimizer-engine/nesting.engine.js', () => ({
  NestingEngine: class {},
}));

import { OptimizationController } from './optimizations.controller.js';
import type { OptimizationsService } from './optimizations.service.js';
import type { OptimizationPdfService } from './pdf/optimization-pdf.service.js';
import type { CreateOptimizationDto } from './dto/create-optimization.dto.js';

describe('OptimizationController', () => {
  let service: {
    getAlgorithms: ReturnType<typeof vi.fn>;
    getDefaults: ReturnType<typeof vi.fn>;
    prepareOptimization: ReturnType<typeof vi.fn>;
    run: ReturnType<typeof vi.fn>;
    getRun: ReturnType<typeof vi.fn>;
    getSaved: ReturnType<typeof vi.fn>;
    updateRunPlacements: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    rename: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    deleteOptimizations: ReturnType<typeof vi.fn>;
  };
  let pdfService: {
    generate: ReturnType<typeof vi.fn>;
  };
  let controller: OptimizationController;

  beforeEach(() => {
    service = {
      getAlgorithms: vi.fn(),
      getDefaults: vi.fn(),
      prepareOptimization: vi.fn(),
      run: vi.fn(),
      getRun: vi.fn(),
      getSaved: vi.fn(),
      updateRunPlacements: vi.fn(),
      save: vi.fn(),
      rename: vi.fn(),
      delete: vi.fn(),
      deleteOptimizations: vi.fn(),
    };
    pdfService = {
      generate: vi.fn(),
    };
    controller = new OptimizationController(
      service as unknown as OptimizationsService,
      pdfService as unknown as OptimizationPdfService,
    );
  });

  it('returns algorithms and defaults', async () => {
    const algorithms = [{ id: 1, name: { en: 'BLD', pl: 'BLD' } }];
    service.getAlgorithms.mockResolvedValue(algorithms);
    await expect(controller.getAlgorithms()).resolves.toBe(algorithms);

    const defaults = { seamAllowanceMm: 5, cuttingAllowanceMm: 20 };
    service.getDefaults.mockReturnValue(defaults);
    expect(controller.getDefaults()).toBe(defaults);
  });

  it('forwards prepareOptimization and run for logged-in user and guest', async () => {
    const body = { patternId: 17 } as CreateOptimizationDto;
    const prepared = { patternId: 17, pieces: [] };
    service.prepareOptimization.mockResolvedValue(prepared);

    await expect(controller.prepareOptimization(body, { id: 3 })).resolves.toBe(
      prepared,
    );
    expect(service.prepareOptimization).toHaveBeenCalledWith(body, 3);

    await expect(controller.prepareOptimization(body)).resolves.toBe(prepared);
    expect(service.prepareOptimization).toHaveBeenCalledWith(body, undefined);

    const view = { runId: 'run-1' };
    service.run.mockResolvedValue(view);
    await expect(controller.run(body, { id: 3 })).resolves.toBe(view);
    expect(service.run).toHaveBeenCalledWith(body, 3);
  });

  it('downloadRunPdf sets Content-Type and Content-Disposition headers and returns StreamableFile', async () => {
    const view = { runId: 'run-1', stats: {} };
    const pdfBuffer = Buffer.from('%PDF-1.3');
    service.getRun.mockResolvedValue(view);
    pdfService.generate.mockResolvedValue({
      buffer: pdfBuffer,
      filename: 'layout-a4-preview.pdf',
    });
    const res = { set: vi.fn() } as unknown as Response;

    const file = await controller.downloadRunPdf(
      'run-1',
      'a4' as never,
      'pl' as never,
      res,
      { id: 7 },
    );

    expect(service.getRun).toHaveBeenCalledWith('run-1', 7);
    expect(pdfService.generate).toHaveBeenCalledWith(view, 'a4', 'pl');
    expect(res.set).toHaveBeenCalledWith({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="layout-a4-preview.pdf"',
    });
    expect(file).toBeInstanceOf(StreamableFile);
    expect(file.getStream().read()).toEqual(pdfBuffer);
  });

  it('downloadSavedPdf fetches owned optimization and sets PDF headers', async () => {
    const view = { id: 5, stats: {} };
    const pdfBuffer = Buffer.from('%PDF-1.3-saved');
    service.getSaved.mockResolvedValue(view);
    pdfService.generate.mockResolvedValue({
      buffer: pdfBuffer,
      filename: 'saved-1-to-1-a4-tiles.pdf',
    });
    const res = { set: vi.fn() } as unknown as Response;

    const file = await controller.downloadSavedPdf(
      5,
      'actual' as never,
      'en' as never,
      res,
      { id: 7 },
    );

    expect(service.getSaved).toHaveBeenCalledWith(5, 7);
    expect(pdfService.generate).toHaveBeenCalledWith(view, 'actual', 'en');
    expect(res.set).toHaveBeenCalledWith({
      'Content-Type': 'application/pdf',
      'Content-Disposition':
        'attachment; filename="saved-1-to-1-a4-tiles.pdf"',
    });
    expect(file).toBeInstanceOf(StreamableFile);
  });

  it('forwards save, rename, delete, and deleteOptimizations to service', async () => {
    service.save.mockResolvedValue({ id: 9 });
    await expect(
      controller.save('run-1', { name: 'Shirt' }, { id: 3 }),
    ).resolves.toEqual({ id: 9 });
    expect(service.save).toHaveBeenCalledWith('run-1', { name: 'Shirt' }, 3);

    service.rename.mockResolvedValue({ id: 9, name: 'New' });
    await expect(
      controller.rename(9, { name: 'New' }, { id: 3 }),
    ).resolves.toEqual({ id: 9, name: 'New' });
    expect(service.rename).toHaveBeenCalledWith(9, 'New', 3);

    service.delete.mockResolvedValue(undefined);
    await controller.delete(9, { id: 3 });
    expect(service.delete).toHaveBeenCalledWith(9, 3);

    service.deleteOptimizations.mockResolvedValue({ deletedIds: [9] });
    await expect(
      controller.deleteOptimizations({ ids: [9] }, { id: 3 }),
    ).resolves.toEqual({ deletedIds: [9] });
  });
});
