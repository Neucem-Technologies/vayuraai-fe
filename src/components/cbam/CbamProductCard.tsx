import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileUp,
  Link2,
  Pencil,
  Plus,
  Send,
  Trash2,
  Zap,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { ApiRequestError } from "@/lib/api-client";
import {
  addCbamInput,
  applyCbamSupplierRequest,
  cancelCbamSupplierRequest,
  CBAM_PRODUCT_LABEL,
  CBAM_ROUTE_OPTIONS,
  cbamEvidenceContentUrl,
  cbamSupplierEvidenceContentUrl,
  createCbamSupplierRequest,
  deleteCbamEvidence,
  deleteCbamInput,
  deleteCbamProduct,
  duplicateCbamProduct,
  linkUploadAsCbamEvidence,
  updateCbamInput,
  uploadCbamEvidence,
  upsertCbamProductPeriod,
  type CbamCatalogueDto,
  type CbamEmissionScope,
  type CbamInputCategory,
  type CbamInputDto,
  type CbamPeriodStatus,
  type CbamProductDto,
  type CbamReferenceFactorDto,
  type CbamSourceType,
} from "@/lib/cbam-api";
import { listUploads } from "@/lib/uploads-api";
import { copyText } from "@/lib/form-validation";
import {
  CbamBillToInputHelper,
  type BillHelperDraft,
} from "@/components/cbam/CbamBillToInputHelper";

const BASIS_LABEL: Record<string, string> = {
  no_data: "No data yet",
  actual_verified: "Verified actuals",
  supplier_declared: "Supplier declared",
  default: "Reference defaults",
  mixed: "Mixed sources",
};

const SOURCE_LABEL: Record<CbamSourceType, string> = {
  actual_verified: "Verified actual",
  supplier_declared: "Supplier declared",
  default: "Standard default",
};

const CATEGORY_LABEL: Record<CbamInputCategory, string> = {
  precursor: "Precursor",
  process_fuel: "Process fuel",
  electricity_grid: "Grid electricity",
  electricity_captive: "Captive electricity",
};

const PERIOD_STATUS_LABEL: Record<CbamPeriodStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  final: "Final",
};

const SUPPLIER_STATUS_LABEL: Record<string, string> = {
  pending: "Awaiting supplier",
  submitted: "Submitted",
  applied: "Applied to inputs",
  cancelled: "Cancelled",
  expired: "Expired",
};

function errorMessage(error: unknown) {
  return error instanceof ApiRequestError ? error.message : "Something went wrong. Try again.";
}

