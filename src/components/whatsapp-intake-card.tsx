import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, MessageCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { ApiRequestError } from "@/lib/api-client";
import {
  createWhatsAppLinkCode,
  formatWhatsAppDisplayPhone,
  listWhatsAppLinks,
  unlinkWhatsAppNumber,
  whatsAppChatUrl,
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

function WhatsAppQr({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("qrcode")
      .then((QR) => QR.toDataURL(url, { width: 168, margin: 1, errorCorrectionLevel: "M" }))
      .then((dataUrl) => {
        if (!cancelled) setSrc(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!src) {
    return (
      <div
        className="flex h-[168px] w-[168px] items-center justify-center rounded-md border bg-muted/40 text-xs text-muted-foreground"
        aria-hidden
      >
        Preparing QR…
      </div>
    );
  }

  return (
    <img
      src={src}
      alt="Scan with your phone camera to open WhatsApp"
      width={168}
      height={168}
      className="rounded-md border bg-white p-1"
    />
  );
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

  const linkMessage = code ? `LINK ${code.code}` : null;
  const displayPhone = query.data?.displayPhone ?? null;
  const chatUrl =
    displayPhone && linkMessage ? whatsAppChatUrl(displayPhone, linkMessage) : displayPhone ? whatsAppChatUrl(displayPhone) : null;

  const copy = async () => {
    if (!linkMessage) return;
    await navigator.clipboard.writeText(linkMessage);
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
          Create a code, then open WhatsApp (or scan the QR) from the phone that will send bills. After
          linking once, send PDFs, photos, CSV or Excel files there and they appear here for review.
          The code works once and expires in 15 minutes.
        </p>

        {displayPhone && (
          <p className="text-muted-foreground">
            Vayura WhatsApp:{" "}
            <span className="font-medium text-foreground">{formatWhatsAppDisplayPhone(displayPhone)}</span>
          </p>
        )}

        {!configured && (
          <p className="rounded-md border border-dashed p-3 text-muted-foreground">
            WhatsApp is not connected yet. You can create codes, but bills cannot be received until the
            Vayura WhatsApp number is set up.
          </p>
        )}

        {code ? (
          <div className="space-y-3 rounded-md border p-3">
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-mono text-lg tracking-wider">{code.code}</p>
              <p className="text-muted-foreground">Expires {formatTime(code.expiresAt)}</p>
              <Button size="sm" variant="outline" onClick={copy}>
                <Copy className="mr-1 h-4 w-4" />
                Copy message
              </Button>
              {chatUrl && (
                <Button size="sm" asChild>
                  <a href={chatUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-1 h-4 w-4" />
                    Open WhatsApp
                  </a>
                </Button>
              )}
            </div>
            {chatUrl && (
              <div className="flex flex-wrap items-start gap-4">
                <WhatsAppQr url={chatUrl} />
                <p className="max-w-xs text-muted-foreground">
                  Scan with your phone camera to open a chat with the link message already filled in.
                </p>
              </div>
            )}
            {!chatUrl && (
              <p className="text-muted-foreground">
                Send <span className="font-medium text-foreground">{linkMessage}</span> to the Vayura
                WhatsApp number from the phone that will send bills.
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => createCode.mutate()} disabled={createCode.isPending}>
              Create a link code
            </Button>
            {chatUrl && (
              <Button size="sm" variant="outline" asChild>
                <a href={chatUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-1 h-4 w-4" />
                  Open WhatsApp
                </a>
              </Button>
            )}
          </div>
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
