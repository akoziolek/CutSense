import { Module } from '@nestjs/common';
import { PatternController } from './pattern.controller.js';
import { PatternsService } from './patterns.service.js';
import { ShapesEngineClient } from '../shapes-engine/shapes-engine.client.js';
import { StorageService } from '../storage/storage.service.js';
import { OptimizerEngineModule } from '../optimizer-engine/optimizer-engine.module.js';

@Module({
  imports: [OptimizerEngineModule],
  controllers: [PatternController],
  providers: [PatternsService, ShapesEngineClient, StorageService],
  exports: [PatternsService],
})
export class PatternsModule {}
