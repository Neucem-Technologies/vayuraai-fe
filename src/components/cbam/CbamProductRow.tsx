import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Copy, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { ApiRequestError } from "@/lib/api-client";
import {
  deleteCbamProduct,
  duplicateCbamProduct,
  type CbamProductDto,
} from "@/lib/cbam-api";
import {
  formatCbamIntensityShort,
  getCbamNextAction,
} from "@/components/cbam/cbam-product-next-action";

function errorMessage(error: unknown) {
  return error instanceof ApiRequestError ? error.message : "Something went wrong. Try again.";
}

export function CbamProductRow({
  product,
  orgId,
  year,
  canWrite,
  expanded,
  onToggle,
}: {
  product: CbamProductDto;
  orgId: string;
  year: number;
  canWrite: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["cbam"] });
  const next = getCbamNextAction(product);
  const tonnes = product.period?.quantityTonnes ?? 0;
  const needsAttention = next.id !== "ready";

  const duplicateMut = useMutation({
    mutationFn: () =>
      duplicateCbamProduct(orgId, product.id, {
        reportingYear: year,
        copyInputs: true,
      }),
    onSuccess: (created) => {
      toast({
        title: "Product duplicated",
        description: `Created “${created.name}”. Set export volume on the new row.`,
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

  const removeMut = useMutation({
    mutationFn: () => deleteCbamProduct(orgId, product.id),
    onSuccess: () => {
      toast({ title: "Product removed" });
      void invalidate();
    },
    onError: (err) =>
      toast({
        title: "Could not remove product",
        description: errorMessage(err),
        variant: "destructive",
      }),
  });

  return (
    <div
      className={`border-b last:border-b-0 ${expanded ? "bg-muted/30" : "hover:bg-muted/20"}`}
    >
      <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:flex-nowrap sm:gap-3">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-start gap-2 text-left sm:items-center"
          onClick={onToggle}
          aria-expanded={expanded}
        >
          <span className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden>
            {expanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </span>
          <span className="min-w-0 flex-1 space-y-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="truncate font-medium text-foreground">{product.name}</span>
              <Badge variant="outline" className="font-mono text-[10px]">
                CN {product.cnCode}
              </Badge>
              <Badge
                variant="secondary"
                className={`text-[10px] ${needsAttention ? "" : "text-emerald-700"}`}
              >
                {next.label}
              </Badge>
            </span>
            <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
              <span>
                {tonnes > 0
                  ? `${tonnes.toLocaleString(undefined, { maximumFractionDigits: 1 })} t exported`
                  : "No volume yet"}
              </span>
              <span>{formatCbamIntensityShort(product)}</span>
            </span>
          </span>
        </button>

        {canWrite && (
          <div className="ml-auto flex shrink-0 items-center gap-1 pl-8 sm:pl-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2"
              onClick={(e) => {
                e.stopPropagation();
                duplicateMut.mutate();
              }}
              disabled={duplicateMut.isPending}
              aria-label={`Duplicate ${product.name}`}
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2"
              onClick={(e) => {
                e.stopPropagation();
                if (
                  window.confirm(
                    `Remove “${product.name}” and its ${year} CBAM inputs, evidence, and supplier requests?`,
                  )
                ) {
                  removeMut.mutate();
                }
              }}
              disabled={removeMut.isPending}
              aria-label={`Remove ${product.name}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
