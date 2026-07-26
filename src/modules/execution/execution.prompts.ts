import { PromptDecorator as Prompt, ExecutionContext, Injectable } from '@nitrostack/core';
import { ExecutionService } from './execution.service.js';

@Injectable()
export class ExecutionPrompts {
  constructor(private readonly executionService: ExecutionService) {}

  @Prompt({
    name: 'generate_execution_confirmation',
    description: 'Turns a raw ledger entry into a short plain-English confirmation message for push notification, e.g. after a SIP or policy renewal completes.',
    arguments: [
      { name: 'action_type', description: 'The action type that was executed', required: true },
      { name: 'amount', description: 'The amount for the transaction', required: true },
      { name: 'destination_ref', description: 'Fund/policy/beneficiary name to reference in plain English', required: true }
    ]
  })
  async generateExecutionConfirmation(
    args: { action_type: string; amount: string; destination_ref: string },
    ctx: ExecutionContext
  ) {
    return {
      messages: [
        {
          role: 'user',
          content: `Generate a short, plain-English push notification confirmation message for the following successful execution:
Action Type: ${args.action_type}
Amount: ${args.amount}
Destination Reference: ${args.destination_ref}

The message should be reassuring, concise, and suitable for a mobile push notification.`
        }
      ]
    };
  }

  @Prompt({
    name: 'explain_execution_failure',
    description: 'Converts a raw bank/broker API error into a plain-English explanation and next-step suggestion for the user (e.g. insufficient balance, KYC mismatch).',
    arguments: [
      { name: 'raw_error_code', description: 'The raw error code or message from the broker/bank API', required: true },
      { name: 'action_type', description: 'The action type that failed', required: true }
    ]
  })
  async explainExecutionFailure(
    args: { raw_error_code: string; action_type: string },
    ctx: ExecutionContext
  ) {
    return {
      messages: [
        {
          role: 'user',
          content: `A transaction of type ${args.action_type} failed with the following raw error from the bank/broker API:
Error Code/Message: ${args.raw_error_code}

Please explain this error in plain English and provide a clear, actionable next step for the user.`
        }
      ]
    };
  }

  @Prompt({
    name: 'assess_eligibility_for_one_click',
    description: 'Given an action type and amount, reasons about whether it should be offered to the user as one-click-approve or routed to manual review, citing the eligibility rules.',
    arguments: [
      { name: 'action_type', description: 'The type of action to assess', required: true },
      { name: 'amount', description: 'The transaction amount', required: true },
      { name: 'user_risk_flags', description: 'Any flags from the graph profile relevant to this decision', required: false }
    ]
  })
  async assessEligibilityForOneClick(
    args: { action_type: string; amount: string; user_risk_flags?: string },
    ctx: ExecutionContext
  ) {
    // We can fetch rules directly from our service to include them in the prompt
    const rules = this.executionService.getEligibilityRules();
    
    return {
      messages: [
        {
          role: 'system',
          content: `You are a compliance AI. Here are the current eligibility rules for one-click execution:
${JSON.stringify(rules, null, 2)}`
        },
        {
          role: 'user',
          content: `Please reason about whether the following action should be offered as one-click-approve or routed to manual review:
Action Type: ${args.action_type}
Amount: ${args.amount}
User Risk Flags: ${args.user_risk_flags || 'None'}

Cite the eligibility rules in your reasoning.`
        }
      ]
    };
  }
}
