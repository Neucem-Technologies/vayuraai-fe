import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Truck, Plus, Mail, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useActiveClientStore } from "@/hooks/use-active-client-store";
import { useFactors } from "@/hooks/use-data";
import { ApiRequestError } from "@/lib/api-client";
import {
  acceptVendorSubmission,
  cancelVendorInvite,
  inviteVendor,
  listVendorInvites,
  rejectVendorSubmission,
  remindVendorInvite,
} from "@/lib/vendors-api";
import type { VendorInviteDto } from "@vayura/api-contracts/vendors";

function statusBadge(invite: VendorInviteDto) {
  if (invite.submission?.status === "accepted") return <Badge>Accepted</Badge>;
  if (invite.submission?.status === "rejected") return <Badge variant="destructive">Rejected</Badge>;
  if (invite.submission?.status === "submitted" || invite.status === "submitted") {
    return <Badge variant="secondary">Needs review</Badge>;
  }
  if (invite.status === "cancelled") return <Badge variant="outline">Cancelled</Badge>;
  return <Badge variant="outline">Pending</Badge>;
}

export default function Vendors() {
  const orgId = useActiveClientStore((s) => s.activeClientId);
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [supplierName, setSupplierName] = useState("");
  const [email, setEmail] = useState("");
  const [contactName, setContactName] = useState("");
  const [acceptInvite, setAcceptInvite] = useState<VendorInviteDto | null>(null);
  const [factorId, setFactorId] = useState("");

  const invitesQuery = useQuery({
    queryKey: ["vendor-invites", orgId],
    queryFn: () => listVendorInvites(orgId!),
    enabled: Boolean(orgId),
  });

  const factorsQuery = useFactors();
  const scope3Factors = useMemo(
    () => (factorsQuery.data ?? []).filter((f) => f.scope.toLowerCase().includes("3")),
    [factorsQuery.data],
  );

  const invalidateVendorViews = () => {
    void queryClient.invalidateQueries({ queryKey: ["vendor-invites", orgId] });
    void queryClient.invalidateQueries({ queryKey: ["audit-events", orgId] });
    void queryClient.invalidateQueries({ queryKey: ["completeness", orgId] });
  };

  const inviteMut = useMutation({
    mutationFn: () => inviteVendor(orgId!, { supplierName, email, contactName }),
    onSuccess: (res) => {
      invalidateVendorViews();
      setInviteOpen(false);
      setSupplierName("");
      setEmail("");
      setContactName("");
      toast.success(res.emailSent ? "Invite emailed" : "Invite created (email queued locally)");
    },
    onError: (e) =>
      toast.error("Could not invite", {
        description: e instanceof ApiRequestError ? e.message : "Try again.",
      }),
  });

  const remindMut = useMutation({
    mutationFn: (inviteId: string) => remindVendorInvite(orgId!, inviteId),
    onSuccess: () => {
      invalidateVendorViews();
      toast.success("Reminder sent");
    },
    onError: (e) =>
      toast.error("Could not remind", {
        description: e instanceof ApiRequestError ? e.message : "Try again.",
      }),
  });

  const cancelMut = useMutation({
    mutationFn: (inviteId: string) => cancelVendorInvite(orgId!, inviteId),
    onSuccess: () => {
      invalidateVendorViews();
      toast.success("Invite cancelled");
    },
    onError: (e) =>
      toast.error("Could not cancel", {
        description: e instanceof ApiRequestError ? e.message : "Try again.",
      }),
  });

  const acceptMut = useMutation({
    mutationFn: () =>
      acceptVendorSubmission(orgId!, acceptInvite!.submission!.id, { factorId }),
    onSuccess: () => {
      invalidateVendorViews();
      void queryClient.invalidateQueries({ queryKey: ["emissions", orgId] });
      setAcceptInvite(null);
      setFactorId("");
      toast.success("Accepted into emissions ledger");
    },
    onError: (e) =>
      toast.error("Could not accept", {
        description: e instanceof ApiRequestError ? e.message : "Try again.",
      }),
  });

  const rejectMut = useMutation({
    mutationFn: (submissionId: string) => rejectVendorSubmission(orgId!, submissionId),
    onSuccess: () => {
      invalidateVendorViews();
      toast.success("Submission rejected", {
        description: "Supplier can resubmit using the same invite link.",
      });
    },
    onError: (e) =>
      toast.error("Could not reject", {
        description: e instanceof ApiRequestError ? e.message : "Try again.",
      }),
  });

  if (!orgId) {
    return <p className="text-sm text-muted-foreground">Select an organisation to manage vendors.</p>;
  }

  const invites = invitesQuery.data ?? [];

  return (
    <>
      <PageHeader
        title="Vendor Connect"
        subtitle="Invite suppliers for a short Scope 3 form. Review answers, pick a factor, and post to the ledger."
        actions={
          <Button onClick={() => setInviteOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Invite supplier
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Truck className="w-4 h-4" /> Supplier invites
          </CardTitle>
          <CardDescription>
            Pending invites can be reminded or cancelled. Submitted rows need a factor before they enter Emissions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Activity</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invitesQuery.isLoading && (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                )}
                {!invitesQuery.isLoading && invites.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-sm text-muted-foreground">
                      No supplier invites yet. Send one to collect Scope 3 evidence without chasing spreadsheets.
                    </TableCell>
                  </TableRow>
                )}
                {invites.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-medium">{inv.supplierName}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{inv.email}</TableCell>
                    <TableCell>{statusBadge(inv)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-[220px] truncate">
                      {inv.submission?.status === "rejected"
                        ? "Rejected — supplier can resubmit via the same link"
                        : inv.submission
                          ? `${inv.submission.answers.quantity} ${inv.submission.answers.unit} · ${inv.submission.answers.description}`
                          : "—"}
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      {inv.status === "pending" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={remindMut.isPending}
                            onClick={() => remindMut.mutate(inv.id)}
                          >
                            <Mail className="w-3.5 h-3.5 mr-1" />
                            Remind
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={cancelMut.isPending}
                            onClick={() => cancelMut.mutate(inv.id)}
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                      {inv.submission?.status === "submitted" && (
                        <>
                          <Button size="sm" onClick={() => setAcceptInvite(inv)}>
                            Accept
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={rejectMut.isPending}
                            onClick={() => rejectMut.mutate(inv.submission!.id)}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite supplier</DialogTitle>
            <DialogDescription>
              They get a link to a short Scope 3 form — no login required. Link expires in 14 days.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Supplier name</Label>
              <Input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Contact name (optional)</Label>
              <Input value={contactName} onChange={(e) => setContactName(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!supplierName.trim() || !email.trim() || inviteMut.isPending}
              onClick={() => inviteMut.mutate()}
            >
              {inviteMut.isPending ? "Sending…" : "Send invite"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!acceptInvite}
        onOpenChange={(o) => {
          if (!o) {
            setAcceptInvite(null);
            setFactorId("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Accept into ledger</DialogTitle>
            <DialogDescription>
              Choose an emission factor for this supplier line. A CSV evidence file is stored with the upload.
            </DialogDescription>
          </DialogHeader>
          {acceptInvite?.submission && (
            <div className="space-y-3 text-sm">
              <p>
                <span className="text-muted-foreground">Activity: </span>
                {acceptInvite.submission.answers.description}
              </p>
              <p>
                <span className="text-muted-foreground">Qty: </span>
                {acceptInvite.submission.answers.quantity} {acceptInvite.submission.answers.unit} on{" "}
                {acceptInvite.submission.answers.activityDate}
              </p>
              <div className="space-y-1.5">
                <Label>Emission factor</Label>
                <Select value={factorId} onValueChange={setFactorId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select factor" />
                  </SelectTrigger>
                  <SelectContent>
                    {(scope3Factors.length ? scope3Factors : factorsQuery.data ?? []).map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name} ({f.value} / {f.unit})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAcceptInvite(null)}>
              Cancel
            </Button>
            <Button disabled={!factorId || acceptMut.isPending} onClick={() => acceptMut.mutate()}>
              {acceptMut.isPending ? "Posting…" : "Accept"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
