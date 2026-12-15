/**
 * Import retention for one organisation.
 * Visible in the nav only when `permissions.canManageTenant`. This page still
 * refuses other roles, and the API is the real gate.
 * Durations are shown from GET /retention and saved with PUT /retention.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveClient } from "@/hooks/use-active-client";
import { useAuthStore } from "@/hooks/use-auth";
import { integrationErrorMessage, isIntegrationForbidden } from "@/lib/integration-errors";
import { getRetentionSettings, saveRetentionSettings, type RetentionSettings } from "@/lib/integrations-api";
import { toast } from "sonner";

type Draft = {
  rejectedDraftDays: string;
  runHistoryMonths: string;
  fingerprintMonths: string;
};

function draftFromSettings(settings: RetentionSettings): Draft {
  return {
    rejectedDraftDays: String(settings.rejectedDraftDays),
    runHistoryMonths: String(settings.runHistoryMonths),
    fingerprintMonths: String(settings.fingerprintMonths),
  };
}

const FIELD_LABEL: Record<keyof Draft, string> = {
  rejectedDraftDays: "rejected drafts (days)",
  runHistoryMonths: "run history (months)",
  fingerprintMonths: "fingerprints (months)",
};

function wholeNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

export default function SettingsRetention() {
  const activeClient = useActiveClient();
  const orgId = activeClient?.id ?? null;
  const canManage = useAuthStore((s) => s.access?.permissions.canManageTenant ?? false);
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftOrgId, setDraftOrgId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof Draft, string>>>({});

  const retention = useQuery({
    queryKey: ["integrations", orgId, "retention"],
    queryFn: () => getRetentionSettings(orgId!),
    enabled: !!orgId && canManage,
  });

  const forbidden = isIntegrationForbidden(retention.error);
  const saved = retention.data ?? null;
  const values = draft && draftOrgId === orgId ? draft : saved ? draftFromSettings(saved) : null;

  const save = useMutation({
    mutationFn: (input: RetentionSettings) => saveRetentionSettings(orgId!, input),
    onSuccess: (settings) => {
      setFormError(null);
      setFieldErrors({});
      setDraft(null);
      setDraftOrgId(null);
      queryClient.setQueryData(["integrations", orgId, "retention"], settings);
      toast.success("Retention saved");
    },
    onError: (error) => setFormError(integrationErrorMessage(error, "Could not save retention.")),
  });

  const update = (key: keyof Draft, value: string) => {
    const base = values ?? { rejectedDraftDays: "", runHistoryMonths: "", fingerprintMonths: "" };
    setDraft({ ...base, [key]: value });
    setDraftOrgId(orgId);
    setFormError(null);
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const submit = () => {
    if (!values || !orgId) return;
    const rejectedDraftDays = wholeNumber(values.rejectedDraftDays);
    const runHistoryMonths = wholeNumber(values.runHistoryMonths);
    const fingerprintMonths = wholeNumber(values.fingerprintMonths);
    const nextErrors: Partial<Record<keyof Draft, string>> = {};
    if (rejectedDraftDays === null) nextErrors.rejectedDraftDays = `Enter a whole number for ${FIELD_LABEL.rejectedDraftDays}.`;
    if (runHistoryMonths === null) nextErrors.runHistoryMonths = `Enter a whole number for ${FIELD_LABEL.runHistoryMonths}.`;
    if (fingerprintMonths === null) nextErrors.fingerprintMonths = `Enter a whole number for ${FIELD_LABEL.fingerprintMonths}.`;
    if (rejectedDraftDays === null || runHistoryMonths === null || fingerprintMonths === null) {
      setFieldErrors(nextErrors);
      setFormError(null);
      return;
    }
    setFieldErrors({});
    save.mutate({ rejectedDraftDays, runHistoryMonths, fingerprintMonths });
  };

  if (!canManage || forbidden) {
    return (
      <div>
        <PageHeader title="Retention" subtitle="How long imported data is kept." />
        <Card>
          <CardHeader>
            <CardTitle>Permission denied</CardTitle>
            <CardDescription>Only a firm admin can manage retention.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Retention"
        subtitle="These are the retention periods saved for this organisation. Activity records and audit events are kept."
      />

      {retention.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : retention.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load retention</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <span>{integrationErrorMessage(retention.error, "Try again in a moment.")}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void retention.refetch()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : !orgId || !values ? (
        <Card>
          <CardHeader>
            <CardTitle>No retention settings</CardTitle>
            <CardDescription>Choose a client organisation to see the periods returned for it.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Retention periods</CardTitle>
            <CardDescription>Save sends these three values. A rejected change stays on this form with the server message.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {formError ? (
              <Alert variant="destructive">
                <AlertTitle>Retention</AlertTitle>
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="retention-drafts">Rejected drafts (days)</Label>
                <Input
                  id="retention-drafts"
                  inputMode="numeric"
                  value={values.rejectedDraftDays}
                  onChange={(event) => update("rejectedDraftDays", event.target.value)}
                />
                {fieldErrors.rejectedDraftDays ? (
                  <p className="text-sm text-destructive">{fieldErrors.rejectedDraftDays}</p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="retention-runs">Run history (months)</Label>
                <Input
                  id="retention-runs"
                  inputMode="numeric"
                  value={values.runHistoryMonths}
                  onChange={(event) => update("runHistoryMonths", event.target.value)}
                />
                {fieldErrors.runHistoryMonths ? (
                  <p className="text-sm text-destructive">{fieldErrors.runHistoryMonths}</p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="retention-fingerprints">Fingerprints (months)</Label>
                <Input
                  id="retention-fingerprints"
                  inputMode="numeric"
                  value={values.fingerprintMonths}
                  onChange={(event) => update("fingerprintMonths", event.target.value)}
                />
                {fieldErrors.fingerprintMonths ? (
                  <p className="text-sm text-destructive">{fieldErrors.fingerprintMonths}</p>
                ) : null}
              </div>
            </div>
            <Button type="button" onClick={submit} disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save retention"}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
