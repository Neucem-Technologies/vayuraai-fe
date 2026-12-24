import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { ApiRequestError } from "@/lib/api-client";
import {
  addCbamInput,
  createCbamSupplierRequest,
  upsertCbamProductPeriod,
  type CbamCatalogueDto,
  type CbamProductDto,
} from "@/lib/cbam-api";
import { copyText } from "@/lib/form-validation";
import {
  CbamBillToInputHelper,
  type BillHelperDraft,
} from "@/components/cbam/CbamBillToInputHelper";
import { CbamProductCard } from "@/components/cbam/CbamProductCard";
import { formatCbamDefaultShort } from "@/components/cbam/cbam-product-next-action";

function errorMessage(error: unknown) {
  return error instanceof ApiRequestError ? error.message : "Something went wrong. Try again.";
}

function tPerTonne(kgPerTonne: number) {
  return (kgPerTonne / 1000).toFixed(3);
}

export function CbamSimpleProductPanel({
  product,
  orgId,
  year,
  canWrite,
  catalogue,
}: {
  product: CbamProductDto;
  orgId: string;
  year: number;
  canWrite: boolean;
  catalogue?: CbamCatalogueDto;
}) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["cbam"] });
  const savedTonnes = product.period?.quantityTonnes ?? 0;
  const hasPlantData = product.inputs.length > 0;
  const pendingSupplier = product.supplierRequests.some(
    (r) => r.status === "pending" || r.status === "submitted",
  );

  const [tonnes, setTonnes] = useState(savedTonnes > 0 ? String(savedTonnes) : "");
  const [keptDefault, setKeptDefault] = useState(false);
  const [plantOpen, setPlantOpen] = useState(hasPlantData || pendingSupplier);

  useEffect(() => {
    setTonnes(savedTonnes > 0 ? String(savedTonnes) : "");
    setPlantOpen(hasPlantData || pendingSupplier);
    setKeptDefault(false);
    setInviteLink(null);
  }, [product.id, year, savedTonnes, hasPlantData, pendingSupplier]);
  const [supplierOpen, setSupplierOpen] = useState(pendingSupplier);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [supplierName, setSupplierName] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [materialName, setMaterialName] = useState("");
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const matchingFactors = useMemo(() => {
    const all = catalogue?.referenceFactors ?? [];
    return all.filter(
      (f) => f.productKeys.includes(product.productKey) && f.routes.includes(product.route),
    );
  }, [catalogue?.referenceFactors, product.productKey, product.route]);

  const saveTonnes = useMutation({
    mutationFn: () => {
      const period = product.period;
      return upsertCbamProductPeriod(orgId, product.id, {
        reportingYear: year,
        quantityTonnes: Number(tonnes),
        status: period?.status,
        verifierName: period?.verifierName,
        verifierAccreditationNo: period?.verifierAccreditationNo,
        verificationDate: period?.verificationDate ?? null,
        scrapTonnesPerTonne: period?.scrapTonnesPerTonne ?? null,
        preConsumerScrapPct: period?.preConsumerScrapPct ?? null,
        cctsCarbonPricePaidEurPerTonne: period?.cctsCarbonPricePaidEurPerTonne ?? null,
        notes: period?.notes,
      });
    },
    onSuccess: () => {
      toast({ title: "Tonnes saved" });
      void invalidate();
    },
    onError: (err) =>
      toast({ title: "Could not save tonnes", description: errorMessage(err), variant: "destructive" }),
  });

  const addFromBill = useMutation({
    mutationFn: (draft: BillHelperDraft) =>
      addCbamInput(orgId, product.id, {
        reportingYear: year,
        inputName: draft.inputName,
        category: draft.category,
        emissionScope: draft.emissionScope,
        unit: draft.unit,
        quantityPerTonne: Number(draft.quantity),
        factorKgCo2ePerUnit: Number(draft.factor),
        sourceType: draft.sourceType,
        factorSourceLabel: draft.factorSourceLabel,
        factorRegion: draft.factorRegion,
        factorRoute: draft.factorRoute,
        evidenceNote: draft.evidenceNote,
      }),
    onSuccess: () => {
      toast({
        title: "Plant number added",
        description: "Attach the bill from Advanced if you still need the file on this line.",
      });
      void invalidate();
    },
    onError: (err) =>
      toast({
        title: "Could not add plant data",
        description: errorMessage(err),
        variant: "destructive",
      }),
  });

  const askSupplier = useMutation({
    mutationFn: () =>
      createCbamSupplierRequest(orgId, product.id, {
        reportingYear: year,
        supplierName: supplierName.trim(),
        supplierEmail: supplierEmail.trim(),
        inputName: materialName.trim(),
      }),
    onSuccess: (res) => {
      setInviteLink(res.inviteLink);
      setSupplierName("");
      setSupplierEmail("");
      setMaterialName("");
      toast({
        title: res.emailed ? "Supplier asked" : "Invite link ready",
        description: res.emailed
          ? "You can also copy the link and send it yourself."
          : "Email was not sent. Copy the link and share it.",
      });
      void invalidate();
    },
    onError: (err) =>
      toast({
        title: "Could not ask supplier",
        description: errorMessage(err),
        variant: "destructive",
      }),
  });

  const tonnesValue = Number(tonnes);
  const tonnesValid = Number.isFinite(tonnesValue) && tonnesValue > 0;
  const defaultLabel = formatCbamDefaultShort(product);
  const plantLabel = hasPlantData
    ? `${tPerTonne(product.summary.intensityKgCo2ePerTonne)} tCO₂e/t`
    : null;
  const diff = product.summary.differenceKgCo2ePerTonne;
  const supplierReady =
    supplierName.trim().length > 1 &&
    supplierEmail.includes("@") &&
    materialName.trim().length > 1;

  return (
    <div className="space-y-4 rounded-md border bg-background p-3 sm:p-4">
      <div className="space-y-2">
        <p className="text-sm font-medium">1. How many tonnes went to the EU in {year}?</p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor={`simple-tonnes-${product.id}`} className="sr-only">
              Tonnes exported to the EU
            </Label>
            <Input
              id={`simple-tonnes-${product.id}`}
              className="w-36"
              inputMode="decimal"
              placeholder="e.g. 450"
              value={tonnes}
              onChange={(e) => setTonnes(e.target.value)}
              disabled={!canWrite}
            />
          </div>
          {canWrite && (
            <Button
              type="button"
              size="sm"
              disabled={!tonnesValid || saveTonnes.isPending}
              onClick={() => saveTonnes.mutate()}
            >
              {saveTonnes.isPending ? "Saving…" : "Save tonnes"}
            </Button>
          )}
        </div>
      </div>

      {savedTonnes > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-medium">2. Number for the EU buyer</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-md border px-3 py-2">
              <p className="text-xs text-muted-foreground">EU default</p>
              <p className="mt-0.5 text-lg font-semibold">{defaultLabel ?? "Not available"}</p>
              <p className="text-[11px] text-muted-foreground">
                Use this when you do not have plant data yet.
              </p>
            </div>
            <div className="rounded-md border px-3 py-2">
              <p className="text-xs text-muted-foreground">Your plant number</p>
              <p className="mt-0.5 text-lg font-semibold">{plantLabel ?? "Not added yet"}</p>
              {hasPlantData && diff != null ? (
                <p
                  className={`text-[11px] font-medium ${
                    diff >= 0 ? "text-emerald-700" : "text-amber-700"
                  }`}
                >
                  {diff >= 0
                    ? `Lower than the default by ${tPerTonne(diff)} tCO₂e/t`
                    : `Higher than the default by ${tPerTonne(Math.abs(diff))} tCO₂e/t`}
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  Add a bill only if you have one.
                </p>
              )}
            </div>
          </div>

          {!hasPlantData && !plantOpen && !keptDefault && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setKeptDefault(true)}>
                Keep EU default
              </Button>
              {canWrite && (
                <Button type="button" size="sm" onClick={() => setPlantOpen(true)}>
                  I have plant data
                </Button>
              )}
            </div>
          )}

          {!hasPlantData && !plantOpen && keptDefault && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                This product will use the EU default. You can download the buyer pack now.
              </p>
              {canWrite && (
                <Button type="button" size="sm" variant="outline" onClick={() => setPlantOpen(true)}>
                  I have plant data
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {savedTonnes > 0 && (plantOpen || hasPlantData) && canWrite && (
        <div className="space-y-3">
          <p className="text-sm font-medium">3. Add plant data</p>
          <p className="text-xs text-muted-foreground">
            Enter the bill amount and the tonnes it covers. If one bill covers many products, use
            “Have plant bills? Upload once” above the list.
          </p>
          <CbamBillToInputHelper
            productName={product.name}
            productRoute={product.route}
            facilityCountry={product.facilityCountry || "India"}
            matchingFactors={matchingFactors}
            defaultTonnes={savedTonnes}
            defaultOpen
            busy={addFromBill.isPending}
            onApply={(draft) => addFromBill.mutate(draft)}
          />

          <div className="space-y-2">
            <button
              type="button"
              className="text-xs font-medium text-primary hover:underline"
              onClick={() => setSupplierOpen((v) => !v)}
            >
              {supplierOpen ? "Hide supplier request" : "A bought material has no number? Ask the supplier"}
            </button>
            {supplierOpen && (
              <form
                className="grid gap-2 rounded-md border p-3 sm:grid-cols-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (supplierReady) askSupplier.mutate();
                }}
              >
                <Input
                  placeholder="Supplier name"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                />
                <Input
                  type="email"
                  placeholder="Supplier email"
                  value={supplierEmail}
                  onChange={(e) => setSupplierEmail(e.target.value)}
                />
                <Input
                  placeholder="Material, e.g. pig iron"
                  value={materialName}
                  onChange={(e) => setMaterialName(e.target.value)}
                />
                <div className="sm:col-span-3">
                  <Button type="submit" size="sm" disabled={!supplierReady || askSupplier.isPending}>
                    {askSupplier.isPending ? "Sending…" : "Send supplier link"}
                  </Button>
                </div>
                {inviteLink && (
                  <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
                    <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{inviteLink}</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const ok = await copyText(inviteLink);
                        toast({
                          title: ok ? "Link copied" : "Copy failed",
                          description: ok ? undefined : inviteLink,
                          variant: ok ? "default" : "destructive",
                        });
                      }}
                    >
                      Copy link
                    </Button>
                  </div>
                )}
              </form>
            )}
            {product.supplierRequests.length > 0 && (
              <ul className="space-y-1 text-xs text-muted-foreground">
                {product.supplierRequests.map((req) => (
                  <li key={req.id}>
                    {req.supplierName} · {req.inputName} · {req.status.replace("_", " ")}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <div>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          onClick={() => setAdvancedOpen((v) => !v)}
        >
          {advancedOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          Advanced: inputs, verifier, and full supplier replies
        </button>
        {advancedOpen && (
          <div className="mt-2">
            <CbamProductCard
              product={product}
              orgId={orgId}
              year={year}
              canWrite={canWrite}
              catalogue={catalogue}
              variant="panel"
            />
          </div>
        )}
      </div>
    </div>
  );
}
