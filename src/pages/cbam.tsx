import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Download, FileText, Plus, Search } from "lucide-react";
import { AddCbamProductCard } from "@/components/cbam/AddCbamProductCard";
import { CbamEasyStartGuide } from "@/components/cbam/CbamEasyStartGuide";
import { CbamPlantBillsPanel } from "@/components/cbam/CbamPlantBillsPanel";
import { CbamSimpleProductPanel } from "@/components/cbam/CbamSimpleProductPanel";
import { CbamProductRow } from "@/components/cbam/CbamProductRow";
import { ImportCbamProductsCard } from "@/components/cbam/ImportCbamProductsCard";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

function pickDefaultSelectedId(
  products: Array<{ id: string; summary: { dataGaps: { totalGapCount: number } } }>,
): string | null {
  if (products.length === 0) return null;
  const withGaps = products.find((p) => p.summary.dataGaps.totalGapCount > 0);
  return (withGaps ?? products[0])!.id;
}

export default function Cbam() {
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const isSme = useIsSmeWorkspace();
  const canRead = useCan("emissions.read");
  const canWrite = useCan("upload.write");
  const [year, setYear] = useState<number>(2026);
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [addPanel, setAddPanel] = useState<"closed" | "import" | "single">("closed");
  const [search, setSearch] = useState("");
  const [aboutOpen, setAboutOpen] = useState(false);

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

  useEffect(() => {
    if (!productsQuery.data) return;
    setSelectedProductId((prev) => {
      if (prev && productsQuery.data.some((p) => p.id === prev)) return prev;
      return pickDefaultSelectedId(productsQuery.data);
    });
  }, [productsQuery.data, year]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.cnCode.includes(q.replace(/\D/g, "")) ||
        p.cnCode.toLowerCase().includes(q),
    );
  }, [products, search]);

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
    <div className="space-y-5">
      <PageHeader
        title="CBAM"
        subtitle="Add products and EU tonnes. Use the EU default, or replace it with plant data."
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
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : productsQuery.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load CBAM products</AlertTitle>
          <AlertDescription>{errorMessage(productsQuery.error)}</AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-4">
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

          {canWrite && products.length > 0 && orgId && (
            <CbamPlantBillsPanel
              orgId={orgId}
              year={year}
              products={products}
              catalogue={catalogueQuery.data}
              canWrite={canWrite}
              defaultOpen={false}
            />
          )}

          {products.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border bg-muted/20 px-3 py-2 text-xs sm:text-sm">
              <span>
                <strong className="tabular-nums">{products.length}</strong>{" "}
                <span className="text-muted-foreground">products</span>
              </span>
              <span>
                <strong className="tabular-nums">
                  {totals.exportedTonnes.toLocaleString(undefined, { maximumFractionDigits: 1 })} t
                </strong>{" "}
                <span className="text-muted-foreground">exported</span>
              </span>
              <span>
                <strong className="tabular-nums">
                  {totals.actualTco2e > 0
                    ? `${totals.actualTco2e.toLocaleString(undefined, { maximumFractionDigits: 1 })} tCO₂e`
                    : "—"}
                </strong>{" "}
                <span className="text-muted-foreground">embedded</span>
              </span>
              <span
                className={
                  totals.savingsTco2e > 0
                    ? "text-emerald-700"
                    : totals.savingsTco2e < 0
                      ? "text-amber-700"
                      : ""
                }
              >
                <strong className="tabular-nums">
                  {totals.actualTco2e > 0 || totals.savingsTco2e !== 0
                    ? formatTco2e(totals.savingsTco2e)
                    : "—"}
                </strong>{" "}
                <span className="text-muted-foreground">vs defaults</span>
              </span>
              {totals.openGaps > 0 && (
                <span className="text-muted-foreground">
                  <strong className="text-foreground tabular-nums">{totals.openGaps}</strong> open
                  gaps
                </span>
              )}
            </div>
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

          {catalogueQuery.isError && (
            <Alert variant="destructive">
              <AlertTitle>CN catalogue unavailable</AlertTitle>
              <AlertDescription>
                {errorMessage(catalogueQuery.error)} Product registration may be limited until this
                reloads.
              </AlertDescription>
            </Alert>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {products.length > 0 && (
              <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-9 pl-8"
                  placeholder="Search name or CN…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            )}
            {canWrite && (
              <>
                <Button
                  type="button"
                  variant={addPanel === "import" ? "default" : "outline"}
                  size="sm"
                  className="h-9"
                  onClick={() => setAddPanel((p) => (p === "import" ? "closed" : "import"))}
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Import spreadsheet
                </Button>
                <Button
                  type="button"
                  variant={addPanel === "single" ? "default" : "outline"}
                  size="sm"
                  className="h-9"
                  onClick={() => setAddPanel((p) => (p === "single" ? "closed" : "single"))}
                >
                  Add one product
                </Button>
              </>
            )}
          </div>

          {addPanel === "import" && orgId && (
            <ImportCbamProductsCard orgId={orgId} year={year} canWrite={canWrite} />
          )}
          {addPanel === "single" && orgId && (
            <AddCbamProductCard
              orgId={orgId}
              canWrite={canWrite}
              year={year}
              catalogue={catalogueQuery.data}
              catalogueLoading={catalogueQuery.isLoading}
              facilities={facilities}
              defaultCollapsed={false}
            />
          )}

          {products.length === 0 ? (
            <Card>
              <CardContent className="space-y-3 py-10 text-center">
                <p className="text-sm font-medium text-foreground">No products yet</p>
                <p className="text-sm text-muted-foreground">
                  {canWrite
                    ? "Import a spreadsheet or add one product. The same list is used for every year."
                    : "No products have been added yet."}
                </p>
                {canWrite && addPanel === "closed" && (
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <Button type="button" size="sm" onClick={() => setAddPanel("import")}>
                      Import spreadsheet
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setAddPanel("single")}
                    >
                      Add one product
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="overflow-hidden rounded-md border bg-background">
              <div className="border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground">
                {filtered.length === products.length
                  ? `${products.length} product${products.length === 1 ? "" : "s"}`
                  : `${filtered.length} of ${products.length} products`}
                {" · "}
                Open a product to add tonnes or plant data
              </div>
              {filtered.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                  No products match “{search}”.
                </p>
              ) : (
                filtered.map((product) => {
                  const expanded = selectedProductId === product.id;
                  return (
                    <div key={`${product.id}-${year}`}>
                      <CbamProductRow
                        product={product}
                        orgId={orgId}
                        year={year}
                        canWrite={canWrite}
                        expanded={expanded}
                        onToggle={() =>
                          setSelectedProductId((id) => (id === product.id ? null : product.id))
                        }
                      />
                      {expanded && (
                        <div className="border-b bg-muted/10 px-2 pb-3 sm:px-3">
                          <CbamSimpleProductPanel
                            product={product}
                            orgId={orgId}
                            year={year}
                            canWrite={canWrite}
                            catalogue={catalogueQuery.data}
                          />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          <div>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              onClick={() => setAboutOpen((v) => !v)}
            >
              {aboutOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              About EU default intensities
            </button>
            {aboutOpen && (
              <p className="mt-2 max-w-3xl text-xs leading-relaxed text-muted-foreground">
                CBAM uses dedicated plant and supplier factors only — never generic corporate
                factors (e.g. DEFRA steel_virgin). Intensities are compared to Official Journal{" "}
                {catalogueQuery.data?.defaultSourceVersion ?? "IR (EU) 2026/1740"} defaults with
                mandatory +10% (2026), +20% (2027), and +30% (2028+) mark-ups.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
