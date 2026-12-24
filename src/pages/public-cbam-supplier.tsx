import { useMemo, useRef, useState } from "react";
import { useRoute } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, Factory, FileUp, HelpCircle, ShieldCheck, X } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiRequestError } from "@/lib/api-client";
import {
  getPublicCbamSupplierRequest,
  publicCbamSupplierEvidenceUrl,
  submitPublicCbamSupplierRequest,
} from "@/lib/cbam-api";

const MAX_FILES = 5;

type ReplyMode = "know" | "unsure";

/** Rough India reference bands for confused suppliers — not official CBAM defaults. */
function typicalRanges(inputName: string, unit: string): Array<{ label: string; value: number }> {
  const n = inputName.toLowerCase();
  const u = unit.toLowerCase();
  if (u !== "t" && u !== "tonne" && u !== "tonnes") return [];
  if (/dri|sponge/.test(n)) {
    return [
      { label: "Typical India DRI (~1,850)", value: 1850 },
      { label: "Higher (~2,200)", value: 2200 },
    ];
  }
  if (/pig|hot\s*metal|hm/.test(n)) {
    return [
      { label: "Typical pig iron (~1,900)", value: 1900 },
      { label: "Higher (~2,300)", value: 2300 },
    ];
  }
  if (/scrap/.test(n)) {
    return [{ label: "Low process (~50)", value: 50 }];
  }
  if (/billet|slab|bloom/.test(n)) {
    return [
      { label: "Typical semi (~1,600)", value: 1600 },
      { label: "Higher (~2,000)", value: 2000 },
    ];
  }
  if (/alumini|ingot|sow/.test(n)) {
    return [
      { label: "Primary Al (~12,000)", value: 12000 },
      { label: "Secondary Al (~600)", value: 600 },
    ];
  }
  return [
    { label: "Conservative placeholder (2,000)", value: 2000 },
  ];
}

