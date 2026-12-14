import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText } from "lucide-react";
import { AddCbamProductCard } from "@/components/cbam/AddCbamProductCard";
import { CbamEasyStartGuide } from "@/components/cbam/CbamEasyStartGuide";
import { CbamProductCard } from "@/components/cbam/CbamProductCard";
import { ImportCbamProductsCard } from "@/components/cbam/ImportCbamProductsCard";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { useActiveClientStore } from "@/hooks/use-active-client";
import { useCan, useIsSmeWorkspace } from "@/hooks/use-auth";
import { ApiRequestError } from "@/lib/api-client";
import {
  downloadCbamPack,
  downloadCbamPackPdf,
  getCbamCatalogue,
  listCbamProducts,
} from "@/lib/cbam-api";
import { listFacilities } from "@/lib/facilities-api";

const YEARS = [2026, 2027, 2028, 2029, 2030] as const;

function errorMessage(error: unknown) {
  return error instanceof ApiRequestError ? error.message : "Something went wrong. Try again.";
}

function formatTco2e(value: number) {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString(undefined, {
    maximumFractionDigits: abs >= 100 ? 0 : 1,
  });
  if (value > 0) return `+${formatted} tCO₂e`;
  if (value < 0) return `−${formatted} tCO₂e`;
  return "0 tCO₂e";
}

