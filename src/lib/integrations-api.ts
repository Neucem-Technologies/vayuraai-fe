import { apiFetch } from '@/lib/api-client';

export type IntegrationProvider = 'tally_file' | 'excel_file' | 'tally_live' | 'zoho_books';

export type IntegrationConnection = {
  id: string;
  provider: IntegrationProvider;
  name: string;
  status: 'active' | 'disabled';
  settings: {
    includeJournals: boolean;
    host: string | null;
    port: number | null;
    companyName: string | null;
  };
  createdAt: string;
};

export type IntegrationRun = {
  id: string;
  status: string;
  windowStart: string | null;
  windowEnd: string | null;
  parsedCount: number;
  createdAt: string;
  completedAt: string | null;
  documentUploadId: string | null;
  connection: { provider: IntegrationProvider; name: string };
  documentUpload: { id: string; originalFilename: string; status: string; failureReason?: string | null } | null;
  summary?: { overlapNotices?: string[]; failureReason?: string } | null;
};

export type TallyLiveSettingsInput = {
  status: 'active' | 'disabled';
  includeJournals: boolean;
  host: string;
  port: number;
  companyName: string;
};

export async function listIntegrationConnections(orgId: string): Promise<IntegrationConnection[]> {
  const data = await apiFetch<{ connections: IntegrationConnection[] }>(
    `/api/v1/organisations/${orgId}/integrations/connections`,
  );
  return data.connections;
}

export async function saveTallyLiveConnection(
  orgId: string,
  input: TallyLiveSettingsInput,
): Promise<IntegrationConnection> {
  const data = await apiFetch<{ connection: IntegrationConnection }>(
    `/api/v1/organisations/${orgId}/integrations/connections/tally_live`,
    { method: 'PUT', body: JSON.stringify(input) },
  );
  return data.connection;
}

export async function listIntegrationRuns(orgId: string): Promise<IntegrationRun[]> {
  const data = await apiFetch<{ runs: IntegrationRun[] }>(
    `/api/v1/organisations/${orgId}/integrations/runs`,
  );
  return data.runs;
}

export async function testTallyConnection(orgId: string): Promise<{ reachable: boolean; companies: string[] }> {
  return apiFetch(`/api/v1/organisations/${orgId}/integrations/tally/test`, { method: 'POST' });
}

export async function pullTallyLive(
  orgId: string,
  input: { from: string; to: string },
): Promise<{ uploadId: string | null; runId: string | null; parsedCount: number; imported: boolean; message: string }> {
  return apiFetch(`/api/v1/organisations/${orgId}/integrations/tally/pull`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export type ExternalMatchField =
  | 'account'
  | 'item'
  | 'vendor'
  | 'cost_centre'
  | 'name_contains'
  | 'voucher_type';

export type ActivityMapping = {
  id: string;
  matchField: ExternalMatchField;
  matchValue: string;
  category: string;
  scope: string;
  scope3Category: number | null;
  factorId: string | null;
  facilityId: string | null;
  defaultUnit: string | null;
  priority: number;
  isActive: boolean;
};

export type ActivityMappingInput = {
  matchField: ExternalMatchField;
  matchValue: string;
  category: string;
  scope: string;
  scope3Category?: number | null;
  factorId?: string | null;
  facilityId?: string | null;
  defaultUnit?: string | null;
  priority?: number;
  isActive?: boolean;
};

export type FacilityMapSource = 'cost_centre' | 'godown' | 'branch';

export type FacilityMapping = {
  id: string;
  source: FacilityMapSource;
  sourceValue: string;
  facilityId: string;
};

export type FacilityMappingInput = {
  source: FacilityMapSource;
  sourceValue: string;
  facilityId: string;
};

export type RetentionSettings = {
  rejectedDraftDays: number;
  runHistoryMonths: number;
  fingerprintMonths: number;
};

export type CoverageRow = {
  month: string;
  category: string;
  sourceKind: string;
  count: number;
};

export type CoverageReport = {
  from: string;
  to: string;
  approvedBySource: Record<string, number>;
  coverage: CoverageRow[];
};

export async function listActivityMappings(orgId: string): Promise<ActivityMapping[]> {
  const data = await apiFetch<{ mappings: ActivityMapping[] }>(
    `/api/v1/organisations/${orgId}/integrations/mappings`,
  );
  return data.mappings;
}

export async function createActivityMapping(orgId: string, input: ActivityMappingInput): Promise<ActivityMapping> {
  const data = await apiFetch<{ mapping: ActivityMapping }>(
    `/api/v1/organisations/${orgId}/integrations/mappings`,
    { method: 'POST', body: JSON.stringify(input) },
  );
  return data.mapping;
}

export async function updateActivityMapping(
  orgId: string,
  mappingId: string,
  input: Partial<ActivityMappingInput>,
): Promise<ActivityMapping> {
  const data = await apiFetch<{ mapping: ActivityMapping }>(
    `/api/v1/organisations/${orgId}/integrations/mappings/${mappingId}`,
    { method: 'PATCH', body: JSON.stringify(input) },
  );
  return data.mapping;
}

export async function deleteActivityMapping(orgId: string, mappingId: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/v1/organisations/${orgId}/integrations/mappings/${mappingId}`, { method: 'DELETE' });
}

export async function listFacilityMappings(orgId: string): Promise<FacilityMapping[]> {
  const data = await apiFetch<{ mappings: FacilityMapping[] }>(
    `/api/v1/organisations/${orgId}/integrations/facility-mappings`,
  );
  return data.mappings;
}

export async function saveFacilityMapping(orgId: string, input: FacilityMappingInput): Promise<FacilityMapping> {
  const data = await apiFetch<{ mapping: FacilityMapping }>(
    `/api/v1/organisations/${orgId}/integrations/facility-mappings`,
    { method: 'PUT', body: JSON.stringify(input) },
  );
  return data.mapping;
}

export async function deleteFacilityMapping(orgId: string, mappingId: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/v1/organisations/${orgId}/integrations/facility-mappings/${mappingId}`, {
    method: 'DELETE',
  });
}

export async function getRetentionSettings(orgId: string): Promise<RetentionSettings | null> {
  const data = await apiFetch<{ settings: RetentionSettings | null }>(
    `/api/v1/organisations/${orgId}/integrations/retention`,
  );
  return data.settings;
}

export async function saveRetentionSettings(orgId: string, input: RetentionSettings): Promise<RetentionSettings> {
  const data = await apiFetch<{ ok: true; settings: RetentionSettings }>(
    `/api/v1/organisations/${orgId}/integrations/retention`,
    { method: 'PUT', body: JSON.stringify(input) },
  );
  return data.settings;
}

export async function getImportCoverage(orgId: string, input: { from: string; to: string }): Promise<CoverageReport> {
  const params = new URLSearchParams(input);
  return apiFetch(`/api/v1/organisations/${orgId}/integrations/coverage?${params.toString()}`);
}

export async function correctActivityRecord(
  orgId: string,
  recordId: string,
  input: {
    description?: string;
    quantity?: number;
    unit?: string;
    activityDate?: string;
    facility?: string;
  },
): Promise<{ recordId: string; kgCO2e: number }> {
  return apiFetch(`/api/v1/organisations/${orgId}/activity-records/${recordId}/correct`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
