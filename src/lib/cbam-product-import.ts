import * as XLSX from "xlsx";
import type { CbamProductKey, CreateCbamProductBody } from "@/lib/cbam-api";

export type ParsedCbamImportRow = CreateCbamProductBody & {
  facilityName?: string | null;
  quantityTonnes?: number;
};

export type CbamImportParseResult = {
  rows: ParsedCbamImportRow[];
  errors: string[];
};

const HEADER_ALIASES: Record<string, string> = {
  name: "name",
  product_name: "name",
  product: "name",
  cn_code: "cnCode",
  cn: "cnCode",
  annex_i_cn_code: "cnCode",
  product_key: "productKey",
  sector: "productKey",
  material_sector: "productKey",
  route: "route",
  production_route: "route",
  product_type: "productType",
  type: "productType",
  facility_name: "facilityName",
  facility: "facilityName",
  plant: "facilityName",
  quantity_tonnes: "quantityTonnes",
  exported_tonnes: "quantityTonnes",
  volume_tonnes: "quantityTonnes",
  tonnes: "quantityTonnes",
};

function normaliseHeader(raw: string): string | null {
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return HEADER_ALIASES[key] ?? null;
}

function parseProductKey(raw: string): CbamProductKey | null {
  const v = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (v === "iron_steel" || v === "iron_and_steel" || v === "steel") return "iron_steel";
  if (v === "aluminium" || v === "aluminum") return "aluminium";
  return null;
}

function parseRoute(productKey: CbamProductKey, raw: string): string | null {
  const v = raw.trim().toLowerCase().replace(/[\s/-]+/g, "_");
  const steel = ["bf_bof", "dri_eaf", "scrap_eaf"];
  const alu = ["primary", "secondary"];
  const allowed = productKey === "iron_steel" ? steel : alu;
  if (allowed.includes(v)) return v;
  // Friendly labels
  if (productKey === "iron_steel") {
    if (v.includes("bf") || v.includes("blast")) return "bf_bof";
    if (v.includes("dri") || v.includes("sponge")) return "dri_eaf";
    if (v.includes("scrap")) return "scrap_eaf";
  } else {
    if (v.includes("primary") || v.includes("smelt")) return "primary";
    if (v.includes("secondary") || v.includes("recycl") || v.includes("remelt")) return "secondary";
  }
  return null;
}

function cellString(value: unknown): string {
  if (value == null) return "";
  return String(value).trim();
}

/**
 * Parse a CSV or Excel file into CBAM product import rows.
 * Required columns: name, cn_code, product_key, route.
 * Optional: product_type, facility_name, quantity_tonnes.
 */
export async function parseCbamProductSpreadsheet(file: File): Promise<CbamImportParseResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return { rows: [], errors: ["The file has no sheets."] };

  const sheet = workbook.Sheets[sheetName];
  const table = XLSX.utils.sheet_to_json<(string | number | null | undefined)[]>(sheet, {
    header: 1,
    defval: "",
    raw: false,
  });

  if (table.length < 2) {
    return { rows: [], errors: ["Add a header row and at least one product row."] };
  }

  const headerCells = (table[0] ?? []).map((c) => cellString(c));
  const colIndex: Partial<Record<string, number>> = {};
  headerCells.forEach((h, i) => {
    const mapped = normaliseHeader(h);
    if (mapped && colIndex[mapped] === undefined) colIndex[mapped] = i;
  });

  const required = ["name", "cnCode", "productKey", "route"] as const;
  const missing = required.filter((k) => colIndex[k] === undefined);
  if (missing.length > 0) {
    return {
      rows: [],
      errors: [
        `Missing column(s): ${missing.join(", ")}. Use the template headers: name, cn_code, product_key, route.`,
      ],
    };
  }

  const rows: ParsedCbamImportRow[] = [];
  const errors: string[] = [];

  for (let r = 1; r < table.length; r++) {
    const line = table[r] ?? [];
    const get = (key: string) => {
      const idx = colIndex[key];
      return idx === undefined ? "" : cellString(line[idx]);
    };

    const name = get("name");
    const cnRaw = get("cnCode");
    const keyRaw = get("productKey");
    const routeRaw = get("route");
    const productType = get("productType");
    const facilityName = get("facilityName");
    const qtyRaw = get("quantityTonnes");

    const blank = !name && !cnRaw && !keyRaw && !routeRaw;
    if (blank) continue;

    const rowLabel = `Row ${r + 1}`;
    if (name.length < 2) {
      errors.push(`${rowLabel}: product name is required.`);
      continue;
    }
    const productKey = parseProductKey(keyRaw);
    if (!productKey) {
      errors.push(`${rowLabel}: product_key must be iron_steel or aluminium.`);
      continue;
    }
    const route = parseRoute(productKey, routeRaw);
    if (!route) {
      errors.push(
        `${rowLabel}: route must be bf_bof, dri_eaf, scrap_eaf (steel) or primary, secondary (aluminium).`,
      );
      continue;
    }
    const cnCode = cnRaw.replace(/\D/g, "");
    if (cnCode.length < 4 || cnCode.length > 8) {
      errors.push(`${rowLabel}: cn_code must be 4–8 digits.`);
      continue;
    }

    let quantityTonnes: number | undefined;
    if (qtyRaw) {
      const n = Number(qtyRaw.replace(/,/g, ""));
      if (!Number.isFinite(n) || n < 0) {
        errors.push(`${rowLabel}: quantity_tonnes must be a number ≥ 0.`);
        continue;
      }
      quantityTonnes = n;
    }

    rows.push({
      name,
      cnCode,
      productKey,
      route,
      productType: productType || undefined,
      facilityName: facilityName || null,
      quantityTonnes,
    });
  }

  if (rows.length === 0 && errors.length === 0) {
    errors.push("No product rows found.");
  }

  return { rows, errors };
}

export function downloadCbamProductImportTemplate(): void {
  const headers = [
    "name",
    "cn_code",
    "product_key",
    "route",
    "product_type",
    "facility_name",
    "quantity_tonnes",
  ];
  const sample = [
    "Hot-rolled coil 2mm",
    "7208",
    "iron_steel",
    "bf_bof",
    "Hot-rolled coil",
    "",
    "12500",
  ];
  const csv = `${headers.join(",")}\n${sample.map((c) => `"${c}"`).join(",")}\n`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "cbam-products-import-template.csv";
  a.click();
  URL.revokeObjectURL(url);
}
