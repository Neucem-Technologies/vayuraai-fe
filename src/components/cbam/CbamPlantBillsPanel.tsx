import { useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  FileUp,
  Loader2,
  Paperclip,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  addCbamInput,
  linkUploadAsCbamEvidence,
  updateCbamInput,
  type CbamCatalogueDto,
  type CbamInputCategory,
  type CbamProductDto,
  type CbamReferenceFactorDto,
} from "@/lib/cbam-api";
import { uploadDocuments, type UploadDto } from "@/lib/uploads-api";

type BillKind = "electricity" | "gas" | "precursor";

type QueuedBill = {
  localId: string;
  upload: UploadDto;
  kind: BillKind;
  amount: string;
  precursorName: string;
  invoiceRef: string;
  /** When true, only link the PDF — do not create/change quantities. */
  evidenceOnly: boolean;
};

const KIND_LABEL: Record<BillKind, string> = {
  electricity: "Electricity",
  gas: "Natural gas",
  precursor: "Bought material",
};

const KIND_UNIT: Record<BillKind, string> = {
  electricity: "kWh",
  gas: "kg",
  precursor: "t",
};

function errorMessage(error: unknown) {
  return error instanceof ApiRequestError ? error.message : "Something went wrong. Try again.";
}

function guessKind(filename: string): BillKind {
  const n = filename.toLowerCase();
  if (/gas|png|cng|furnace|fuel|lpg/.test(n)) return "gas";
  if (/scrap|pig|dri|ingot|billet|alum|metal|invoice|purchase|precursor/.test(n)) {
    return "precursor";
  }
  return "electricity";
}

function pickFactor(
  options: CbamReferenceFactorDto[],
): CbamReferenceFactorDto | null {
  if (options.length === 0) return null;
  return (
    options.find((f) => /india|cea/i.test(`${f.name} ${f.region} ${f.source}`)) ??
    options[0] ??
    null
  );
}

function factorsForKind(
  catalogue: CbamCatalogueDto | undefined,
  product: CbamProductDto,
  kind: BillKind,
): CbamReferenceFactorDto[] {
  const all = (catalogue?.referenceFactors ?? []).filter(
    (f) => f.productKeys.includes(product.productKey) && f.routes.includes(product.route),
  );
  if (kind === "electricity") {
    return all.filter(
      (f) => f.category === "electricity_grid" || f.category === "electricity_captive",
    );
  }
  if (kind === "gas") {
    return all.filter((f) => f.category === "process_fuel" && /natural\s*gas/i.test(f.name));
  }
  return all.filter((f) => f.category === "precursor");
}

function categoriesForKind(kind: BillKind): CbamInputCategory[] {
  if (kind === "electricity") return ["electricity_grid", "electricity_captive"];
  if (kind === "gas") return ["process_fuel"];
  return ["precursor"];
}

function findExistingInput(product: CbamProductDto, kind: BillKind) {
  const cats = categoriesForKind(kind);
  return product.inputs.find((inp) => cats.includes(inp.category)) ?? null;
}

function hasEvidenceForKind(product: CbamProductDto, kind: BillKind) {
  const cats = categoriesForKind(kind);
  return product.inputs.some(
    (inp) => cats.includes(inp.category) && inp.evidenceAttachments.length > 0,
  );
}

function coverageCounts(products: CbamProductDto[]) {
  const withVolume = products.filter((p) => (p.period?.quantityTonnes ?? 0) > 0);
  const n = withVolume.length || products.length;
  const pool = withVolume.length > 0 ? withVolume : products;
  return {
    total: n,
    electricity: pool.filter((p) => hasEvidenceForKind(p, "electricity")).length,
    gas: pool.filter((p) => hasEvidenceForKind(p, "gas")).length,
    precursor: pool.filter((p) => hasEvidenceForKind(p, "precursor")).length,
    missingFile: pool.filter((p) =>
      p.summary.dataGaps.actualsMissingEvidence.length > 0,
    ).length,
  };
}

