/**
 * Org controls: close reporting periods, browse audit events, download assurance ZIP.
 * Backend: /organisations/:orgId/reporting-periods and /organisations/:orgId/audit/*
 */
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Lock, Unlock } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useActiveClient } from "@/hooks/use-active-client";
import { useIsConsultantAdmin } from "@/hooks/use-auth";
import { ApiRequestError } from "@/lib/api-client";
import {
  closeReportingPeriod,
  downloadAssurancePack,
  listAuditEvents,
  listReportingPeriods,
  reopenReportingPeriod,
  upsertReportingPeriod,
} from "@/lib/controls-api";
import { DataCompletenessCard } from "@/components/data-completeness-card";
import { listRecentFys, readStoredReportingFy } from "@/lib/reporting-fy";
import { toast } from "sonner";

const AUDIT_ACTION_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "All actions" },
  { value: "upload_created", label: "Upload created" },
  { value: "pipeline_step_completed", label: "Pipeline step completed" },
  { value: "review_draft_saved", label: "Review draft saved" },
  { value: "review_approved", label: "Review approved" },
  { value: "review_rejected", label: "Review rejected" },
  { value: "activity_record_revised", label: "Activity record revised" },
  { value: "evidence_attached", label: "Evidence attached" },
  { value: "vendor_invited", label: "Vendor invited" },
  { value: "vendor_reminded", label: "Vendor reminded" },
  { value: "vendor_submitted", label: "Vendor submitted" },
  { value: "vendor_submission_accepted", label: "Vendor submission accepted" },
  { value: "vendor_submission_rejected", label: "Vendor submission rejected" },
  { value: "report_created", label: "Report created" },
  { value: "report_submitted", label: "Report submitted" },
  { value: "report_viewed", label: "Report viewed" },
  { value: "report_downloaded", label: "Report downloaded" },
  { value: "emission_factor_synced", label: "Emission factor synced" },
  { value: "factor_overridden", label: "Factor overridden" },
  { value: "period_closed", label: "Period closed" },
  { value: "period_reopened", label: "Period reopened" },
  { value: "assurance_pack_downloaded", label: "Assurance pack downloaded" },
  { value: "verifier_invited", label: "Verifier invited" },
  { value: "verification_opened", label: "Verification opened" },
  { value: "verification_closed", label: "Verification closed" },
];

const AUDIT_ACTION_LABEL = Object.fromEntries(
  AUDIT_ACTION_OPTIONS.filter((o) => o.value !== "all").map((o) => [o.value, o.label]),
) as Record<string, string>;

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatAuditAction(action: string): string {
  return AUDIT_ACTION_LABEL[action] ?? action.replace(/_/g, " ");
}