function tonnes(kgPerTonne: number) {
  return (kgPerTonne / 1000).toFixed(3);
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function defaultScopeForCategory(cat: CbamInputCategory): CbamEmissionScope {
  if (cat === "electricity_grid" || cat === "electricity_captive") {
    return "indirect_electricity";
  }
  return "direct";
}

function InputEvidenceCell({
  orgId,
  productId,
  input,
  canWrite,
}: {
  orgId: string;
  productId: string;
  input: CbamInputDto;
  canWrite: boolean;
}) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [selectedUploadId, setSelectedUploadId] = useState("");

  const uploadsQuery = useQuery({
    queryKey: ["uploads", orgId],
    queryFn: () => listUploads(orgId),
    enabled: linkOpen,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["cbam"] });

  const uploadMut = useMutation({
    mutationFn: (file: File) =>
      uploadCbamEvidence(orgId, productId, input.id, file, {
        kind: input.category === "electricity_grid" ? "electricity_bill" : "meter_log",
      }),
    onSuccess: () => {
      toast({ title: "Evidence attached" });
      void invalidate();
    },
    onError: (err) =>
      toast({ title: "Upload failed", description: errorMessage(err), variant: "destructive" }),
  });

  const linkMut = useMutation({
    mutationFn: () =>
      linkUploadAsCbamEvidence(orgId, productId, input.id, {
        documentUploadId: selectedUploadId,
        kind: "uploaded_document",
      }),
    onSuccess: () => {
      toast({ title: "Document linked as evidence" });
      setLinkOpen(false);
      setSelectedUploadId("");
      void invalidate();
    },
    onError: (err) =>
      toast({ title: "Link failed", description: errorMessage(err), variant: "destructive" }),
  });

  const delMut = useMutation({
    mutationFn: (evId: string) => deleteCbamEvidence(orgId, productId, input.id, evId),
    onSuccess: () => void invalidate(),
    onError: (err) =>
      toast({ title: "Remove failed", description: errorMessage(err), variant: "destructive" }),
  });

  return (
    <div className="space-y-1.5">
      {input.sourceType === "supplier_declared" && input.supplierName && (
        <p className="text-xs text-foreground">Supplier: {input.supplierName}</p>
      )}
      {input.evidenceNote && (
        <p className="text-xs text-muted-foreground">{input.evidenceNote}</p>
      )}
      {input.evidenceAttachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {input.evidenceAttachments.map((ev) => (
            <span
              key={ev.id}
              className="inline-flex items-center gap-1 rounded border bg-muted/40 px-2 py-0.5 text-[11px]"
            >
              <a
                href={cbamEvidenceContentUrl(orgId, ev.id)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                title={`${ev.originalFilename} (${formatBytes(ev.sizeBytes)})`}
              >
                {ev.title || ev.originalFilename}
                <ExternalLink className="h-3 w-3" />
              </a>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => delMut.mutate(ev.id)}
                  className="ml-0.5 text-muted-foreground hover:text-destructive"
                  aria-label={`Remove ${ev.originalFilename}`}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {canWrite && (
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx,.xls"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadMut.mutate(file);
              e.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={() => fileRef.current?.click()}
            disabled={uploadMut.isPending}
          >
            <FileUp className="mr-1 h-3 w-3" />
            {uploadMut.isPending ? "Uploading…" : "Attach file"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={() => setLinkOpen((v) => !v)}
          >
            <Link2 className="mr-1 h-3 w-3" />
            Link upload
          </Button>
        </div>
      )}

      {linkOpen && (
        <div className="flex flex-wrap items-center gap-1.5 rounded border bg-muted/20 p-2">
          <Select value={selectedUploadId} onValueChange={setSelectedUploadId}>
            <SelectTrigger className="h-7 w-48 text-xs">
              <SelectValue placeholder="Choose uploaded document…" />
            </SelectTrigger>
            <SelectContent>
              {(uploadsQuery.data ?? []).map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.originalFilename}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            className="h-7 px-2 text-xs"
            disabled={!selectedUploadId || linkMut.isPending}
            onClick={() => linkMut.mutate()}
          >
            Link
          </Button>
        </div>
      )}
    </div>
  );
}

export function CbamProductCard({
  product,
  orgId,
  year,
  canWrite,
  catalogue,
  variant = "full",
}: {
  product: CbamProductDto;
  orgId: string;
  year: number;
  canWrite: boolean;
  catalogue?: CbamCatalogueDto;
  /** "panel" = open under a list row; lighter header, no duplicate/remove (row owns those). */
  variant?: "full" | "panel";
}) {
  const isPanel = variant === "panel";
  const queryClient = useQueryClient();
  const s = product.summary;
  const hasData = s.inputCount > 0;
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["cbam"] });

  // ── Input form state (add or edit) ───────────────────────────────────────────
  const [editingInputId, setEditingInputId] = useState<string | null>(null);
  const [presetId, setPresetId] = useState<string>("");
  const [inputName, setInputName] = useState("");
  const [category, setCategory] = useState<CbamInputCategory>("precursor");
  const [emissionScope, setEmissionScope] = useState<CbamEmissionScope>("direct");
  const [precursorCnCode, setPrecursorCnCode] = useState("");
  const [unit, setUnit] = useState("t");
  const [quantity, setQuantity] = useState("");
  const [factor, setFactor] = useState("");
  const [sourceType, setSourceType] = useState<CbamSourceType>("actual_verified");
  const [factorSourceLabel, setFactorSourceLabel] = useState("Plant meter log");
  const [factorRegion, setFactorRegion] = useState(product.facilityCountry || "India");
  const [factorRoute, setFactorRoute] = useState(product.route);
  const [supplierName, setSupplierName] = useState("");
  const [evidenceNote, setEvidenceNote] = useState("");
  const [showAdvancedInput, setShowAdvancedInput] = useState(false);
  const [showManualInput, setShowManualInput] = useState(false);

  // ── Period & verification state ──────────────────────────────────────────────
  const [quantityTonnes, setQuantityTonnes] = useState(
    product.period ? String(product.period.quantityTonnes) : "",
  );
  const [periodStatus, setPeriodStatus] = useState<CbamPeriodStatus>(
    product.period?.status ?? "draft",
  );
  const [verifierName, setVerifierName] = useState(product.period?.verifierName ?? "");
  const [verifierAccNo, setVerifierAccNo] = useState(
    product.period?.verifierAccreditationNo ?? "",
  );
  const [verificationDate, setVerificationDate] = useState(
    product.period?.verificationDate ?? "",
  );
  const [scrapTonnes, setScrapTonnes] = useState(
    product.period?.scrapTonnesPerTonne !== null &&
      product.period?.scrapTonnesPerTonne !== undefined
      ? String(product.period.scrapTonnesPerTonne)
      : "",
  );
  const [preConsumerScrapPct, setPreConsumerScrapPct] = useState(
    product.period?.preConsumerScrapPct !== null &&
      product.period?.preConsumerScrapPct !== undefined
      ? String(product.period.preConsumerScrapPct)
      : "",
  );
  const [cctsPrice, setCctsPrice] = useState(
    product.period?.cctsCarbonPricePaidEurPerTonne !== null &&
      product.period?.cctsCarbonPricePaidEurPerTonne !== undefined
      ? String(product.period.cctsCarbonPricePaidEurPerTonne)
      : "",
  );
  const [periodNotes, setPeriodNotes] = useState(product.period?.notes ?? "");

  useEffect(() => {
    setQuantityTonnes(product.period ? String(product.period.quantityTonnes) : "");
    setPeriodStatus(product.period?.status ?? "draft");
    setVerifierName(product.period?.verifierName ?? "");
    setVerifierAccNo(product.period?.verifierAccreditationNo ?? "");
    setVerificationDate(product.period?.verificationDate ?? "");
    setScrapTonnes(
      product.period?.scrapTonnesPerTonne !== null &&
        product.period?.scrapTonnesPerTonne !== undefined
        ? String(product.period.scrapTonnesPerTonne)
        : "",
    );
    setPreConsumerScrapPct(
      product.period?.preConsumerScrapPct !== null &&
        product.period?.preConsumerScrapPct !== undefined
        ? String(product.period.preConsumerScrapPct)
        : "",
    );
    setCctsPrice(
      product.period?.cctsCarbonPricePaidEurPerTonne !== null &&
        product.period?.cctsCarbonPricePaidEurPerTonne !== undefined
        ? String(product.period.cctsCarbonPricePaidEurPerTonne)
        : "",
    );
    setPeriodNotes(product.period?.notes ?? "");
  }, [product.id, year, product.period]);

  // ── Supplier connect state ───────────────────────────────────────────────────
  const [reqSupplierName, setReqSupplierName] = useState("");
  const [reqSupplierEmail, setReqSupplierEmail] = useState("");
  const [reqInputName, setReqInputName] = useState("");
  const [reqCnCode, setReqCnCode] = useState("");
  const [reqUnit, setReqUnit] = useState("t");
  const [reqQty, setReqQty] = useState("");
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);

  const matchingFactors = useMemo(() => {
    const all = catalogue?.referenceFactors ?? [];
    return all.filter(
      (f) => f.productKeys.includes(product.productKey) && f.routes.includes(product.route),
    );
  }, [catalogue?.referenceFactors, product.productKey, product.route]);

  const applyPreset = (id: string) => {
    setPresetId(id);
    const f: CbamReferenceFactorDto | undefined = (catalogue?.referenceFactors ?? []).find(
      (item) => item.id === id,
    );
    if (!f) return;
    setInputName(f.name);
    setCategory(f.category);
    setEmissionScope(f.emissionScope);
    setPrecursorCnCode(f.precursorCnCode);
    setUnit(f.unit);
    setFactor(String(f.factorKgCo2ePerUnit));
    setSourceType(f.flag === "default" ? "default" : "actual_verified");
    setFactorSourceLabel(f.source);
    setFactorRegion(f.region);
    setFactorRoute(f.routes.join(", "));
    if (f.flag === "actual" && !evidenceNote) setEvidenceNote(f.note);
  };

  const resetInputForm = () => {
    setEditingInputId(null);
    setPresetId("");
    setInputName("");
    setCategory("precursor");
    setEmissionScope("direct");
    setPrecursorCnCode("");
    setUnit("t");
    setQuantity("");
    setFactor("");
    setSourceType("actual_verified");
    setFactorSourceLabel("Plant meter log");
    setFactorRegion(product.facilityCountry || "India");
    setFactorRoute(product.route);
    setSupplierName("");
    setEvidenceNote("");
    setShowAdvancedInput(false);
    setShowManualInput(false);
  };

  const startEditInput = (inp: CbamInputDto) => {
    setEditingInputId(inp.id);
    setPresetId("");
    setInputName(inp.inputName);
    setCategory(inp.category);
    setEmissionScope(inp.emissionScope);
    setPrecursorCnCode(inp.precursorCnCode);
    setUnit(inp.unit);
    setQuantity(String(inp.quantityPerTonne));
    setFactor(String(inp.factorKgCo2ePerUnit));
    setSourceType(inp.sourceType);
    setFactorSourceLabel(inp.factorSourceLabel);
    setFactorRegion(inp.factorRegion);
    setFactorRoute(inp.factorRoute);
    setSupplierName(inp.supplierName);
    setEvidenceNote(inp.evidenceNote);
    setShowAdvancedInput(true);
    setShowManualInput(true);
  };

  const addFromBillMut = useMutation({
    mutationFn: async (draft: BillHelperDraft) => {
      await addCbamInput(orgId, product.id, {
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
      });
    },
    onSuccess: () => {
      toast({
        title: "Input added from bill",
        description: "Attach the PDF on the new line as evidence.",
      });
      resetInputForm();
      void invalidate();
    },
    onError: (err) =>
      toast({
        title: "Could not add input from bill",
        description: errorMessage(err),
        variant: "destructive",
      }),
  });

  const saveInputMut = useMutation({
    mutationFn: async () => {
      const payload = {
        inputName: inputName.trim(),
        category,
        emissionScope,
        precursorCnCode: precursorCnCode.trim() || undefined,
        unit: unit.trim(),
        quantityPerTonne: Number(quantity),
        factorKgCo2ePerUnit: Number(factor),
        sourceType,
        factorSourceLabel: factorSourceLabel.trim() || undefined,
        factorRegion: factorRegion.trim() || undefined,
        factorRoute: factorRoute.trim() || undefined,
        supplierName: sourceType === "supplier_declared" ? supplierName.trim() : undefined,
        evidenceNote:
          sourceType === "actual_verified" || evidenceNote.trim()
            ? evidenceNote.trim()
            : undefined,
      };
      if (editingInputId) {
        await updateCbamInput(orgId, product.id, editingInputId, payload);
      } else {
        await addCbamInput(orgId, product.id, { reportingYear: year, ...payload });
      }
    },
    onSuccess: () => {
      toast({ title: editingInputId ? "Input updated" : "Input added" });
      resetInputForm();
      void invalidate();
    },
    onError: (err) =>
      toast({
        title: editingInputId ? "Could not update input" : "Could not add input",
        description: errorMessage(err),
        variant: "destructive",
      }),
  });

  const removeInputMut = useMutation({
    mutationFn: (inputId: string) => deleteCbamInput(orgId, product.id, inputId),
    onSuccess: () => void invalidate(),
    onError: (err) =>
      toast({ title: "Could not delete input", description: errorMessage(err), variant: "destructive" }),
  });

  const removeProductMut = useMutation({
    mutationFn: () => deleteCbamProduct(orgId, product.id),
    onSuccess: () => {
      toast({ title: "Product removed" });
      void invalidate();
    },
    onError: (err) =>
      toast({ title: "Could not remove product", description: errorMessage(err), variant: "destructive" }),
  });

  const duplicateProductMut = useMutation({
    mutationFn: () =>
      duplicateCbamProduct(orgId, product.id, {
        reportingYear: year,
        copyInputs: true,
      }),
    onSuccess: (created) => {
      toast({
        title: "Product duplicated",
        description: `Created “${created.name}” with ${year} inputs copied. Set export volume on the new card.`,
      });
      void invalidate();
    },
    onError: (err) =>
      toast({
        title: "Could not duplicate",
        description: errorMessage(err),
        variant: "destructive",
      }),
  });

  const savePeriodMut = useMutation({
    mutationFn: () =>
      upsertCbamProductPeriod(orgId, product.id, {
        reportingYear: year,
        quantityTonnes: quantityTonnes.trim() === "" ? 0 : Number(quantityTonnes),
        status: periodStatus,
        verifierName: verifierName.trim(),
        verifierAccreditationNo: verifierAccNo.trim(),
        verificationDate: verificationDate.trim() || null,
        scrapTonnesPerTonne: scrapTonnes.trim() === "" ? null : Number(scrapTonnes),
        preConsumerScrapPct:
          preConsumerScrapPct.trim() === "" ? null : Number(preConsumerScrapPct),
        cctsCarbonPricePaidEurPerTonne: cctsPrice.trim() === "" ? null : Number(cctsPrice),
        notes: periodNotes.trim(),
      }),
    onSuccess: () => {
      toast({ title: "Volume and verification details saved" });
      void invalidate();
    },
    onError: (err) =>
      toast({ title: "Could not save period", description: errorMessage(err), variant: "destructive" }),
  });

  const sendSupplierMut = useMutation({
    mutationFn: () =>
      createCbamSupplierRequest(orgId, product.id, {
        reportingYear: year,
        supplierName: reqSupplierName.trim(),
        supplierEmail: reqSupplierEmail.trim(),
        inputName: reqInputName.trim(),
        precursorCnCode: reqCnCode.trim() || undefined,
        unit: reqUnit.trim() || "t",
        quantityPerTonne: reqQty.trim() ? Number(reqQty) : undefined,
      }),
    onSuccess: (res) => {
      setLastInviteLink(res.inviteLink);
      setReqSupplierName("");
      setReqSupplierEmail("");
      setReqInputName("");
      setReqCnCode("");
      setReqQty("");
      toast({
        title: res.emailed ? "Supplier invite emailed" : "Supplier invite created",
        description: res.emailed
          ? "You can also copy the invite link below."
          : "SMTP is not configured locally — share the generated link with your supplier.",
      });
      void invalidate();
    },
    onError: (err) =>
      toast({ title: "Could not create request", description: errorMessage(err), variant: "destructive" }),
  });

  const applyRequestMut = useMutation({
    mutationFn: ({ id, markAsVerified }: { id: string; markAsVerified: boolean }) =>
      applyCbamSupplierRequest(orgId, id, { markAsVerified }),
    onSuccess: () => {
      toast({ title: "Supplier emissions applied to product inputs" });
      void invalidate();
    },
    onError: (err) =>
      toast({ title: "Could not apply submission", description: errorMessage(err), variant: "destructive" }),
  });

  const cancelRequestMut = useMutation({
    mutationFn: (id: string) => cancelCbamSupplierRequest(orgId, id),
    onSuccess: () => void invalidate(),
    onError: (err) =>
      toast({ title: "Could not cancel request", description: errorMessage(err), variant: "destructive" }),
  });

  const numbersValid =
    quantity !== "" &&
    Number.isFinite(Number(quantity)) &&
    Number(quantity) >= 0 &&
    factor !== "" &&
    Number.isFinite(Number(factor)) &&
    Number(factor) >= 0;
  const genericFactorBlocked =
    /steel[_\s-]*virgin|alumin(?:i)?um[_\s-]*virgin/i.test(factorSourceLabel) ||
    /steel[_\s-]*virgin|alumin(?:i)?um[_\s-]*virgin/i.test(inputName);
  const inputFormValid =
    inputName.trim().length >= 2 &&
    unit.trim().length > 0 &&
    numbersValid &&
    !genericFactorBlocked &&
    (sourceType === "actual_verified"
      ? evidenceNote.trim().length > 0
      : sourceType === "supplier_declared"
        ? supplierName.trim().length > 0
        : factorSourceLabel.trim().length > 0);

  const totalBySource =
    s.intensityBySource.actual_verified +
    s.intensityBySource.supplier_declared +
    s.intensityBySource.default;
  const pctVerified = totalBySource > 0 ? (s.intensityBySource.actual_verified / totalBySource) * 100 : 0;
  const pctSupplier = totalBySource > 0 ? (s.intensityBySource.supplier_declared / totalBySource) * 100 : 0;
  const pctDefault = totalBySource > 0 ? (s.intensityBySource.default / totalBySource) * 100 : 0;

  return (
    <Card className={isPanel ? "rounded-none border-0 border-t shadow-none" : undefined}>
      {!isPanel && (
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0 pb-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base">{product.name}</CardTitle>
              <Badge variant="outline" className="font-mono text-xs">
                CN {product.cnCode}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                {PERIOD_STATUS_LABEL[product.period?.status ?? "draft"]}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {[
                CBAM_PRODUCT_LABEL[product.productKey],
                product.productType,
                CBAM_ROUTE_OPTIONS[product.productKey]?.find((r) => r.value === product.route)
                  ?.label ??
                  product.routeLabel ??
                  product.route,
                product.facilityName
                  ? `${product.facilityName} (${product.facilityCountry || "India"})`
                  : product.facilityCountry || "India",
                product.period && product.period.quantityTonnes > 0
                  ? `${product.period.quantityTonnes.toLocaleString()} t exported (${year})`
                  : null,
              ]
                .filter((part): part is string => Boolean(part && String(part).trim()))
                .join(" · ")}
            </p>
          </div>
          {canWrite && (
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => duplicateProductMut.mutate()}
                disabled={duplicateProductMut.isPending}
              >
                <Copy className="mr-1 h-4 w-4" />
                {duplicateProductMut.isPending ? "Copying…" : "Duplicate"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (
                    window.confirm(
                      `Remove “${product.name}” and its ${year} CBAM inputs, evidence links, and supplier requests?`,
                    )
                  ) {
                    removeProductMut.mutate();
                  }
                }}
                disabled={removeProductMut.isPending}
                aria-label={`Remove ${product.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}
        </CardHeader>
      )}

      <CardContent className={`space-y-5 ${isPanel ? "pt-4" : ""}`}>
        {isPanel ? (
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-md border bg-background px-3 py-2 text-sm">
            <p>
              <span className="text-muted-foreground">Intensity </span>
              <strong>
                {hasData ? `${tonnes(s.intensityKgCo2ePerTonne)} tCO₂e/t` : "EU default for now"}
              </strong>
              {hasData && (
                <span className="text-xs text-muted-foreground">
                  {" "}
                  (direct {tonnes(s.directKgCo2ePerTonne)} + ind.{" "}
                  {tonnes(s.precursorIndirectKgCo2ePerTonne)})
                </span>
              )}
            </p>
            {s.defaults.intensityKgCo2ePerTonne !== null && (
              <p className="text-xs text-muted-foreground">
                EU default {tonnes(s.defaults.intensityKgCo2ePerTonne)} tCO₂e/t (+
                {Math.round((s.defaults.markup ?? 0) * 100)}%)
                {s.differenceKgCo2ePerTonne !== null && hasData
                  ? s.differenceKgCo2ePerTonne >= 0
                    ? ` · saves ${tonnes(s.differenceKgCo2ePerTonne)}/t`
                    : ` · ${tonnes(Math.abs(s.differenceKgCo2ePerTonne))}/t above default`
                  : ""}
              </p>
            )}
            <Badge variant="secondary" className="text-[10px]">
              {BASIS_LABEL[s.dataBasis] ?? s.dataBasis}
            </Badge>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">CBAM embedded intensity</p>
              <p className="mt-1 text-xl font-semibold">
                {hasData ? `${tonnes(s.intensityKgCo2ePerTonne)} tCO₂e/t` : "—"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Direct {tonnes(s.directKgCo2ePerTonne)} + Precursor ind.{" "}
                {tonnes(s.precursorIndirectKgCo2ePerTonne)}
              </p>
            </div>

            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">Facility electricity</p>
              <p className="mt-1 text-xl font-semibold">
                {s.facilityElectricityKgCo2ePerTonne > 0
                  ? `${tonnes(s.facilityElectricityKgCo2ePerTonne)} tCO₂e/t`
                  : "0.000 tCO₂e/t"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {s.electricityExcludedByAnnexII
                  ? "Excluded from CBAM scope (Annex II info)"
                  : "Included in CBAM scope (CN 2601 12 00)"}
              </p>
            </div>

            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">Data basis & source split</p>
              <div className="mt-1 flex items-center gap-2">
                <Badge variant="secondary">{BASIS_LABEL[s.dataBasis] ?? s.dataBasis}</Badge>
              </div>
              {totalBySource > 0 && (
                <>
                  <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div className="bg-emerald-600" style={{ width: `${pctVerified}%` }} />
                    <div className="bg-amber-500" style={{ width: `${pctSupplier}%` }} />
                    <div className="bg-slate-400" style={{ width: `${pctDefault}%` }} />
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {pctVerified.toFixed(0)}% verified · {pctSupplier.toFixed(0)}% supplier ·{" "}
                    {pctDefault.toFixed(0)}% default
                  </p>
                </>
              )}
            </div>

            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">
                EU Default ({year}, +{Math.round((s.defaults.markup ?? 0) * 100)}%)
              </p>
              <p className="mt-1 text-xl font-semibold">
                {s.defaults.intensityKgCo2ePerTonne !== null
                  ? `${tonnes(s.defaults.intensityKgCo2ePerTonne)} tCO₂e/t`
                  : "—"}
              </p>
              {s.differenceKgCo2ePerTonne !== null && hasData ? (
                <p
                  className={`mt-0.5 text-[11px] font-medium ${
                    s.differenceKgCo2ePerTonne >= 0 ? "text-emerald-700" : "text-amber-700"
                  }`}
                >
                  {s.differenceKgCo2ePerTonne >= 0 ? "Saves " : "Exceeds default by "}
                  {tonnes(Math.abs(s.differenceKgCo2ePerTonne))} tCO₂e/t
                  {s.annual.differenceTco2e !== null
                    ? ` (${Math.abs(s.annual.differenceTco2e).toFixed(1)} tCO₂e/yr)`
                    : ""}
                </p>
              ) : (
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {s.defaults.countryApplied ?? "IR (EU) 2026/1740"}
                  {s.defaults.fallbackApplied ? " (fallback)" : ""}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Legal Fallback Notice */}
        {s.defaults.fallbackReason && (
          <p className="rounded border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            {s.defaults.fallbackReason}
          </p>
        )}

        {/* Data Gaps Callout */}
        {s.dataGaps.totalGapCount > 0 && (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle className="text-xs font-semibold">
              {s.dataGaps.totalGapCount} data & verification gap
              {s.dataGaps.totalGapCount === 1 ? "" : "s"} for {year}
            </AlertTitle>
            <AlertDescription className="text-xs">
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {s.dataGaps.missingExportQuantity && (
                  <li>Record EU exported volume (tonnes) in the Volume &amp; Verification tab.</li>
                )}
                {s.dataGaps.missingInputs && (
                  <li>Add precursors, process fuels, or plant electricity inputs.</li>
                )}
                {s.dataGaps.defaultInputs.length > 0 && (
                  <li>
                    Replace {s.dataGaps.defaultInputs.length} default-rated input(s) (
                    {s.dataGaps.defaultInputs.map((d) => d.inputName).join(", ")}) with plant or
                    supplier actuals.
                  </li>
                )}
                {s.dataGaps.unverifiedSupplierInputs.length > 0 && (
                  <li>
                    Collect third-party verification for {s.dataGaps.unverifiedSupplierInputs.length}{" "}
                    supplier-declared line(s).
                  </li>
                )}
                {s.dataGaps.actualsMissingEvidence.length > 0 && (
                  <li>
                    Attach supporting PDF/image evidence to{" "}
                    {s.dataGaps.actualsMissingEvidence.map((a) => a.inputName).join(", ")}.
                  </li>
                )}
                {s.dataGaps.pendingSupplierRequests.length > 0 && (
                  <li>
                    {s.dataGaps.pendingSupplierRequests.length} supplier connect request(s) awaiting
                    response or apply.
                  </li>
                )}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {/* Product Sub-Views */}
        <Tabs defaultValue="inputs" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="inputs">
              Inputs &amp; Evidence ({product.inputs.length})
            </TabsTrigger>
            <TabsTrigger value="period">Volume &amp; Verification</TabsTrigger>
            <TabsTrigger value="suppliers">
              Supplier Connect ({product.supplierRequests.length})
            </TabsTrigger>
          </TabsList>

          {/* ── Tab 1: Inputs, CBAM Factor Presets & Evidence ── */}
          <TabsContent value="inputs" className="space-y-4 pt-3">
            {product.inputs.length === 0 && (
              <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                No input lines for {year} yet.
                {canWrite
                  ? " Add a precursor, process fuel, or electricity line below — or invite a supplier."
                  : ""}
              </p>
            )}
            {product.inputs.length > 0 && (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="p-2.5 font-medium">Input / Energy</th>
                      <th className="p-2.5 font-medium">Qty / t</th>
                      <th className="p-2.5 font-medium">Factor &amp; Provenance</th>
                      <th className="p-2.5 font-medium">Contribution</th>
                      <th className="p-2.5 font-medium">Evidence / Supplier</th>
                      <th className="p-2.5 text-right font-medium" />
                    </tr>
                  </thead>
                  <tbody>
                    {product.inputs.map((inp) => {
                      const contrib = inp.quantityPerTonne * inp.factorKgCo2ePerUnit;
                      const isInfoElec =
                        inp.emissionScope === "indirect_electricity" && s.electricityExcludedByAnnexII;
                      return (
                        <tr key={inp.id} className="border-t align-top">
                          <td className="p-2.5">
                            <p className="font-medium">{inp.inputName}</p>
                            <div className="mt-1 flex flex-wrap gap-1">
                              <Badge variant="outline" className="text-[10px]">
                                {CATEGORY_LABEL[inp.category]}
                              </Badge>
                              {isInfoElec && (
                                <Badge variant="secondary" className="text-[10px]">
                                  Annex II info only
                                </Badge>
                              )}
                              {inp.precursorCnCode && (
                                <Badge variant="outline" className="font-mono text-[10px]">
                                  CN {inp.precursorCnCode}
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="p-2.5 whitespace-nowrap">
                            {inp.quantityPerTonne} {inp.unit}
                          </td>
                          <td className="p-2.5">
                            <p className="font-medium">{inp.factorKgCo2ePerUnit} kgCO₂e/{inp.unit}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <Badge
                                variant={inp.sourceType === "actual_verified" ? "default" : "secondary"}
                                className="text-[10px]"
                              >
                                {SOURCE_LABEL[inp.sourceType]}
                              </Badge>
                              {inp.factorRegion && (
                                <span className="text-[11px] text-muted-foreground">
                                  {inp.factorRegion}
                                </span>
                              )}
                            </div>
                            {inp.factorSourceLabel && (
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {inp.factorSourceLabel}
                                {inp.factorRoute ? ` · ${inp.factorRoute}` : ""}
                              </p>
                            )}
                          </td>
                          <td className="p-2.5 whitespace-nowrap font-medium">
                            {contrib.toFixed(1)} kgCO₂e/t
                          </td>
                          <td className="p-2.5">
                            <InputEvidenceCell
                              orgId={orgId}
                              productId={product.id}
                              input={inp}
                              canWrite={canWrite}
                            />
                          </td>
                          <td className="p-2.5 text-right whitespace-nowrap">
                            {canWrite && (
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => startEditInput(inp)}
                                  aria-label={`Edit ${inp.inputName}`}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Remove “${inp.inputName}” from this product?`,
                                      )
                                    ) {
                                      removeInputMut.mutate(inp.id);
                                    }
                                  }}
                                  disabled={removeInputMut.isPending}
                                  aria-label={`Remove ${inp.inputName}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {canWrite && (
              <div className="space-y-3">
                {!editingInputId && (
                  <CbamBillToInputHelper
                    productName={product.name}
                    productRoute={product.route}
                    facilityCountry={product.facilityCountry || "India"}
                    matchingFactors={matchingFactors}
                    defaultTonnes={product.period?.quantityTonnes ?? null}
                    defaultOpen={product.inputs.length === 0}
                    busy={addFromBillMut.isPending}
                    onApply={(draft) => addFromBillMut.mutate(draft)}
                  />
                )}

                {!editingInputId && !showManualInput && (
                  <button
                    type="button"
                    className="text-xs font-medium text-primary hover:underline"
                    onClick={() => setShowManualInput(true)}
                  >
                    Or enter a line yourself (no bill maths)
                  </button>
                )}

                {(editingInputId || showManualInput) && (
                <form
                  className="space-y-3 rounded-md border bg-muted/20 p-3.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (inputFormValid) saveInputMut.mutate();
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {editingInputId
                        ? "Update this line"
                        : "Add what went into this product"}
                    </p>
                    <div className="flex items-center gap-1">
                      {editingInputId && (
                        <Button type="button" variant="ghost" size="sm" onClick={resetInputForm}>
                          Cancel edit
                        </Button>
                      )}
                      {!editingInputId && showManualInput && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            resetInputForm();
                            setShowManualInput(false);
                          }}
                        >
                          Hide
                        </Button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Pick a ready-made option, then enter how much you used per tonne — the CO₂
                    factor comes with the option.
                  </p>

                  {!editingInputId && matchingFactors.length > 0 && (
                    <div className="space-y-1.5">
                      <Label className="flex items-center gap-1.5 text-xs">
                        <Zap className="h-3.5 w-3.5 text-primary" />
                        Ready-made option (recommended)
                      </Label>
                      <Select value={presetId} onValueChange={applyPreset}>
                        <SelectTrigger className="bg-background">
                          <SelectValue placeholder="e.g. Grid electricity, DRI, pig iron, coke…" />
                        </SelectTrigger>
                        <SelectContent>
                          {matchingFactors.map((f) => (
                            <SelectItem key={f.id} value={f.id}>
                              {f.name} — {f.factorKgCo2ePerUnit} kgCO₂e/{f.unit}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor={`in-name-${product.id}`}>What did you use? *</Label>
                      <Input
                        id={`in-name-${product.id}`}
                        placeholder="e.g. Hot metal, DRI, Grid electricity"
                        value={inputName}
                        onChange={(e) => setInputName(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor={`in-qty-${product.id}`}>
                        How much per tonne of {product.name}? *
                      </Label>
                      <Input
                        id={`in-qty-${product.id}`}
                        inputMode="decimal"
                        placeholder="e.g. 0.95 or 355 (kWh)"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor={`in-unit-${product.id}`}>Unit *</Label>
                      <Input
                        id={`in-unit-${product.id}`}
                        placeholder="t, kWh, kg, L"
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                      />
                    </div>

                    {sourceType === "supplier_declared" ? (
                      <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                        <Label htmlFor={`in-supplier-${product.id}`}>Supplier name *</Label>
                        <Input
                          id={`in-supplier-${product.id}`}
                          placeholder="e.g. Raipur Sponge Iron Pvt Ltd"
                          value={supplierName}
                          onChange={(e) => setSupplierName(e.target.value)}
                        />
                      </div>
                    ) : (
                      <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                        <Label htmlFor={`in-evidence-${product.id}`}>
                          {sourceType === "actual_verified"
                            ? "Where does this number come from? (bill / meter) *"
                            : "Short note on this default"}
                        </Label>
                        <Input
                          id={`in-evidence-${product.id}`}
                          placeholder="e.g. MSEB Mar 2026 bill, plant meter Q1"
                          value={evidenceNote}
                          onChange={(e) => setEvidenceNote(e.target.value)}
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="text-xs font-medium text-primary hover:underline"
                    onClick={() => setShowAdvancedInput((v) => !v)}
                  >
                    {showAdvancedInput
                      ? "Hide expert fields (category, factor, source)"
                      : "Show expert fields (category, factor, source)"}
                  </button>

                  {showAdvancedInput && (
                    <div className="grid gap-3 rounded-md border bg-background/60 p-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="space-y-1.5">
                        <Label>Category *</Label>
                        <Select
                          value={category}
                          onValueChange={(v) => {
                            const nextCat = v as CbamInputCategory;
                            setCategory(nextCat);
                            setEmissionScope(defaultScopeForCategory(nextCat));
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="precursor">Bought material (precursor)</SelectItem>
                            <SelectItem value="process_fuel">Fuel / reducing agent</SelectItem>
                            <SelectItem value="electricity_grid">Grid electricity</SelectItem>
                            <SelectItem value="electricity_captive">Captive electricity</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor={`in-factor-${product.id}`}>
                          CO₂ factor (kgCO₂e per unit) *
                        </Label>
                        <Input
                          id={`in-factor-${product.id}`}
                          inputMode="decimal"
                          placeholder="Filled by ready-made option"
                          value={factor}
                          onChange={(e) => setFactor(e.target.value)}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label>Where the number came from *</Label>
                        <Select
                          value={sourceType}
                          onValueChange={(v) => setSourceType(v as CbamSourceType)}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="actual_verified">From our plant / bills</SelectItem>
                            <SelectItem value="supplier_declared">From a supplier</SelectItem>
                            <SelectItem value="default">Standard default</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor={`in-src-${product.id}`}>Factor source label *</Label>
                        <Input
                          id={`in-src-${product.id}`}
                          placeholder="e.g. CEA v21.0"
                          value={factorSourceLabel}
                          onChange={(e) => setFactorSourceLabel(e.target.value)}
                        />
                      </div>

                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor={`in-reg-${product.id}`}>Region / Route</Label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <Input
                            id={`in-reg-${product.id}`}
                            placeholder="India"
                            value={factorRegion}
                            onChange={(e) => setFactorRegion(e.target.value)}
                          />
                          <Input
                            placeholder={product.route}
                            value={factorRoute}
                            onChange={(e) => setFactorRoute(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {!showAdvancedInput && factor && (
                    <p className="text-xs text-muted-foreground">
                      Using factor <strong>{factor} kgCO₂e/{unit || "unit"}</strong>
                      {factorSourceLabel ? ` (${factorSourceLabel})` : ""}. Open expert fields only if
                      you need to change it.
                    </p>
                  )}

                  {genericFactorBlocked && (
                    <p className="text-xs text-destructive">
                      Generic DEFRA corporate factors (steel_virgin, aluminum_virgin) cannot be used in
                      CBAM.
                    </p>
                  )}

                  <Button type="submit" size="sm" disabled={!inputFormValid || saveInputMut.isPending}>
                    <Plus className="mr-1 h-4 w-4" />
                    {saveInputMut.isPending
                      ? "Saving…"
                      : editingInputId
                        ? "Save changes"
                        : "Add input"}
                  </Button>
                </form>
                )}
              </div>
            )}
          </TabsContent>

          {/* ── Tab 2: Export Volume, Annex IV Scrap/CCTS & Verifier ── */}
          <TabsContent value="period" className="pt-3">
            <form
              className="space-y-4 rounded-md border p-4"
              onSubmit={(e) => {
                e.preventDefault();
                savePeriodMut.mutate();
              }}
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor={`per-qty-${product.id}`}>
                    Exported quantity to EU ({year}, tonnes)
                  </Label>
                  <Input
                    id={`per-qty-${product.id}`}
                    inputMode="decimal"
                    placeholder="e.g. 450"
                    value={quantityTonnes}
                    onChange={(e) => setQuantityTonnes(e.target.value)}
                    disabled={!canWrite}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Verification workflow status</Label>
                  <Select
                    value={periodStatus}
                    onValueChange={(v) => setPeriodStatus(v as CbamPeriodStatus)}
                    disabled={!canWrite}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="in_review">In review</SelectItem>
                      <SelectItem value="final">Final (verified)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`per-date-${product.id}`}>Verification date</Label>
                  <Input
                    id={`per-date-${product.id}`}
                    type="date"
                    value={verificationDate}
                    onChange={(e) => setVerificationDate(e.target.value)}
                    disabled={!canWrite}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={`per-ver-${product.id}`}>EU-accredited verifier name</Label>
                  <Input
                    id={`per-ver-${product.id}`}
                    placeholder="e.g. TUV India / Bureau Veritas"
                    value={verifierName}
                    onChange={(e) => setVerifierName(e.target.value)}
                    disabled={!canWrite}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`per-acc-${product.id}`}>Verifier accreditation no.</Label>
                  <Input
                    id={`per-acc-${product.id}`}
                    placeholder="e.g. NABCB / DAkkS ID"
                    value={verifierAccNo}
                    onChange={(e) => setVerifierAccNo(e.target.value)}
                    disabled={!canWrite}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`per-scrap-${product.id}`}>Scrap input (t / t product)</Label>
                  <Input
                    id={`per-scrap-${product.id}`}
                    inputMode="decimal"
                    placeholder="Annex IV qualifying parameter"
                    value={scrapTonnes}
                    onChange={(e) => setScrapTonnes(e.target.value)}
                    disabled={!canWrite}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`per-prescrap-${product.id}`}>Pre-consumer scrap share (%)</Label>
                  <Input
                    id={`per-prescrap-${product.id}`}
                    inputMode="decimal"
                    placeholder="0–100"
                    value={preConsumerScrapPct}
                    onChange={(e) => setPreConsumerScrapPct(e.target.value)}
                    disabled={!canWrite}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor={`per-ccts-${product.id}`}>
                    CCTS certified carbon price paid (EUR/t, optional)
                  </Label>
                  <Input
                    id={`per-ccts-${product.id}`}
                    inputMode="decimal"
                    placeholder="Leave blank unless CCTS certificates surrendered (IR 2026/2498)"
                    value={cctsPrice}
                    onChange={(e) => setCctsPrice(e.target.value)}
                    disabled={!canWrite}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`per-notes-${product.id}`}>Notes for EU importer / verifier</Label>
                <Textarea
                  id={`per-notes-${product.id}`}
                  rows={2}
                  value={periodNotes}
                  onChange={(e) => setPeriodNotes(e.target.value)}
                  disabled={!canWrite}
                />
              </div>

              {canWrite && (
                <Button type="submit" size="sm" disabled={savePeriodMut.isPending}>
                  {savePeriodMut.isPending ? "Saving…" : "Save volume & verification"}
                </Button>
              )}
            </form>
          </TabsContent>

          {/* ── Tab 3: Supplier Connect ── */}
          <TabsContent value="suppliers" className="space-y-4 pt-3">
            {canWrite && (
              <form
                className="space-y-3 rounded-md border bg-muted/20 p-3.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  sendSupplierMut.mutate();
                }}
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Request actual emissions from an upstream precursor supplier
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Supplier company *</Label>
                    <Input
                      placeholder="e.g. Raipur Pig Iron Ltd"
                      value={reqSupplierName}
                      onChange={(e) => setReqSupplierName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Supplier email *</Label>
                    <Input
                      type="email"
                      placeholder="sustainability@supplier.in"
                      value={reqSupplierEmail}
                      onChange={(e) => setReqSupplierEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Precursor / input name *</Label>
                    <Input
                      placeholder="e.g. Sponge iron (DRI)"
                      value={reqInputName}
                      onChange={(e) => setReqInputName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Precursor CN code</Label>
                    <Input
                      placeholder="e.g. 7203"
                      value={reqCnCode}
                      onChange={(e) => setReqCnCode(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Unit</Label>
                    <Input value={reqUnit} onChange={(e) => setReqUnit(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Usage per tonne of {product.name}</Label>
                    <Input
                      inputMode="decimal"
                      placeholder="e.g. 0.45"
                      value={reqQty}
                      onChange={(e) => setReqQty(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    reqSupplierName.trim().length < 2 ||
                    !reqSupplierEmail.includes("@") ||
                    reqInputName.trim().length < 2 ||
                    sendSupplierMut.isPending
                  }
                >
                  <Send className="mr-1 h-3.5 w-3.5" />
                  {sendSupplierMut.isPending ? "Sending…" : "Send supplier request"}
                </Button>

                {lastInviteLink && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded border bg-background p-2 text-xs">
                    <span className="truncate font-mono text-muted-foreground">
                      {lastInviteLink}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7"
                      onClick={async () => {
                        const ok = await copyText(lastInviteLink);
                        toast(
                          ok
                            ? { title: "Supplier link copied" }
                            : {
                                title: "Could not copy",
                                description: "Select the link above and copy it manually.",
                                variant: "destructive",
                              },
                        );
                      }}
                    >
                      <Copy className="mr-1 h-3 w-3" />
                      Copy link
                    </Button>
                  </div>
                )}
              </form>
            )}

            {product.supplierRequests.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No supplier data requests sent for {year} yet.
              </p>
            ) : (
              <div className="space-y-2">
                {product.supplierRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{req.supplierName}</span>
                        <Badge variant={req.status === "submitted" ? "default" : "secondary"}>
                          {SUPPLIER_STATUS_LABEL[req.status] ?? req.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {req.inputName}
                        {req.precursorCnCode ? ` (CN ${req.precursorCnCode})` : ""} ·{" "}
                        {req.supplierEmail}
                      </p>
                      {req.status === "submitted" &&
                        req.submittedDirectKgCo2ePerUnit === null && (
                          <p className="text-xs text-amber-700 dark:text-amber-400">
                            Supplier replied without a kgCO₂e number
                            {req.submittedInstallation
                              ? ` · plant: ${req.submittedInstallation}`
                              : ""}
                            {req.submittedNotes ? ` · ${req.submittedNotes}` : ""}. Follow up for an
                            intensity before applying.
                          </p>
                        )}
                      {req.submittedDirectKgCo2ePerUnit !== null && (
                        <p className="text-xs text-foreground">
                          Submitted:{" "}
                          <strong>
                            {req.submittedDirectKgCo2ePerUnit} kgCO₂e/{req.unit}
                          </strong>
                          {req.submittedIndirectKgCo2ePerUnit !== null
                            ? ` + ${req.submittedIndirectKgCo2ePerUnit} indirect`
                            : ""}
                          {req.submittedInstallation ? ` · ${req.submittedInstallation}` : ""}
                          {req.submittedVerificationRef ? ` · Ref: ${req.submittedVerificationRef}` : ""}
                        </p>
                      )}
                      {(req.evidenceAttachments?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {req.evidenceAttachments.map((ev) => (
                            <a
                              key={ev.id}
                              href={cbamSupplierEvidenceContentUrl(orgId, ev.id)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-primary hover:underline"
                              title={ev.originalFilename}
                            >
                              {ev.title || ev.originalFilename}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    {canWrite && (
                      <div className="flex items-center gap-2">
                        {req.status === "submitted" &&
                          req.submittedDirectKgCo2ePerUnit !== null && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              applyRequestMut.mutate({
                                id: req.id,
                                markAsVerified: Boolean(req.submittedVerificationRef),
                              })
                            }
                            disabled={applyRequestMut.isPending}
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            Apply to inputs
                          </Button>
                        )}
                        {req.status === "pending" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => cancelRequestMut.mutate(req.id)}
                            disabled={cancelRequestMut.isPending}
                          >
                            Cancel
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
