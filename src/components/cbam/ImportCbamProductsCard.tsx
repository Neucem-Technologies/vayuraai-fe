import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { ApiRequestError } from "@/lib/api-client";
import { importCbamProducts } from "@/lib/cbam-api";
import {
  downloadCbamProductImportTemplate,
  parseCbamProductSpreadsheet,
  type ParsedCbamImportRow,
} from "@/lib/cbam-product-import";

function errorMessage(error: unknown) {
  return error instanceof ApiRequestError ? error.message : "Something went wrong. Try again.";
}

/**
 * Bulk-register CBAM products from CSV/Excel so catalogues of many SKUs stay manageable.
 */
export function ImportCbamProductsCard({
  orgId,
  year,
  canWrite,
}: {
  orgId: string;
  year: number;
  canWrite: boolean;
}) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ParsedCbamImportRow[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);

  const importMut = useMutation({
    mutationFn: () =>
      importCbamProducts(orgId, {
        reportingYear: year,
        rows: preview,
      }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["cbam"] });
      const failN = result.failed.length;
      toast({
        title:
          failN === 0
            ? `Imported ${result.imported} product${result.imported === 1 ? "" : "s"}`
            : `Imported ${result.imported}, ${failN} row${failN === 1 ? "" : "s"} failed`,
        description:
          failN > 0
            ? result.failed
                .slice(0, 3)
                .map((f) => `Row ${f.rowNumber}: ${f.error}`)
                .join(" · ")
            : `Volumes for ${year} saved when quantity_tonnes was set.`,
        variant: failN > 0 && result.imported === 0 ? "destructive" : "default",
      });
      if (result.imported > 0) {
        setPreview([]);
        setParseErrors([]);
        setFileName(null);
        if (inputRef.current) inputRef.current.value = "";
      }
    },
    onError: (error) =>
      toast({ title: "Import failed", description: errorMessage(error), variant: "destructive" }),
  });

  if (!canWrite) return null;

  const onPick = async (file: File | null) => {
    if (!file) return;
    setFileName(file.name);
    try {
      const parsed = await parseCbamProductSpreadsheet(file);
      setPreview(parsed.rows);
      setParseErrors(parsed.errors);
      if (parsed.rows.length === 0) {
        toast({
          title: "Nothing to import",
          description: parsed.errors[0] ?? "Check the template columns.",
          variant: "destructive",
        });
      }
    } catch {
      setPreview([]);
      setParseErrors(["Could not read that file. Use CSV or Excel."]);
      toast({
        title: "Could not read file",
        description: "Use .csv, .xlsx, or .xls from the template.",
        variant: "destructive",
      });
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileSpreadsheet className="h-4 w-4 text-primary" />
          Import many products
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          For large catalogues, upload a spreadsheet instead of adding one product at a time. Optional{" "}
          <span className="font-medium text-foreground">quantity_tonnes</span> sets EU export volume
          for {year}.
        </p>

        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => downloadCbamProductImportTemplate()}>
            <Download className="mr-1 h-4 w-4" />
            Download template
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
            <Upload className="mr-1 h-4 w-4" />
            Choose CSV / Excel
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(e) => void onPick(e.target.files?.[0] ?? null)}
          />
        </div>

        {fileName && (
          <p className="text-xs text-muted-foreground">
            File: <span className="text-foreground">{fileName}</span>
            {preview.length > 0 ? ` · ${preview.length} ready` : null}
          </p>
        )}

        {parseErrors.length > 0 && (
          <ul className="list-disc space-y-1 rounded-md border border-dashed px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            {parseErrors.slice(0, 8).map((err) => (
              <li key={err}>{err}</li>
            ))}
            {parseErrors.length > 8 ? <li>…and {parseErrors.length - 8} more</li> : null}
          </ul>
        )}

        {preview.length > 0 && (
          <div className="space-y-2">
            <div className="max-h-40 overflow-auto rounded-md border text-xs">
              <table className="w-full text-left">
                <thead className="bg-muted/50 sticky top-0">
                  <tr>
                    <th className="p-2 font-medium">Name</th>
                    <th className="p-2 font-medium">CN</th>
                    <th className="p-2 font-medium">Route</th>
                    <th className="p-2 font-medium">Tonnes</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.slice(0, 20).map((row, i) => (
                    <tr key={`${row.name}-${i}`} className="border-t">
                      <td className="p-2">{row.name}</td>
                      <td className="p-2 font-mono">{row.cnCode}</td>
                      <td className="p-2">{row.route}</td>
                      <td className="p-2 tabular-nums">
                        {row.quantityTonnes !== undefined ? row.quantityTonnes : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {preview.length > 20 && (
              <p className="text-xs text-muted-foreground">Showing first 20 of {preview.length}.</p>
            )}
            <Button
              type="button"
              size="sm"
              disabled={importMut.isPending}
              onClick={() => importMut.mutate()}
            >
              {importMut.isPending
                ? "Importing…"
                : `Import ${preview.length} product${preview.length === 1 ? "" : "s"}`}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
