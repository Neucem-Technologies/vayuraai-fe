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
import { copyText } from "@/lib/form-validation";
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
 * Secondary upload path: always show where to send bills; link/QR stay in a dialog.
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
  const prettyPhone = displayPhone ? formatWhatsAppDisplayPhone(displayPhone) : null;
  const openChatUrl = displayPhone ? whatsAppChatUrl(displayPhone) : null;
  const setupChatUrl =
    displayPhone && linkMessage
      ? whatsAppChatUrl(displayPhone, linkMessage)
      : openChatUrl;

  const copyLinkMessage = async () => {
    if (!linkMessage) return;
    if (await copyText(linkMessage)) {
      toast({ title: "Copied", description: "Send it from the phone that will send bills." });
    } else {
      toast({
        title: "Could not copy",
        description: `Select and copy it manually: ${linkMessage}`,
        variant: "destructive",
      });
    }
  };

  const copyPhone = async () => {
    if (!prettyPhone) return;
    if (await copyText(prettyPhone)) {
      toast({ title: "Copied", description: "Vayura WhatsApp number copied." });
    } else {
      toast({
        title: "Could not copy",
        description: `Select and copy it manually: ${prettyPhone}`,
        variant: "destructive",
      });
    }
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
      <div className="mb-6 flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <MessageCircle className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            Send bills on WhatsApp
          </div>
          {prettyPhone ? (
            <p className="text-sm text-muted-foreground">
              Send to{" "}
              <span className="font-semibold tabular-nums text-foreground">{prettyPhone}</span>
              {primaryLink ? (
                <span className="text-muted-foreground">
                  {" "}
                  · your phone ending {primaryLink.phoneLast4} is linked
                </span>
              ) : (
                <span className="text-muted-foreground"> · link your phone once, then send files</span>
              )}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              WhatsApp number is not set on this environment yet.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {primaryLink ? (
            <Button type="button" size="sm" onClick={() => setOpen(true)}>
              Manage
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={openSetup}>
              Link phone
            </Button>
          )}
          {openChatUrl && (
            <Button type="button" size="sm" variant="outline" asChild>
              <a href={openChatUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1 h-4 w-4" />
                Open chat
              </a>
            </Button>
          )}
          {prettyPhone && (
            <Button type="button" size="sm" variant="ghost" onClick={copyPhone}>
              <Copy className="mr-1 h-4 w-4" />
              Copy number
            </Button>
          )}
        </div>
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
              Link a phone once. After that, send PDFs, photos, CSV or Excel to{" "}
              {prettyPhone ?? "Vayura"} and they appear here for review.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-sm">
            {prettyPhone && (
              <p className="rounded-md bg-muted/50 px-3 py-2 font-semibold tabular-nums text-foreground">
                Send to {prettyPhone}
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
                  <Button size="sm" variant="outline" onClick={copyLinkMessage}>
                    <Copy className="mr-1 h-4 w-4" />
                    Copy message
                  </Button>
                  {setupChatUrl && (
                    <Button size="sm" asChild>
                      <a href={setupChatUrl} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="mr-1 h-4 w-4" />
                        Open WhatsApp
                      </a>
                    </Button>
                  )}
                </div>
                {setupChatUrl && (
                  <div className="flex flex-wrap items-start gap-3">
                    <WhatsAppQr url={setupChatUrl} />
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
                {createCode.isPending
                  ? "Creating…"
                  : links.length > 0
                    ? "Link another phone"
                    : "Create link code"}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
