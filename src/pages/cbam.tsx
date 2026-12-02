import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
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
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { useAuthStore, useCan } from "@/hooks/use-auth";
import { useActiveClientStore } from "@/hooks/use-active-client";
import { ApiRequestError } from "@/lib/api-client";
import {
  addCbamInput,
  CBAM_PRODUCT_LABEL,
  CBAM_ROUTE_OPTIONS,
  createCbamProduct,
  deleteCbamInput,
  deleteCbamProduct,
  downloadCbamPack,
  listCbamProducts,
  type CbamDataBasis,
  type CbamProductDto,
  type CbamProductKey,
  type CbamSourceType,
} from "@/lib/cbam-api";

const YEARS = [2026, 2027, 2028, 2029, 2030] as const;

const BASIS_LABEL: Record<CbamDataBasis, string> = {
  no_data: "No data yet",
  actual_verified: "Verified actuals",
  supplier_declared: "Supplier declared",
  mixed: "Mixed (verified and supplier)",
};

const SOURCE_LABEL: Record<CbamSourceType, string> = {
  actual_verified: "Verified actual",
  supplier_declared: "Supplier declared",
};

function errorMessage(error: unknown) {
  return error instanceof ApiRequestError ? error.message : "Something went wrong. Try again.";
}

function tonnes(kgPerTonne: number) {
  return (kgPerTonne / 1000).toFixed(3);
}

