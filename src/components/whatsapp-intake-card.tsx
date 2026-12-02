import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, MessageCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { ApiRequestError } from "@/lib/api-client";
import {
  createWhatsAppLinkCode,
  listWhatsAppLinks,
  unlinkWhatsAppNumber,
} from "@/lib/whatsapp-api";

function errorMessage(error: unknown) {
  return error instanceof ApiRequestError ? error.message : "Something went wrong. Try again.";
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Lets a client's team send bills from WhatsApp. Creates a one-time code and lists linked numbers.
 * Numbers are shown masked (last four digits) to limit personal data on screen.
 */
export function WhatsAppIntakeCard({ orgId, tenantId }: { orgId: string; tenantId: string | null }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);

  const query = useQuery({
    queryKey: ["whatsapp-links", tenantId, orgId],
    queryFn: () => listWhatsAppLinks(orgId),
    enabled: !!orgId,
  });

  const createCode = useMutation({
    mutationFn: () => createWhatsAppLinkCode(orgId),
    onSuccess: (data) => setCode(data),
    onError: (error) =>
      toast({ title: "Could not create a code", description: errorMessage(error), variant: "destructive" }),
  });

  const unlink = useMutation({
    mutationFn: (linkId: string) => unlinkWhatsAppNumber(orgId, linkId),
    onSuccess: () => {
      toast({ title: "Number unlinked" });
      void queryClient.invalidateQueries({ queryKey: ["whatsapp-links"] });
    },
    onError: (error) =>
      toast({ title: "Could not unlink", description: errorMessage(error), variant: "destructive" }),
  });

  const copy = async () => {
    if (!code) return;
    await navigator.clipboard.writeText(`LINK ${code.code}`);
    toast({ title: "Copied", description: "Send it from the phone that will send bills." });
  };

  const configured = query.data?.configured ?? true;
  const links = query.data?.links ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageCircle className="h-4 w-4 text-primary" />
          Send bills on WhatsApp
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          Create a code, then send <span className="font-medium text-foreground">LINK &lt;code&gt;</span> to
          Vayura from the phone that will send bills. After that, send PDFs, photos, CSV or Excel files
          there and they appear here for review. The code works once and expires in 15 minutes.
        </p>

        {!configured && (
          <p className="rounded-md border border-dashed p-3 text-muted-foreground">
            WhatsApp is not connected yet. You can create codes, but bills cannot be received until the
            Vayura WhatsApp number is set up.
          </p>
        )}

        {code ? (
          <div className="flex flex-wrap items-center gap-3 rounded-md border p-3">
            <p className="font-mono text-lg tracking-wider">{code.code}</p>
            <p className="text-muted-foreground">Expires {formatTime(code.expiresAt)}</p>
            <Button size="sm" variant="outline" onClick={copy}>
              <Copy className="mr-1 h-4 w-4" />
              Copy message
            </Button>
          </div>
        ) : (
          <Button size="sm" onClick={() => createCode.mutate()} disabled={createCode.isPending}>
            Create a link code
          </Button>
        )}

        {links.length > 0 && (
          <ul className="divide-y rounded-md border">
            {links.map((link) => (
              <li key={link.id} className="flex items-center justify-between gap-3 p-3">
                <div>
                  <p className="font-medium">Number ending {link.phoneLast4}</p>
                  <p className="text-xs text-muted-foreground">
                    Linked {formatTime(link.linkedAt)}
                    {link.lastMessageAt ? ` · last message ${formatTime(link.lastMessageAt)}` : ""}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => unlink.mutate(link.id)}
                  disabled={unlink.isPending}
                  aria-label={`Unlink number ending ${link.phoneLast4}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