export default function PublicCbamSupplier() {
  const [, params] = useRoute("/cbam-supplier/:token");
  const token = params?.token ?? "";

  const [mode, setMode] = useState<ReplyMode>("know");
  const [directVal, setDirectVal] = useState("");
  const [indirectVal, setIndirectVal] = useState("");
  const [installationName, setInstallationName] = useState("");
  const [country, setCountry] = useState("India");
  const [verificationRef, setVerificationRef] = useState("");
  const [notes, setNotes] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [submittedDone, setSubmittedDone] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const query = useQuery({
    queryKey: ["public-cbam-supplier", token],
    queryFn: () => getPublicCbamSupplierRequest(token),
    enabled: token.length >= 16,
    retry: false,
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      mode === "unsure"
        ? submitPublicCbamSupplierRequest(
            token,
            {
              cannotProvideIntensity: true,
              installationName: installationName.trim() || undefined,
              country: country.trim() || undefined,
              notes: notes.trim() || undefined,
            },
            files,
          )
        : submitPublicCbamSupplierRequest(
            token,
            {
              directKgCo2ePerUnit: Number(directVal),
              indirectKgCo2ePerUnit: indirectVal.trim() !== "" ? Number(indirectVal) : undefined,
              installationName: installationName.trim() || undefined,
              country: country.trim() || undefined,
              verificationRef: verificationRef.trim() || undefined,
              notes: notes.trim() || undefined,
            },
            files,
          ),
    onSuccess: () => {
      setSubmittedDone(true);
      setFiles([]);
      void query.refetch();
    },
  });

  const addFiles = (list: FileList | null) => {
    if (!list?.length) return;
    setFiles((prev) => {
      const next = [...prev];
      for (const f of Array.from(list)) {
        if (next.length >= MAX_FILES) break;
        if (!next.some((p) => p.name === f.name && p.size === f.size)) next.push(f);
      }
      return next;
    });
  };

  const req = query.data;
  const ranges = useMemo(
    () => (req ? typicalRanges(req.inputName, req.unit) : []),
    [req],
  );

  const directValid =
    directVal.trim() !== "" && Number.isFinite(Number(directVal)) && Number(directVal) >= 0;
  const indirectValid =
    indirectVal.trim() === "" ||
    (Number.isFinite(Number(indirectVal)) && Number(indirectVal) >= 0);
  const unsureValid =
    installationName.trim().length >= 2 && notes.trim().length >= 10;
  const canSubmit =
    mode === "unsure" ? unsureValid : directValid && indirectValid;

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <span>Vayura CBAM Supplier Connect</span>
        </div>

        {query.isLoading ? (
          <Card>
            <CardContent className="pt-6">
              <Skeleton className="h-40 w-full" />
            </CardContent>
          </Card>
        ) : query.isError || !req ? (
          <Card>
            <CardHeader>
              <CardTitle>Supplier link unavailable</CardTitle>
              <CardDescription>
                {query.error instanceof ApiRequestError
                  ? query.error.message
                  : "This CBAM supplier link is invalid or has been removed."}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : req.expired && req.status === "pending" ? (
          <Card>
            <CardHeader>
              <CardTitle>Link expired</CardTitle>
              <CardDescription>
                This request from <strong>{req.organisationName}</strong> expired on{" "}
                {new Date(req.expiresAt).toLocaleDateString()}. Ask your customer to issue a fresh
                invite link.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : req.status === "cancelled" ? (
          <Card>
            <CardHeader>
              <CardTitle>Request cancelled</CardTitle>
              <CardDescription>
                {req.organisationName} has cancelled this CBAM data request.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : req.status !== "pending" || submittedDone ? (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <CardTitle>
                  {req.status === "applied"
                    ? "Submission applied by your customer"
                    : req.cannotProvideIntensity
                      ? "Reply recorded — intensity still needed later"
                      : "Emissions data submitted"}
                </CardTitle>
              </div>
              <CardDescription>
                Thank you, {req.supplierName}. Your reply for{" "}
                <strong>{req.inputName}</strong> ({req.reportingYear}) has been recorded for{" "}
                <strong>{req.organisationName}</strong>
                {req.status === "applied"
                  ? " and applied into their CBAM product inputs."
                  : req.cannotProvideIntensity
                    ? ". They will follow up when you have a kgCO₂e figure."
                    : "."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid gap-3 rounded-md border bg-background p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted-foreground">Direct embedded emissions</p>
                  <p className="font-semibold">
                    {req.submittedDirectKgCo2ePerUnit != null
                      ? `${req.submittedDirectKgCo2ePerUnit} kgCO₂e / ${req.unit}`
                      : "Not provided yet"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Indirect emissions</p>
                  <p className="font-semibold">
                    {req.submittedIndirectKgCo2ePerUnit !== null
                      ? `${req.submittedIndirectKgCo2ePerUnit} kgCO₂e / ${req.unit}`
                      : "Not reported"}
                  </p>
                </div>
                {req.submittedInstallation && (
                  <div>
                    <p className="text-xs text-muted-foreground">Production installation</p>
                    <p className="font-medium">
                      {req.submittedInstallation} ({req.submittedCountry || "India"})
                    </p>
                  </div>
                )}
                {req.submittedVerificationRef && (
                  <div>
                    <p className="text-xs text-muted-foreground">Verification reference</p>
                    <p className="font-medium">{req.submittedVerificationRef}</p>
                  </div>
                )}
                {req.submittedNotes && (
                  <div className="sm:col-span-2">
                    <p className="text-xs text-muted-foreground">Notes</p>
                    <p className="font-medium">{req.submittedNotes}</p>
                  </div>
                )}
                {(req.evidenceAttachments?.length ?? 0) > 0 && (
                  <div className="sm:col-span-2">
                    <p className="text-xs text-muted-foreground">Attached evidence</p>
                    <ul className="mt-1 space-y-1">
                      {req.evidenceAttachments.map((ev) => (
                        <li key={ev.id}>
                          <a
                            href={publicCbamSupplierEvidenceUrl(token, ev.id)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                          >
                            {ev.title || ev.originalFilename}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="secondary">EU CBAM {req.reportingYear}</Badge>
                <span className="text-xs text-muted-foreground">
                  Expires {new Date(req.expiresAt).toLocaleDateString()}
                </span>
              </div>
              <CardTitle className="pt-2">
                Data request from {req.organisationName}
              </CardTitle>
              <CardDescription>
                They buy <strong>{req.inputName}</strong>
                {req.precursorCnCode ? ` (CN ${req.precursorCnCode})` : ""} from you for{" "}
                <strong>{req.productName}</strong>
                {req.cnCode ? ` (CN ${req.cnCode})` : ""}.
                {req.quantityPerTonne != null && req.quantityPerTonne > 0
                  ? ` They use about ${req.quantityPerTonne} ${req.unit} per tonne of finished product.`
                  : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <Alert>
                <Factory className="h-4 w-4" />
                <AlertTitle>What they need in plain words</AlertTitle>
                <AlertDescription className="text-xs">
                  How many kilograms of CO₂ come out of your plant for each {req.unit} of{" "}
                  {req.inputName} you sell. If you have a verified CBAM report, use that number. If
                  you do not know yet, tell them your plant name and how you will get the figure —
                  do not invent a random number.
                </AlertDescription>
              </Alert>

              <div className="grid gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  variant={mode === "know" ? "default" : "outline"}
                  className="h-auto whitespace-normal py-3 text-left"
                  onClick={() => setMode("know")}
                >
                  I know my kgCO₂e / {req.unit}
                </Button>
                <Button
                  type="button"
                  variant={mode === "unsure" ? "default" : "outline"}
                  className="h-auto whitespace-normal py-3 text-left"
                  onClick={() => setMode("unsure")}
                >
                  <HelpCircle className="mr-2 h-4 w-4 shrink-0" />
                  I do not know the number yet
                </Button>
              </div>

              {submitMutation.isError && (
                <Alert variant="destructive">
                  <AlertDescription>
                    {submitMutation.error instanceof ApiRequestError
                      ? submitMutation.error.message
                      : "Could not submit supplier data."}
                  </AlertDescription>
                </Alert>
              )}

              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (canSubmit) submitMutation.mutate();
                }}
              >
                {mode === "know" ? (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="sup-direct">
                          Direct CO₂ per {req.unit} (kgCO₂e) *
                        </Label>
                        <Input
                          id="sup-direct"
                          inputMode="decimal"
                          placeholder="e.g. 1850"
                          value={directVal}
                          onChange={(e) => setDirectVal(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="sup-indirect">
                          Indirect CO₂ per {req.unit} (optional)
                        </Label>
                        <Input
                          id="sup-indirect"
                          inputMode="decimal"
                          placeholder="Optional (e.g. 110)"
                          value={indirectVal}
                          onChange={(e) => setIndirectVal(e.target.value)}
                        />
                      </div>
                    </div>

                    {ranges.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs text-muted-foreground">
                          Rough India reference bands (only if close to your plant — not a substitute
                          for measured data):
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {ranges.map((r) => (
                            <Button
                              key={r.value}
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setDirectVal(String(r.value))}
                            >
                              {r.label}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="sup-inst">Producing installation / plant name</Label>
                        <Input
                          id="sup-inst"
                          placeholder="e.g. Raipur DRI Plant Unit 2"
                          value={installationName}
                          onChange={(e) => setInstallationName(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="sup-country">Installation country</Label>
                        <Input
                          id="sup-country"
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="sup-verif">
                        Third-party verification reference (optional)
                      </Label>
                      <Input
                        id="sup-verif"
                        placeholder="e.g. EU CBAM Verifier Report #2026-IN-441"
                        value={verificationRef}
                        onChange={(e) => setVerificationRef(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="sup-notes">How you calculated this (optional)</Label>
                      <Textarea
                        id="sup-notes"
                        rows={3}
                        placeholder="e.g. Based on FY26 coal & coke logs and furnace off-gas balance."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <Alert>
                      <AlertDescription className="text-xs">
                        Your customer can keep using EU default values for now. Tell them your plant
                        and when you expect a real number (consultant, meter project, verifier). You
                        can still attach bills so they have evidence on file.
                      </AlertDescription>
                    </Alert>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="sup-inst-u">Your plant / installation name *</Label>
                        <Input
                          id="sup-inst-u"
                          placeholder="e.g. Raipur DRI Plant Unit 2"
                          value={installationName}
                          onChange={(e) => setInstallationName(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="sup-country-u">Country</Label>
                        <Input
                          id="sup-country-u"
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sup-notes-u">
                        Why you cannot provide kgCO₂e yet — and next step *
                      </Label>
                      <Textarea
                        id="sup-notes-u"
                        rows={4}
                        placeholder="e.g. We do not have a CBAM intensity yet. Engaging consultant in Q2; expect figure by June."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        required
                      />
                    </div>
                  </>
                )}

                <div className="space-y-2 rounded-md border bg-muted/20 p-3">
                  <Label className="flex items-center gap-1.5">
                    <FileUp className="h-4 w-4 text-primary" />
                    Attach bills / PDF / meter logs (optional, up to {MAX_FILES})
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Electricity or gas bills, purchase invoices, or a CBAM verifier PDF. These go to
                    your customer with this reply.
                  </p>
                  <input
                    ref={fileRef}
                    type="file"
                    className="hidden"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx,.xls,application/pdf,image/*"
                    multiple
                    onChange={(e) => {
                      addFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={files.length >= MAX_FILES}
                    onClick={() => fileRef.current?.click()}
                  >
                    Choose files
                  </Button>
                  {files.length > 0 && (
                    <ul className="space-y-1 text-sm">
                      {files.map((f) => (
                        <li
                          key={`${f.name}-${f.size}`}
                          className="flex items-center justify-between gap-2 rounded border bg-background px-2 py-1"
                        >
                          <span className="truncate">{f.name}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0"
                            aria-label={`Remove ${f.name}`}
                            onClick={() =>
                              setFiles((prev) =>
                                prev.filter((p) => !(p.name === f.name && p.size === f.size)),
                              )
                            }
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={!canSubmit || submitMutation.isPending}
                >
                  {submitMutation.isPending
                    ? "Submitting..."
                    : mode === "unsure"
                      ? "Send reply without a number"
                      : "Submit embedded emissions"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
