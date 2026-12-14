import { apiFetch } from "@/lib/api-client";

export type WhatsAppLinkDto = {
  id: string;
  phoneLast4: string;
  linkedAt: string;
  lastMessageAt: string | null;
};

export type WhatsAppLinksResponse = {
  links: WhatsAppLinkDto[];
  /** False until the platform's WhatsApp number is connected. Codes still work, but bills cannot be received. */
  configured: boolean;
  /** Digits-only E.164 for wa.me / QR, or null when not configured. */
  displayPhone: string | null;
};

const base = (orgId: string) => `/api/v1/organisations/${orgId}/whatsapp`;

export async function listWhatsAppLinks(orgId: string): Promise<WhatsAppLinksResponse> {
  return apiFetch<WhatsAppLinksResponse>(`${base(orgId)}/links`, { method: "GET" });
}

export async function createWhatsAppLinkCode(
  orgId: string,
): Promise<{ code: string; expiresAt: string }> {
  return apiFetch<{ code: string; expiresAt: string }>(`${base(orgId)}/link-codes`, {
    method: "POST",
  });
}

export async function unlinkWhatsAppNumber(orgId: string, linkId: string): Promise<void> {
  await apiFetch(`${base(orgId)}/links/${linkId}`, { method: "DELETE" });
}

/** Build a click-to-chat URL. Optional prefilled text (e.g. LINK code). */
export function whatsAppChatUrl(displayPhone: string, text?: string): string {
  const digits = displayPhone.replace(/\D/g, "");
  const baseUrl = `https://wa.me/${digits}`;
  if (!text) return baseUrl;
  return `${baseUrl}?text=${encodeURIComponent(text)}`;
}

/** Light formatting for display (keeps country code readable). */
export function formatWhatsAppDisplayPhone(digits: string): string {
  const d = digits.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) {
    return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  }
  if (d.length === 11 && d.startsWith("1")) {
    return `+1 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  }
  return `+${d}`;
}
