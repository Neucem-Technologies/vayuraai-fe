import { ApiRequestError, apiFetch } from "@/lib/api-client";

export type CbamProductKey = "iron_steel" | "aluminium";
export type CbamSourceType = "actual_verified" | "supplier_declared" | "default";
export type CbamDataBasis =
  | "no_data"
  | "actual_verified"
  | "supplier_declared"
  | "default"
  | "mixed";
export type CbamDefaultStatus = "not_loaded" | "no_default_for_route_year" | "loaded";
export type CbamInputCategory =
  | "precursor"
  | "process_fuel"
  | "electricity_grid"
  | "electricity_captive";
export type CbamEmissionScope = "direct" | "indirect_electricity" | "indirect_precursor";
export type CbamPeriodStatus = "draft" | "in_review" | "final";
export type CbamSupplierRequestStatus = "pending" | "submitted" | "applied" | "cancelled";

export const CBAM_ROUTE_OPTIONS: Record<CbamProductKey, { value: string; label: string }[]> = {
  iron_steel: [
    { value: "bf_bof", label: "Blast furnace and BOF (C)/(F)" },
    { value: "dri_eaf", label: "DRI / Sponge iron and EAF (D)/(G)" },
    { value: "scrap_eaf", label: "Scrap and EAF (E)/(H)/(J)" },
  ],
  aluminium: [
    { value: "primary", label: "Primary smelting (K)" },
    { value: "secondary", label: "Secondary remelting / recycling (L)" },
  ],
};

export const CBAM_PRODUCT_LABEL: Record<CbamProductKey, string> = {
  iron_steel: "Iron and steel",
  aluminium: "Aluminium",
};

export type CbamEvidenceAttachmentDto = {
  id: string;
  kind: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  documentUploadId: string | null;
  createdAt: string;
};

export type CbamInputDto = {
  id: string;
  reportingYear: number;
  inputName: string;
  category: CbamInputCategory;
  emissionScope: CbamEmissionScope;
  precursorCnCode: string;
  unit: string;
  quantityPerTonne: number;
  factorKgCo2ePerUnit: number;
  sourceType: CbamSourceType;
  factorSourceLabel: string;
  factorRegion: string;
  factorRoute: string;
  supplierName: string;
  evidenceNote: string;
  evidenceAttachments: CbamEvidenceAttachmentDto[];
};

export type CbamProductPeriodDto = {
  id: string;
  reportingYear: number;
  quantityTonnes: number;
  status: CbamPeriodStatus;
  verifierName: string;
  verifierAccreditationNo: string;
  verificationDate: string | null;
  cctsCarbonPricePaidEurPerTonne: number | null;
  scrapTonnesPerTonne: number | null;
  preConsumerScrapPct: number | null;
  notes: string;
};

