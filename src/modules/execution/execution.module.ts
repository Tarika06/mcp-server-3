import { Module } from '@nitrostack/core';
import { ExecutionService } from './execution.service.js';
import { ExecutionTools } from './execution.tools.js';
import { ExecutionResources } from './execution.resources.js';
import { ExecutionPrompts } from './execution.prompts.js';

@Module({
  name: 'execution',
  controllers: [
    ExecutionTools,
    ExecutionResources,
    ExecutionPrompts
  ],
  providers: [
    ExecutionService
  ],
  exports: [
    ExecutionService
  ]
})
export class ExecutionModule {}
