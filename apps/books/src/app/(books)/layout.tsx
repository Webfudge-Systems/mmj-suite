"use client";

import { useCallback, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeftRight, BarChart3, BookOpen, LayoutDashboard, Landmark, Settings, UsersRound, Wallet } from "lucide-react";
import { RequireAuth, StaffHeaderExtras } from "@webfudge/auth/components";
import { AppShell, type NavItem } from "@webfudge/ui";
import { BranchProvider } from "@/lib/branch";

const nav: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/accounts", label: "Accounts", icon: Landmark },
  { href: "/daybook", label: "Day book", icon: BookOpen },
  { href: "/salaries", label: "Salaries", icon: Wallet },
  { href: "/employees", label: "Employees", icon: UsersRound },
  { href: "/reports", label: "Reports", icon: BarChart3 },
];

const system: NavItem[] = [{ href: "/settings", label: "Settings", icon: Settings }];

export default function BooksLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const toLogin = useCallback(() => router.replace("/login"), [router]);

  return (
    <RequireAuth roles={["owner", "branch_manager", "accountant"]} onSignedOut={toLogin}>
      <BranchProvider>
        <AppShell appName="Daily Books" nav={nav} system={system} activeHref={pathname} LinkComponent={Link} headerExtras={<StaffHeaderExtras />}>
          {children}
        </AppShell>
      </BranchProvider>
    </RequireAuth>
  );
}
