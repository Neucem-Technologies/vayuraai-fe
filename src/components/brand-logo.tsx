import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
  /** Use the dark-background lockup when chrome sits on a dark panel. */
  onDark?: boolean;
  /** Accessible name; decorative usage can pass an empty string with aria-hidden on parent. */
  alt?: string;
};

/** CarbonPilot / marketing lockup — same asset as the public site. */
export function BrandLogo({ className, onDark = false, alt = "Vayura AI" }: BrandLogoProps) {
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
