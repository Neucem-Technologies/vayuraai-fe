import { useState } from "react";
import { useRoute } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Factory, ShieldCheck } from "lucide-react";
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
  submitPublicCbamSupplierRequest,
} from "@/lib/cbam-api";

export default function PublicCbamSupplier() {
  const [, params] = useRoute("/cbam-supplier/:token");
  const token = params?.token ?? "";

  const [directVal, setDirectVal] = useState("");
  const [indirectVal, setIndirectVal] = useState("");
  const [installationName, setInstallationName] = useState("");
  const [country, setCountry] = useState("India");
  const [verificationRef, setVerificationRef] = useState("");
  const [notes, setNotes] = useState("");
  const [submittedDone, setSubmittedDone] = useState(false);

  const query = useQuery({
    queryKey: ["public-cbam-supplier", token],
    queryFn: () => getPublicCbamSupplierRequest(token),
    enabled: token.length >= 16,
    retry: false,
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      submitPublicCbamSupplierRequest(token, {
        directKgCo2ePerUnit: Number(directVal),
        indirectKgCo2ePerUnit: indirectVal.trim() !== "" ? Number(indirectVal) : undefined,
        installationName: installationName.trim() || undefined,
        country: country.trim() || undefined,
        verificationRef: verificationRef.trim() || undefined,
        notes: notes.trim() || undefined,
      }),
    onSuccess: () => {
      setSubmittedDone(true);
      void query.refetch();
    },
  });

  const req = query.data;
  const directValid =
    directVal.trim() !== "" && Number.isFinite(Number(directVal)) && Number(directVal) >= 0;
  const indirectValid =
    indirectVal.trim() === "" ||
    (Number.isFinite(Number(indirectVal)) && Number(indirectVal) >= 0);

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
                    : "Emissions data submitted"}
                </CardTitle>
              </div>
              <CardDescription>
                Thank you, {req.supplierName}. Your embedded emissions for{" "}
                <strong>{req.inputName}</strong> ({req.reportingYear}) have been recorded for{" "}
                <strong>{req.organisationName}</strong>
                {req.status === "applied"
                  ? " and applied into their CBAM product inputs."
                  : "."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid gap-3 rounded-md border bg-background p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted-foreground">Direct embedded emissions</p>
                  <p className="font-semibold">
                    {req.submittedDirectKgCo2ePerUnit ?? directVal} kgCO₂e / {req.unit}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Indirect embedded emissions</p>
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
                Embedded emissions request from {req.organisationName}
              </CardTitle>
              <CardDescription>
                Please share actual installation-level emissions per {req.unit} for{" "}
                <strong>{req.inputName}</strong>
                {req.precursorCnCode ? ` (CN ${req.precursorCnCode})` : ""}, used in{" "}
                <strong>{req.productName}</strong>
                {req.cnCode ? ` (CN ${req.cnCode})` : ""}.
                {req.quantityPerTonne != null && req.quantityPerTonne > 0
                  ? ` Usage in the finished good: ${req.quantityPerTonne} ${req.unit} per tonne of product.`
                  : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <Alert>
                <Factory className="h-4 w-4" />
                <AlertTitle>Why your customer needs actual figures</AlertTitle>
                <AlertDescription className="text-xs">
                  Under EU Regulation 2023/956 and Official Journal IR (EU) 2026/1740, missing
                  precursor data falls back to high country defaults with a +10% to +30% mark-up.
                  Provide installation-specific direct emissions per {req.unit} (and indirect
                  precursor emissions where applicable).
                </AlertDescription>
              </Alert>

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
                  if (directValid && indirectValid) submitMutation.mutate();
                }}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="sup-direct">
                      Direct specific embedded emissions (kgCO₂e / {req.unit}) *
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
                      Indirect emissions, if applicable (kgCO₂e / {req.unit})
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
                    Third-party verification reference / accreditation (optional)
                  </Label>
                  <Input
                    id="sup-verif"
                    placeholder="e.g. EU CBAM Verifier Report #2026-IN-441"
                    value={verificationRef}
                    onChange={(e) => setVerificationRef(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sup-notes">Methodology / boundary notes (optional)</Label>
                  <Textarea
                    id="sup-notes"
                    rows={3}
                    placeholder="e.g. Based on FY26 coal & coke consumption logs and furnace off-gas balance."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={!directValid || !indirectValid || submitMutation.isPending}
                >
                  {submitMutation.isPending ? "Submitting..." : "Submit embedded emissions"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
