import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsPositive,
  IsString,
  ValidateIf,
} from 'class-validator';
import { AnalysisPointDto } from './analysis-point.dto.js';

export class AnalysisShapesDto {
  @ApiProperty({
    type: 'array',
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          pctX: { type: 'number', minimum: 0, maximum: 100 },
          pctY: { type: 'number', minimum: 0, maximum: 100 },
        },
      },
    },
    description:
      'Normalized points for each detected boundary. Fabric analysis currently returns one shape.',
  })
  @IsArray()
  @ArrayMinSize(1)
  shapes!: AnalysisPointDto[][];

  @ApiProperty({ example: 800, minimum: 1 })
  @IsInt()
  @IsPositive()
  imageWidth!: number;

  @ApiProperty({ example: 600, minimum: 1 })
  @IsInt()
  @IsPositive()
  imageHeight!: number;

  @ApiProperty({ example: 4.5, nullable: true, type: Number })
  @ValidateIf((_, value) => value !== null)
  @IsNumber()
  @IsPositive()
  pxPerMm!: number | null;

  @ApiProperty({ example: true })
  @IsBoolean()
  arucoDetected!: boolean;

  @ApiProperty({ nullable: true, type: String })
  @ValidateIf((_, value) => value !== null)
  @IsString()
  rectifiedImageBase64!: string | null;
}
