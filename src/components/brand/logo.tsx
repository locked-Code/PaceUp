import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface LogoProps {
  size?: number;
  showWordmark?: boolean;
  href?: string | null;
  className?: string;
  wordmarkClassName?: string;
  priority?: boolean;
}

export function Logo({
  size = 32,
  showWordmark = true,
  href = "/",
  className,
  wordmarkClassName,
  priority = false,
}: LogoProps) {
  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Image
        src="/brand/paceup-icon-192.png"
        alt="PaceUp"
        width={size}
        height={size}
        priority={priority}
        className="shrink-0 rounded-[22%]"
        style={{ width: size, height: size }}
      />
      {showWordmark && (
        <span
          className={cn("text-[17px] font-semibold tracking-[-0.02em] text-foreground", wordmarkClassName)}
        >
          PaceUp
        </span>
      )}
    </span>
  );

  if (!href) return content;
  return (
    <Link href={href} className="inline-flex items-center" aria-label="PaceUp home">
      {content}
    </Link>
  );
}
