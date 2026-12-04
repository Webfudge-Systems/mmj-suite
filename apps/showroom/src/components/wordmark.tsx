import Link from "next/link";
import { cn } from "@webfudge/ui";

/** The logo beside the MMJ wordmark, as on the website. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("inline-flex items-center gap-3 leading-none", className)} aria-label="MMJ Showroom, home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/Primary_Logo.png" alt="" className="h-10 w-auto shrink-0 object-contain sm:h-12" />
      <span className="flex flex-col items-start">
        <span className="wordmark text-[15px] text-ink sm:text-[17px]">MMJ</span>
        <span className="eyebrow mt-1.5 text-[7px] tracking-[0.18em] text-stone sm:text-[8px]">Mukund Maid Jewellers</span>
      </span>
    </Link>
  );
}
