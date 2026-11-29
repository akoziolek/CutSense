import { Module } from '@nestjs/common';
import { CalibrationController } from './calibration.controller.js';
import { ArucoCalibrationPdfService } from './pdf/aruco-calibration-pdf.service.js';

@Module({
  controllers: [CalibrationController],
  providers: [ArucoCalibrationPdfService],
  exports: [ArucoCalibrationPdfService],
})
export class CalibrationModule {}
