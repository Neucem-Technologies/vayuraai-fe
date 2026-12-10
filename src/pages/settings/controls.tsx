
/**
 * Org controls: close reporting periods, browse audit events, download assurance ZIP.
 * Backend: /organisations/:orgId/reporting-periods and /organisations/:orgId/audit/*
 */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Lock, Unlock } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { useCan } from "@/hooks/use-auth";
import { ApiRequestError } from "@/lib/api-client";
import {
  closeReportingPeriod,
  downloadAssurancePack,
  listAuditEvents,
  listReportingPeriods,
  reopenReportingPeriod,
  upsertReportingPeriod,
} from "@/lib/controls-api";
import { listRecentFys, readStoredReportingFy } from "@/lib/reporting-fy";
import { toast } from "sonner";

const AUDIT_ACTION_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "All actions" },
  { value: "upload_created", label: "Upload created" },
  { value: "review_draft_saved", label: "Review draft saved" },
  { value: "review_approved", label: "Review approved" },
  { value: "review_rejected", label: "Review rejected" },
  { value: "report_created", label: "Report created" },
  { value: "report_submitted", label: "Report submitted" },
  { value: "report_downloaded", label: "Report downloaded" },
  { value: "period_closed", label: "Period closed" },
  { value: "period_reopened", label: "Period reopened" },
  { value: "assurance_pack_downloaded", label: "Assurance pack downloaded" },
  { value: "verifier_invited", label: "Verifier invited" },
  { value: "verification_opened", label: "Verification opened" },
  { value: "verification_closed", label: "Verification closed" },
  { value: "cbam_product_saved", label: "CBAM product saved" },
  { value: "cbam_product_deleted", label: "CBAM product deleted" },
  { value: "cbam_period_saved", label: "CBAM volume & verification saved" },
  { value: "cbam_input_saved", label: "CBAM input saved" },
  { value: "cbam_input_deleted", label: "CBAM input deleted" },
  { value: "cbam_evidence_attached", label: "CBAM evidence attached" },
  { value: "cbam_evidence_deleted", label: "CBAM evidence deleted" },
  { value: "cbam_supplier_request_sent", label: "CBAM supplier request sent" },
  { value: "cbam_supplier_submission_received", label: "CBAM supplier submission received" },
  { value: "cbam_pack_downloaded", label: "CBAM buyer pack downloaded" },
  { value: "whatsapp_linked", label: "WhatsApp linked" },
  { value: "whatsapp_unlinked", label: "WhatsApp unlinked" },
];

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SettingsControls() {
  const activeClient = useActiveClient();
  const orgId = activeClient?.id ?? null;

  // RBAC permissions
  const canManagePeriods = useCan("period.manage");
  const canReopenPeriods = useCan("period.reopen");
  const canReadAudit = useCan("audit.read");
  const canExportAssurance = useCan("assurance.export");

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
    enabled: !!orgId && canReadAudit,
  });

  const fyPresets = useMemo(() => listRecentFys(4), []);

  const applyAuditFilters = () => {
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
    setAuditFilters({});
  };

  const upsert = useMutation({
    mutationFn: () =>
      upsertReportingPeriod(orgId!, { label, periodStart, periodEnd }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["reporting-periods", orgId],
      });
      toast.success("Reporting period saved");
    },
    onError: (e) =>
      toast.error("Could not save period", {
        description: e instanceof ApiRequestError ? e.message : "Try again.",
      }),
  });

  const closeMut = useMutation({
    mutationFn: (periodId: string) =>
      closeReportingPeriod(orgId!, periodId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["reporting-periods", orgId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["audit-events", orgId],
      });
      toast.success("Period closed — approvals in this window are blocked");
    },
    onError: (e) =>
      toast.error("Could not close period", {
        description: e instanceof ApiRequestError ? e.message : "Try again.",
      }),
  });

  const reopenMut = useMutation({
    mutationFn: (periodId: string) =>
      reopenReportingPeriod(orgId!, periodId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["reporting-periods", orgId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["audit-events", orgId],
      });
      toast.success("Period reopened");
    },
    onError: (e) =>
      toast.error("Could not reopen period", {
        description: e instanceof ApiRequestError ? e.message : "Try again.",
      }),
  });

  const packMut = useMutation({
    mutationFn: () =>
      downloadAssurancePack(orgId!, packStart, packEnd),
    onSuccess: () => toast.success("Assurance pack downloaded"),
    onError: (e) =>
      toast.error("Download failed", {
        description: e instanceof Error ? e.message : "Try again.",
      }),
  });

  if (!orgId) {
    return (
      <p className="text-sm text-muted-foreground">
        Select an organisation to manage controls.
      </p>
    );
  }

  return (
    <>
      <PageHeader
        title="Controls & assurance"
        subtitle="Close reporting periods, review the audit trail, and export an assurance evidence pack."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Reporting periods */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Reporting periods</CardTitle>
            <CardDescription>
              Closed periods block new activity approvals for dates inside the
              window. Reopening requires an administrator.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {canManagePeriods && (
              <>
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
                    <Input
                      className="mt-1"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                    />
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
              </>
            )}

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

                  {!periods.isLoading &&
                    (periods.data?.length ?? 0) === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="text-sm text-muted-foreground"
                        >
                          No periods yet — save an Indian FY window above.
                        </TableCell>
                      </TableRow>
                    )}

                  {periods.data?.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="text-sm font-medium">{p.label}</div>
                        <div className="text-xs text-muted-foreground">
                          {p.periodStart} â†’ {p.periodEnd}
                        </div>
                      </TableCell>

                      <TableCell>
                        <Badge
                          variant={
                            p.status === "closed" ? "secondary" : "outline"
                          }
                        >
                          {p.status}
                        </Badge>
                      </TableCell>

                      <TableCell>
                        {p.status === "open" ? (
                          canManagePeriods ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => closeMut.mutate(p.id)}
                              disabled={closeMut.isPending}
                            >
                              <Lock className="w-3.5 h-3.5 mr-1" />
                              Close
                            </Button>
                          ) : null
                        ) : canReopenPeriods ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => reopenMut.mutate(p.id)}
                            disabled={reopenMut.isPending}
                          >
                            <Unlock className="w-3.5 h-3.5 mr-1" />
                            Reopen
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* Assurance pack */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Assurance pack</CardTitle>
            <CardDescription>
              ZIP of ledger lines, audit events, uploads, reports metadata,
              offsets, and period locks for the selected window.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {canExportAssurance && (
              <>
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

                <Button
                  onClick={() => packMut.mutate()}
                  disabled={packMut.isPending}
                >
                  <Download className="w-4 h-4 mr-2" />
                  Download ZIP
                </Button>
              </>
            )}

            <p className="text-xs text-muted-foreground">
              Inventory totals in reports exclude carbon offsets unless a
              disclosure explicitly states otherwise.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Audit log — visible only with audit.read permission */}
      {canReadAudit && (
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
                  {!audits.isLoading && !audits.isError && (audits.data?.events.length ?? 0) === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} className="text-sm text-muted-foreground">
                        No audit events for these filters. New uploads, approvals, reports, and verification
                        actions will appear here.
                      </TableCell>
                    </TableRow>
                  )}
                  {audits.data?.events.map((ev) => (
                    <TableRow key={ev.id}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatWhen(ev.createdAt)}
                      </TableCell>
                      <TableCell className="text-sm font-medium">{ev.action}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {ev.summary ?? `${ev.entityType} ${ev.entityId}`}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
