/**
 * Recent Tally pulls on their own page. Connectors links here.
 * The API still requires a paid firm admin.
 */
import { Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RecentPullsList, runInProgress, tallyLiveRuns } from "@/components/recent-pulls-list";
import { useActiveClient } from "@/hooks/use-active-client";
import { useAuthStore } from "@/hooks/use-auth";
import { useIngestionLiveStore } from "@/hooks/use-ingestion-live";
import { integrationErrorMessage, isIntegrationForbidden } from "@/lib/integration-errors";
import { listIntegrationRuns, pullTallyLive } from "@/lib/integrations-api";
import { invalidateOrgWorkspace } from "@/lib/query-invalidation";
import { toast } from "sonner";

export default function ConnectorPulls() {
  const activeClient = useActiveClient();
  const orgId = activeClient?.id ?? null;
  const canManage = useAuthStore((s) => s.access?.permissions.canManageTenant ?? false);
  const queryClient = useQueryClient();
  const wsConnected = useIngestionLiveStore((s) => s.wsConnected);

  const runs = useQuery({
    queryKey: ["integrations", orgId, "runs"],
    queryFn: () => listIntegrationRuns(orgId!),
    enabled: !!orgId && canManage,
    refetchInterval: (query) => {
      if (wsConnected) return false;
      const loading = tallyLiveRuns(query.state.data).some((run) => runInProgress(run.status));
      return loading ? 3000 : false;
    },
  });

  const retry = useMutation({
    mutationFn: (window: { from: string; to: string }) => pullTallyLive(orgId!, window),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["integrations", orgId, "runs"] });
      if (result.imported && result.uploadId) {
        invalidateOrgWorkspace(queryClient, orgId);
        toast.success("Tally pull queued", { description: result.message });
      } else {
        toast.message("Nothing imported", { description: result.message });
      }
    },
    onError: (error) => {
      toast.error(integrationErrorMessage(error, "Could not pull data from Tally."));
    },
  });

  const forbidden = isIntegrationForbidden(runs.error);

  if (!canManage || forbidden) {
    return (
      <div>
        <PageHeader title="Recent pulls" subtitle="Tally imports for this organisation." />
        <Card>
          <CardHeader>
            <CardTitle>Permission denied</CardTitle>
            <CardDescription>Only a firm admin can view Tally pulls.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recent pulls"
        subtitle="Each pull is an import run. Open it in Uploads to approve or reject lines."
        actions={
          <Button asChild variant="outline">
            <Link href="/settings/connectors">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Connectors
            </Link>
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>Tally pulls</CardTitle>
          <CardDescription>Status updates here while a pull is working. A failed pull can be retried as a new row.</CardDescription>
        </CardHeader>
        <CardContent>
          {runs.isError ? (
            <p className="text-sm text-destructive">{integrationErrorMessage(runs.error, "Could not load recent pulls.")}</p>
          ) : (
            <RecentPullsList
              runs={runs.data}
              isLoading={runs.isLoading}
              pending={retry.isPending}
              pendingWindow={retry.variables}
              onRetry={(window) => retry.mutate(window)}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
