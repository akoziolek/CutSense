import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsPositive,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AnalysisPointDto } from './analysis-point.dto.js';

export class ShapeEngineResponseDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AnalysisPointDto)
  shapes!: AnalysisPointDto[][];

  @IsInt()
  @IsPositive()
  imageWidth!: number;

  @IsInt()
  @IsPositive()
  imageHeight!: number;

  @ValidateIf((_, value) => value !== null)
  @IsNumber()
  @IsPositive()
  pxPerMm!: number | null;

  @IsBoolean()
  arucoDetected!: boolean;

  @ValidateIf((_, value) => value !== null)
  @IsString()
  rectifiedImageBase64!: string | null;
}
