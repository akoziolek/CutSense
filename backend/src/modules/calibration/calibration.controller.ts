import {
  Controller,
  DefaultValuePipe,
  Get,
  ParseEnumPipe,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../../common/decorators/auth.decorator.js';
import { PdfLangParam } from '../../common/pdf/pdf-document.util.js';
import { ArucoCalibrationPdfService } from './pdf/aruco-calibration-pdf.service.js';

@Controller('calibration')
@ApiTags('Calibration')
export class CalibrationController {
  constructor(
    private readonly arucoCalibrationPdfService: ArucoCalibrationPdfService,
  ) {}

  @Get('aruco-pdf')
  @Public()
  @ApiOperation({
    summary: 'Download A4 ArUco calibration sheet PDF',
    description:
      'Generates and returns a printable A4 calibration sheet with 4 corner ArUco markers (40 x 40 mm) and a 10 cm verification bar.',
  })
  @ApiQuery({
    name: 'lang',
    required: false,
    enum: PdfLangParam,
    description: 'Language for instructions on the calibration sheet.',
  })
  @ApiOkResponse({
    description: 'Printable A4 PDF calibration sheet.',
  })
  async downloadArucoPdf(
    @Query(
      'lang',
      new DefaultValuePipe(PdfLangParam.EN),
      new ParseEnumPipe(PdfLangParam),
    )
    lang: PdfLangParam,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { buffer, filename } =
      await this.arucoCalibrationPdfService.getCalibrationPdf(lang);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'public, max-age=86400');

    return new StreamableFile(buffer);
  }
}
