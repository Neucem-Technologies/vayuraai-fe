import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearch } from "wouter";
import { Cloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiRequestError } from "@/lib/api-client";
import {
  getPublicVendorInvite,
  submitPublicVendorQuestionnaire,
} from "@/lib/vendors-api";
import type { VendorScope3Category } from "@vayura/api-contracts/vendors";

const CATEGORIES: { value: VendorScope3Category; label: string }[] = [
  { value: "purchased_goods", label: "Purchased goods & services" },
  { value: "capital_goods", label: "Capital goods" },
  { value: "fuel_energy", label: "Fuel- and energy-related" },
  { value: "upstream_transport", label: "Upstream transportation" },
  { value: "waste", label: "Waste generated in operations" },
  { value: "business_travel", label: "Business travel" },
  { value: "employee_commuting", label: "Employee commuting" },
  { value: "upstream_leased", label: "Upstream leased assets" },
  { value: "other", label: "Other Scope 3" },
];

export default function VendorForm() {
  const search = useSearch();
  const token = useMemo(() => new URLSearchParams(search).get("token") ?? "", [search]);

  const inviteQuery = useQuery({
    queryKey: ["public-vendor-invite", token],
    queryFn: () => getPublicVendorInvite(token),
    enabled: Boolean(token),
    retry: false,
  });

  const [supplierLegalName, setSupplierLegalName] = useState("");
  const [contactName, setContactName] = useState("");
  const [description, setDescription] = useState("");
  const [scope3Category, setScope3Category] = useState<VendorScope3Category>("purchased_goods");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("kg");
  const [activityDate, setActivityDate] = useState("");
  const [facility, setFacility] = useState("");
  const [notes, setNotes] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const invite = inviteQuery.data;
    if (!invite) return;
    setSupplierLegalName((prev) => prev || invite.supplierName);
    setContactName((prev) => prev || invite.contactName || "");
  }, [inviteQuery.data]);

  const quantityValue = Number(quantity);
  const quantityValid = Number.isFinite(quantityValue) && quantityValue > 0;
  const unitValid = unit.trim().length > 0;
  const formValid =
    supplierLegalName.trim().length > 0 &&
    description.trim().length > 0 &&
    quantityValid &&
    unitValid &&
    /^\d{4}-\d{2}-\d{2}$/.test(activityDate);

  const submitMut = useMutation({
    mutationFn: () =>
      submitPublicVendorQuestionnaire(token, {
        supplierLegalName: supplierLegalName.trim(),
        contactName: contactName.trim(),
        description: description.trim(),
        scope3Category,
        quantity: quantityValue,
        unit: unit.trim(),
        activityDate,
        facility: facility.trim(),
        notes: notes.trim(),
      }),
    onSuccess: () => setDone(true),
  });

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <p className="text-sm text-muted-foreground">Missing invite token.</p>
      </div>
    );
  }

  if (inviteQuery.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-sm text-muted-foreground">
        Loading invite…
      </div>
    );
  }

  if (inviteQuery.isError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle className="text-base">Invite unavailable</CardTitle>
            <CardDescription>
              {inviteQuery.error instanceof ApiRequestError
                ? inviteQuery.error.message
                : "This link is invalid or expired."}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const invite = inviteQuery.data!;

  if (done || invite.alreadySubmitted) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-muted/30">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle className="text-base">Thanks — submitted</CardTitle>
            <CardDescription>
              {invite.organisationName} will review your Scope 3 activity line. You can close this page.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30 py-10 px-4">
      <div className="mx-auto max-w-lg space-y-6">
        <div className="flex items-center gap-2 justify-center">
          <div className="w-8 h-8 bg-primary rounded-md flex items-center justify-center">
            <Cloud className="text-primary-foreground w-5 h-5" />
          </div>
          <span className="font-semibold text-sm tracking-tight">Vayura AI</span>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Scope 3 activity form</CardTitle>
            <CardDescription>
              {invite.organisationName} asked <strong>{invite.supplierName}</strong> for a short carbon
              activity line. No account required.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Legal / trading name</Label>
              <Input
                value={supplierLegalName}
                onChange={(e) => setSupplierLegalName(e.target.value)}
                placeholder={invite.supplierName}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Your name</Label>
              <Input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder={invite.contactName || "Contact person"}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Activity description</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Steel coil supply Q2"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Scope 3 category</Label>
              <Select
                value={scope3Category}
                onValueChange={(v) => setScope3Category(v as VendorScope3Category)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Quantity</Label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Unit</Label>
                <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="kg, t, kWh…" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Activity date</Label>
              <Input type="date" value={activityDate} onChange={(e) => setActivityDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Facility / site (optional)</Label>
              <Input value={facility} onChange={(e) => setFacility(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Notes (optional)</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
            </div>
            {submitMut.isError && (
              <p className="text-sm text-destructive">
                {submitMut.error instanceof ApiRequestError
                  ? submitMut.error.message
                  : "Could not submit. Try again."}
              </p>
            )}
            <Button
              className="w-full"
              disabled={submitMut.isPending || !formValid}
              onClick={() => submitMut.mutate()}
            >
              {submitMut.isPending ? "Submitting…" : "Submit to buyer"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
