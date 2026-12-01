import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Filter,
  Download,
  Eye,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Paperclip,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEmissions, useFacilities } from "@/hooks/use-data";
import { useActiveClientStore } from "@/hooks/use-active-client-store";
import { formatEmissionMass } from "@/lib/format-emissions";
import {
  attachActivityEvidence,
  fetchActivityEvidenceContent,
  fetchUploadContent,
  listActivityEvidence,
} from "@/lib/uploads-api";
import type { EmissionRecord } from "@/lib/mock-data";

export default function Emissions() {
  const { data: emissions, isLoading } = useEmissions();
  const { data: orgFacilities = [] } = useFacilities();
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const queryClient = useQueryClient();
  const evidenceInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState("all");
  const [facility, setFacility] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<EmissionRecord | null>(null);
  const [sourceBusy, setSourceBusy] = useState(false);
  const PAGE_SIZE = 12;

  const evidenceQuery = useQuery({
    queryKey: ["activity-evidence", orgId, selected?.id],
    queryFn: () => listActivityEvidence(orgId!, selected!.id),
    enabled: Boolean(orgId && selected?.id),
  });

  const attachMutation = useMutation({
    mutationFn: (file: File) => attachActivityEvidence(orgId!, selected!.id, file),
    onSuccess: () => {
      toast.success("Evidence attached");
      void queryClient.invalidateQueries({
        queryKey: ["activity-evidence", orgId, selected?.id],
      });
      void queryClient.invalidateQueries({ queryKey: ["audit-events", orgId] });
      void queryClient.invalidateQueries({ queryKey: ["completeness", orgId] });
    },
    onError: (e: unknown) => {
      toast.error("Could not attach evidence", {
        description: e instanceof Error ? e.message : "Try again.",
      });
    },
  });

  const downloadSource = async () => {
    if (!orgId || !selected?.sourceUploadId) return;
    setSourceBusy(true);
    try {
      const content = await fetchUploadContent(orgId, selected.sourceUploadId, {
        download: true,
      });
      const a = document.createElement("a");
      a.href = content.objectUrl;
      a.download = content.filename || selected.sourceDoc;
      a.click();
      URL.revokeObjectURL(content.objectUrl);
    } catch (e) {
      toast.error("Download failed", {
        description: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setSourceBusy(false);
    }
  };

  const downloadEvidence = async (attachmentId: string) => {
    if (!orgId || !selected) return;
    try {
      const content = await fetchActivityEvidenceContent(
        orgId,
        selected.id,
        attachmentId,
        { download: true },
      );
      const a = document.createElement("a");
      a.href = content.objectUrl;
      a.download = content.filename;
      a.click();
      URL.revokeObjectURL(content.objectUrl);
    } catch (e) {
      toast.error("Download failed", {
        description: e instanceof Error ? e.message : "Try again.",
      });
    }
  };

  const facilities = useMemo(
    () =>
      Array.from(
        new Set([
          ...orgFacilities.map((f) => f.name),
          ...(emissions ?? []).map((e) => e.facility),
        ].filter((f) => f && f !== "—")),
      ),
    [emissions, orgFacilities],
  );

  const filtered = (emissions ?? [])
    .filter((e) => {
      if (scope !== "all" && e.scope !== scope) return false;
      if (facility !== "all" && e.facility !== facility) return false;
      if (search && !e.activity.toLowerCase().includes(search.toLowerCase()) && !e.factorName.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const totals = {
    total: filtered.reduce((acc, e) => acc + e.kgCO2e, 0),
    scope1: filtered.filter((e) => e.scope === "Scope 1").reduce((acc, e) => acc + e.kgCO2e, 0),
    scope2: filtered.filter((e) => e.scope === "Scope 2").reduce((acc, e) => acc + e.kgCO2e, 0),
    scope3: filtered.filter((e) => e.scope === "Scope 3").reduce((acc, e) => acc + e.kgCO2e, 0),
  };

  const exportCsv = () => {
    const header = [
      "date",
      "activity",
      "facility",
      "scope",
      "category",
      "quantity",
      "unit",
      "factor",
      "kgCO2e",
      "source",
    ];
    const rows = filtered.map((e) =>
      [
        e.date,
        e.activity,
        e.facility,
        e.scope,
        e.category,
        e.quantity,
        e.unit,
        e.factorName,
        e.kgCO2e,
        e.sourceDoc,
      ]
        .map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "emissions-ledger.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader
        title="Emissions ledger"
        subtitle="Every approved activity record with its applied emission factor and traceable source document."
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="w-4 h-4 mr-2" />
            Export CSV
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Total emissions", val: totals.total, color: "text-foreground" },
          { label: "Scope 1", val: totals.scope1, color: "text-foreground" },
          { label: "Scope 2", val: totals.scope2, color: "text-foreground" },
          { label: "Scope 3", val: totals.scope3, color: "text-foreground" },
        ].map((m) => {
          const formatted = formatEmissionMass(m.val);
          return (
          <Card key={m.label}>
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">{m.label}</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className={`text-xl font-semibold tracking-tight ${m.color}`}>
                  {formatted.amount}
                </span>
                <span className="text-xs text-muted-foreground">{formatted.unit}</span>
              </div>
            </CardContent>
          </Card>
          );
        })}
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col xl:flex-row xl:items-center gap-3 mb-4">
            <div className="text-sm text-muted-foreground">
              Posted ledger records only — approve documents on Uploads to add rows here.
            </div>

            <div className="flex-1" />

            <div className="relative w-full xl:w-64">
              <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Search activity or factor..."
                className="pl-8"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger className="w-full xl:w-36">
                <Filter className="w-4 h-4 mr-1 text-muted-foreground" />
                <SelectValue placeholder="Scope" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All scopes</SelectItem>
                <SelectItem value="Scope 1">Scope 1</SelectItem>
                <SelectItem value="Scope 2">Scope 2</SelectItem>
                <SelectItem value="Scope 3">Scope 3</SelectItem>
              </SelectContent>
            </Select>

            <Select value={facility} onValueChange={setFacility}>
              <SelectTrigger className="w-full xl:w-48">
                <SelectValue placeholder="Facility" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All facilities</SelectItem>
                {facilities.map((f) => (
                  <SelectItem key={f} value={f}>{f}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Activity</TableHead>
                  <TableHead>Facility</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead className="text-right">Quantity</TableHead>
                  <TableHead className="text-right">Factor</TableHead>
                  <TableHead className="text-right">kgCO2e</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[60px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={9}><Skeleton className="h-6 w-full" /></TableCell>
                  </TableRow>
                ))}
                {!isLoading && pageRows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-12 text-sm text-muted-foreground">
                      No matching emission records.
                    </TableCell>
                  </TableRow>
                )}
                {!isLoading && pageRows.map((e) => (
                  <TableRow key={e.id} className="cursor-pointer" onClick={() => setSelected(e)}>
                    <TableCell className="text-sm text-muted-foreground tabular-nums">{e.date}</TableCell>
                    <TableCell>
                      <div className="text-sm font-medium text-foreground">{e.activity}</div>
                      <div className="text-xs text-muted-foreground truncate max-w-[300px]">{e.factorName}</div>
                    </TableCell>
                    <TableCell className="text-sm">{e.facility}</TableCell>
                    <TableCell><span className="text-xs px-2 py-0.5 rounded bg-muted text-foreground font-medium">{e.scope}</span></TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {e.quantity.toLocaleString("en-IN", { maximumFractionDigits: 1 })}
                      <span className="text-muted-foreground ml-1">{e.unit}</span>
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums text-muted-foreground">{e.emissionFactor}</TableCell>
                    <TableCell className="text-right text-sm font-medium tabular-nums">{e.kgCO2e.toLocaleString("en-IN", { maximumFractionDigits: 1 })}</TableCell>
                    <TableCell><StatusBadge status={e.status} /></TableCell>
                    <TableCell onClick={(ev) => ev.stopPropagation()}>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelected(e)}>
                        <Eye className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between mt-4">
            <div className="text-xs text-muted-foreground">
              Showing {filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length} records
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="text-xs tabular-nums">Page {page} of {totalPages}</span>
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>Emission record</SheetTitle>
                <SheetDescription>Full audit trail for record {selected.id}</SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-5">
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">Activity</div>
                  <div className="text-sm font-medium text-foreground">{selected.activity}</div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {[
                    ["Date", selected.date],
                    ["Facility", selected.facility],
                    ["Scope", selected.scope],
                    ["Category", selected.category],
                    ["Quantity", `${selected.quantity} ${selected.unit}`],
                    ["Factor value", `${selected.emissionFactor}`],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">{k}</div>
                      <div className="text-sm text-foreground">{v}</div>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">Emission factor used</div>
                  <div className="text-sm text-foreground">{selected.factorName}</div>
                  <div className="mt-3 grid grid-cols-2 gap-4">
                    {[
                      ["Source", selected.factorSourceName || "—"],
                      ["Region", selected.factorRegion || "—"],
                      ["Source year", selected.factorEffectiveYear ? String(selected.factorEffectiveYear) : "—"],
                      ["Version", selected.factorSourceVersion || "—"],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">{k}</div>
                        <div className="text-sm text-foreground break-all">{v}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-md bg-primary/5 border border-primary/20 p-4">
                  <div className="text-xs text-muted-foreground">Calculated emissions</div>
                  <div className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
                    {selected.kgCO2e.toLocaleString("en-IN", { maximumFractionDigits: 1 })} <span className="text-sm font-normal text-muted-foreground">kgCO2e</span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" /> {selected.quantity} × {selected.emissionFactor} = {selected.kgCO2e.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">Source document</div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start"
                    disabled={!selected.sourceUploadId || sourceBusy}
                    onClick={() => void downloadSource()}
                  >
                    {sourceBusy ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4 mr-2" />
                    )}
                    {selected.sourceDoc || "Original upload"}
                  </Button>
                </div>
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-2">
                    Supplemental evidence
                  </div>
                  <div className="space-y-2">
                    {(evidenceQuery.data ?? []).length === 0 && !evidenceQuery.isLoading && (
                      <p className="text-xs text-muted-foreground">
                        No extra files yet. Attach invoices, meter photos, or supporting docs.
                      </p>
                    )}
                    {(evidenceQuery.data ?? []).map((att) => (
                      <Button
                        key={att.id}
                        variant="outline"
                        size="sm"
                        className="w-full justify-start"
                        onClick={() => void downloadEvidence(att.id)}
                      >
                        <Paperclip className="w-4 h-4 mr-2 shrink-0" />
                        <span className="truncate">{att.originalFilename}</span>
                      </Button>
                    ))}
                    <input
                      ref={evidenceInputRef}
                      type="file"
                      className="hidden"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx,.xls,.txt,.tsv"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) attachMutation.mutate(file);
                      }}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      disabled={!orgId || attachMutation.isPending}
                      onClick={() => evidenceInputRef.current?.click()}
                    >
                      {attachMutation.isPending ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Paperclip className="w-4 h-4 mr-2" />
                      )}
                      Attach evidence
                    </Button>
                  </div>
                </div>
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-2">Approval</div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={selected.status} />
                    {selected.approvedBy && (
                      <span className="text-xs text-muted-foreground">by {selected.approvedBy}</span>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
