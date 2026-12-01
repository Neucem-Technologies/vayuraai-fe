/**
 * Ledger and facility mappings for Tally / Excel imports.
 * Visible in the nav only when `permissions.canManageTenant`. This page still
 * refuses other roles, and the API is the real gate.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useActiveClient } from "@/hooks/use-active-client";
import { useAuthStore } from "@/hooks/use-auth";
import { useFacilities } from "@/hooks/use-data";
import { integrationErrorMessage, isIntegrationForbidden } from "@/lib/integration-errors";
import {
  createActivityMapping,
  deleteActivityMapping,
  deleteFacilityMapping,
  listActivityMappings,
  listFacilityMappings,
  saveFacilityMapping,
  updateActivityMapping,
  type ActivityMapping,
  type ActivityMappingInput,
  type ExternalMatchField,
  type FacilityMapping,
  type FacilityMapSource,
} from "@/lib/integrations-api";
import { toast } from "sonner";

const MATCH_FIELDS: { value: ExternalMatchField; label: string }[] = [
  { value: "account", label: "Account" },
  { value: "item", label: "Item" },
  { value: "vendor", label: "Vendor" },
  { value: "cost_centre", label: "Cost centre" },
  { value: "name_contains", label: "Name contains" },
  { value: "voucher_type", label: "Voucher type" },
];

const FACILITY_SOURCES: { value: FacilityMapSource; label: string }[] = [
  { value: "cost_centre", label: "Cost centre" },
  { value: "godown", label: "Godown" },
  { value: "branch", label: "Branch" },
];

const EMPTY_LEDGER = {
  matchField: "account" as ExternalMatchField,
  matchValue: "",
  category: "",
  scope: "",
  scope3Category: "",
  factorId: "",
  facilityId: "",
  defaultUnit: "",
  priority: "",
  isActive: true,
};

const EMPTY_FACILITY = {
  source: "cost_centre" as FacilityMapSource,
  sourceValue: "",
  facilityId: "",
};

function labelFor<T extends string>(options: { value: T; label: string }[], value: T): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

function optionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "" || !Number.isFinite(Number(trimmed))) return null;
  return Number(trimmed);
}

/** Non-numeric text is sent as-is so the mapping schema returns its 400 message. */
function numberForApi(value: string): number {
  return optionalNumber(value) ?? (value.trim() as unknown as number);
}

