import { z } from "zod";

/** Collapses runs of whitespace so "  Acme   Ltd " becomes "Acme Ltd". */
export function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Person name: letters and spaces (plus . ' -). No digits, no symbols-only input. */
export const fullNameSchema = z
  .string()
  .transform(cleanText)
  .pipe(
    z
      .string()
      .min(2, "Full name is required")
      .max(120, "Full name is too long")
      .regex(
        /^[\p{L}][\p{L}\s.'-]*$/u,
        "Use letters and spaces only — no numbers or special characters",
      ),
  );

/** Work email: valid format, no spaces, domain with a dot. */
export const workEmailSchema = z
  .string()
  .transform((v) => v.trim())
  .pipe(
    z
      .string()
      .min(1, "Work email is required")
      .refine((v) => !/\s/.test(v), "Email cannot contain spaces")
      .pipe(
        z
          .string()
          .email("Please enter a valid work email address")
          .regex(
            /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/,
            "Enter a valid email domain, e.g. name@company.com",
          ),
      ),
  );

/** Business / firm / organisation name: must contain a letter or digit, not just spaces or symbols. */
export function businessNameSchema(label: string, min = 2) {
  return z
    .string()
    .transform(cleanText)
    .pipe(
      z
        .string()
        .min(min, `${label} is required`)
        .max(200, `${label} is too long`)
        .regex(/[\p{L}\p{N}]/u, `${label} must include letters or numbers`),
    );
}

export const PASSWORD_REQUIREMENTS =
  "At least 8 characters with an uppercase letter, a lowercase letter, a number and a special character.";

export const strongPasswordSchema = z
  .string()
  .min(1, "Password is required")
  .refine((v) => v.trim().length > 0, "Password cannot be only spaces")
  .refine((v) => v.length >= 8, "Password must be at least 8 characters")
  .refine((v) => /[A-Z]/.test(v), "Add at least one uppercase letter")
  .refine((v) => /[a-z]/.test(v), "Add at least one lowercase letter")
  .refine((v) => /\d/.test(v), "Add at least one number")
  .refine((v) => /[^A-Za-z0-9\s]/.test(v), "Add at least one special character");

/**
 * Copies text to the clipboard. `navigator.clipboard` only exists on https/localhost,
 * so fall back to a hidden textarea + execCommand for plain-http test servers.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("aria-hidden", "true");
    el.style.position = "fixed";
    el.style.top = "8px";
    el.style.left = "8px";
    el.style.width = "1px";
    el.style.height = "1px";
    el.style.padding = "0";
    el.style.border = "none";
    el.style.outline = "none";
    el.style.boxShadow = "none";
    el.style.background = "transparent";
    el.style.opacity = "0.01";
    document.body.appendChild(el);
    el.focus();
    el.select();
    el.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}