export default function Cbam() {
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const isSme = useIsSmeWorkspace();
  const canRead = useCan("emissions.read");
  const canWrite = useCan("upload.write");
  const [year, setYear] = useState<number>(2026);
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const productsQuery = useQuery({
    queryKey: ["cbam", orgId, year],
    queryFn: () => listCbamProducts(orgId!, year),
    enabled: !!orgId && canRead,
  });

  const catalogueQuery = useQuery({
    queryKey: ["cbam-catalogue", orgId],
    queryFn: () => getCbamCatalogue(orgId!),
    enabled: !!orgId && canRead,
    staleTime: 10 * 60 * 1000,
  });

  const facilitiesQuery = useQuery({
    queryKey: ["facilities", orgId],
    queryFn: () => listFacilities(orgId!),
    enabled: !!orgId && canRead,
  });

  const products = productsQuery.data ?? [];
  const facilities = facilitiesQuery.data ?? [];

  const totals = products.reduce(
    (acc, p) => {
      acc.exportedTonnes += p.period?.quantityTonnes ?? 0;
      acc.actualTco2e += p.summary.annual.actualTco2e ?? 0;
      acc.savingsTco2e += p.summary.annual.differenceTco2e ?? 0;
      acc.openGaps += p.summary.dataGaps.totalGapCount;
      return acc;
    },
    { exportedTonnes: 0, actualTco2e: 0, savingsTco2e: 0, openGaps: 0 },
  );

  const onDownloadCsv = async () => {
    if (!orgId) return;
    setDownloadingCsv(true);
    try {
      await downloadCbamPack(orgId, year);
    } catch (error) {
      toast({ title: "CSV download failed", description: errorMessage(error), variant: "destructive" });
    } finally {
      setDownloadingCsv(false);
    }
  };

  const onDownloadPdf = async () => {
    if (!orgId) return;
    setDownloadingPdf(true);
    try {
      await downloadCbamPackPdf(orgId, year);
    } catch (error) {
      toast({ title: "PDF download failed", description: errorMessage(error), variant: "destructive" });
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="CBAM"
        subtitle="Tell your EU buyer the CO₂ in each tonne you export. Start with your product list and volumes — use EU defaults first if you have no plant data yet, then improve with suppliers."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="w-[110px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {YEARS.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              onClick={onDownloadCsv}
              disabled={downloadingCsv || products.length === 0 || !canRead}
            >
              <Download className="mr-1 h-4 w-4" />
              {downloadingCsv ? "Exporting…" : "Buyer pack (CSV)"}
            </Button>
            <Button
              onClick={onDownloadPdf}
              disabled={downloadingPdf || products.length === 0 || !canRead}
            >
              <FileText className="mr-1 h-4 w-4" />
              {downloadingPdf ? "Generating…" : "Buyer pack (PDF)"}
            </Button>
          </div>
        }
      />

      {!orgId ? (
        <Alert>
          <AlertTitle>{isSme ? "Organisation not ready" : "Select a client"}</AlertTitle>
          <AlertDescription>
            {isSme
              ? "Finish organisation setup, then return here to register EU-exported products."
              : "Select a client organisation to manage its CBAM product data."}
          </AlertDescription>
        </Alert>
      ) : !canRead ? (
        <Alert variant="destructive">
          <AlertTitle>No access to CBAM</AlertTitle>
          <AlertDescription>
            Your role does not include emissions read access. Ask an admin to grant{" "}
            <code className="text-xs">emissions.read</code>.
          </AlertDescription>
        </Alert>
      ) : productsQuery.isLoading ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
          <Skeleton className="h-48 w-full" />
        </div>
      ) : productsQuery.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load CBAM products</AlertTitle>
          <AlertDescription>{errorMessage(productsQuery.error)}</AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-6">
          {!canWrite && (
            <Alert>
              <AlertTitle>View only</AlertTitle>
              <AlertDescription>
                You can review CBAM figures and download buyer packs. Ask an admin for{" "}
                <code className="text-xs">upload.write</code> to add products or inputs.
              </AlertDescription>
            </Alert>
          )}

          <CbamEasyStartGuide year={year} products={products} canWrite={canWrite} />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground">Registered CBAM goods</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{products.length}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground">EU exported volume ({year})</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {totals.exportedTonnes.toLocaleString(undefined, { maximumFractionDigits: 1 })} t
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground">Embedded emissions ({year})</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {totals.actualTco2e > 0
                    ? `${totals.actualTco2e.toLocaleString(undefined, { maximumFractionDigits: 1 })} tCO₂e`
                    : "—"}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground">vs EU defaults ({year})</p>
                <p
                  className={`mt-1 text-2xl font-semibold tabular-nums ${
                    totals.savingsTco2e > 0
                      ? "text-emerald-700"
                      : totals.savingsTco2e < 0
                        ? "text-amber-700"
                        : ""
                  }`}
                >
                  {totals.actualTco2e > 0 || totals.savingsTco2e !== 0
                    ? formatTco2e(totals.savingsTco2e)
                    : "—"}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {totals.savingsTco2e > 0
                    ? "Liability avoided vs OJ defaults"
                    : totals.savingsTco2e < 0
                      ? "Above OJ default intensity"
                      : "Add volume and inputs to compare"}
                </p>
              </CardContent>
            </Card>
          </div>

          {totals.openGaps > 0 && (
            <Alert>
              <AlertTitle className="text-xs font-semibold">
                {totals.openGaps} open data or evidence gap{totals.openGaps === 1 ? "" : "s"}
              </AlertTitle>
              <AlertDescription className="text-xs text-muted-foreground">
                Close gaps on each product card before you send the buyer pack to your EU importer.
              </AlertDescription>
            </Alert>
          )}

          <p className="text-xs leading-relaxed text-muted-foreground">
            CBAM uses dedicated plant and supplier factors only — never generic corporate factors
            (e.g. DEFRA steel_virgin). Intensities are compared to Official Journal{" "}
            {catalogueQuery.data?.defaultSourceVersion ?? "IR (EU) 2026/1740"} defaults with
            mandatory +10% (2026), +20% (2027), and +30% (2028+) mark-ups.
          </p>

          {catalogueQuery.isError && (
            <Alert variant="destructive">
              <AlertTitle>CN catalogue unavailable</AlertTitle>
              <AlertDescription>
                {errorMessage(catalogueQuery.error)} Product registration may be limited until this
                reloads.
              </AlertDescription>
            </Alert>
          )}

          {canWrite && facilities.length === 0 && (
            <Alert>
              <AlertTitle>Add a producing facility</AlertTitle>
              <AlertDescription>
                Register your plant under{" "}
                <a href="/settings/organization" className="font-medium text-primary underline">
                  My Organisation
                </a>{" "}
                so each CBAM product can be bound to a site.
              </AlertDescription>
            </Alert>
          )}

          <ImportCbamProductsCard orgId={orgId} year={year} canWrite={canWrite} />

          {products.length === 0 && !canWrite ? (
            <Card>
              <CardContent className="py-10 text-center">
                <p className="text-sm font-medium text-foreground">No CBAM products for {year}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  No products have been registered for this year yet.
                </p>
              </CardContent>
            </Card>
          ) : (
            products.map((product) => (
              <CbamProductCard
                key={`${product.id}-${year}`}
                product={product}
                orgId={orgId}
                year={year}
                canWrite={canWrite}
                catalogue={catalogueQuery.data}
              />
            ))
          )}

          <AddCbamProductCard
            orgId={orgId}
            canWrite={canWrite}
            year={year}
            catalogue={catalogueQuery.data}
            catalogueLoading={catalogueQuery.isLoading}
            facilities={facilities}
            defaultCollapsed={products.length > 0}
          />
        </div>
      )}
    </div>
  );
}
