import { ResourceDecorator as Resource, ExecutionContext, Injectable } from '@nitrostack/core';
import { ExecutionService } from './execution.service.js';

@Injectable()
export class ExecutionResources {
  constructor(private readonly executionService: ExecutionService) {}

  @Resource({
    uri: 'ledger://entries/{user_id}',
    name: 'ledger_entries',
    description: 'Full append-only ledger history for a user',
    mimeType: 'application/json'
  })
  async getLedgerEntries(ctx: ExecutionContext) {
    const userId = (ctx as any).params?.user_id;
    if (!userId) {
      throw new Error('user_id is required');
    }
    const entries = this.executionService.getLedgerEntries(userId);
    return { entries };
  }

  @Resource({
    uri: 'ledger://entry/{entry_id}',
    name: 'ledger_entry',
    description: 'Single immutable ledger record',
    mimeType: 'application/json'
  })
  async getLedgerEntry(ctx: ExecutionContext) {
    const entryId = (ctx as any).params?.entry_id;
    if (!entryId) {
      throw new Error('entry_id is required');
    }
    const entry = this.executionService.getLedgerEntry(entryId);
    return entry || { error: 'Not found' };
  }

  @Resource({
    uri: 'approval://status/{draft_id}',
    name: 'approval_status',
    description: 'Pending / confirmed / expired / rejected',
    mimeType: 'application/json'
  })
  async getApprovalStatus(ctx: ExecutionContext) {
    const draftId = (ctx as any).params?.draft_id;
    if (!draftId) {
      throw new Error('draft_id is required');
    }
    const status = this.executionService.getApprovalStatus(draftId);
    return status;
  }

  @Resource({
    uri: 'execution://eligibility_rules',
    name: 'eligibility_rules',
    description: 'Static rule table: which action types + amount thresholds qualify for one-click execution',
    mimeType: 'application/json'
  })
  async getEligibilityRules(ctx: ExecutionContext) {
    const rules = this.executionService.getEligibilityRules();
    return { rules };
  }

  @Resource({
    uri: 'execution://recent/{user_id}',
    name: 'recent_executions',
    description: 'Last N executed actions, for confirmation UI',
    mimeType: 'application/json'
  })
  async getRecentExecutions(ctx: ExecutionContext) {
    const userId = (ctx as any).params?.user_id;
    if (!userId) {
      throw new Error('user_id is required');
    }
    const entries = this.executionService.getRecentExecutions(userId);
    return { recent_entries: entries };
  }
}
