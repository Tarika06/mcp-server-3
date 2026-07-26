import { ControllerDecorator as Controller, ToolDecorator as Tool, z, ExecutionContext } from '@nitrostack/core';
import { ExecutionService } from './execution.service.js';

@Controller('execution')
export class ExecutionTools {
  constructor(private readonly executionService: ExecutionService) {}

  @Tool({
    name: 'verify_approval_token',
    description: 'Validates that a biometric/OTP approval token is genuine, unexpired, and matches the draft it claims to approve. Must be called before execute_approved_action and treated as a hard gate — no execution proceeds without a TRUE result.',
    inputSchema: z.object({
      draft_id: z.string(),
      approval_token: z.string(),
      user_id: z.string()
    })
  })
  async verifyApprovalToken(input: { draft_id: string; approval_token: string; user_id: string }, ctx: ExecutionContext) {
    ctx.logger.info(`Verifying approval token for draft ${input.draft_id}`);
    const result = await this.executionService.verifyApprovalToken(input.draft_id, input.approval_token, input.user_id);
    return { verified: result };
  }

  @Tool({
    name: 'execute_approved_action',
    description: 'Executes a previously-approved draft payload (SIP instruction, policy purchase/renewal, simple fund transfer) against the bank/broker API. Restricted to action types that require no manual/underwriting review. Rejects if verify_approval_token has not passed for this draft_id.',
    inputSchema: z.object({
      draft_id: z.string(),
      user_id: z.string(),
      action_type: z.enum(['SIP_START', 'SIP_MODIFY', 'POLICY_PURCHASE', 'POLICY_RENEWAL', 'SIMPLE_TRANSFER']),
      amount: z.number(),
      destination_ref: z.string().describe('Fund scheme code, policy ID, or beneficiary account reference')
    })
  })
  async executeApprovedAction(
    input: { draft_id: string; user_id: string; action_type: string; amount: number; destination_ref: string }, 
    ctx: ExecutionContext
  ) {
    ctx.logger.info(`Executing approved action for draft ${input.draft_id}`);
    try {
      const result = await this.executionService.executeApprovedAction(
        input.draft_id,
        input.user_id,
        input.action_type,
        input.amount,
        input.destination_ref
      );
      return result;
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  }

  @Tool({
    name: 'write_ledger_entry',
    description: 'Appends an immutable, timestamped record of an executed action to the ledger. Append-only — no update or delete operations exist on this tool. Corrections are handled via a new SUPERSEDES entry, never by mutating history.',
    inputSchema: z.object({
      user_id: z.string(),
      draft_id: z.string(),
      action_type: z.enum(['SIP_EXECUTED', 'POLICY_PURCHASED', 'POLICY_RENEWED', 'TRANSFER_COMPLETED', 'CORRECTION']),
      amount: z.number(),
      broker_or_bank_reference: z.string().describe("External system's own transaction reference ID"),
      supersedes_entry_id: z.string().optional().describe('Only set for CORRECTION entries')
    })
  })
  async writeLedgerEntry(
    input: { user_id: string; draft_id: string; action_type: any; amount: number; broker_or_bank_reference: string; supersedes_entry_id?: string }, 
    ctx: ExecutionContext
  ) {
    ctx.logger.info(`Writing ledger entry for user ${input.user_id}`);
    const result = await this.executionService.writeLedgerEntry(input);
    return result;
  }

  @Tool({
    name: 'sync_execution_to_graph',
    description: 'Pushes confirmed post-execution state back into the Neo4j graph — updates the relevant ASSET/LIABILITY node, closes out the corresponding draft node, and triggers a Financial DNA re-score if the action affects a scored dimension.',
    inputSchema: z.object({
      user_id: z.string(),
      ledger_entry_id: z.string(),
      trigger_rescore: z.boolean().default(true)
    })
  })
  async syncExecutionToGraph(
    input: { user_id: string; ledger_entry_id: string; trigger_rescore: boolean }, 
    ctx: ExecutionContext
  ) {
    ctx.logger.info(`Syncing execution to graph for ledger entry ${input.ledger_entry_id}`);
    try {
      const result = await this.executionService.syncExecutionToGraph(input.user_id, input.ledger_entry_id, input.trigger_rescore);
      return result;
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  }

  @Tool({
    name: 'get_execution_eligibility',
    description: 'Checks whether a given draft action type is eligible for autonomous one-click execution at all, versus requiring manual/human review (e.g. loans, large transfers above a threshold). Used as a guardrail before a draft is ever surfaced to the user as one-click.',
    inputSchema: z.object({
      action_type: z.string(),
      amount: z.number()
    })
  })
  async getExecutionEligibility(input: { action_type: string; amount: number }, ctx: ExecutionContext) {
    ctx.logger.info(`Checking execution eligibility for ${input.action_type} - ${input.amount}`);
    const result = await this.executionService.getExecutionEligibility(input.action_type, input.amount);
    return result;
  }

  @Tool({
    name: 'reverse_or_cancel_action',
    description: 'For eligible action types (e.g. SIP cancellation before next debit), initiates a reversal and writes a corresponding ledger correction entry. Cannot reverse an already-settled transfer — surfaces that limitation instead.',
    inputSchema: z.object({
      user_id: z.string(),
      ledger_entry_id: z.string(),
      reason: z.string()
    })
  })
  async reverseOrCancelAction(
    input: { user_id: string; ledger_entry_id: string; reason: string }, 
    ctx: ExecutionContext
  ) {
    ctx.logger.info(`Reversing action for ledger entry ${input.ledger_entry_id}`);
    try {
      const result = await this.executionService.reverseOrCancelAction(input.user_id, input.ledger_entry_id, input.reason);
      return result;
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  }
}