export default function SettingsMappings() {
  const activeClient = useActiveClient();
  const orgId = activeClient?.id ?? null;
  const canManage = useAuthStore((s) => s.access?.permissions.canManageTenant ?? false);
  const queryClient = useQueryClient();
  const facilities = useFacilities(orgId);
  const [ledger, setLedger] = useState(EMPTY_LEDGER);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [facilityForm, setFacilityForm] = useState(EMPTY_FACILITY);
  const [editingFacilityId, setEditingFacilityId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const mappings = useQuery({
    queryKey: ["integrations", orgId, "mappings"],
    queryFn: () => listActivityMappings(orgId!),
    enabled: !!orgId && canManage,
  });
  const facilityMappings = useQuery({
    queryKey: ["integrations", orgId, "facility-mappings"],
    queryFn: () => listFacilityMappings(orgId!),
    enabled: !!orgId && canManage,
  });

  const forbidden = isIntegrationForbidden(mappings.error) || isIntegrationForbidden(facilityMappings.error);
  const facilityName = new Map((facilities.data ?? []).map((facility) => [facility.id, facility.name]));

  const saveLedger = useMutation({
    mutationFn: () => {
      const priority = ledger.priority.trim();
      const scope3 = ledger.scope3Category.trim();
      const body: ActivityMappingInput = {
        matchField: ledger.matchField,
        matchValue: ledger.matchValue.trim(),
        category: ledger.category.trim(),
        scope: ledger.scope.trim(),
        scope3Category: scope3 === "" ? null : numberForApi(scope3),
        factorId: ledger.factorId.trim() === "" ? null : ledger.factorId.trim(),
        facilityId: ledger.facilityId === "" ? null : ledger.facilityId,
        defaultUnit: ledger.defaultUnit.trim() === "" ? null : ledger.defaultUnit.trim(),
        isActive: ledger.isActive,
      };
      if (priority !== "") body.priority = numberForApi(priority);
      return editingId
        ? updateActivityMapping(orgId!, editingId, body)
        : createActivityMapping(orgId!, body);
    },
    onSuccess: () => {
      setFormError(null);
      setLedger(EMPTY_LEDGER);
      setEditingId(null);
      void queryClient.invalidateQueries({ queryKey: ["integrations", orgId, "mappings"] });
      toast.success(editingId ? "Mapping updated" : "Mapping added");
    },
    onError: (error) => setFormError(integrationErrorMessage(error, "Could not save the mapping.")),
  });

  const removeLedger = useMutation({
    mutationFn: (mappingId: string) => deleteActivityMapping(orgId!, mappingId),
    onSuccess: (_result, mappingId) => {
      setFormError(null);
      if (editingId === mappingId) {
        setLedger(EMPTY_LEDGER);
        setEditingId(null);
      }
      void queryClient.invalidateQueries({ queryKey: ["integrations", orgId, "mappings"] });
      toast.success("Mapping removed");
    },
    onError: (error) => setFormError(integrationErrorMessage(error, "Could not remove the mapping.")),
  });

  const saveFacility = useMutation({
    mutationFn: () =>
      saveFacilityMapping(orgId!, {
        source: facilityForm.source,
        sourceValue: facilityForm.sourceValue.trim(),
        facilityId: facilityForm.facilityId,
      }),
    onSuccess: () => {
      setFormError(null);
      setFacilityForm(EMPTY_FACILITY);
      setEditingFacilityId(null);
      void queryClient.invalidateQueries({ queryKey: ["integrations", orgId, "facility-mappings"] });
      toast.success(editingFacilityId ? "Facility mapping updated" : "Facility mapping saved");
    },
    onError: (error) => setFormError(integrationErrorMessage(error, "Could not save the facility mapping.")),
  });

  const removeFacility = useMutation({
    mutationFn: (mappingId: string) => deleteFacilityMapping(orgId!, mappingId),
    onSuccess: (_result, mappingId) => {
      setFormError(null);
      if (editingFacilityId === mappingId) {
        setFacilityForm(EMPTY_FACILITY);
        setEditingFacilityId(null);
      }
      void queryClient.invalidateQueries({ queryKey: ["integrations", orgId, "facility-mappings"] });
      toast.success("Facility mapping removed");
    },
    onError: (error) => setFormError(integrationErrorMessage(error, "Could not remove the facility mapping.")),
  });

  const beginLedgerEdit = (row: ActivityMapping) => {
    setEditingId(row.id);
    setLedger({
      matchField: row.matchField,
      matchValue: row.matchValue,
      category: row.category,
      scope: row.scope,
      scope3Category: row.scope3Category == null ? "" : String(row.scope3Category),
      factorId: row.factorId ?? "",
      facilityId: row.facilityId ?? "",
      defaultUnit: row.defaultUnit ?? "",
      priority: String(row.priority),
      isActive: row.isActive,
    });
    setFormError(null);
  };

  const beginFacilityEdit = (row: FacilityMapping) => {
    setEditingFacilityId(row.id);
    setFacilityForm({ source: row.source, sourceValue: row.sourceValue, facilityId: row.facilityId });
    setFormError(null);
  };

  if (!canManage || forbidden) {
    return (
      <div>
        <PageHeader title="Mappings" subtitle="Map imported ledgers to categories and facilities." />
        <Card>
          <CardHeader>
            <CardTitle>Permission denied</CardTitle>
            <CardDescription>Only a firm admin can manage mappings.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const ledgerOptions = facilities.data ?? [];
  const selectedFacilityMissing =
    ledger.facilityId !== "" && !ledgerOptions.some((facility) => facility.id === ledger.facilityId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mappings"
        subtitle="Map ledger names and sites from Tally or Excel to an emission category and a facility. Imported lines stay in review until someone approves them."
      />

      {mappings.isLoading || facilityMappings.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : mappings.isError || facilityMappings.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load mappings</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <span>{integrationErrorMessage(mappings.error ?? facilityMappings.error, "Try again in a moment.")}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void mappings.refetch();
                void facilityMappings.refetch();
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {formError ? (
            <Alert variant="destructive">
              <AlertTitle>Mapping</AlertTitle>
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>{editingId ? "Edit ledger mapping" : "Ledger mapping"}</CardTitle>
              <CardDescription>
                Match an account, item, vendor, cost centre, name, or voucher type to a category and scope.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="mapping-field">Match field</Label>
                  <Select
                    value={ledger.matchField}
                    onValueChange={(value) => setLedger((current) => ({ ...current, matchField: value as ExternalMatchField }))}
                  >
                    <SelectTrigger id="mapping-field">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MATCH_FIELDS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mapping-value">Match value</Label>
                  <Input
                    id="mapping-value"
                    value={ledger.matchValue}
                    onChange={(event) => setLedger((current) => ({ ...current, matchValue: event.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mapping-category">Category</Label>
                  <Input
                    id="mapping-category"
                    value={ledger.category}
                    onChange={(event) => setLedger((current) => ({ ...current, category: event.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mapping-scope">Scope</Label>
                  <Input
                    id="mapping-scope"
                    value={ledger.scope}
                    onChange={(event) => setLedger((current) => ({ ...current, scope: event.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mapping-scope3">Scope 3 category</Label>
                  <Input
                    id="mapping-scope3"
                    inputMode="numeric"
                    value={ledger.scope3Category}
                    onChange={(event) => setLedger((current) => ({ ...current, scope3Category: event.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mapping-unit">Default unit</Label>
                  <Input
                    id="mapping-unit"
                    value={ledger.defaultUnit}
                    onChange={(event) => setLedger((current) => ({ ...current, defaultUnit: event.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mapping-factor">Factor id</Label>
                  <Input
                    id="mapping-factor"
                    value={ledger.factorId}
                    onChange={(event) => setLedger((current) => ({ ...current, factorId: event.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mapping-priority">Priority</Label>
                  <Input
                    id="mapping-priority"
                    inputMode="numeric"
                    value={ledger.priority}
                    onChange={(event) => setLedger((current) => ({ ...current, priority: event.target.value }))}
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="mapping-facility">Facility</Label>
                  <Select
                    value={ledger.facilityId === "" ? "none" : ledger.facilityId}
                    onValueChange={(value) => setLedger((current) => ({ ...current, facilityId: value === "none" ? "" : value }))}
                  >
                    <SelectTrigger id="mapping-facility">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No facility</SelectItem>
                      {selectedFacilityMissing ? (
                        <SelectItem value={ledger.facilityId}>{ledger.facilityId}</SelectItem>
                      ) : null}
                      {ledgerOptions.map((facility) => (
                        <SelectItem key={facility.id} value={facility.id}>
                          {facility.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor="mapping-active">Active</Label>
                <Switch
                  id="mapping-active"
                  checked={ledger.isActive}
                  onCheckedChange={(checked) => setLedger((current) => ({ ...current, isActive: checked }))}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => saveLedger.mutate()} disabled={!orgId || saveLedger.isPending}>
                  {saveLedger.isPending ? "Saving…" : editingId ? "Save changes" : "Add mapping"}
                </Button>
                {editingId ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEditingId(null);
                      setLedger(EMPTY_LEDGER);
                      setFormError(null);
                    }}
                  >
                    Cancel
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Ledger mappings</CardTitle>
              <CardDescription>Active mappings are applied the next time staged lines are recalculated.</CardDescription>
            </CardHeader>
            <CardContent>
              {(mappings.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No ledger mappings yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Match</TableHead>
                        <TableHead>Value</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Scope</TableHead>
                        <TableHead>Facility</TableHead>
                        <TableHead>Active</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(mappings.data ?? []).map((row) => (
                        <TableRow key={row.id}>
                          <TableCell>{labelFor(MATCH_FIELDS, row.matchField)}</TableCell>
                          <TableCell>{row.matchValue}</TableCell>
                          <TableCell>{row.category}</TableCell>
                          <TableCell>
                            {row.scope}
                            {row.scope3Category == null ? "" : ` · ${row.scope3Category}`}
                          </TableCell>
                          <TableCell>
                            {row.facilityId ? facilityName.get(row.facilityId) ?? row.facilityId : "—"}
                          </TableCell>
                          <TableCell>{row.isActive ? "Yes" : "No"}</TableCell>
                          <TableCell className="space-x-2 whitespace-nowrap text-right">
                            <Button type="button" variant="outline" size="sm" onClick={() => beginLedgerEdit(row)}>
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => removeLedger.mutate(row.id)}
                              disabled={removeLedger.isPending}
                            >
                              Delete
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{editingFacilityId ? "Edit facility mapping" : "Facility mapping"}</CardTitle>
              <CardDescription>
                Saving the same cost centre, godown, or branch updates its facility.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {facilities.isLoading ? <Skeleton className="h-10 w-full" /> : null}
              {facilities.isError ? (
                <Alert variant="destructive">
                  <AlertTitle>Could not load facilities</AlertTitle>
                  <AlertDescription className="flex flex-col items-start gap-3">
                    <span>{integrationErrorMessage(facilities.error, "Try again in a moment.")}</span>
                    <Button type="button" variant="outline" size="sm" onClick={() => void facilities.refetch()}>
                      Retry
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : null}
              {!facilities.isLoading && !facilities.isError && ledgerOptions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No facilities in this organisation yet.</p>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="facility-source">Source</Label>
                  <Select
                    value={facilityForm.source}
                    onValueChange={(value) =>
                      setFacilityForm((current) => ({ ...current, source: value as FacilityMapSource }))
                    }
                  >
                    <SelectTrigger id="facility-source">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FACILITY_SOURCES.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="facility-source-value">Source value</Label>
                  <Input
                    id="facility-source-value"
                    value={facilityForm.sourceValue}
                    onChange={(event) => setFacilityForm((current) => ({ ...current, sourceValue: event.target.value }))}
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="facility-target">Facility</Label>
                  <Select
                    value={facilityForm.facilityId || undefined}
                    onValueChange={(value) => setFacilityForm((current) => ({ ...current, facilityId: value }))}
                  >
                    <SelectTrigger id="facility-target">
                      <SelectValue placeholder="Choose a facility" />
                    </SelectTrigger>
                    <SelectContent>
                      {facilityForm.facilityId &&
                      !ledgerOptions.some((facility) => facility.id === facilityForm.facilityId) ? (
                        <SelectItem value={facilityForm.facilityId}>{facilityForm.facilityId}</SelectItem>
                      ) : null}
                      {ledgerOptions.map((facility) => (
                        <SelectItem key={facility.id} value={facility.id}>
                          {facility.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => saveFacility.mutate()} disabled={!orgId || saveFacility.isPending}>
                  {saveFacility.isPending ? "Saving…" : editingFacilityId ? "Save changes" : "Save facility mapping"}
                </Button>
                {editingFacilityId ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEditingFacilityId(null);
                      setFacilityForm(EMPTY_FACILITY);
                      setFormError(null);
                    }}
                  >
                    Cancel
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Facility mappings</CardTitle>
              <CardDescription>Each source value points at one facility in this organisation.</CardDescription>
            </CardHeader>
            <CardContent>
              {(facilityMappings.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No facility mappings yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Source</TableHead>
                      <TableHead>Value</TableHead>
                      <TableHead>Facility</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(facilityMappings.data ?? []).map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>{labelFor(FACILITY_SOURCES, row.source)}</TableCell>
                        <TableCell>{row.sourceValue}</TableCell>
                        <TableCell>{facilityName.get(row.facilityId) ?? row.facilityId}</TableCell>
                        <TableCell className="space-x-2 whitespace-nowrap text-right">
                          <Button type="button" variant="outline" size="sm" onClick={() => beginFacilityEdit(row)}>
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => removeFacility.mutate(row.id)}
                            disabled={removeFacility.isPending}
                          >
                            Delete
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
