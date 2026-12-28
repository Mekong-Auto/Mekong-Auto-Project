import type { QueryClient } from '@tanstack/react-query';
import type { ContractWorkflow } from '../services/contracts';

export async function refreshContractWorkflow(client: QueryClient, workflow: ContractWorkflow) {
  const workflowKey = ['sales', 'contract-workflow', workflow.contractId];
  // A GET already in flight can still hold the previous workflow state.
  await client.cancelQueries({ queryKey: workflowKey, exact: true });
  client.setQueryData(workflowKey, workflow);
  await invalidateContractWorkflow(client, workflow.contractId);
}

export async function invalidateContractWorkflow(client: QueryClient, contractId: string) {
  await Promise.all([
    client.invalidateQueries({ queryKey: ['sales', 'contract-workflow', contractId], exact: true }),
    client.invalidateQueries({ queryKey: ['sales', 'contract', contractId] }),
    client.invalidateQueries({ queryKey: ['sales', 'contracts'] }),
    client.invalidateQueries({ queryKey: ['sales', 'review-queue'] }),
  ]);
}
