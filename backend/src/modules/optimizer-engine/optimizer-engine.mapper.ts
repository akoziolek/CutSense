import type {
  OptimizerInputDto,
  OptimizerPointDto,
} from '../optimizations/dto/optimizer-input.dto.js';
import type {
  CalculateStatsInput,
  EngineFabric,
  EngineInput,
  EnginePiece,
  EnginePoint,
  EnginePosition,
  EngineResult,
} from './optimizer-engine.types.js';
const pt = ({ x, y }: OptimizerPointDto): EnginePoint => ({ x, y });
const normalizeAngle = (deg: number): number => ((deg % 360) + 360) % 360;

export function toEngineInput(
  input: OptimizerInputDto,
  algorithmId: number,
): EngineInput {
  const fabric: EngineFabric =
    input.fabric.fabricId === undefined
      ? {
          width: input.fabric.widthMm!,
          length: input.fabric.lengthMm!,
        }
      : {
          boundary: input.fabric.boundary.map(pt),
          grainline: input.fabric.grainline ?? 0,
        };

  const enginePieces: EnginePiece[] = [];

  for (const [index, p] of input.pieces.entries()) {
    const constraints = [];
    const rotationAngle = normalizeAngle(p.grainline + p.direction);

    if (p.normalCount > 0) {
      constraints.push({
        rotationAngle,
        isMirrored: false,
        requiredQuantity: p.normalCount,
        twoWay: p.twoWay,
      });
    }

    if (p.mirroredCount > 0) {
      constraints.push({
        rotationAngle,
        isMirrored: true,
        requiredQuantity: p.mirroredCount,
        twoWay: p.twoWay,
      });
    }

    if (constraints.length > 0) {
      enginePieces.push({
        id: index + 1,
        points: p.boundary.map(pt),
        seamAllowance: input.seamAllowanceMm,
        cuttingAllowance: input.cuttingAllowanceMm,
        constraints,
      });
    }
  }

  return { fabric, pieces: enginePieces, algorithmId };
}

export function fromEngineResult(
  r: EngineResult,
  pieces: OptimizerInputDto['pieces'],
): EngineResult {
  const pieceByEngineId = new Map(
    pieces.map((piece, index) => [index + 1, piece]),
  );

  return {
    ...r,
    positions: r.positions.map((p) => {
      const piece = pieceByEngineId.get(p.id);
      if (piece === undefined) {
        throw new Error(`Optimizer returned unknown piece ID ${p.id}`);
      }

      return {
        ...p,
        id: piece.patternPieceId,
        rotationAngle: normalizeAngle(p.rotationAngle - piece.grainline),
      };
    }),
  };
}

export function toCalculateStatsInput(
  input: OptimizerInputDto,
  positions: EnginePosition[],
): CalculateStatsInput {
  const { fabric, pieces } = toEngineInput(input, 0); // adapter (in fact contstraints, should'nt be sent - data duplication)
  const engineIdByPatternPieceId = new Map<number, number>();
  const pieceByPatternPieceId = new Map(
    input.pieces.map((piece) => [piece.patternPieceId, piece]),
  );
  for (const [index, piece] of input.pieces.entries()) {
    if (piece.normalCount > 0 || piece.mirroredCount > 0) {
      engineIdByPatternPieceId.set(piece.patternPieceId, index + 1);
    }
  }

  const enginePlacements: EnginePosition[] = positions.map((pos) => {
    const engineId = engineIdByPatternPieceId.get(pos.id);
    const piece = pieceByPatternPieceId.get(pos.id);
    if (engineId === undefined || piece === undefined) {
      throw new Error(`Unknown patternPieceId ${pos.id} in placement`);
    }

    return {
      ...pos,
      id: engineId,
      rotationAngle: normalizeAngle(pos.rotationAngle + piece.grainline),
    };
  });

  return {
    fabric,
    pieces,
    placements: enginePlacements,
  };
}
