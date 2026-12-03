import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Filter,
  Download,
  Eye,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { useAuthStore, useCan } from "@/hooks/use-auth";
import { formatEmissionMass } from "@/lib/format-emissions";
import { correctActivityRecord } from "@/lib/integrations-api";
import { integrationErrorMessage } from "@/lib/integration-errors";
import { invalidateOrgWorkspace } from "@/lib/query-invalidation";
import type { EmissionRecord } from "@/lib/mock-data";
import { toast } from "sonner";

export default function Emissions() {
  const canReadEmissions = useCan("emissions.read");
  const canDownloadReport = useCan("report.download");

  const { data: emissions, isLoading } = useEmissions(canReadEmissions);
  const { data: orgFacilities = [] } = useFacilities();
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const canCorrect = useAuthStore((s) => s.access?.kind === "consultant" && s.access.permissions.readOnly !== true);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState("all");
  const [facility, setFacility] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<EmissionRecord | null>(null);
  const [correctionDescription, setCorrectionDescription] = useState("");
  const [correctionQuantity, setCorrectionQuantity] = useState("");
  const [correctionUnit, setCorrectionUnit] = useState("");
  const [correctionDate, setCorrectionDate] = useState("");
  const [correctionError, setCorrectionError] = useState<string | null>(null);
  const PAGE_SIZE = 12;

  useEffect(() => {
    if (!selected) return;
    setCorrectionDescription(selected.activity);
    setCorrectionQuantity(String(selected.quantity));
    setCorrectionUnit(selected.unit);
    setCorrectionDate(selected.date);
    setCorrectionError(null);
  }, [selected]);

  const correction = useMutation({
    mutationFn: () => {
      if (!orgId || !selected) throw new Error("Choose a client first.");
      const quantity = Number(correctionQuantity);
      return correctActivityRecord(orgId, selected.id, {
        description: correctionDescription.trim(),
        quantity,
        unit: correctionUnit.trim(),
        activityDate: correctionDate,
      });
    },
    onSuccess: () => {
      toast.success("Correction saved");
      setSelected(null);
      invalidateOrgWorkspace(queryClient, orgId);
    },
    onError: (error) => {
      setCorrectionError(integrationErrorMessage(error, "Could not save this correction."));
    },
  });

  const facilities = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...orgFacilities.map((f) => f.name),
            ...(emissions ?? []).map((e) => e.facility),
          ].filter((f) => f && f !== "—"),
        ),
      ),
    [emissions, orgFacilities],
  );

  const filtered = (emissions ?? [])
    .filter((e) => {
      if (scope !== "all" && e.scope !== scope) return false;
      if (facility !== "all" && e.facility !== facility) return false;

      if (
        search &&
        !e.activity.toLowerCase().includes(search.toLowerCase()) &&
        !e.factorName.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }

      return true;
    })
    .sort(
      (a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime(),
    );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  const pageRows = filtered.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const totals = {
    total: filtered.reduce((acc, e) => acc + e.kgCO2e, 0),
    scope1: filtered
      .filter((e) => e.scope === "Scope 1")
      .reduce((acc, e) => acc + e.kgCO2e, 0),
    scope2: filtered
      .filter((e) => e.scope === "Scope 2")
      .reduce((acc, e) => acc + e.kgCO2e, 0),
    scope3: filtered
      .filter((e) => e.scope === "Scope 3")
      .reduce((acc, e) => acc + e.kgCO2e, 0),
  };

  const exportCsv = () => {
    if (!canReadEmissions || !canDownloadReport) return;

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

  if (!canReadEmissions) {
    return (
      <>
        <PageHeader
          title="Emissions ledger"
          subtitle="You do not have permission to view emissions records."
        />

        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            You need the emissions.read permission to access this page.
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Emissions ledger"
        subtitle="Every approved activity record with its applied emission factor and traceable source document."
        actions={
          canDownloadReport ? (
            <Button
              variant="outline"
              onClick={exportCsv}
              disabled={filtered.length === 0}
            >
              <Download className="w-4 h-4 mr-2" />
              Export CSV
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {[
          {
            label: "Total emissions",
            val: totals.total,
            color: "text-foreground",
          },
          {
            label: "Scope 1",
            val: totals.scope1,
            color: "text-foreground",
          },
          {
            label: "Scope 2",
            val: totals.scope2,
            color: "text-foreground",
          },
          {
            label: "Scope 3",
            val: totals.scope3,
            color: "text-foreground",
          },
        ].map((m) => {
          const formatted = formatEmissionMass(m.val);

          return (
            <Card key={m.label}>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">
                  {m.label}
                </div>

                <div className="mt-1 flex items-baseline gap-1">
                  <span
                    className={`text-xl font-semibold tracking-tight ${m.color}`}
                  >
                    {formatted.amount}
                  </span>

                  <span className="text-xs text-muted-foreground">
                    {formatted.unit}
                  </span>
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
              Posted ledger records only — approve documents on Uploads to add
              rows here.
            </div>

            <div className="flex-1" />

            <div className="relative w-full xl:w-64">
              <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />

              <Input
                placeholder="Search activity or factor..."
                className="pl-8"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <Select
              value={scope}
              onValueChange={(value) => {
                setScope(value);
                setPage(1);
              }}
            >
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

            <Select
              value={facility}
              onValueChange={(value) => {
                setFacility(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full xl:w-48">
                <SelectValue placeholder="Facility" />
              </SelectTrigger>

              <SelectContent>
                <SelectItem value="all">All facilities</SelectItem>

                {facilities.map((f) => (
                  <SelectItem key={f} value={f}>
                    {f}
                  </SelectItem>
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
                {isLoading &&
                  Array.from({ length: 8 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={9}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ))}

                {!isLoading && pageRows.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="text-center py-12 text-sm text-muted-foreground"
                    >
                      No matching emission records.
                    </TableCell>
                  </TableRow>
                )}

                {!isLoading &&
                  pageRows.map((e) => (
                    <TableRow
                      key={e.id}
                      className="cursor-pointer"
                      onClick={() => setSelected(e)}
                    >
                      <TableCell className="text-sm text-muted-foreground tabular-nums">
                        {e.date}
                      </TableCell>

                      <TableCell>
                        <div className="text-sm font-medium text-foreground">
                          {e.activity}
                        </div>

                        <div className="text-xs text-muted-foreground truncate max-w-[300px]">
                          {e.factorName}
                        </div>
                      </TableCell>

                      <TableCell className="text-sm">
                        {e.facility}
                      </TableCell>

                      <TableCell>
                        <span className="text-xs px-2 py-0.5 rounded bg-muted text-foreground font-medium">
                          {e.scope}
                        </span>
                      </TableCell>

                      <TableCell className="text-right text-sm tabular-nums">
                        {e.quantity.toLocaleString("en-IN", {
                          maximumFractionDigits: 1,
                        })}
                        <span className="text-muted-foreground ml-1">
                          {e.unit}
                        </span>
                      </TableCell>

                      <TableCell className="text-right text-sm tabular-nums text-muted-foreground">
                        {e.emissionFactor}
                      </TableCell>

                      <TableCell className="text-right text-sm font-medium tabular-nums">
                        {e.kgCO2e.toLocaleString("en-IN", {
                          maximumFractionDigits: 1,
                        })}
                      </TableCell>

                      <TableCell>
                        <StatusBadge status={e.status} />
                      </TableCell>

                      <TableCell
                        onClick={(ev) => ev.stopPropagation()}
                      >
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => setSelected(e)}
                        >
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
              Showing{" "}
              {filtered.length === 0
                ? 0
                : (page - 1) * PAGE_SIZE + 1}
              –{Math.min(page * PAGE_SIZE, filtered.length)} of{" "}
              {filtered.length} records
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() =>
                  setPage((p) => Math.max(1, p - 1))
                }
                disabled={page === 1}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>

              <span className="text-xs tabular-nums">
                Page {page} of {totalPages}
              </span>

              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() =>
                  setPage((p) => Math.min(totalPages, p + 1))
                }
                disabled={page === totalPages}
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Sheet
        open={!!selected}
        onOpenChange={(open) => !open && setSelected(null)}
      >
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>Emission record</SheetTitle>
                <SheetDescription>
                  Full audit trail for record {selected.id}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-6 space-y-5">
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">
                    Activity
                  </div>

                  <div className="text-sm font-medium text-foreground">
                    {selected.activity}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {[
                    ["Date", selected.date],
                    ["Facility", selected.facility],
                    ["Scope", selected.scope],
                    ["Category", selected.category],
                    [
                      "Quantity",
                      `${selected.quantity} ${selected.unit}`,
                    ],
                    ["Factor value", `${selected.emissionFactor}`],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">
                        {k}
                      </div>

                      <div className="text-sm text-foreground">
                        {v}
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">
                    Emission factor used
                  </div>

                  <div className="text-sm text-foreground">
                    {selected.factorName}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-4">
                    {[
                      [
                        "Source",
                        selected.factorSourceName || "—",
                      ],
                      [
                        "Region",
                        selected.factorRegion || "—",
                      ],
                      [
                        "Source year",
                        selected.factorEffectiveYear
                          ? String(selected.factorEffectiveYear)
                          : "—",
                      ],
                      [
                        "Version",
                        selected.factorSourceVersion || "—",
                      ],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">
                          {k}
                        </div>

                        <div className="text-sm text-foreground break-all">
                          {v}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-md bg-primary/5 border border-primary/20 p-4">
                  <div className="text-xs text-muted-foreground">
                    Calculated emissions
                  </div>

                  <div className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
                    {selected.kgCO2e.toLocaleString("en-IN", {
                      maximumFractionDigits: 1,
                    })}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      kgCO2e
                    </span>
                  </div>

                  <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" />
                    {selected.quantity} × {selected.emissionFactor} ={" "}
                    {selected.kgCO2e.toFixed(2)}
                  </div>
                </div>

                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">
                    Source document
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start"
                  >
                    <Eye className="w-4 h-4 mr-2" />
                    {selected.sourceDoc}
                  </Button>
                </div>
                {canCorrect ? (
                  <div className="space-y-3 border-t pt-4">
                    <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Correct this line</div>
                    <p className="text-xs text-muted-foreground">
                      A correction keeps the previous values in the audit trail. You cannot correct a line you approved, and a closed period blocks it.
                    </p>
                    {correctionError ? (
                      <Alert variant="destructive">
                        <AlertDescription>{correctionError}</AlertDescription>
                      </Alert>
                    ) : null}
                    <div className="space-y-2">
                      <Label htmlFor="correction-description">Description</Label>
                      <Input id="correction-description" value={correctionDescription} onChange={(event) => setCorrectionDescription(event.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label htmlFor="correction-quantity">Quantity</Label>
                        <Input id="correction-quantity" inputMode="decimal" value={correctionQuantity} onChange={(event) => setCorrectionQuantity(event.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="correction-unit">Unit</Label>
                        <Input id="correction-unit" value={correctionUnit} onChange={(event) => setCorrectionUnit(event.target.value)} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="correction-date">Date</Label>
                      <Input id="correction-date" type="date" value={correctionDate} onChange={(event) => setCorrectionDate(event.target.value)} />
                    </div>
                    <Button
                      type="button"
                      onClick={() => {
                        setCorrectionError(null);
                        correction.mutate();
                      }}
                      disabled={correction.isPending || !orgId}
                    >
                      {correction.isPending ? "Saving…" : "Approve correction"}
                    </Button>
                  </div>
                ) : null}
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-2">
                    Approval
                  </div>

                  <div className="flex items-center gap-2">
                    <StatusBadge status={selected.status} />

                    {selected.approvedBy && (
                      <span className="text-xs text-muted-foreground">
                        by {selected.approvedBy}
                      </span>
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