export default function SettingsControls() {
  const activeClient = useActiveClient();
  const orgId = activeClient?.id ?? null;
  const isAdmin = useIsConsultantAdmin();
  const queryClient = useQueryClient();
  const defaultFy = readStoredReportingFy();
  const [label, setLabel] = useState(defaultFy.label);
  const [periodStart, setPeriodStart] = useState(defaultFy.periodStart);
  const [periodEnd, setPeriodEnd] = useState(defaultFy.periodEnd);
  const [packStart, setPackStart] = useState(defaultFy.periodStart);
  const [packEnd, setPackEnd] = useState(defaultFy.periodEnd);
  const [auditFromDraft, setAuditFromDraft] = useState(defaultFy.periodStart);
  const [auditToDraft, setAuditToDraft] = useState(defaultFy.periodEnd);
  const [auditActionDraft, setAuditActionDraft] = useState("all");
  const [auditFilters, setAuditFilters] = useState<{
    from?: string;
    to?: string;
    action?: string;
  }>({ from: defaultFy.periodStart, to: defaultFy.periodEnd });
  const [auditExtra, setAuditExtra] = useState<
    Awaited<ReturnType<typeof listAuditEvents>>["events"]
  >([]);
  const [auditCursor, setAuditCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const periods = useQuery({
    queryKey: ["reporting-periods", orgId],
    queryFn: () => listReportingPeriods(orgId!),
    enabled: !!orgId,
  });

  const audits = useQuery({
    queryKey: ["audit-events", orgId, auditFilters],
    queryFn: () =>
      listAuditEvents(orgId!, {
        limit: 50,
        from: auditFilters.from,
        to: auditFilters.to,
        action: auditFilters.action,
      }),
    enabled: !!orgId,
  });

  const auditEvents = useMemo(
    () => [...(audits.data?.events ?? []), ...auditExtra],
    [audits.data?.events, auditExtra],
  );
  const nextCursor = auditExtra.length > 0 ? auditCursor : audits.data?.nextCursor ?? null;

  // Drop appended pages when the base audit query refetches (filters, org switch, invalidate).
  useEffect(() => {
    setAuditExtra([]);
    setAuditCursor(null);
  }, [orgId, audits.dataUpdatedAt]);

  const fyPresets = useMemo(() => listRecentFys(4), []);

  const applyAuditFilters = () => {
    setAuditExtra([]);
    setAuditCursor(null);
    setAuditFilters({
      from: auditFromDraft || undefined,
      to: auditToDraft || undefined,
      action: auditActionDraft !== "all" ? auditActionDraft : undefined,
    });
  };

  const clearAuditFilters = () => {
    setAuditFromDraft("");
    setAuditToDraft("");
    setAuditActionDraft("all");
    setAuditExtra([]);
    setAuditCursor(null);
    setAuditFilters({});
  };

  const loadMoreAudits = async () => {
    if (!orgId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await listAuditEvents(orgId, {
        limit: 50,
        cursor: nextCursor,
        from: auditFilters.from,
        to: auditFilters.to,
        action: auditFilters.action,
      });
      setAuditExtra((prev) => [...prev, ...page.events]);
      setAuditCursor(page.nextCursor);
    } catch (e) {
      toast.error("Could not load more events", {
        description: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setLoadingMore(false);
    }
  };

  const exportAuditCsv = () => {
    const header = ["when", "action", "entityType", "entityId", "summary", "actorUserId"];
    const rows = auditEvents.map((ev) =>
      [
        ev.createdAt,
        ev.action,
        ev.entityType,
        ev.entityId,
        ev.summary ?? "",
        ev.actorUserId,
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "audit-log.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const upsert = useMutation({
    mutationFn: () => upsertReportingPeriod(orgId!, { label, periodStart, periodEnd }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["reporting-periods", orgId] });
      toast.success("Reporting period saved");
    },
    onError: (e) =>
      toast.error("Could not save period", {
        description: e instanceof ApiRequestError ? e.message : "Try again.",
      }),
  });

  const closeMut = useMutation({
    mutationFn: (periodId: string) => closeReportingPeriod(orgId!, periodId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["reporting-periods", orgId] });
      void queryClient.invalidateQueries({ queryKey: ["audit-events", orgId] });
      toast.success("Period closed — approvals in this window are blocked");
    },
    onError: (e) =>
      toast.error("Could not close period", {
        description: e instanceof ApiRequestError ? e.message : "Try again.",
      }),
  });

  const reopenMut = useMutation({
    mutationFn: (periodId: string) => reopenReportingPeriod(orgId!, periodId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["reporting-periods", orgId] });
      void queryClient.invalidateQueries({ queryKey: ["audit-events", orgId] });
      toast.success("Period reopened");
    },
    onError: (e) =>
      toast.error("Could not reopen period", {
        description: e instanceof ApiRequestError ? e.message : "Try again.",
      }),
  });

  const packMut = useMutation({
    mutationFn: () => downloadAssurancePack(orgId!, packStart, packEnd),
    onSuccess: () => toast.success("Assurance pack downloaded"),
    onError: (e) =>
      toast.error("Download failed", {
        description: e instanceof Error ? e.message : "Try again.",
      }),
  });

  if (!orgId) {
    return <p className="text-sm text-muted-foreground">Select an organisation to manage controls.</p>;
  }

  return (
    <>
      <PageHeader
        title="Controls & assurance"
        subtitle="Close reporting periods, review the audit trail, and export an assurance evidence pack."
      />

      <div className="mb-4">
        <DataCompletenessCard orgId={orgId} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Reporting periods</CardTitle>
            <CardDescription>
              Closed periods block new activity approvals for dates inside the window. Reopening requires an administrator.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {fyPresets.map((fy) => (
                <Button
                  key={fy.startYear}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setLabel(fy.label);
                    setPeriodStart(fy.periodStart);
                    setPeriodEnd(fy.periodEnd);
                  }}
                >
                  {fy.label}
                </Button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <Label>Label</Label>
                <Input className="mt-1" value={label} onChange={(e) => setLabel(e.target.value)} />
              </div>
              <div>
                <Label>Start</Label>
                <Input
                  className="mt-1"
                  type="date"
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                />
              </div>
              <div>
                <Label>End</Label>
                <Input
                  className="mt-1"
                  type="date"
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                />
              </div>
              <div className="flex items-end">
                <Button
                  className="w-full"
                  onClick={() => upsert.mutate()}
                  disabled={upsert.isPending || !label.trim()}
                >
                  Save period
                </Button>
              </div>
            </div>

            <div className="rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Period</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-[120px]" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {periods.isLoading && (
                    <TableRow>
                      <TableCell colSpan={3}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  )}
                  {!periods.isLoading && (periods.data?.length ?? 0) === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} className="text-sm text-muted-foreground">
                        No periods yet — save an Indian FY window above.
                      </TableCell>
                    </TableRow>
                  )}
                  {periods.data?.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="text-sm font-medium">{p.label}</div>
                        <div className="text-xs text-muted-foreground">
                          {p.periodStart} → {p.periodEnd}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={p.status === "closed" ? "secondary" : "outline"}>
                          {p.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {p.status === "open" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => closeMut.mutate(p.id)}
                            disabled={closeMut.isPending}
                          >
                            <Lock className="w-3.5 h-3.5 mr-1" />
                            Close
                          </Button>
                        ) : isAdmin ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => reopenMut.mutate(p.id)}
                            disabled={reopenMut.isPending}
                          >
                            <Unlock className="w-3.5 h-3.5 mr-1" />
                            Reopen
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">Admin only</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Assurance pack</CardTitle>
            <CardDescription>
              ZIP of ledger lines, audit events, uploads, reports metadata, offsets, and period locks for the selected window.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {fyPresets.map((fy) => (
                <Button
                  key={`pack-${fy.startYear}`}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPackStart(fy.periodStart);
                    setPackEnd(fy.periodEnd);
                  }}
                >
                  {fy.label}
                </Button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Period start</Label>
                <Input
                  className="mt-1"
                  type="date"
                  value={packStart}
                  onChange={(e) => setPackStart(e.target.value)}
                />
              </div>
              <div>
                <Label>Period end</Label>
                <Input
                  className="mt-1"
                  type="date"
                  value={packEnd}
                  onChange={(e) => setPackEnd(e.target.value)}
                />
              </div>
            </div>
            <Button onClick={() => packMut.mutate()} disabled={packMut.isPending}>
              <Download className="w-4 h-4 mr-2" />
              Download ZIP
            </Button>
            <p className="text-xs text-muted-foreground">
              Inventory totals in reports exclude carbon offsets unless a disclosure explicitly states otherwise.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">Audit log</CardTitle>
          <CardDescription>
            Control events for this organisation. Filters run on the server (indexed by org + time + action).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto_auto] md:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="audit-from">From</Label>
              <Input
                id="audit-from"
                type="date"
                value={auditFromDraft}
                onChange={(e) => setAuditFromDraft(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-to">To</Label>
              <Input
                id="audit-to"
                type="date"
                value={auditToDraft}
                onChange={(e) => setAuditToDraft(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Action</Label>
              <Select value={auditActionDraft} onValueChange={setAuditActionDraft}>
                <SelectTrigger>
                  <SelectValue placeholder="All actions" />
                </SelectTrigger>
                <SelectContent>
                  {AUDIT_ACTION_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="button" onClick={applyAuditFilters}>
              Apply
            </Button>
            <Button type="button" variant="outline" onClick={clearAuditFilters}>
              Clear
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {fyPresets.map((fy) => (
              <Button
                key={fy.label}
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setAuditFromDraft(fy.periodStart);
                  setAuditToDraft(fy.periodEnd);
                  setAuditExtra([]);
                  setAuditCursor(null);
                  setAuditFilters({
                    from: fy.periodStart,
                    to: fy.periodEnd,
                    action: auditActionDraft !== "all" ? auditActionDraft : undefined,
                  });
                }}
              >
                {fy.label}
              </Button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Showing {auditEvents.length} event{auditEvents.length === 1 ? "" : "s"}
              {nextCursor ? " (more available)" : ""}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={auditEvents.length === 0}
              onClick={exportAuditCsv}
            >
              <Download className="w-4 h-4 mr-2" />
              Export CSV
            </Button>
          </div>
          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Summary</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {audits.isLoading && (
                  <TableRow>
                    <TableCell colSpan={3}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                )}
                {audits.isError && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-sm text-destructive">
                      Could not load audit events.
                      {audits.error instanceof ApiRequestError ? ` ${audits.error.message}` : ""}
                    </TableCell>
                  </TableRow>
                )}
                {!audits.isLoading && !audits.isError && auditEvents.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-sm text-muted-foreground">
                      No audit events for these filters. New uploads, approvals, reports, and verification
                      actions will appear here.
                    </TableCell>
                  </TableRow>
                )}
                {auditEvents.map((ev) => (
                  <TableRow key={ev.id}>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatWhen(ev.createdAt)}
                    </TableCell>
                    <TableCell className="text-sm font-medium">
                      {formatAuditAction(ev.action)}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {ev.summary ?? `${ev.entityType} ${ev.entityId}`}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {nextCursor && (
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              disabled={loadingMore}
              onClick={() => void loadMoreAudits()}
            >
              {loadingMore ? "Loading…" : "Load more"}
            </Button>
          )}
        </CardContent>
      </Card>
    </>
  );
}
