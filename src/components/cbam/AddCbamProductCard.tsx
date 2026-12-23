import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { ApiRequestError } from "@/lib/api-client";
import {
  CBAM_ROUTE_OPTIONS,
  createCbamProduct,
  type CbamCatalogueDto,
  type CbamOjDefaultEntryDto,
  type CbamProductKey,
} from "@/lib/cbam-api";
import type { FacilityDto } from "@/lib/facilities-api";

function errorMessage(error: unknown) {
  return error instanceof ApiRequestError ? error.message : "Something went wrong. Try again.";
}

const EXCLUDED_CN_PREFIXES = ["7204", "7602", "7615"];

function normalizeCn(raw: string) {
  return raw.replace(/\D+/g, "");
}

function findMatchingOjEntry(
  entries: CbamOjDefaultEntryDto[],
  cnDigits: string,
): CbamOjDefaultEntryDto | null {
  if (cnDigits.length < 4) return null;
  for (let len = Math.min(8, cnDigits.length); len >= 4; len--) {
    const prefix = cnDigits.slice(0, len);
    const exact = entries.find((e) => e.cnCode === prefix);
    if (exact) return exact;
  }
  return entries.find((e) => e.cnCode.startsWith(cnDigits)) ?? null;
}

export function AddCbamProductCard({
  orgId,
  canWrite,
  year,
  catalogue,
  catalogueLoading = false,
  facilities,
  defaultCollapsed = false,
}: {
  orgId: string;
  canWrite: boolean;
  year: number;
  catalogue?: CbamCatalogueDto;
  catalogueLoading?: boolean;
  facilities: FacilityDto[];
  /** When true, show a compact toggle instead of an always-open form. */
  defaultCollapsed?: boolean;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(!defaultCollapsed);
  const [name, setName] = useState("");
  const [cnCode, setCnCode] = useState("");
  const [cnSearch, setCnSearch] = useState("");
  const [productType, setProductType] = useState("");
  const [productKey, setProductKey] = useState<CbamProductKey>("iron_steel");
  const [route, setRoute] = useState<string>(CBAM_ROUTE_OPTIONS.iron_steel[0].value);
  const [facilityId, setFacilityId] = useState<string>("__none__");

  const routes = useMemo(() => CBAM_ROUTE_OPTIONS[productKey], [productKey]);
  const typeSuggestions = catalogue?.productTypes[productKey] ?? [];
  const entries = useMemo(() => catalogue?.cnEntries ?? [], [catalogue?.cnEntries]);

  const cnSearchResults = useMemo(() => {
    const q = cnSearch.trim().toLowerCase();
    const sectorEntries = entries.filter((e) => e.productKey === productKey);
    if (!q) return sectorEntries.slice(0, 8);
    return sectorEntries
      .filter(
        (e) =>
          e.cnCode.includes(q.replace(/\s+/g, "")) ||
          e.formattedCnCode.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q),
      )
      .slice(0, 10);
  }, [cnSearch, entries, productKey]);

  const cnDigits = normalizeCn(cnCode);
  const cnTyped = cnCode.trim().length > 0;
  const cnFormatInvalid = cnTyped && (cnDigits.length < 4 || cnDigits.length > 8);
  const excludedMatch = EXCLUDED_CN_PREFIXES.find((p) => cnDigits.startsWith(p));
  const matchedEntry = useMemo(
    () => (entries.length > 0 ? findMatchingOjEntry(entries, cnDigits) : null),
    [entries, cnDigits],
  );
  const sectorMismatch = Boolean(matchedEntry && matchedEntry.productKey !== productKey);

  const create = useMutation({
    mutationFn: () =>
      createCbamProduct(orgId, {
        name: name.trim(),
        cnCode: cnDigits,
        productType: productType.trim() || undefined,
        productKey,
        route,
        facilityId: facilityId === "__none__" ? null : facilityId,
      }),
    onSuccess: () => {
      toast({ title: "CBAM product added" });
      setName("");
      setCnCode("");
      setCnSearch("");
      setProductType("");
      void queryClient.invalidateQueries({ queryKey: ["cbam"] });
    },
    onError: (error) =>
      toast({
        title: "Could not add product",
        description: errorMessage(error),
        variant: "destructive",
      }),
  });

  if (!canWrite) return null;

  const valid =
    name.trim().length >= 2 &&
    cnDigits.length >= 4 &&
    cnDigits.length <= 8 &&
    !excludedMatch &&
    !sectorMismatch &&
    !catalogueLoading;

  const markupPct = year === 2026 ? 10 : year === 2027 ? 20 : 30;
  const indiaBase = matchedEntry?.indiaTotalTco2ePerTonne ?? matchedEntry?.otherTotalTco2ePerTonne;
  const indiaMarkedUp =
    indiaBase !== undefined && indiaBase !== null ? indiaBase * (1 + markupPct / 100) : null;

  if (!open) {
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">Add another EU-exported product</p>
            <p className="text-xs text-muted-foreground">
              Register iron, steel, or aluminium goods with an Annex I CN code.
            </p>
          </div>
          <Button type="button" variant="outline" onClick={() => setOpen(true)}>
            <Plus className="mr-1 h-4 w-4" />
            Add product
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
        <CardTitle className="text-base">Add a product exported to the EU</CardTitle>
        {defaultCollapsed && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) create.mutate();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="cbam-product-name">Product name *</Label>
              <Input
                id="cbam-product-name"
                placeholder="e.g. Hot-rolled coil, 2mm"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Material sector *</Label>
              <Select
                value={productKey}
                onValueChange={(v) => {
                  const key = v as CbamProductKey;
                  setProductKey(key);
                  setRoute(CBAM_ROUTE_OPTIONS[key][0].value);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="iron_steel">Iron and steel</SelectItem>
                  <SelectItem value="aluminium">Aluminium</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Production route *</Label>
              <Select value={route} onValueChange={setRoute}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {routes.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cbam-cn">Annex I CN code (4–8 digits) *</Label>
              <Input
                id="cbam-cn"
                inputMode="numeric"
                placeholder="e.g. 7208 or 7601 10 00"
                value={cnCode}
                aria-invalid={cnFormatInvalid || Boolean(excludedMatch) || sectorMismatch}
                className={
                  cnFormatInvalid || excludedMatch || sectorMismatch
                    ? "border-destructive focus-visible:ring-destructive"
                    : undefined
                }
                onChange={(e) => setCnCode(e.target.value)}
              />
              {cnFormatInvalid ? (
                <p className="text-xs text-destructive">
                  Enter a 4–8 digit Annex I CN code, for example 7208 or 7601 10 00.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Use 4 to 8 digits. Scrap codes such as 7204 and 7602 are not allowed.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cbam-product-type">Product type</Label>
              <Input
                id="cbam-product-type"
                list={`cbam-types-${productKey}`}
                placeholder={typeSuggestions[0] ?? "e.g. Hot-rolled coil"}
                value={productType}
                onChange={(e) => setProductType(e.target.value)}
              />
              <datalist id={`cbam-types-${productKey}`}>
                {typeSuggestions.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <Label>Producing facility</Label>
              <Select value={facilityId} onValueChange={setFacilityId}>
                <SelectTrigger>
                  <SelectValue placeholder="Organisation default" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Organisation default</SelectItem>
                  {facilities.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name} ({f.country})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {cnDigits.length >= 4 && (
            <div className="rounded-md border bg-muted/30 p-3 text-xs">
              {excludedMatch ? (
                <p className="flex items-center gap-1.5 text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  CN {excludedMatch} (scrap or excluded household aluminium) is outside CBAM v1 Annex I scope.
                </p>
              ) : sectorMismatch ? (
                <p className="flex items-center gap-1.5 text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  CN {cnDigits} belongs to {matchedEntry?.productKey === "aluminium" ? "Aluminium" : "Iron & Steel"}, not the selected sector.
                </p>
              ) : matchedEntry ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-foreground">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      <strong>{matchedEntry.formattedCnCode}</strong> — {matchedEntry.description}
                    </span>
                  </span>
                  {indiaMarkedUp !== null && (
                    <span className="text-muted-foreground">
                      EU default ({year}, +{markupPct}%):{" "}
                      <strong className="text-foreground">
                        {indiaMarkedUp.toFixed(3)} tCO₂e/t
                      </strong>
                      {matchedEntry.indiaTotalTco2ePerTonne === null
                        ? " (Other countries fallback)"
                        : " (India)"}
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">
                  Entered CN {cnDigits}. Server validation checks exact Annex I headings on save.
                </p>
              )}
            </div>
          )}

          {entries.length > 0 && (
            <div className="space-y-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="cbam-cn-search" className="text-xs text-muted-foreground">
                  Quick search Official Journal CN codes ({productKey === "iron_steel" ? "Iron & Steel" : "Aluminium"})
                </Label>
                <Input
                  id="cbam-cn-search"
                  className="h-7 max-w-xs text-xs"
                  placeholder="Search e.g. coil, bolt, 7208, 7604..."
                  value={cnSearch}
                  onChange={(e) => setCnSearch(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {cnSearchResults.map((entry) => (
                  <button
                    key={entry.cnCode}
                    type="button"
                    onClick={() => {
                      setCnCode(entry.cnCode);
                      if (!productType) setProductType(entry.description.split(/[;,]/)[0].slice(0, 60));
                    }}
                    className="rounded border bg-background px-2 py-1 text-left text-[11px] hover:border-primary hover:bg-muted/50"
                    title={entry.description}
                  >
                    <span className="font-mono font-medium">{entry.formattedCnCode}</span>{" "}
                    <span className="text-muted-foreground">
                      {entry.description.slice(0, 38)}
                      {entry.description.length > 38 ? "…" : ""}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <Button type="submit" disabled={!valid || create.isPending || catalogueLoading}>
            <Plus className="mr-1 h-4 w-4" />
            {catalogueLoading
              ? "Loading CN catalogue…"
              : create.isPending
                ? "Adding…"
                : "Add CBAM product"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
