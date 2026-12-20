import { Link } from "wouter";
import { Spinner } from "@/components/ui/spinner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { IntegrationRun } from "@/lib/integrations-api";

export function tallyLiveRuns(runs: IntegrationRun[] | undefined): IntegrationRun[] {
  return (runs ?? []).filter((run) => run.connection?.provider === "tally_live");
}

export function runInProgress(status: string): boolean {
  return status === "queued" || status === "running";
}

export function RecentPullsList({
  runs,
  isLoading,
  pending,
  pendingWindow,
  onRetry,
}: {
  runs: IntegrationRun[] | undefined;
  isLoading: boolean;
  pending: boolean;
  pendingWindow?: { from: string; to: string } | null;
  onRetry: (window: { from: string; to: string }) => void;
}) {
  const liveRuns = tallyLiveRuns(runs);

  return (
    <div className="space-y-4">
      {liveRuns.flatMap((run) =>
        (run.summary?.overlapNotices ?? []).map((notice) => (
          <Alert key={`${run.id}-${notice}`}>
            <AlertTitle>Overlap</AlertTitle>
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        )),
      )}
      {isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : liveRuns.length === 0 && !pending ? (
        <p className="text-sm text-muted-foreground">No Tally pulls yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Window</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Lines</TableHead>
              <TableHead>Review</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pending ? (
              <TableRow>
                <TableCell>Now</TableCell>
                <TableCell>
                  {formatInputDay(pendingWindow?.from)} – {formatInputDay(pendingWindow?.to)}
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-2">
                    <Spinner />
                    Pulling
                  </span>
                </TableCell>
                <TableCell>—</TableCell>
                <TableCell>—</TableCell>
              </TableRow>
            ) : null}
            {liveRuns.map((run) => (
              <TableRow key={run.id}>
                <TableCell>{formatWhen(run.createdAt)}</TableCell>
                <TableCell>
                  {formatDay(run.windowStart)} – {formatDay(run.windowEnd)}
                </TableCell>
                <TableCell>
                  <RunStatusCell run={run} />
                </TableCell>
                <TableCell>{run.parsedCount}</TableCell>
                <TableCell>
                  <RunAction run={run} pending={pending} pendingWindow={pendingWindow} onRetry={onRetry} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDay(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatInputDay(isoDate: string | undefined): string {
  if (!isoDate) return "—";
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function runFailureReason(run: IntegrationRun): string {
  const summaryReason = run.summary?.failureReason;
  const uploadReason = run.documentUpload?.failureReason;
  const reason =
    (typeof summaryReason === "string" && summaryReason.trim()) || uploadReason?.trim() || "The pull did not finish.";
  return reason.length > 180 ? `${reason.slice(0, 177)}…` : reason;
}

function RunStatusCell({ run }: { run: IntegrationRun }) {
  if (runInProgress(run.status)) {
    return (
      <span className="inline-flex items-center gap-2">
        <Spinner />
        Pulling
      </span>
    );
  }
  if (run.status === "failed") {
    return (
      <div className="space-y-1">
        <p>Failed</p>
        <p className="text-sm text-muted-foreground">{runFailureReason(run)}</p>
      </div>
    );
  }
  return <span className="capitalize">{run.status.replace(/_/g, " ")}</span>;
}

function RunAction({
  run,
  pending,
  pendingWindow,
  onRetry,
}: {
  run: IntegrationRun;
  pending: boolean;
  pendingWindow?: { from: string; to: string } | null;
  onRetry: (window: { from: string; to: string }) => void;
}) {
  if (run.status === "needs_review" || run.status === "completed") {
    if (!run.documentUploadId) return "—";
    return (
      <Link href={`/uploads/processing/${run.documentUploadId}`} className="underline underline-offset-2">
        Open
      </Link>
    );
  }
  if (run.status !== "failed") return "—";
  const from = run.windowStart?.slice(0, 10) ?? "";
  const to = run.windowEnd?.slice(0, 10) ?? "";
  if (!from || !to) return "—";
  const retrying = pending && pendingWindow?.from === from && pendingWindow?.to === to;
  return (
    <Button type="button" variant="outline" size="sm" className="gap-2" disabled={pending} onClick={() => onRetry({ from, to })}>
      {retrying ? <Spinner /> : null}
      {retrying ? "Pulling…" : "Retry"}
    </Button>
  );
}
