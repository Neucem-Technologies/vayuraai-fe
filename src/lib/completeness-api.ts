import { apiFetch } from '@/lib/api-client';

export type CompletenessStatus = 'missing' | 'processing' | 'needs_review' | 'posted';

export type CompletenessSiteRow = {
  facilityId: string | null;
  facilityName: string;
  status: CompletenessStatus;
  uploadCount: number;
  needsReviewCount: number;
  processingCount: number;
  failedCount: number;
  postedLineCount: number;
  postedKgCo2e: number;
};

export type CompletenessResponse = {
  periodStart: string;
  periodEnd: string;
  periodLabel: string | null;
  summary: {
    sites: number;
    missing: number;
    processing: number;
    needsReview: number;
    posted: number;
  };
  sites: CompletenessSiteRow[];
};

export async function fetchDataCompleteness(
  orgId: string,
  options?: { periodStart?: string; periodEnd?: string },
): Promise<CompletenessResponse> {
  const params = new URLSearchParams();
  if (options?.periodStart) params.set('periodStart', options.periodStart);
  if (options?.periodEnd) params.set('periodEnd', options.periodEnd);
  const qs = params.toString();
  return apiFetch<CompletenessResponse>(
    `/api/v1/organisations/${orgId}/completeness${qs ? `?${qs}` : ''}`,
  );
}
