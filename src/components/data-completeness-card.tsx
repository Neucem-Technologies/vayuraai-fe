import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock3, Inbox } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fetchDataCompleteness, type CompletenessStatus } from "@/lib/completeness-api";
import { readStoredReportingFy } from "@/lib/reporting-fy";
import { ApiRequestError } from "@/lib/api-client";
import { cn } from "@/lib/utils";

function statusMeta(status: CompletenessStatus): {
  label: string;
  className: string;
  icon: typeof Inbox;
} {
  switch (status) {
    case "posted":
      return {
        label: "Posted",
        className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
        icon: CheckCircle2,
      };
    case "needs_review":
      return {
        label: "Needs review",
        className: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
        icon: AlertTriangle,
      };
    case "processing":
      return {
        label: "In progress",
        className: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20",
        icon: Clock3,
      };
    default:
      return {
        label: "Missing",
        className: "bg-muted text-muted-foreground border-border",
        icon: Inbox,
      };
  }
}

export function DataCompletenessCard({ orgId }: { orgId: string }) {
  const fy = readStoredReportingFy();
  const query = useQuery({
    queryKey: ["completeness", orgId, fy.periodStart, fy.periodEnd],
    queryFn: () =>
      fetchDataCompleteness(orgId, {
        periodStart: fy.periodStart,
        periodEnd: fy.periodEnd,
      }),
  });

  const data = query.data;
  const periodLabel = data?.periodLabel ?? fy.label;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="text-base">Data completeness</CardTitle>
          <CardDescription>
            Sites for {periodLabel} ({fy.periodStart} → {fy.periodEnd}). Missing sites need evidence
            before the period is report-ready.
          </CardDescription>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/uploads">Upload</Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {query.isLoading && <Skeleton className="h-28 w-full" />}
        {query.isError && (
          <p className="text-sm text-destructive">
            Could not load completeness
            {query.error instanceof ApiRequestError ? `: ${query.error.message}` : "."}
          </p>
        )}
        {data && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <SummaryChip label="Sites" value={data.summary.sites} />
              <SummaryChip label="Posted" value={data.summary.posted} tone="green" />
              <SummaryChip label="Needs review" value={data.summary.needsReview} tone="amber" />
              <SummaryChip label="Missing" value={data.summary.missing} tone="muted" />
            </div>
            <div className="rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Site</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Uploads</TableHead>
                    <TableHead className="text-right">Posted lines</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.sites.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-sm text-muted-foreground">
                        Add facilities under Organisation, then upload bills for this period.
                      </TableCell>
                    </TableRow>
                  )}
                  {data.sites.map((site) => {
                    const meta = statusMeta(site.status);
                    const Icon = meta.icon;
                    return (
                      <TableRow key={`${site.facilityId ?? "none"}-${site.facilityName}`}>
                        <TableCell className="font-medium text-sm">{site.facilityName}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={cn("gap-1 font-normal", meta.className)}>
                            <Icon className="h-3 w-3" />
                            {meta.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums">
                          {site.uploadCount}
                          {site.needsReviewCount > 0 ? (
                            <span className="text-amber-600 dark:text-amber-400">
                              {" "}
                              · {site.needsReviewCount} review
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums">
                          {site.postedLineCount}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            {data.summary.missing + data.summary.needsReview > 0 && (
              <p className="text-xs text-muted-foreground">
                Next: upload for missing sites, then approve anything in Needs review.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function SummaryChip({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: number;
  tone?: "default" | "green" | "amber" | "muted";
}) {
  const toneClass =
    tone === "green"
      ? "border-emerald-500/20 bg-emerald-500/5"
      : tone === "amber"
        ? "border-amber-500/20 bg-amber-500/5"
        : tone === "muted"
          ? "bg-muted/40"
          : "";
  return (
    <div className={cn("rounded-md border px-3 py-2", toneClass)}>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}
