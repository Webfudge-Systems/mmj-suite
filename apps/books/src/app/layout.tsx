import type { Metadata } from "next";
import { openSauce } from "@webfudge/ui/fonts";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Daily Books — MMJ", template: "%s — MMJ Books" },
  description: "Bank and cash balances, daily transactions and salaries for Mukund Maid Jewellers",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={openSauce.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