function ProductCard({
  product,
  orgId,
  year,
  canWrite,
}: {
  product: CbamProductDto;
  orgId: string;
  year: number;
  canWrite: boolean;
}) {
  const queryClient = useQueryClient();
  const s = product.summary;
  const hasData = s.inputCount > 0;

  const [inputName, setInputName] = useState("");
  const [unit, setUnit] = useState("t");
  const [quantity, setQuantity] = useState("");
  const [factor, setFactor] = useState("");
  const [sourceType, setSourceType] = useState<CbamSourceType>("actual_verified");
  const [supplierName, setSupplierName] = useState("");
  const [evidenceNote, setEvidenceNote] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["cbam"] });

  const addInput = useMutation({
    mutationFn: () =>
      addCbamInput(orgId, product.id, {
        reportingYear: year,
        inputName: inputName.trim(),
        unit: unit.trim(),
        quantityPerTonne: Number(quantity),
        factorKgCo2ePerUnit: Number(factor),
        sourceType,
        supplierName: sourceType === "supplier_declared" ? supplierName.trim() : undefined,
        evidenceNote: sourceType === "actual_verified" ? evidenceNote.trim() : undefined,
      }),
    onSuccess: () => {
      setInputName("");
      setQuantity("");
      setFactor("");
      setSupplierName("");
      setEvidenceNote("");
      void invalidate();
    },
    onError: (error) =>
      toast({ title: "Could not add input", description: errorMessage(error), variant: "destructive" }),
  });

  const removeInput = useMutation({
    mutationFn: (inputId: string) => deleteCbamInput(orgId, product.id, inputId),
    onSuccess: () => void invalidate(),
    onError: (error) =>
      toast({ title: "Could not delete input", description: errorMessage(error), variant: "destructive" }),
  });

  const removeProduct = useMutation({
    mutationFn: () => deleteCbamProduct(orgId, product.id),
    onSuccess: () => {
      toast({ title: "Product removed" });
      void invalidate();
    },
    onError: (error) =>
      toast({ title: "Could not remove product", description: errorMessage(error), variant: "destructive" }),
  });

  const numbersValid =
    Number.isFinite(Number(quantity)) && quantity !== "" && Number(quantity) >= 0 &&
    Number.isFinite(Number(factor)) && factor !== "" && Number(factor) >= 0;
  const formValid =
    inputName.trim().length >= 2 &&
    unit.trim().length > 0 &&
    numbersValid &&
    (sourceType === "actual_verified" ? evidenceNote.trim().length > 0 : supplierName.trim().length > 0);

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="min-w-0">
          <CardTitle className="text-base">{product.name}</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            {CBAM_PRODUCT_LABEL[product.productKey]} · CN {product.cnCode} ·{" "}
            {CBAM_ROUTE_OPTIONS[product.productKey].find((r) => r.value === product.route)?.label ??
              product.route}
          </p>
        </div>
        {canWrite && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => removeProduct.mutate()}
            disabled={removeProduct.isPending}
            aria-label={`Remove ${product.name}`}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Embedded emissions</p>
            <p className="text-lg font-semibold">
              {hasData ? `${tonnes(s.intensityKgCo2ePerTonne)} tCO₂e/t` : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Data basis</p>
            <p className="text-sm">
              <Badge variant="secondary">{BASIS_LABEL[s.dataBasis]}</Badge>
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Verified share</p>
            <p className="text-lg font-semibold">
              {s.verifiedShare === null ? "—" : `${(s.verifiedShare * 100).toFixed(0)}%`}
            </p>
          </div>
        </div>

        <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
          {s.defaults.status === "loaded" && s.defaults.intensityKgCo2ePerTonne !== null ? (
            <p>
              EU default value with {Math.round((s.defaults.markup ?? 0) * 100)}% markup:{" "}
              <span className="font-medium text-foreground">
                {tonnes(s.defaults.intensityKgCo2ePerTonne)} tCO₂e/t
              </span>
              {s.differenceKgCo2ePerTonne !== null && (
                <>
                  . Using your data instead saves{" "}
                  <span className="font-medium text-foreground">
                    {tonnes(s.differenceKgCo2ePerTonne)} tCO₂e/t
                  </span>
                  .
                </>
              )}
            </p>
          ) : (
            <p>
              Default-value comparison is not available yet. It appears once the reviewed EU default
              values are loaded. Until then, only your own figures are shown.
            </p>
          )}
        </div>

        {product.inputs.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3 font-medium">Input</th>
                  <th className="py-2 pr-3 font-medium">Quantity per tonne</th>
                  <th className="py-2 pr-3 font-medium">Factor (kgCO₂e/unit)</th>
                  <th className="py-2 pr-3 font-medium">Source</th>
                  <th className="py-2 pr-3 font-medium">Evidence or supplier</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {product.inputs.map((input) => (
                  <tr key={input.id} className="border-t">
                    <td className="py-2 pr-3">{input.inputName}</td>
                    <td className="py-2 pr-3">
                      {input.quantityPerTonne} {input.unit}
                    </td>
                    <td className="py-2 pr-3">{input.factorKgCo2ePerUnit}</td>
                    <td className="py-2 pr-3">{SOURCE_LABEL[input.sourceType]}</td>
                    <td className="py-2 pr-3 text-muted-foreground">
                      {input.sourceType === "supplier_declared" ? input.supplierName : input.evidenceNote}
                    </td>
                    <td className="py-2 text-right">
                      {canWrite && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeInput.mutate(input.id)}
                          disabled={removeInput.isPending}
                          aria-label={`Remove ${input.inputName}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {canWrite && (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (formValid) addInput.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor={`in-name-${product.id}`}>Input or energy</Label>
              <Input
                id={`in-name-${product.id}`}
                placeholder="e.g. Hot metal, Grid electricity"
                value={inputName}
                onChange={(e) => setInputName(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor={`in-qty-${product.id}`}>Quantity per tonne</Label>
                <Input
                  id={`in-qty-${product.id}`}
                  inputMode="decimal"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`in-unit-${product.id}`}>Unit</Label>
                <Input
                  id={`in-unit-${product.id}`}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`in-factor-${product.id}`}>Emission factor (kgCO₂e per unit)</Label>
              <Input
                id={`in-factor-${product.id}`}
                inputMode="decimal"
                value={factor}
                onChange={(e) => setFactor(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Source</Label>
              <Select value={sourceType} onValueChange={(v) => setSourceType(v as CbamSourceType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="actual_verified">Verified actual</SelectItem>
                  <SelectItem value="supplier_declared">Supplier declared</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {sourceType === "actual_verified" ? (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor={`in-evidence-${product.id}`}>Evidence note</Label>
                <Input
                  id={`in-evidence-${product.id}`}
                  placeholder="e.g. Plant meter log Q4, verifier statement ref"
                  value={evidenceNote}
                  onChange={(e) => setEvidenceNote(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor={`in-supplier-${product.id}`}>Supplier name</Label>
                <Input
                  id={`in-supplier-${product.id}`}
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                />
              </div>
            )}
            <div className="sm:col-span-2">
              <Button type="submit" size="sm" disabled={!formValid || addInput.isPending}>
                <Plus className="mr-1 h-4 w-4" />
                Add input
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function AddProductCard({ orgId, canWrite }: { orgId: string; canWrite: boolean }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [cnCode, setCnCode] = useState("");
  const [productKey, setProductKey] = useState<CbamProductKey>("iron_steel");
  const [route, setRoute] = useState<string>(CBAM_ROUTE_OPTIONS.iron_steel[0].value);

  const routes = useMemo(() => CBAM_ROUTE_OPTIONS[productKey], [productKey]);

  const create = useMutation({
    mutationFn: () => createCbamProduct(orgId, { name: name.trim(), cnCode: cnCode.trim(), productKey, route }),
    onSuccess: () => {
      toast({ title: "Product added" });
      setName("");
      setCnCode("");
      void queryClient.invalidateQueries({ queryKey: ["cbam"] });
    },
    onError: (error) =>
      toast({ title: "Could not add product", description: errorMessage(error), variant: "destructive" }),
  });

  if (!canWrite) return null;

  const valid = name.trim().length >= 2 && /^\d{4,8}$/.test(cnCode.trim());

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Add a product sold into the EU</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) create.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="cbam-product-name">Product name</Label>
            <Input
              id="cbam-product-name"
              placeholder="e.g. HR coil 2mm"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cbam-cn">CN code</Label>
            <Input
              id="cbam-cn"
              inputMode="numeric"
              placeholder="e.g. 7208"
              value={cnCode}
              onChange={(e) => setCnCode(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Material</Label>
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
            <Label>Production route</Label>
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
          <div className="sm:col-span-2 lg:col-span-4">
            <Button type="submit" disabled={!valid || create.isPending}>
              <Plus className="mr-1 h-4 w-4" />
              Add product
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default function Cbam() {
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const tenantId = useAuthStore((s) => s.tenant?.id ?? null);
  const canRead = useCan("emissions.read");
  const canWrite = useCan("upload.write");
  const [year, setYear] = useState<number>(2026);
  const [downloading, setDownloading] = useState(false);

  const query = useQuery({
    queryKey: ["cbam", tenantId, orgId, year],
    queryFn: () => listCbamProducts(orgId!, year),
    enabled: !!orgId && canRead,
  });

  const products = query.data ?? [];

  const onDownload = async () => {
    if (!orgId) return;
    setDownloading(true);
    try {
      await downloadCbamPack(orgId, year);
    } catch (error) {
      toast({ title: "Download failed", description: errorMessage(error), variant: "destructive" });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="CBAM"
        subtitle="Product-level embedded emissions for EU exports of iron and steel, and aluminium. Figures are supplier data for the EU importer, not the importer's declaration."
        actions={
          <div className="flex items-center gap-2">
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="w-[120px]">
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
            <Button variant="outline" onClick={onDownload} disabled={downloading || products.length === 0}>
              <Download className="mr-1 h-4 w-4" />
              Buyer pack (CSV)
            </Button>
          </div>
        }
      />

      {!orgId ? (
        <p className="text-sm text-muted-foreground">Select a client to manage its CBAM data.</p>
      ) : query.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : query.isError ? (
        <p className="text-sm text-destructive">{errorMessage(query.error)}</p>
      ) : (
        <div className="space-y-6">
          <AddProductCard orgId={orgId} canWrite={canWrite} />
          {products.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No CBAM products yet. Add a product to start recording its inputs.
            </p>
          ) : (
            products.map((product) => (
              <ProductCard key={product.id} product={product} orgId={orgId} year={year} canWrite={canWrite} />
            ))
          )}
        </div>
      )}
    </div>
  );
}