/**
 * Upload-first plant bills: drop many PDFs, enter the number once,
 * allocate across products (verifier-style shared-meter allocation).
 */
export function CbamPlantBillsPanel({
  orgId,
  year,
  products,
  catalogue,
  canWrite,
  defaultOpen = true,
}: {
  orgId: string;
  year: number;
  products: CbamProductDto[];
  catalogue?: CbamCatalogueDto;
  canWrite: boolean;
  defaultOpen?: boolean;
}) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(defaultOpen);
  const [queue, setQueue] = useState<QueuedBill[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    const withVol = products.filter((p) => (p.period?.quantityTonnes ?? 0) > 0);
    return new Set((withVol.length > 0 ? withVol : products).map((p) => p.id));
  });
  const [facilityFilter, setFacilityFilter] = useState<string>("all");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const coverage = useMemo(() => coverageCounts(products), [products]);
  const facilities = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      if (p.facilityId && p.facilityName) map.set(p.facilityId, p.facilityName);
    }
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [products]);

  const visibleProducts = useMemo(() => {
    if (facilityFilter === "all") return products;
    if (facilityFilter === "none") return products.filter((p) => !p.facilityId);
    return products.filter((p) => p.facilityId === facilityFilter);
  }, [products, facilityFilter]);

  const active = queue.find((q) => q.localId === activeId) ?? queue[0] ?? null;

  const selectedProducts = useMemo(
    () => visibleProducts.filter((p) => selectedIds.has(p.id)),
    [visibleProducts, selectedIds],
  );

  const totalTonnes = selectedProducts.reduce(
    (sum, p) => sum + (p.period?.quantityTonnes ?? 0),
    0,
  );

  const amountNum = Number(active?.amount ?? "");
  const qtyPerTonnePreview =
    active &&
    !active.evidenceOnly &&
    Number.isFinite(amountNum) &&
    amountNum > 0 &&
    totalTonnes > 0
      ? Math.round((amountNum / totalTonnes) * 1e6) / 1e6
      : null;

  const uploadMut = useMutation({
    mutationFn: (files: File[]) =>
      uploadDocuments(orgId, files, { allowDuplicate: true }),
    onSuccess: (uploads) => {
      const added: QueuedBill[] = uploads.map((upload) => ({
        localId: `${upload.id}-${Date.now()}`,
        upload,
        kind: guessKind(upload.originalFilename),
        amount: "",
        precursorName: "",
        invoiceRef: "",
        evidenceOnly: false,
      }));
      setQueue((prev) => [...prev, ...added]);
      if (!activeId && added[0]) setActiveId(added[0].localId);
      toast({
        title: uploads.length === 1 ? "Bill uploaded" : `${uploads.length} bills uploaded`,
        description: "Pick a file below, enter the amount, choose products, then apply.",
      });
    },
    onError: (err) =>
      toast({
        title: "Upload failed",
        description: errorMessage(err),
        variant: "destructive",
      }),
  });

  const applyMut = useMutation({
    mutationFn: async () => {
      if (!active) throw new Error("No bill selected");
      if (selectedProducts.length === 0) throw new Error("Select at least one product");

      const amount = Number(active.amount);
      if (!active.evidenceOnly) {
        if (!Number.isFinite(amount) || amount <= 0) {
          throw new Error("Enter the amount shown on the bill");
        }
        if (totalTonnes <= 0) {
          throw new Error(
            "Selected products need EU export volume first (Volume tab), or switch to “Attach PDF only”.",
          );
        }
        if (active.kind === "precursor" && active.precursorName.trim().length < 2) {
          throw new Error("Enter the material name from the purchase invoice");
        }
      }

      const sharedQty =
        !active.evidenceOnly && totalTonnes > 0
          ? Math.round((amount / totalTonnes) * 1e6) / 1e6
          : null;

      let ok = 0;
      let skipped = 0;
      setProgress({ done: 0, total: selectedProducts.length });

      for (let i = 0; i < selectedProducts.length; i++) {
        const product = selectedProducts[i]!;
        const existing = findExistingInput(product, active.kind);
        const factor = pickFactor(factorsForKind(catalogue, product, active.kind));

        if (active.evidenceOnly) {
          if (!existing) {
            skipped += 1;
            setProgress({ done: i + 1, total: selectedProducts.length });
            continue;
          }
          await linkUploadAsCbamEvidence(orgId, product.id, existing.id, {
            documentUploadId: active.upload.id,
            kind: "bill",
            title: active.invoiceRef.trim() || active.upload.originalFilename,
          });
          ok += 1;
          setProgress({ done: i + 1, total: selectedProducts.length });
          continue;
        }

        if (!factor || sharedQty == null) {
          skipped += 1;
          setProgress({ done: i + 1, total: selectedProducts.length });
          continue;
        }

        const inputName =
          active.kind === "precursor"
            ? active.precursorName.trim()
            : active.kind === "electricity"
              ? factor.name.includes("Captive")
                ? "Captive electricity (plant bill)"
                : "Grid electricity (plant bill)"
              : "Natural gas (plant bill)";

        const noteBits = [
          active.invoiceRef.trim() || active.upload.originalFilename,
          `${amount} ${factor.unit} plant bill`,
          `Split across ${selectedProducts.length} products (${totalTonnes} t total) → ${sharedQty} ${factor.unit}/t`,
        ];

        let inputId = existing?.id;
        if (existing) {
          await updateCbamInput(orgId, product.id, existing.id, {
            inputName,
            category: factor.category,
            emissionScope: factor.emissionScope,
            unit: factor.unit,
            quantityPerTonne: sharedQty,
            factorKgCo2ePerUnit: factor.factorKgCo2ePerUnit,
            sourceType: "actual_verified",
            factorSourceLabel: factor.source,
            factorRegion: factor.region || product.facilityCountry || "India",
            factorRoute: product.route,
            evidenceNote: noteBits.join(" · "),
          });
        } else {
          const created = await addCbamInput(orgId, product.id, {
            reportingYear: year,
            inputName,
            category: factor.category,
            emissionScope: factor.emissionScope,
            unit: factor.unit,
            quantityPerTonne: sharedQty,
            factorKgCo2ePerUnit: factor.factorKgCo2ePerUnit,
            sourceType: "actual_verified",
            factorSourceLabel: factor.source,
            factorRegion: factor.region || product.facilityCountry || "India",
            factorRoute: product.route,
            evidenceNote: noteBits.join(" · "),
          });
          inputId = created.id;
        }

        if (inputId) {
          const alreadyLinked = (existing?.evidenceAttachments ?? []).some(
            (e) => e.documentUploadId === active.upload.id,
          );
          if (!alreadyLinked) {
            await linkUploadAsCbamEvidence(orgId, product.id, inputId, {
              documentUploadId: active.upload.id,
              kind: "bill",
              title: active.invoiceRef.trim() || active.upload.originalFilename,
            });
          }
        }
        ok += 1;
        setProgress({ done: i + 1, total: selectedProducts.length });
      }

      return { ok, skipped, filename: active.upload.originalFilename };
    },
    onSuccess: ({ ok, skipped, filename }) => {
      setProgress(null);
      setQueue((prev) => {
        const next = prev.filter((q) => q.localId !== active?.localId);
        setActiveId(next[0]?.localId ?? null);
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: ["cbam"] });
      toast({
        title: `Applied “${filename}”`,
        description:
          skipped > 0
            ? `Updated ${ok} product${ok === 1 ? "" : "s"}; skipped ${skipped}.`
            : `Linked to ${ok} product${ok === 1 ? "" : "s"} with the same PDF.`,
      });
    },
    onError: (err) => {
      setProgress(null);
      toast({
        title: "Could not apply bill",
        description: errorMessage(err),
        variant: "destructive",
      });
    },
  });

  const onFiles = (list: FileList | null) => {
    if (!list?.length) return;
    uploadMut.mutate([...list]);
  };

  const patchActive = (patch: Partial<QueuedBill>) => {
    if (!active) return;
    setQueue((prev) =>
      prev.map((q) => (q.localId === active.localId ? { ...q, ...patch } : q)),
    );
  };

  const toggleProduct = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const selectVisible = (on: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const p of visibleProducts) {
        if (on) next.add(p.id);
        else next.delete(p.id);
      }
      return next;
    });
  };

  if (!canWrite || products.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-lg border border-primary/25 bg-primary/[0.02]">
      <button
        type="button"
        className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="min-w-0 space-y-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden />
            Have plant bills? Upload once
          </p>
          <p className="text-xs text-muted-foreground">
            Skip this if you are using the EU default. If you have bills, upload them once and tick
            the products they cover.
          </p>
          <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
            <span>
              Electricity files{" "}
              <strong className="text-foreground">
                {coverage.electricity}/{coverage.total}
              </strong>
            </span>
            <span>
              Gas{" "}
              <strong className="text-foreground">
                {coverage.gas}/{coverage.total}
              </strong>
            </span>
            <span>
              Materials{" "}
              <strong className="text-foreground">
                {coverage.precursor}/{coverage.total}
              </strong>
            </span>
            {coverage.missingFile > 0 && (
              <span className="text-amber-700">
                {coverage.missingFile} still missing a file on an actual line
              </span>
            )}
          </p>
        </div>
        <span className="shrink-0 text-xs font-medium text-primary">
          {open ? "Hide" : "Open"}
        </span>
      </button>

      {open && (
        <div className="space-y-4 border-t px-4 py-4">
          {/* Dropzone */}
          <div
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-primary/40 bg-background px-4 py-8 text-center transition-colors hover:border-primary hover:bg-primary/[0.04]"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onFiles(e.dataTransfer.files);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileRef.current?.click();
              }
            }}
          >
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              multiple
              onChange={(e) => {
                onFiles(e.target.files);
                e.target.value = "";
              }}
            />
            {uploadMut.isPending ? (
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            ) : (
              <FileUp className="h-6 w-6 text-primary" />
            )}
            <p className="text-sm font-medium text-foreground">
              {uploadMut.isPending
                ? "Uploading…"
                : "Drop electricity, gas, or purchase PDFs here"}
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              Drop 4–5 bills for the year at once. You map each file to products next — no need to
              open 100 product rows.
            </p>
          </div>

          {queue.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {queue.map((q) => {
                const isActive = (active?.localId ?? "") === q.localId;
                return (
                  <button
                    key={q.localId}
                    type="button"
                    onClick={() => setActiveId(q.localId)}
                    className={`inline-flex max-w-[220px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                      isActive
                        ? "border-primary bg-primary/10 font-medium text-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Paperclip className="h-3 w-3 shrink-0" />
                    <span className="truncate">{q.upload.originalFilename}</span>
                    <span
                      role="button"
                      tabIndex={0}
                      className="rounded p-0.5 hover:bg-muted"
                      onClick={(e) => {
                        e.stopPropagation();
                        setQueue((prev) => {
                          const next = prev.filter((x) => x.localId !== q.localId);
                          if (activeId === q.localId) setActiveId(next[0]?.localId ?? null);
                          return next;
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.click();
                      }}
                      aria-label="Remove from queue"
                    >
                      <X className="h-3 w-3" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {active && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
              <div className="space-y-3 rounded-md border bg-background p-3.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  This bill
                </p>
                <p className="truncate text-sm font-medium" title={active.upload.originalFilename}>
                  {active.upload.originalFilename}
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>What is it?</Label>
                    <Select
                      value={active.kind}
                      onValueChange={(v) => patchActive({ kind: v as BillKind })}
                    >
                      <SelectTrigger>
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
                    <Label>Amount on bill ({KIND_UNIT[active.kind]})</Label>
                    <Input
                      inputMode="decimal"
                      placeholder={active.kind === "electricity" ? "e.g. 185000" : "e.g. 420"}
                      value={active.amount}
                      onChange={(e) => patchActive({ amount: e.target.value })}
                      disabled={active.evidenceOnly}
                    />
                  </div>
                </div>

                {active.kind === "precursor" && !active.evidenceOnly && (
                  <div className="space-y-1.5">
                    <Label>Material name</Label>
                    <Input
                      placeholder="e.g. Pig iron, aluminium scrap"
                      value={active.precursorName}
                      onChange={(e) => patchActive({ precursorName: e.target.value })}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Invoice # (optional)</Label>
                  <Input
                    placeholder="e.g. MSEB Mar 2026 #EL-88421"
                    value={active.invoiceRef}
                    onChange={(e) => patchActive({ invoiceRef: e.target.value })}
                  />
                </div>

                <label className="flex items-start gap-2 text-xs text-muted-foreground">
                  <Checkbox
                    checked={active.evidenceOnly}
                    onCheckedChange={(v) => patchActive({ evidenceOnly: v === true })}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="font-medium text-foreground">Attach PDF only</span> — use when
                    quantities already exist and you just need the file for verification.
                  </span>
                </label>

                {qtyPerTonnePreview != null && (
                  <p className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-foreground">
                    Shared plant rate →{" "}
                    <strong>
                      {qtyPerTonnePreview} {KIND_UNIT[active.kind]}/t
                    </strong>{" "}
                    on each selected product ({totalTonnes.toLocaleString()} t total). Same PDF
                    linked to all.
                  </p>
                )}

                <Button
                  type="button"
                  disabled={applyMut.isPending || selectedProducts.length === 0}
                  onClick={() => applyMut.mutate()}
                >
                  {applyMut.isPending && progress ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Applying {progress.done}/{progress.total}…
                    </>
                  ) : active.evidenceOnly ? (
                    <>Attach PDF to {selectedProducts.length} product
                      {selectedProducts.length === 1 ? "" : "s"}</>
                  ) : (
                    <>
                      Apply bill to {selectedProducts.length} product
                      {selectedProducts.length === 1 ? "" : "s"}
                    </>
                  )}
                </Button>
              </div>

              <div className="space-y-2 rounded-md border bg-background p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Apply to products
                  </p>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => selectVisible(true)}
                    >
                      Select all
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => selectVisible(false)}
                    >
                      Clear
                    </Button>
                  </div>
                </div>

                {facilities.length > 0 && (
                  <Select value={facilityFilter} onValueChange={setFacilityFilter}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Filter by plant" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All plants</SelectItem>
                      {facilities.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.name}
                        </SelectItem>
                      ))}
                      <SelectItem value="none">No plant set</SelectItem>
                    </SelectContent>
                  </Select>
                )}

                <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                  {visibleProducts.map((p) => {
                    const tonnes = p.period?.quantityTonnes ?? 0;
                    const hasFile = hasEvidenceForKind(p, active.kind);
                    const checked = selectedIds.has(p.id);
                    return (
                      <label
                        key={p.id}
                        className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/40"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) => toggleProduct(p.id, v === true)}
                          className="mt-0.5"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{p.name}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {tonnes > 0
                              ? `${tonnes.toLocaleString()} t EU`
                              : "No volume yet"}
                            {p.facilityName ? ` · ${p.facilityName}` : ""}
                            {hasFile ? " · PDF attached" : ""}
                          </span>
                        </span>
                        {hasFile && (
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                            aria-label="Evidence present"
                          />
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {queue.length === 0 && (
            <p className="text-xs text-muted-foreground">
              Tip: for a year of verification, upload electricity + fuel + 2–3 precursor invoices,
              then apply each to the products that share that meter or purchase. SKU-only bills can
              still be added inside a product row.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
