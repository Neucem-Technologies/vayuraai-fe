import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, MessageCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
      .then((QR) => QR.toDataURL(url, { width: 148, margin: 1, errorCorrectionLevel: "M" }))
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
        className="flex h-[148px] w-[148px] items-center justify-center rounded-md border bg-muted/40 text-xs text-muted-foreground"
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
      width={148}
      height={148}
      className="rounded-md border bg-white p-1"
    />
  );
}

/**
 * Compact WhatsApp bill intake: one status line on Uploads; link/QR live in a dialog.
 */
export function WhatsAppIntakeCard({ orgId, tenantId }: { orgId: string; tenantId: string | null }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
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
      setCode(null);
      void queryClient.invalidateQueries({ queryKey: ["whatsapp-links"] });
    },
    onError: (error) =>
      toast({ title: "Could not unlink", description: errorMessage(error), variant: "destructive" }),
  });

  const linkMessage = code ? `LINK ${code.code}` : null;
  const displayPhone = query.data?.displayPhone ?? null;
  const chatUrl =
    displayPhone && linkMessage
      ? whatsAppChatUrl(displayPhone, linkMessage)
      : displayPhone
        ? whatsAppChatUrl(displayPhone)
        : null;

  const copy = async () => {
    if (!linkMessage) return;
    await navigator.clipboard.writeText(linkMessage);
    toast({ title: "Copied", description: "Send it from the phone that will send bills." });
  };

  const configured = query.data?.configured ?? true;
  const links = query.data?.links ?? [];
  const primaryLink = links[0] ?? null;

  const openSetup = () => {
    setOpen(true);
    if (!code && !createCode.isPending) createCode.mutate();
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <MessageCircle className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        {primaryLink ? (
          <>
            <span>
              WhatsApp linked · ending {primaryLink.phoneLast4}
              {displayPhone ? (
                <>
                  {" "}
                  · send bills to{" "}
                  <span className="font-medium text-foreground">
                    {formatWhatsAppDisplayPhone(displayPhone)}
                  </span>
                </>
              ) : null}
            </span>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-sm"
              onClick={() => setOpen(true)}
            >
              Manage
            </Button>
          </>
        ) : (
          <>
            <span>Or send bills on WhatsApp</span>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-sm"
              onClick={openSetup}
            >
              Link a phone
            </Button>
          </>
        )}
      </div>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setCode(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-primary" />
              WhatsApp bills
            </DialogTitle>
            <DialogDescription>
              Link a phone once. After that, send PDFs, photos, CSV or Excel to Vayura and they appear
              here for review.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-sm">
            {displayPhone && (
              <p className="text-muted-foreground">
                Number:{" "}
                <span className="font-medium text-foreground">
                  {formatWhatsAppDisplayPhone(displayPhone)}
                </span>
              </p>
            )}

            {!configured && (
              <p className="rounded-md border border-dashed p-3 text-muted-foreground">
                WhatsApp is not connected on the server yet. Codes can be created, but bills will not
                arrive until setup is finished.
              </p>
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

            {code ? (
              <div className="space-y-3 rounded-md border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-lg tracking-wider">{code.code}</p>
                  <p className="text-xs text-muted-foreground">Expires {formatTime(code.expiresAt)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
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
                  <div className="flex flex-wrap items-start gap-3">
                    <WhatsAppQr url={chatUrl} />
                    <p className="max-w-[12rem] text-xs text-muted-foreground">
                      Scan to open chat with the link message filled in.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <Button
                size="sm"
                onClick={() => createCode.mutate()}
                disabled={createCode.isPending}
              >
                {createCode.isPending ? "Creating…" : links.length > 0 ? "Link another phone" : "Create link code"}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
