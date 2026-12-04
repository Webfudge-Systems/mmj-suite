import { cn } from "@webfudge/ui";

/** The one horizontal rhythm every section is measured against, the same as the website's. */
export function Shell({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-[78px]", className)}>{children}</div>;
}