export type CbamSupplierEvidenceDto = {
  id: string;
  kind: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

export type CbamSupplierRequestDto = {
  id: string;
  cbamProductId: string;
  reportingYear: number;
  supplierName: string;
  supplierEmail: string;
  inputName: string;
  precursorCnCode: string;
  unit: string;
  quantityPerTonne: number | null;
  status: CbamSupplierRequestStatus;
  submittedDirectKgCo2ePerUnit: number | null;
  submittedIndirectKgCo2ePerUnit: number | null;
  submittedInstallation: string;
  submittedCountry: string;
  submittedVerificationRef: string;
  submittedNotes: string;
  submittedAt: string | null;
  appliedInputId: string | null;
  evidenceAttachments: CbamSupplierEvidenceDto[];
  expiresAt: string;
  createdAt: string;
};

export type CbamDataGapsDto = {
  missingExportQuantity: boolean;
  missingInputs: boolean;
  defaultInputs: Array<{
    id: string;
    inputName: string;
    factorKgCo2ePerUnit: number;
    contributionKgPerTonne: number;
  }>;
  unverifiedSupplierInputs: Array<{
    id: string;
    inputName: string;
    supplierName: string;
    contributionKgPerTonne: number;
  }>;
  actualsMissingEvidence: Array<{
    id: string;
    inputName: string;
    evidenceNote: string;
  }>;
  pendingSupplierRequests: Array<{
    id: string;
    supplierName: string;
    inputName: string;
    status: string;
  }>;
  totalGapCount: number;
};

export type CbamSummaryDto = {
  reportingYear: number;
  inputCount: number;
  intensityKgCo2ePerTonne: number;
  directKgCo2ePerTonne: number;
  precursorIndirectKgCo2ePerTonne: number;
  facilityElectricityKgCo2ePerTonne: number;
  electricityExcludedByAnnexII: boolean;
  intensityBySource: Record<CbamSourceType, number>;
  dataBasis: CbamDataBasis;
  verifiedShare: number | null;
  supplierShare: number | null;
  defaultShare: number | null;
  defaults: {
    status: CbamDefaultStatus;
    markup: number | null;
    baseKgCo2ePerTonne: number | null;
    intensityKgCo2ePerTonne: number | null;
    matchedCnCode: string | null;
    cnDescription: string | null;
    defaultBenchmarkRouteCode: string | null;
    countryApplied: string | null;
    fallbackApplied: boolean;
    fallbackReason: string | null;
    sourceVersion: string | null;
  };
  differenceKgCo2ePerTonne: number | null;
  annual: {
    quantityTonnes: number;
    actualTco2e: number | null;
    defaultWithMarkupTco2e: number | null;
    differenceTco2e: number | null;
  };
  dataGaps: CbamDataGapsDto;
};

export type CbamProductDto = {
  id: string;
  name: string;
  cnCode: string;
  productType: string;
  productKey: CbamProductKey;
  route: string;
  routeLabel: string;
  facilityId: string | null;
  facilityName: string | null;
  facilityCountry: string | null;
  status: string;
  period: CbamProductPeriodDto | null;
  inputs: CbamInputDto[];
  supplierRequests: CbamSupplierRequestDto[];
  summary: CbamSummaryDto;
};

export type CbamOjDefaultEntryDto = {
  cnCode: string;
  formattedCnCode: string;
  description: string;
  productKey: CbamProductKey;
  indiaDirectTco2ePerTonne: number | null;
  indiaIndirectTco2ePerTonne: number | null;
  indiaTotalTco2ePerTonne: number | null;
  indiaRouteIndicator: string;
  otherDirectTco2ePerTonne: number;
  otherIndirectTco2ePerTonne: number | null;
  otherTotalTco2ePerTonne: number;
  otherRouteIndicator: string;
};

export type CbamReferenceFactorDto = {
  id: string;
  name: string;
  category: CbamInputCategory;
  emissionScope: CbamEmissionScope;
  productKeys: CbamProductKey[];
  routes: string[];
  region: string;
  source: string;
  flag: "default" | "actual";
  precursorCnCode: string;
  unit: string;
  factorKgCo2ePerUnit: number;
  note: string;
};

export type CbamCatalogueDto = {
  defaultSourceVersion: string;
  routes: Record<CbamProductKey, string[]>;
  routeMetadata: Record<
    string,
    { label: string; euIndicators: string[]; description: string }
  >;
  productTypes: Record<CbamProductKey, string[]>;
  cnEntries: CbamOjDefaultEntryDto[];
  referenceFactors: CbamReferenceFactorDto[];
};

export type CreateCbamProductBody = {
  name: string;
  cnCode: string;
  productType?: string;
  productKey: CbamProductKey;
  route: string;
  facilityId?: string | null;
};

export type UpsertCbamPeriodBody = {
  reportingYear: number;
  quantityTonnes: number;
  status?: CbamPeriodStatus;
  verifierName?: string;
  verifierAccreditationNo?: string;
  verificationDate?: string | null;
  cctsCarbonPricePaidEurPerTonne?: number | null;
  scrapTonnesPerTonne?: number | null;
  preConsumerScrapPct?: number | null;
  notes?: string;
};

export type CreateCbamInputBody = {
  reportingYear: number;
  inputName: string;
  category?: CbamInputCategory;
  emissionScope?: CbamEmissionScope;
  precursorCnCode?: string;
  unit: string;
  quantityPerTonne: number;
  factorKgCo2ePerUnit: number;
  sourceType: CbamSourceType;
  factorSourceLabel?: string;
  factorRegion?: string;
  factorRoute?: string;
  supplierName?: string;
  evidenceNote?: string;
};

export type UpdateCbamInputBody = Partial<Omit<CreateCbamInputBody, "reportingYear">>;

export type PublicCbamSupplierRequestDto = {
  id: string;
  organisationName: string;
  productName: string;
  cnCode: string;
  reportingYear: number;
  supplierName: string;
  inputName: string;
  precursorCnCode: string;
  unit: string;
  quantityPerTonne: number | null;
  status: CbamSupplierRequestStatus;
  expired: boolean;
  expiresAt: string;
  submittedDirectKgCo2ePerUnit: number | null;
  submittedIndirectKgCo2ePerUnit: number | null;
  cannotProvideIntensity: boolean;
  submittedInstallation: string;
  submittedCountry: string;
  submittedVerificationRef: string;
  submittedNotes: string;
  submittedAt: string | null;
  evidenceAttachments: CbamSupplierEvidenceDto[];
};

const cbamBase = (orgId: string) => `/api/v1/organisations/${orgId}/cbam`;
const productsBase = (orgId: string) => `${cbamBase(orgId)}/products`;
const apiBaseUrl = () =>
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";

export async function getCbamCatalogue(orgId: string): Promise<CbamCatalogueDto> {
  return apiFetch<CbamCatalogueDto>(`${cbamBase(orgId)}/catalogue`, { method: "GET" });
}

export async function listCbamProducts(orgId: string, year: number): Promise<CbamProductDto[]> {
  const data = await apiFetch<{ products: CbamProductDto[] }>(`${productsBase(orgId)}?year=${year}`, {
    method: "GET",
  });
  return data.products;
}

export async function createCbamProduct(orgId: string, body: CreateCbamProductBody): Promise<CbamProductDto> {
  const data = await apiFetch<{ product: CbamProductDto }>(productsBase(orgId), {
    method: "POST",
    body: JSON.stringify(body),
  });
  return data.product;
}

export type ImportCbamProductRowBody = CreateCbamProductBody & {
  facilityName?: string | null;
  quantityTonnes?: number;
};

export type ImportCbamProductsResult = {
  imported: number;
  failed: Array<{ rowNumber: number; name: string; error: string }>;
  products: CbamProductDto[];
};

export async function importCbamProducts(
  orgId: string,
  body: { reportingYear: number; rows: ImportCbamProductRowBody[] },
): Promise<ImportCbamProductsResult> {
  return apiFetch<ImportCbamProductsResult>(`${productsBase(orgId)}/import`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function duplicateCbamProduct(
  orgId: string,
  productId: string,
  body: { reportingYear: number; copyInputs?: boolean; newName?: string },
): Promise<CbamProductDto> {
  const data = await apiFetch<{ product: CbamProductDto }>(
    `${productsBase(orgId)}/${productId}/duplicate`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
  return data.product;
}

export async function updateCbamProduct(
  orgId: string,
  productId: string,
  body: Partial<CreateCbamProductBody>,
): Promise<CbamProductDto> {
  const data = await apiFetch<{ product: CbamProductDto }>(`${productsBase(orgId)}/${productId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return data.product;
}

export async function deleteCbamProduct(orgId: string, productId: string): Promise<void> {
  await apiFetch(`${productsBase(orgId)}/${productId}`, { method: "DELETE" });
}

export async function upsertCbamProductPeriod(
  orgId: string,
  productId: string,
  body: UpsertCbamPeriodBody,
): Promise<CbamProductPeriodDto> {
  const data = await apiFetch<{ period: CbamProductPeriodDto }>(
    `${productsBase(orgId)}/${productId}/period`,
    {
      method: "PUT",
      body: JSON.stringify(body),
    },
  );
  return data.period;
}

export async function addCbamInput(
  orgId: string,
  productId: string,
  body: CreateCbamInputBody,
): Promise<CbamInputDto> {
  const data = await apiFetch<{ input: CbamInputDto }>(
    `${productsBase(orgId)}/${productId}/inputs`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
  return data.input;
}

export async function updateCbamInput(
  orgId: string,
  productId: string,
  inputId: string,
  body: UpdateCbamInputBody,
): Promise<CbamInputDto> {
  const data = await apiFetch<{ input: CbamInputDto }>(
    `${productsBase(orgId)}/${productId}/inputs/${inputId}`,
    {
      method: "PATCH",
      body: JSON.stringify(body),
    },
  );
  return data.input;
}

export async function deleteCbamInput(
  orgId: string,
  productId: string,
  inputId: string,
): Promise<void> {
  await apiFetch(`${productsBase(orgId)}/${productId}/inputs/${inputId}`, { method: "DELETE" });
}

export async function uploadCbamEvidence(
  orgId: string,
  productId: string,
  inputId: string,
  file: File,
  options?: { kind?: string; title?: string },
): Promise<CbamEvidenceAttachmentDto> {
  const form = new FormData();
  form.append("evidence", file);
  if (options?.kind) form.append("kind", options.kind);
  if (options?.title) form.append("title", options.title);

  const data = await apiFetch<{ evidence: CbamEvidenceAttachmentDto }>(
    `${productsBase(orgId)}/${productId}/inputs/${inputId}/evidence`,
    {
      method: "POST",
      body: form,
    },
  );
  return data.evidence;
}

export async function linkUploadAsCbamEvidence(
  orgId: string,
  productId: string,
  inputId: string,
  body: { documentUploadId: string; kind?: string; title?: string },
): Promise<CbamEvidenceAttachmentDto> {
  const data = await apiFetch<{ evidence: CbamEvidenceAttachmentDto }>(
    `${productsBase(orgId)}/${productId}/inputs/${inputId}/evidence/link`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
  return data.evidence;
}

export async function deleteCbamEvidence(
  orgId: string,
  productId: string,
  inputId: string,
  evidenceId: string,
): Promise<void> {
  await apiFetch(
    `${productsBase(orgId)}/${productId}/inputs/${inputId}/evidence/${evidenceId}`,
    { method: "DELETE" },
  );
}

export function cbamEvidenceContentUrl(orgId: string, evidenceId: string, download = false): string {
  const query = download ? "?download=1" : "";
  return `${apiBaseUrl()}${cbamBase(orgId)}/evidence/${evidenceId}/content${query}`;
}

export async function createCbamSupplierRequest(
  orgId: string,
  productId: string,
  body: {
    reportingYear: number;
    supplierName: string;
    supplierEmail: string;
    inputName: string;
    precursorCnCode?: string;
    unit?: string;
    quantityPerTonne?: number;
  },
): Promise<{ request: CbamSupplierRequestDto; inviteLink: string; emailed: boolean }> {
  return apiFetch<{ request: CbamSupplierRequestDto; inviteLink: string; emailed: boolean }>(
    `${productsBase(orgId)}/${productId}/supplier-requests`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
}

export async function applyCbamSupplierRequest(
  orgId: string,
  requestId: string,
  options?: { markAsVerified?: boolean; quantityPerTonne?: number },
): Promise<{ request: CbamSupplierRequestDto; input: CbamInputDto }> {
  return apiFetch<{ request: CbamSupplierRequestDto; input: CbamInputDto }>(
    `${cbamBase(orgId)}/supplier-requests/${requestId}/apply`,
    {
      method: "POST",
      body: JSON.stringify(options ?? {}),
    },
  );
}

export async function cancelCbamSupplierRequest(orgId: string, requestId: string): Promise<void> {
  await apiFetch(`${cbamBase(orgId)}/supplier-requests/${requestId}`, { method: "DELETE" });
}

async function downloadBlob(url: string, filename: string, errorLabel: string): Promise<void> {
  const res = await fetch(url, {
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new ApiRequestError(res.status, "DOWNLOAD_FAILED", errorLabel);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

/** Downloads the buyer CSV. Uses the session cookie, so it cannot be a plain link. */
export async function downloadCbamPack(orgId: string, year: number): Promise<void> {
  await downloadBlob(
    `${apiBaseUrl()}${productsBase(orgId)}/pack.csv?year=${year}`,
    `cbam-supplier-pack-${year}.csv`,
    "Could not download the supplier CSV pack.",
  );
}

/** Downloads the branded Buyer Pack PDF. Uses the session cookie. */
export async function downloadCbamPackPdf(orgId: string, year: number): Promise<void> {
  await downloadBlob(
    `${apiBaseUrl()}${productsBase(orgId)}/pack.pdf?year=${year}`,
    `cbam-buyer-pack-${year}.pdf`,
    "Could not download the CBAM Buyer Pack PDF.",
  );
}

export async function getPublicCbamSupplierRequest(
  token: string,
): Promise<PublicCbamSupplierRequestDto> {
  const data = await apiFetch<{ request: PublicCbamSupplierRequestDto }>(
    `/api/v1/public/cbam-supplier-requests/${encodeURIComponent(token)}`,
    { method: "GET" },
  );
  return data.request;
}

export async function submitPublicCbamSupplierRequest(
  token: string,
  body: {
    cannotProvideIntensity?: boolean;
    directKgCo2ePerUnit?: number;
    indirectKgCo2ePerUnit?: number;
    installationName?: string;
    country?: string;
    verificationRef?: string;
    notes?: string;
  },
  files: File[] = [],
): Promise<{
  status: CbamSupplierRequestStatus;
  totalKgCo2ePerUnit: number | null;
  cannotProvideIntensity: boolean;
  evidenceCount: number;
}> {
  const form = new FormData();
  if (body.cannotProvideIntensity) form.append("cannotProvideIntensity", "true");
  if (body.directKgCo2ePerUnit !== undefined) {
    form.append("directKgCo2ePerUnit", String(body.directKgCo2ePerUnit));
  }
  if (body.indirectKgCo2ePerUnit !== undefined) {
    form.append("indirectKgCo2ePerUnit", String(body.indirectKgCo2ePerUnit));
  }
  if (body.installationName) form.append("installationName", body.installationName);
  if (body.country) form.append("country", body.country);
  if (body.verificationRef) form.append("verificationRef", body.verificationRef);
  if (body.notes) form.append("notes", body.notes);
  for (const file of files) {
    form.append("evidence", file);
  }

  return apiFetch<{
    status: CbamSupplierRequestStatus;
    totalKgCo2ePerUnit: number | null;
    cannotProvideIntensity: boolean;
    evidenceCount: number;
  }>(`/api/v1/public/cbam-supplier-requests/${encodeURIComponent(token)}`, {
    method: "POST",
    body: form,
  });
}

export function publicCbamSupplierEvidenceUrl(
  token: string,
  evidenceId: string,
  download = false,
): string {
  const query = download ? "?download=1" : "";
  return `${apiBaseUrl()}/api/v1/public/cbam-supplier-requests/${encodeURIComponent(token)}/evidence/${evidenceId}/content${query}`;
}

export function cbamSupplierEvidenceContentUrl(
  orgId: string,
  evidenceId: string,
  download = false,
): string {
  const query = download ? "?download=1" : "";
  return `${apiBaseUrl()}${cbamBase(orgId)}/supplier-evidence/${evidenceId}/content${query}`;
}
