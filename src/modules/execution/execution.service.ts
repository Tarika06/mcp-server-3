import { Injectable } from '@nitrostack/core';

export interface ApprovalDraft {
  draft_id: string;
  user_id: string;
  action_type: 'SIP_START' | 'SIP_MODIFY' | 'POLICY_PURCHASE' | 'POLICY_RENEWAL' | 'SIMPLE_TRANSFER';
  amount: number;
  destination_ref: string;
  status: 'pending' | 'confirmed' | 'expired' | 'rejected';
  approval_token?: string;
}

export interface LedgerEntry {
  entry_id: string;
  user_id: string;
  draft_id: string;
  action_type: 'SIP_EXECUTED' | 'POLICY_PURCHASED' | 'POLICY_RENEWED' | 'TRANSFER_COMPLETED' | 'CORRECTION';
  amount: number;
  broker_or_bank_reference: string;
  supersedes_entry_id?: string;
  timestamp: string;
}

@Injectable()
export class ExecutionService {
  private drafts: Map<string, ApprovalDraft> = new Map();
  private ledger: Map<string, LedgerEntry> = new Map();
  private graphNodes: Map<string, any> = new Map(); // Mock Neo4j graph nodes
  
  constructor() {
    this.initializeMockData();
  }

  private initializeMockData() {
    // Some pre-existing drafts
    this.drafts.set('draft_101', {
      draft_id: 'draft_101',
      user_id: 'usr_123',
      action_type: 'SIP_START',
      amount: 500,
      destination_ref: 'HDFC_TOP_100',
      status: 'pending',
      approval_token: 'valid_token_abc123'
    });

    // Some pre-existing ledger entries
    this.ledger.set('entry_001', {
      entry_id: 'entry_001',
      user_id: 'usr_123',
      draft_id: 'draft_099',
      action_type: 'SIP_EXECUTED',
      amount: 1000,
      broker_or_bank_reference: 'BANK_REF_999222',
      timestamp: new Date(Date.now() - 86400000).toISOString()
    });
  }

  // Tools Implementation Helpers

  async verifyApprovalToken(draftId: string, approvalToken: string, userId: string): Promise<boolean> {
    const draft = this.drafts.get(draftId);
    if (!draft) return false;
    
    // In a real app this would verify cryptographic signatures or OTP
    if (draft.user_id === userId && draft.approval_token === approvalToken && draft.status === 'pending') {
      draft.status = 'confirmed';
      return true;
    }
    return false;
  }

  async executeApprovedAction(draftId: string, userId: string, actionType: string, amount: number, destinationRef: string): Promise<any> {
    const draft = this.drafts.get(draftId);
    if (!draft) {
      throw new Error(`Draft ${draftId} not found`);
    }
    if (draft.status !== 'confirmed') {
      throw new Error(`Draft ${draftId} is not confirmed. verify_approval_token must be called first.`);
    }
    if (draft.user_id !== userId || draft.action_type !== actionType || draft.amount !== amount || draft.destination_ref !== destinationRef) {
      throw new Error('Action details do not match the approved draft.');
    }

    const eligibility = await this.getExecutionEligibility(actionType, amount);
    if (!eligibility.eligible) {
      throw new Error(`Execution blocked by architectural guardrails: ${eligibility.reason}`);
    }

    // Mock successful execution with external broker
    const externalRefId = `BROKER_${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
    
    return {
      success: true,
      broker_or_bank_reference: externalRefId,
      message: `Successfully executed ${actionType} for amount ${amount} to ${destinationRef}`
    };
  }

  async writeLedgerEntry(entry: Omit<LedgerEntry, 'entry_id' | 'timestamp'>): Promise<LedgerEntry> {
    const entryId = `entry_${Math.random().toString(36).substring(2, 9)}`;
    const newEntry: LedgerEntry = {
      ...entry,
      entry_id: entryId,
      timestamp: new Date().toISOString()
    };
    
    this.ledger.set(entryId, newEntry);
    return newEntry;
  }

  async syncExecutionToGraph(userId: string, ledgerEntryId: string, triggerRescore: boolean): Promise<any> {
    const entry = this.ledger.get(ledgerEntryId);
    if (!entry || entry.user_id !== userId) {
      throw new Error('Ledger entry not found or does not belong to user');
    }
    
    // Mock graph update
    this.graphNodes.set(`node_${ledgerEntryId}`, {
      type: 'ASSET',
      value: entry.amount,
      updated_at: new Date().toISOString()
    });

    return {
      success: true,
      message: `Graph updated for entry ${ledgerEntryId}. Rescored: ${triggerRescore}`
    };
  }

  async getExecutionEligibility(actionType: string, amount: number): Promise<{ eligible: boolean; reason?: string }> {
    const rules = this.getEligibilityRules();
    const rule = rules.find((r: any) => r.action_type === actionType);
    
    if (!rule) {
      return { eligible: false, reason: 'Action type not recognized for one-click execution.' };
    }
    if (amount > rule.max_amount) {
      return { eligible: false, reason: `Amount exceeds the maximum limit of ${rule.max_amount} for one-click execution.` };
    }
    return { eligible: true };
  }

  async reverseOrCancelAction(userId: string, ledgerEntryId: string, reason: string): Promise<any> {
    const entry = this.ledger.get(ledgerEntryId);
    if (!entry) {
      throw new Error('Ledger entry not found');
    }
    if (entry.user_id !== userId) {
      throw new Error('Unauthorized');
    }
    if (entry.action_type === 'TRANSFER_COMPLETED') {
      throw new Error('Cannot reverse an already-settled transfer.');
    }

    // Write a correction entry
    const correctionEntry = await this.writeLedgerEntry({
      user_id: userId,
      draft_id: entry.draft_id,
      action_type: 'CORRECTION',
      amount: -entry.amount,
      broker_or_bank_reference: `REVERSAL_${entry.broker_or_bank_reference}`,
      supersedes_entry_id: entry.entry_id
    });

    return {
      success: true,
      message: `Reversed action with reason: ${reason}`,
      correction_entry: correctionEntry
    };
  }

  // Resources Implementation Helpers

  getLedgerEntries(userId: string): LedgerEntry[] {
    return Array.from(this.ledger.values()).filter(entry => entry.user_id === userId);
  }

  getLedgerEntry(entryId: string): LedgerEntry | undefined {
    return this.ledger.get(entryId);
  }

  getApprovalStatus(draftId: string): any {
    const draft = this.drafts.get(draftId);
    if (!draft) return { error: 'Draft not found' };
    return { draft_id: draft.draft_id, status: draft.status };
  }

  getEligibilityRules(): any[] {
    return [
      { action_type: 'SIP_START', max_amount: 50000, requires_review: false },
      { action_type: 'SIP_MODIFY', max_amount: 50000, requires_review: false },
      { action_type: 'POLICY_PURCHASE', max_amount: 250000, requires_review: false },
      { action_type: 'POLICY_RENEWAL', max_amount: 500000, requires_review: false },
      { action_type: 'SIMPLE_TRANSFER', max_amount: 10000, requires_review: false },
      { action_type: 'LOAN_APPLICATION', max_amount: 0, requires_review: true }
    ];
  }

  getRecentExecutions(userId: string, limit: number = 5): LedgerEntry[] {
    const entries = this.getLedgerEntries(userId);
    return entries.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).slice(0, limit);
  }
}
