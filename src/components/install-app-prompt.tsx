import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { isIosSafari, isStandalone } from "@/lib/pwa";

const DISMISS_KEY = "vayura-install-dismissed";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * Mobile-only install hint.
 * Android/Chrome: uses the native install prompt when the browser offers it.
 * iPhone/Safari: shows the Share > Add to Home Screen steps, since iOS has no install prompt.
 */
export function InstallAppPrompt() {
  const isMobile = useIsMobile();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(
    () => typeof localStorage !== "undefined" && localStorage.getItem(DISMISS_KEY) === "1",
  );
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!isMobile || dismissed || installed || isStandalone()) return null;

  const showIosSteps = isIosSafari();
  if (!deferred && !showIosSteps) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") setInstalled(true);
    setDeferred(null);
  };

  return (
    <div
      role="region"
      aria-label="Install Vayura"
      className="fixed inset-x-3 bottom-3 z-50 rounded-lg border bg-background p-3 shadow-lg"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium">Add Vayura to your home screen</p>
          {deferred ? (
            <p className="text-muted-foreground">Open it like an app, with one tap.</p>
          ) : (
            <p className="text-muted-foreground">
              Tap the Share button in Safari, then choose “Add to Home Screen”.
            </p>
          )}
        </div>
        {deferred && (
          <Button size="sm" onClick={install}>
            <Download className="mr-1 h-4 w-4" />
            Install
          </Button>
        )}
        <Button size="icon" variant="ghost" onClick={dismiss} aria-label="Dismiss install hint">
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
