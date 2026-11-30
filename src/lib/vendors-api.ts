import { apiFetch } from '@/lib/api-client';
import type {
  AcceptVendorSubmissionInput,
  CreateVendorInviteInput,
  PublicVendorInviteResponse,
  SubmitVendorQuestionnaireInput,
  SubmitVendorQuestionnaireResponse,
  VendorInviteDto,
  VendorInviteResponse,
  VendorInvitesListResponse,
  VendorSubmissionDto,
  VendorSubmissionResponse,
} from '@vayura/api-contracts/vendors';

export type { VendorInviteDto, VendorSubmissionDto, CreateVendorInviteInput };

export async function listVendorInvites(orgId: string): Promise<VendorInviteDto[]> {
  const data = await apiFetch<VendorInvitesListResponse>(
    `/api/v1/organisations/${orgId}/vendors`,
    {},
  );
  return data.invites;
}

export async function inviteVendor(
  orgId: string,
  input: CreateVendorInviteInput,
): Promise<VendorInviteResponse> {
  return apiFetch<VendorInviteResponse>(`/api/v1/organisations/${orgId}/vendors/invite`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function remindVendorInvite(orgId: string, inviteId: string): Promise<VendorInviteResponse> {
  return apiFetch<VendorInviteResponse>(
    `/api/v1/organisations/${orgId}/vendors/${inviteId}/remind`,
    { method: 'POST', body: JSON.stringify({}) },
  );
}

export async function cancelVendorInvite(orgId: string, inviteId: string): Promise<void> {
  await apiFetch<{ ok: true }>(`/api/v1/organisations/${orgId}/vendors/${inviteId}`, {
    method: 'DELETE',
  });
}

export async function acceptVendorSubmission(
  orgId: string,
  submissionId: string,
  input: AcceptVendorSubmissionInput,
): Promise<VendorSubmissionDto> {
  const data = await apiFetch<VendorSubmissionResponse>(
    `/api/v1/organisations/${orgId}/vendors/submissions/${submissionId}/accept`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return data.submission;
}

export async function rejectVendorSubmission(
  orgId: string,
  submissionId: string,
  reason?: string,
): Promise<VendorSubmissionDto> {
  const data = await apiFetch<VendorSubmissionResponse>(
    `/api/v1/organisations/${orgId}/vendors/submissions/${submissionId}/reject`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );
  return data.submission;
}

export async function getPublicVendorInvite(token: string): Promise<PublicVendorInviteResponse['invite']> {
  const data = await apiFetch<PublicVendorInviteResponse>(
    `/api/v1/vendor-invites/${encodeURIComponent(token)}`,
    { method: 'GET' },
  );
  return data.invite;
}

export async function submitPublicVendorQuestionnaire(
  token: string,
  input: SubmitVendorQuestionnaireInput,
): Promise<SubmitVendorQuestionnaireResponse> {
  return apiFetch<SubmitVendorQuestionnaireResponse>(
    `/api/v1/vendor-invites/${encodeURIComponent(token)}/submit`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}
