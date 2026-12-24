import { useState } from "react";
import { CheckCircle2, Circle, FileSpreadsheet, Package, Truck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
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
 * Compact strip when products already exist; full card when the catalogue is empty.
 */
export function CbamEasyStartGuide({
  year,
  products,
}: {
  year: number;
  products: CbamProductDto[];
  canWrite: boolean;
}) {
  const [dismissed, setDismissed] = useState(false);
  const withVolume = products.filter((p) => (p.period?.quantityTonnes ?? 0) > 0).length;
  const withInputs = products.filter((p) => p.inputs.length > 0).length;
  const waitingOnSupplier = products.some(
    (p) => p.summary.dataGaps.pendingSupplierRequests.length > 0,
  );
  const usingDefaultsOnly = products.filter(
    (p) =>
      p.inputs.length === 0 &&
      p.summary.defaults.status === "loaded" &&
      (p.period?.quantityTonnes ?? 0) > 0,
  ).length;

  const step1: StepStatus = products.length === 0 ? "current" : "done";
  const step2: StepStatus =
    products.length === 0 ? "todo" : withVolume < products.length ? "current" : "done";
  const step3: StepStatus =
    products.length === 0 || withVolume === 0 ? "todo" : "done";

  const currentHint =
    step1 === "current"
      ? "Add the products you sell to the EU."
      : step2 === "current"
        ? `Add EU tonnes on ${products.length - withVolume} product${products.length - withVolume === 1 ? "" : "s"}.`
        : waitingOnSupplier
          ? "A supplier reply is still open. You can download the buyer pack, or wait and apply their number."
          : withInputs < products.length
            ? "EU defaults are ready. Add plant bills only if you have them, then download the buyer pack."
            : "Download the buyer pack when you are ready.";

  if (products.length > 0) {
    if (dismissed) return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/20 bg-primary/[0.03] px-3 py-2 text-sm">
        <p className="min-w-0 text-muted-foreground">
          <span className="font-medium text-foreground">Next: </span>
          {currentHint}
          {usingDefaultsOnly > 0
            ? ` · ${usingDefaultsOnly} still on the EU default`
            : ""}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 shrink-0 px-2"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss tip"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }

  return (
    <Card className="border-primary/20 bg-primary/[0.03]">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Three steps</CardTitle>
        <p className="text-sm text-muted-foreground">
          Start with the product list and EU tonnes. The EU default is enough to send a buyer pack.
          Add plant data only when you have it.
        </p>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <ol className="space-y-3">
          <li className="flex gap-3">
            <StepIcon status={step1} />
            <div className="min-w-0 space-y-1">
              <p className="flex items-center gap-2 font-medium text-foreground">
                <FileSpreadsheet className="h-3.5 w-3.5 text-primary" aria-hidden />
                1. List what you sell to the EU
              </p>
              <p className="text-muted-foreground">
                Import a spreadsheet, or add one product. Name and product code are enough to start.
              </p>
            </div>
          </li>

          <li className="flex gap-3">
            <StepIcon status={step2} />
            <div className="min-w-0 space-y-1">
              <p className="flex items-center gap-2 font-medium text-foreground">
                <Package className="h-3.5 w-3.5 text-primary" aria-hidden />
                2. Add tonnes for {year}
              </p>
              <p className="text-muted-foreground">
                Open a product and enter how many tonnes went to the EU. The EU default appears
                straight away.
              </p>
            </div>
          </li>

          <li className="flex gap-3">
            <StepIcon status={step3} />
            <div className="min-w-0 space-y-1">
              <p className="flex items-center gap-2 font-medium text-foreground">
                <Truck className="h-3.5 w-3.5 text-primary" aria-hidden />
                3. Keep the EU default, or add plant data
              </p>
              <p className="text-muted-foreground">
                Download the buyer pack with the EU default. If you have bills or a supplier number,
                add those to replace the default.
              </p>
            </div>
          </li>
        </ol>
      </CardContent>
    </Card>
  );
}
