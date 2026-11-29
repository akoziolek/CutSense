import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../optimizer-engine/nesting.engine.js', () => ({
  NestingEngine: class {},
}));

import { PatternController } from './pattern.controller.js';
import type { PatternsService } from './patterns.service.js';
import type { CreatePatternDto } from './dto/create-pattern.dto.js';
import { RequestValidationException } from '../../common/exceptions/request-validation.exception.js';
import type { ListPatternsQueryDto } from './dto/list-patterns-query.dto.js';

describe('PatternController', () => {
  let service: {
    getPatterns: ReturnType<typeof vi.fn>;
    getPatternTags: ReturnType<typeof vi.fn>;
    analyzePatternBoundary: ReturnType<typeof vi.fn>;
    getPatternById: ReturnType<typeof vi.fn>;
    createPattern: ReturnType<typeof vi.fn>;
    updatePattern: ReturnType<typeof vi.fn>;
    setFavourite: ReturnType<typeof vi.fn>;
    setRating: ReturnType<typeof vi.fn>;
    deletePattern: ReturnType<typeof vi.fn>;
    deletePatterns: ReturnType<typeof vi.fn>;
  };
  let controller: PatternController;

  beforeEach(() => {
    service = {
      getPatterns: vi.fn(),
      getPatternTags: vi.fn(),
      analyzePatternBoundary: vi.fn(),
      getPatternById: vi.fn(),
      createPattern: vi.fn(),
      updatePattern: vi.fn(),
      setFavourite: vi.fn(),
      setRating: vi.fn(),
      deletePattern: vi.fn(),
      deletePatterns: vi.fn(),
    };
    controller = new PatternController(service as unknown as PatternsService);
  });

  it('passes the pattern id and the current user id to the service', async () => {
    const result = { id: 5 };
    service.getPatternById.mockResolvedValue(result);

    await expect(controller.getPatternById(5, { id: 3 })).resolves.toBe(result);
    expect(service.getPatternById).toHaveBeenCalledWith(5, 3);
  });

  it('passes null for a guest', async () => {
    service.getPatternById.mockResolvedValue({ id: 5 });

    await controller.getPatternById(5, undefined);
    expect(service.getPatternById).toHaveBeenCalledWith(5, null);
  });

  it('creates a pattern for the current user', async () => {
    const dto = { name: 'Shirt' } as CreatePatternDto;
    const photos = [{ originalname: 'shirt.png', mimetype: 'image/png', size: 100 }] as Express.Multer.File[];
    const createdPattern = { id: 9, name: 'Shirt' };
    service.createPattern.mockResolvedValue(createdPattern);

    await expect(controller.createPattern(dto, photos, { id: 3 })).resolves.toBe(createdPattern);
    expect(service.createPattern).toHaveBeenCalledWith(dto, photos, 3);
  });

  it('propagates service errors', async () => {
    const error = new Error('boom');
    service.getPatternById.mockRejectedValue(error);

    await expect(controller.getPatternById(5, { id: 3 })).rejects.toBe(error);
  });

  it('passes the pattern id, update fields and current user id to the service', async () => {
    const dto = { id: 5, name: 'Updated pattern' };
    const editDto = { name: 'Updated pattern' };
    service.updatePattern.mockResolvedValue(dto);

    await expect(
      controller.editPattern(5, editDto, { id: 3 }),
    ).resolves.toBe(dto);
    expect(service.updatePattern).toHaveBeenCalledWith(5, editDto, 3);
  });

  it('passes id, flag and current user to the service', async () => {
    service.setFavourite.mockResolvedValue({ id: 5, isFavourite: true });

    await expect(controller.setFavourite(5, { isFavourite: true }, { id: 3 })).resolves.toEqual({
      id: 5,
      isFavourite: true,
    });
    expect(service.setFavourite).toHaveBeenCalledWith(5, true, 3);
  });

  it('passes id and current user to deletePattern', async () => {
    service.deletePattern.mockResolvedValue(undefined);

    await controller.deletePattern(5, { id: 3 });

    expect(service.deletePattern).toHaveBeenCalledWith(5, 3);
  });

  it('passes ids and current user to deletePatterns', async () => {
    service.deletePatterns.mockResolvedValue({ deletedIds: [1] });

    await expect(controller.deletePatterns({ ids: [1, 2] }, { id: 3 })).resolves.toEqual({ deletedIds: [1] });
    expect(service.deletePatterns).toHaveBeenCalledWith([1, 2], 3);
  });

  it('rejects createPattern when any photo exceeds 10 MB or has an invalid mimetype', async () => {
    const dto = { name: 'Shirt' } as CreatePatternDto;
    const oversized = [
      { originalname: 'big.png', mimetype: 'image/png', size: 10 * 1024 * 1024 + 1 },
    ] as Express.Multer.File[];
    const badMime = [
      { originalname: 'anim.gif', mimetype: 'image/gif', size: 512 },
    ] as Express.Multer.File[];

    await expect(
      controller.createPattern(dto, oversized, { id: 3 }),
    ).rejects.toBeInstanceOf(RequestValidationException);
    await expect(
      controller.createPattern(dto, badMime, { id: 3 }),
    ).rejects.toBeInstanceOf(RequestValidationException);
    expect(service.createPattern).not.toHaveBeenCalled();
  });

  it('forwards list query, tags, boundary analysis, and rating to service', async () => {
    const query = { page: 1, limit: 10 } as ListPatternsQueryDto;
    const listRes = { items: [], total: 0, page: 1, limit: 10, totalPages: 0 };
    service.getPatterns.mockResolvedValue(listRes);
    await expect(controller.getPatterns(query, undefined)).resolves.toBe(listRes);
    expect(service.getPatterns).toHaveBeenCalledWith(query, undefined);

    const tags = [{ id: 1, name: { pl: 'Lato', en: 'Summer' } }];
    service.getPatternTags.mockResolvedValue(tags);
    await expect(controller.getFabricTags()).resolves.toBe(tags);

    const pic = { originalname: 'a.png', mimetype: 'image/png', size: 10 } as Express.Multer.File;
    const shapes = { shapes: [[{ pctX: 0, pctY: 0 }]], imageWidth: 10, imageHeight: 10 };
    service.analyzePatternBoundary.mockResolvedValue(shapes);
    await expect(controller.analyzePatternBoundary(pic)).resolves.toBe(shapes);
    expect(service.analyzePatternBoundary).toHaveBeenCalledWith(pic);

    const ratingRes = { id: 5, userRating: 4, starCount: 1, starAverage: '4.00' };
    service.setRating.mockResolvedValue(ratingRes);
    await expect(controller.setRating(5, { rating: 4 }, { id: 3 })).resolves.toBe(ratingRes);
    expect(service.setRating).toHaveBeenCalledWith(5, 4, 3);
  });
});
