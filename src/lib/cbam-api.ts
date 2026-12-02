import { ApiRequestError, apiFetch } from "@/lib/api-client";

export type CbamProductKey = "iron_steel" | "aluminium";
export type CbamSourceType = "actual_verified" | "supplier_declared";
export type CbamDataBasis = "no_data" | "actual_verified" | "supplier_declared" | "mixed";
export type CbamDefaultStatus = "not_loaded" | "no_default_for_route_year" | "loaded";

export const CBAM_ROUTE_OPTIONS: Record<CbamProductKey, { value: string; label: string }[]> = {
  iron_steel: [
    { value: "bf_bof", label: "Blast furnace and BOF" },
    { value: "dri_eaf", label: "DRI and EAF" },
    { value: "scrap_eaf", label: "Scrap and EAF" },
  ],
  aluminium: [
    { value: "primary", label: "Primary (smelter)" },
    { value: "secondary", label: "Secondary (remelt)" },
  ],
};

export const CBAM_PRODUCT_LABEL: Record<CbamProductKey, string> = {
  iron_steel: "Iron and steel",
  aluminium: "Aluminium",
};

export type CbamInputDto = {
  id: string;
  reportingYear: number;
  inputName: string;
  unit: string;
  quantityPerTonne: number;
  factorKgCo2ePerUnit: number;
  sourceType: CbamSourceType;
  supplierName: string;
  evidenceNote: string;
};

export type CbamSummaryDto = {
  reportingYear: number;
  inputCount: number;
  intensityKgCo2ePerTonne: number;
  intensityBySource: Record<CbamSourceType, number>;
  dataBasis: CbamDataBasis;
  verifiedShare: number | null;
  defaults: {
    status: CbamDefaultStatus;
    markup: number | null;
    intensityKgCo2ePerTonne: number | null;
    sourceVersion: string | null;
  };
  differenceKgCo2ePerTonne: number | null;
};

export type CbamProductDto = {
  id: string;
  name: string;
  cnCode: string;
  productKey: CbamProductKey;
  route: string;
  facilityId: string | null;
  inputs: CbamInputDto[];
  summary: CbamSummaryDto;
};

export type CreateCbamProductBody = {
  name: string;
  cnCode: string;
  productKey: CbamProductKey;
  route: string;
};

export type CreateCbamInputBody = {
  reportingYear: number;
  inputName: string;
  unit: string;
  quantityPerTonne: number;
  factorKgCo2ePerUnit: number;
  sourceType: CbamSourceType;
  supplierName?: string;
  evidenceNote?: string;
};

const base = (orgId: string) => `/api/v1/organisations/${orgId}/cbam/products`;

export async function listCbamProducts(orgId: string, year: number): Promise<CbamProductDto[]> {
  const data = await apiFetch<{ products: CbamProductDto[] }>(`${base(orgId)}?year=${year}`, {
    method: "GET",
  });
  return data.products;
}

export async function createCbamProduct(orgId: string, body: CreateCbamProductBody): Promise<void> {
  await apiFetch(base(orgId), { method: "POST", body: JSON.stringify(body) });
}

export async function deleteCbamProduct(orgId: string, productId: string): Promise<void> {
  await apiFetch(`${base(orgId)}/${productId}`, { method: "DELETE" });
}

export async function addCbamInput(
  orgId: string,
  productId: string,
  body: CreateCbamInputBody,
): Promise<void> {
  await apiFetch(`${base(orgId)}/${productId}/inputs`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function deleteCbamInput(orgId: string, productId: string, inputId: string): Promise<void> {
  await apiFetch(`${base(orgId)}/${productId}/inputs/${inputId}`, { method: "DELETE" });
}

/** Downloads the buyer CSV. Uses the session cookie, so it cannot be a plain link. */
export async function downloadCbamPack(orgId: string, year: number): Promise<void> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";
  const res = await fetch(`${baseUrl}${base(orgId)}/pack.csv?year=${year}`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new ApiRequestError(res.status, "DOWNLOAD_FAILED", "Could not download the supplier pack.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `cbam-supplier-pack-${year}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
