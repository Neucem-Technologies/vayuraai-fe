import type { CbamProductDto } from "@/lib/cbam-api";

export type CbamNextAction =
  | "add_volume"
  | "add_inputs"
  | "invite_supplier"
  | "attach_evidence"
  | "ready";

export function getCbamNextAction(product: CbamProductDto): {
  id: CbamNextAction;
  label: string;
} {
  const gaps = product.summary.dataGaps;
  const tonnes = product.period?.quantityTonnes ?? 0;

  if (gaps.missingExportQuantity || tonnes <= 0) {
    return { id: "add_volume", label: "Add tonnes" };
  }
  if (gaps.pendingSupplierRequests.length > 0) {
    return { id: "invite_supplier", label: "Waiting on supplier" };
  }
  if (gaps.actualsMissingEvidence.length > 0) {
    return { id: "attach_evidence", label: "Attach the bill" };
  }
  if (product.inputs.length === 0) {
    return { id: "ready", label: "Using EU default" };
  }
  return { id: "ready", label: "Ready to send" };
}

export function formatCbamIntensityShort(product: CbamProductDto): string {
  const s = product.summary;
  if (s.inputCount > 0) {
    return `${(s.intensityKgCo2ePerTonne / 1000).toFixed(3)} tCO₂e/t`;
  }
  if (s.defaults.intensityKgCo2ePerTonne != null) {
    return `EU default ${(s.defaults.intensityKgCo2ePerTonne / 1000).toFixed(3)}`;
  }
  return "—";
}

function tPerTonne(kgPerTonne: number) {
  return (kgPerTonne / 1000).toFixed(3);
}

export function formatCbamDefaultShort(product: CbamProductDto): string | null {
  const value = product.summary.defaults.intensityKgCo2ePerTonne;
  if (value == null) return null;
  return `${tPerTonne(value)} tCO₂e/t`;
}
