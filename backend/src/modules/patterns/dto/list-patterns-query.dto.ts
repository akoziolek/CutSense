import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
} from 'class-validator';
import { patternSizeEnum } from '../../../db/schema/schema.js';
import { FilterableListQueryDto } from '../../../common/dto/base-list-query.dto.js';
import { PatternSize } from './pattern.enum.js';

export enum PatternSortOption {
  NAME_ASC = 'name_asc',
  NAME_DESC = 'name_desc',
  DATE_DESC = 'date_desc',
  DATE_ASC = 'date_asc',
}

export class ListPatternsQueryDto extends FilterableListQueryDto {
  @ApiPropertyOptional({
    description: 'Sort order: name A-Z / Z-A, newest / oldest first',
    enum: PatternSortOption,
    enumName: 'PatternSortOption',
    default: PatternSortOption.DATE_DESC,
  })
  @IsOptional()
  @IsEnum(PatternSortOption)
  sort: PatternSortOption = PatternSortOption.DATE_DESC;

  @ApiPropertyOptional({
    description:
      'Only these sizes. Comma-separated (S,M) or repeated (sizes=S&sizes=M).',
    enum: patternSizeEnum.enumValues,
    isArray: true,
    example: 'S,M',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined) return value;
    const raw: unknown[] = Array.isArray(value)
      ? value
      : String(value).split(',');
    return [...new Set(raw.map(String))];
  })
  @IsArray()
  @ArrayMaxSize(6)
  @IsIn(patternSizeEnum.enumValues, {
    each: true,
    message: 'Size must be a valid size enum value',
  })
  sizes?: PatternSize[];

  @ApiPropertyOptional({
    description: 'Whether to include community (public) patterns',
    example: true,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === '1' || value === true)
  @IsBoolean()
  community?: boolean;
}