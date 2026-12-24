import { useEffect, useMemo, useState } from "react";
import { Calculator, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  CbamEmissionScope,
  CbamInputCategory,
  CbamReferenceFactorDto,
  CbamSourceType,
} from "@/lib/cbam-api";

export type BillHelperDraft = {
  presetId: string;
  inputName: string;
  category: CbamInputCategory;
  emissionScope: CbamEmissionScope;
  unit: string;
  quantity: string;
  factor: string;
  sourceType: CbamSourceType;
  factorSourceLabel: string;
  factorRegion: string;
  factorRoute: string;
  evidenceNote: string;
};

type BillKind = "electricity" | "gas" | "precursor";

const KIND_LABEL: Record<BillKind, string> = {
  electricity: "Electricity (kWh)",
  gas: "Natural gas (kg)",
  precursor: "Bought material (t)",
};

function pickDefaultFactor(options: CbamReferenceFactorDto[]) {
  if (options.length === 0) return null;
  const india = options.find(
    (f) => /india|cea/i.test(`${f.name} ${f.region} ${f.source}`),
  );
  return india ?? options[0] ?? null;
}

/**
 * Short path: bill amount + tonnes → qty/t with a standard factor.
 * Share % and factor override stay behind “More options”.
 */
export function CbamBillToInputHelper({
  productName,
  productRoute,
  facilityCountry,
  matchingFactors,
  defaultTonnes,
  defaultOpen = false,
  busy = false,
  onApply,
}: {
  productName: string;
  productRoute: string;
  facilityCountry: string;
  matchingFactors: CbamReferenceFactorDto[];
  /** Prefill from EU export volume when set. */
  defaultTonnes?: number | null;
  defaultOpen?: boolean;
  busy?: boolean;
  onApply: (draft: BillHelperDraft) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [moreOpen, setMoreOpen] = useState(false);
  const [kind, setKind] = useState<BillKind>("electricity");
  const [billAmount, setBillAmount] = useState("");
  const [tonnesProduced, setTonnesProduced] = useState(() =>
    defaultTonnes != null && defaultTonnes > 0 ? String(defaultTonnes) : "",
  );
  const [sharePct, setSharePct] = useState("100");
  const [billRef, setBillRef] = useState("");
  const [precursorName, setPrecursorName] = useState("");
  const [factorId, setFactorId] = useState("");

  useEffect(() => {
    if (defaultTonnes != null && defaultTonnes > 0) {
      setTonnesProduced((prev) => (prev.trim() === "" ? String(defaultTonnes) : prev));
    }
  }, [defaultTonnes]);

  const electricityFactors = useMemo(
    () =>
      matchingFactors.filter(
        (f) => f.category === "electricity_grid" || f.category === "electricity_captive",
      ),
    [matchingFactors],
  );
  const gasFactors = useMemo(
    () =>
      matchingFactors.filter(
        (f) => f.category === "process_fuel" && /natural\s*gas/i.test(f.name),
      ),
    [matchingFactors],
  );
  const precursorFactors = useMemo(
    () => matchingFactors.filter((f) => f.category === "precursor"),
    [matchingFactors],
  );

  const factorOptions =
    kind === "electricity"
      ? electricityFactors
      : kind === "gas"
        ? gasFactors
        : precursorFactors;

  const autoFactor = pickDefaultFactor(factorOptions);
  const selectedFactor =
    factorOptions.find((f) => f.id === factorId) ?? autoFactor;

  const amount = Number(billAmount);
  const tonnes = Number(tonnesProduced);
  const share = Number(sharePct);
  const calcValid =
    Number.isFinite(amount) &&
    amount > 0 &&
    Number.isFinite(tonnes) &&
    tonnes > 0 &&
    Number.isFinite(share) &&
    share > 0 &&
    share <= 100 &&
    selectedFactor != null &&
    (kind !== "precursor" || precursorName.trim().length >= 2);

  const quantityPerTonne = calcValid
    ? Math.round(((amount * (share / 100)) / tonnes) * 1e6) / 1e6
    : null;

  const unitHint =
    selectedFactor?.unit ?? (kind === "electricity" ? "kWh" : kind === "gas" ? "kg" : "t");

  const apply = () => {
    if (!calcValid || !selectedFactor || quantityPerTonne == null) return;
    const name =
      kind === "precursor"
        ? precursorName.trim()
        : kind === "electricity"
          ? selectedFactor.name.includes("Captive")
            ? "Captive electricity (from bill)"
            : "Grid electricity (from bill)"
          : "Natural gas (from bill)";
    const noteBits = [
      billRef.trim() || "Plant bill / meter log",
      `${amount} ${selectedFactor.unit} on bill`,
      `${tonnes} t of ${productName} in same period`,
      share < 100 ? `${share}% allocated to this product` : null,
      `→ ${quantityPerTonne} ${selectedFactor.unit}/t`,
    ].filter(Boolean);

    onApply({
      presetId: selectedFactor.id,
      inputName: name,
      category: selectedFactor.category,
      emissionScope: selectedFactor.emissionScope,
      unit: selectedFactor.unit,
      quantity: String(quantityPerTonne),
      factor: String(selectedFactor.factorKgCo2ePerUnit),
      sourceType: "actual_verified",
      factorSourceLabel: selectedFactor.source,
      factorRegion: selectedFactor.region || facilityCountry || "India",
      factorRoute: productRoute,
      evidenceNote: noteBits.join(" · "),
    });
    setBillAmount("");
    setBillRef("");
    setPrecursorName("");
    setOpen(false);
    setMoreOpen(false);
  };

  return (
    <div className="rounded-md border border-dashed border-primary/30 bg-primary/[0.03]">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="flex items-center gap-2 font-medium text-foreground">
          <Calculator className="h-4 w-4 text-primary" aria-hidden />
          Bill for this product only
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
      </button>

      {open && (
        <div className="space-y-3 border-t px-3.5 py-3 text-sm">
          <p className="text-xs text-muted-foreground">
            For a bill that only covers <strong>{productName}</strong>. If one bill covers many
            products, use the upload box above the list.
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Bill type</Label>
              <Select
                value={kind}
                onValueChange={(v) => {
                  setKind(v as BillKind);
                  setFactorId("");
                }}
              >
                <SelectTrigger className="bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(KIND_LABEL) as BillKind[]).map((k) => (
                    <SelectItem key={k} value={k}>
                      {KIND_LABEL[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Amount on bill ({unitHint})</Label>
              <Input
                inputMode="decimal"
                placeholder={kind === "electricity" ? "e.g. 185000" : "e.g. 420"}
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
                className="bg-background"
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label>Tonnes made in same period</Label>
              <Input
                inputMode="decimal"
                placeholder="e.g. 520"
                value={tonnesProduced}
                onChange={(e) => setTonnesProduced(e.target.value)}
                className="bg-background"
              />
              {defaultTonnes != null && defaultTonnes > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Prefills from your EU export volume — change if plant output differed.
                </p>
              )}
            </div>
          </div>

          {kind === "precursor" && (
            <div className="space-y-1.5">
              <Label>Material name (as on invoice)</Label>
              <Input
                placeholder="e.g. Pig iron, DRI, aluminium scrap"
                value={precursorName}
                onChange={(e) => setPrecursorName(e.target.value)}
                className="bg-background"
              />
            </div>
          )}

          {quantityPerTonne != null && selectedFactor && (
            <p className="rounded-md border bg-background px-3 py-2 text-xs text-foreground">
              → <strong>
                {quantityPerTonne} {selectedFactor.unit}
              </strong>{" "}
              per tonne × {selectedFactor.factorKgCo2ePerUnit} kgCO₂e/{selectedFactor.unit} ≈{" "}
              <strong>
                {((quantityPerTonne * selectedFactor.factorKgCo2ePerUnit) / 1000).toFixed(3)} tCO₂e/t
              </strong>
              <span className="mt-0.5 block text-muted-foreground">
                Factor: {selectedFactor.name}
              </span>
            </p>
          )}

          <button
            type="button"
            className="text-xs font-medium text-primary hover:underline"
            onClick={() => setMoreOpen((v) => !v)}
          >
            {moreOpen
              ? "Hide extra options"
              : "More options (shared meter, different factor, invoice #)"}
          </button>

          {moreOpen && (
            <div className="grid gap-3 rounded-md border bg-background/70 p-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>% of bill for this product only</Label>
                <Input
                  inputMode="decimal"
                  value={sharePct}
                  onChange={(e) => setSharePct(e.target.value)}
                  className="bg-background"
                />
                <p className="text-[11px] text-muted-foreground">
                  Leave 100 if this meter only serves this product.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label>Bill / invoice reference</Label>
                <Input
                  placeholder="e.g. MSEB Mar 2026 #EL-88421"
                  value={billRef}
                  onChange={(e) => setBillRef(e.target.value)}
                  className="bg-background"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>CO₂ factor (standard — change only if you must)</Label>
                <Select
                  value={selectedFactor?.id ?? ""}
                  onValueChange={setFactorId}
                  disabled={factorOptions.length === 0}
                >
                  <SelectTrigger className="bg-background">
                    <SelectValue
                      placeholder={
                        factorOptions.length === 0
                          ? "No matching factor for this route"
                          : "Choose factor"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {factorOptions.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name} — {f.factorKgCo2ePerUnit} kgCO₂e/{f.unit}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <Button type="button" size="sm" disabled={!calcValid || busy} onClick={apply}>
            {busy ? "Adding…" : "Add this input line"}
          </Button>
        </div>
      )}
    </div>
  );
}
