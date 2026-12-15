import type { IngestionStatus, IngestionStepKind, IngestionStepStatus } from './common.js';

export type UploadDto = {
  id: string;
  organisationId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  status: IngestionStatus;
  failureReason: string | null;
  uploadedByUserId: string;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  facilityLabel: string | null;
  createdAt: string;
  updatedAt: string;
  processedAt: string | null;
  /** Activity / billing period derived from document dates (not upload month). */
  periodStart: string;
  periodEnd: string;
  /** Extracted / posted line count for the uploads table. */
  lineItemCount: number;
};

export type PipelineRunDto = {
  id: string;
  currentStep: IngestionStepKind;
  status: IngestionStepStatus;
  attempt: number;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  /** Steps whose outputs are persisted in stepOutputs. */
  completedSteps: IngestionStepKind[];
};

export type ExtractedLineItemDto = {
  id: string;
  rowIndex: number;
  description: string;
  category: string;
  quantity: number;
  unit: string;
  vendor: string;
  date: string;
  /** True when the bill and filename had no date, so the date is today until the reviewer changes it. */
  dateAssumed?: boolean;
  facility: string;
  confidence: 'high' | 'medium' | 'low';
  factorId: string;
  factorName: string;
  factorValue: number;
  factorUnit: string;
  scope: string;
  /** Region of the matched factor row (may differ from org country when GLOBAL fallback is used). */
  factorRegion: string;
  factorRegionCode: string | null;
  factorEffectiveYear: number;
  factorSourceVersion: string;
  factorSourceKey: string;
  factorSourceName: string;
  kgCO2e: number;
  erpModule?: 'expense' | 'bill' | 'journal' | 'purchase' | 'travel' | 'inventory_issue' | null;
  documentNumber?: string | null;
  lineNumber?: number | null;
  accountCode?: string | null;
  accountName?: string | null;
  erpStatus?: string | null;
  syncedAt?: string | null;
  amendmentNumber?: string | null;
  skippedReason?: string | null;
  /** Billing unit before spend resolution (e.g. contract, month). */
  originalUnit?: string;
  /** INR spend for billing-unit lines when quantity is not the activity amount. */
  spendAmount?: number;
};

export type UploadsListResponse = { uploads: UploadDto[] };
export type ImportLineFlag = {
  sourceLineId: string;
  externalLineId: string | null;
  flag:
    | 'new'
    | 'alreadyPosted'
    | 'changedSincePosted'
    | 'possibleDuplicate'
    | 'previouslyRejected'
    | 'blocked'
    | 'skipped';
};

export type UploadDetailResponse = {
  upload: UploadDto;
  pipeline: PipelineRunDto | null;
  lineItems: ExtractedLineItemDto[];
  /** In-app overlap notice for a Tally or Excel import. Empty for an ordinary upload. */
  overlapNotices?: string[];
  lineFlags?: ImportLineFlag[];
};
export type UploadCreateResponse = { uploads: UploadDto[] };

export type ReviewLineInput = {
  id: string;
  rowIndex?: number;
  description: string;
  category: string;
  quantity: number;
  unit: string;
  vendor: string;
  date: string;
  /** True when the reviewer has not replaced a date we filled in as today. */
  dateAssumed?: boolean;
  facility?: string;
  confidence: 'high' | 'medium' | 'low';
  factorId: string;
  originalUnit?: string;
  spendAmount?: number;
};

export type SaveReviewRequest = { lines: ReviewLineInput[] };
export type SaveReviewResponse = { lineItems: ExtractedLineItemDto[]; savedAt: string };

export type ApproveUploadRequest = { lines?: ReviewLineInput[] };
export type ApproveUploadResponse = {
  upload: UploadDto;
  lineItems: ExtractedLineItemDto[];
  activityRecordCount: number;
  totalKgCO2e: number;
};

export type RejectUploadRequest = { reason: string };
export type RejectUploadResponse = { upload: UploadDto };

export type ActivitySourceKindDto = 'upload' | 'excel' | 'tally' | 'zoho' | 'manual';

export type ActivityRecordDto = {
  id: string;
  organisationId: string;
  documentUploadId: string;
  sourceKind: ActivitySourceKindDto;
  sourceLabel: string | null;
  externalLineId: string | null;
  sourceLineId: string;
  description: string;
  category: string;
  quantity: number;
  unit: string;
  vendor: string;
  activityDate: string;
  facility: string;
  confidence: 'high' | 'medium' | 'low';
  factorId: string;
  factorName: string;
  factorValue: number;
  factorUnit: string;
  scope: string;
  factorRegion: string;
  factorRegionCode: string | null;
  factorEffectiveYear: number;
  factorSourceVersion: string;
  factorSourceKey: string;
  factorSourceName: string;
  kgCO2e: number;
  sourceFilename: string;
  scope3Category: number | null;
  currency: string | null;
  amount: number | null;
  approvedByUserId: string;
  approvedAt: string;
};

export type ActivityRecordsListResponse = { records: ActivityRecordDto[] };
