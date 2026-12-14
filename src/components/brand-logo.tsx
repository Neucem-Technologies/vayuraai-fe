import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
  /** Use the dark-background lockup when chrome sits on a dark panel. */
  onDark?: boolean;
  /** Mark-only glyph (no wordmark). Same asset as carbonPilot logos/vayura-mark.svg. */
  markOnly?: boolean;
  /** Accessible name; decorative usage can pass an empty string with aria-hidden on parent. */
  alt?: string;
};

/** CarbonPilot / marketing brand assets — same files as the public site. */
export function BrandLogo({
  className,
  onDark = false,
  markOnly = false,
  alt = "Vayura AI",
}: BrandLogoProps) {
  if (markOnly) {
    return (
      <img
        src="/logos/vayura-mark.svg"
        alt={alt}
        width={88}
        height={88}
        className={cn("block h-8 w-8", className)}
        decoding="async"
      />
    );
  }

  const src = onDark ? "/logos/vayura-lockup-on-dark.svg" : "/logos/vayura-lockup.svg";
  return (
    <img
      src={src}
      alt={alt}
      width={333}
      height={84}
      className={cn("block h-8 w-auto", className)}
      decoding="async"
    />
  );
}
