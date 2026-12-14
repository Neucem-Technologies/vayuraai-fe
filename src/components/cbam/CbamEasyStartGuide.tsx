import { CheckCircle2, Circle, FileSpreadsheet, Package, Truck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CbamProductDto } from "@/lib/cbam-api";

type StepStatus = "done" | "current" | "todo";

function StepIcon({ status }: { status: StepStatus }) {
  if (status === "done") {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />;
  }
  if (status === "current") {
    return <Circle className="h-4 w-4 shrink-0 fill-primary/20 text-primary" aria-hidden />;
  }
  return <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />;
}

/**
 * Plain-language path for manufacturers who are new to CBAM.
 * Mirrors how practitioners work: catalogue + tonnes first, EU defaults OK temporarily,
 * then improve with suppliers / plant data (defaults carry a rising mark-up).
 */
export function CbamEasyStartGuide({
  year,
  products,
  canWrite,
}: {
  year: number;
  products: CbamProductDto[];
  canWrite: boolean;
}) {
  const withVolume = products.filter((p) => (p.period?.quantityTonnes ?? 0) > 0).length;
  const withInputs = products.filter((p) => p.inputs.length > 0).length;
  const usingDefaultsOnly = products.filter(
    (p) =>
      p.inputs.length === 0 &&
      p.summary.defaults.status === "loaded" &&
      (p.period?.quantityTonnes ?? 0) > 0,
  ).length;

  const step1: StepStatus =
    products.length === 0 ? "current" : "done";
  const step2: StepStatus =
    products.length === 0
      ? "todo"
      : withVolume < products.length
        ? "current"
        : "done";
  const step3: StepStatus =
    products.length === 0 || withVolume === 0
      ? "todo"
      : withInputs < products.length
        ? "current"
        : "done";

  const markupPct = year <= 2026 ? 10 : year === 2027 ? 20 : 30;

  return (
    <Card className="border-primary/20 bg-primary/[0.03]">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Easy path if you are new to CBAM</CardTitle>
        <p className="text-sm text-muted-foreground">
          You do not need to invent CO₂ maths on day one. Real exporters and consultants usually do
          this in three steps — same approach the EU allows when plant data is not ready yet.
        </p>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <ol className="space-y-3">
          <li className="flex gap-3">
            <StepIcon status={step1} />
            <div className="min-w-0 space-y-1">
              <p className="font-medium text-foreground flex items-center gap-2">
                <FileSpreadsheet className="h-3.5 w-3.5 text-primary" aria-hidden />
                1. List what you export
              </p>
              <p className="text-muted-foreground">
                Import a spreadsheet (or add one product). You need the product name, EU CN code,
                steel/aluminium route, and plant if you have one.
                {canWrite ? " Use “Import many products” below for large catalogues." : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                Status: {products.length} product{products.length === 1 ? "" : "s"} registered
              </p>
            </div>
          </li>

          <li className="flex gap-3">
            <StepIcon status={step2} />
            <div className="min-w-0 space-y-1">
              <p className="font-medium text-foreground flex items-center gap-2">
                <Package className="h-3.5 w-3.5 text-primary" aria-hidden />
                2. Add how many tonnes went to the EU
              </p>
              <p className="text-muted-foreground">
                Open each product → <span className="font-medium text-foreground">Volume &amp; Verification</span>.
                This usually comes from shipping or sales records — not from a climate team.
              </p>
              <p className="text-xs text-muted-foreground">
                Status: {withVolume}/{products.length || "—"} with export volume for {year}
              </p>
            </div>
          </li>

          <li className="flex gap-3">
            <StepIcon status={step3} />
            <div className="min-w-0 space-y-1">
              <p className="font-medium text-foreground flex items-center gap-2">
                <Truck className="h-3.5 w-3.5 text-primary" aria-hidden />
                3. Get CO₂ numbers without guessing
              </p>
              <p className="text-muted-foreground">
                Vayura already shows the <span className="font-medium text-foreground">EU default</span>{" "}
                intensity for your CN code (with a +{markupPct}% mark-up in {year}). That is the
                temporary path many importers still use when suppliers have no plant data.
              </p>
              <p className="text-muted-foreground">
                To improve (and usually lower) the number for your buyer: invite suppliers under{" "}
                <span className="font-medium text-foreground">Supplier Connect</span>, or add plant /
                electricity lines from bills and presets — then a verifier later if the buyer needs
                “actual verified”.
              </p>
              <p className="text-xs text-muted-foreground">
                Status: {withInputs}/{products.length || "—"} with own input lines
                {usingDefaultsOnly > 0
                  ? ` · ${usingDefaultsOnly} can share a pack on EU defaults for now`
                  : ""}
              </p>
            </div>
          </li>
        </ol>

        <p className="rounded-md border bg-background/80 px-3 py-2 text-xs text-muted-foreground">
          Industry pattern: start with catalogue + tonnes + EU defaults so your EU buyer has
          something; then replace defaults with supplier/plant data because the default mark-up
          rises every year (10% → 20% → 30%). You never need to invent a kgCO₂e factor yourself.
        </p>
      </CardContent>
    </Card>
  );
}
