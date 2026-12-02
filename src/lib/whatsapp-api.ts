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
