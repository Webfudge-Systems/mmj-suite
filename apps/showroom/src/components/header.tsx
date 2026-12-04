"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useAuth, useResource } from "@webfudge/auth/components";
import { ProfileMenu, cn } from "@webfudge/ui";
import type { Category } from "@webfudge/utils/api";
import { useFloor } from "@/lib/floor";
import { VisitBar } from "./visit-bar";
import { Wordmark } from "./wordmark";

/** The website's header: search on the left, the wordmark in the middle, the account on the right, categories below. */
export function Header() {
  const router = useRouter();
  const { staff, signOut } = useAuth();
  const { device, visits, endVisit } = useFloor();
  const categories = useResource<{ data: Category[] }>("/stock/categories");
  const [q, setQ] = useState("");

  function search(event: FormEvent) {
    event.preventDefault();
    router.push(q.trim() ? `/?q=${encodeURIComponent(q.trim())}#pieces` : "/");
  }

  const links = [{ label: "All pieces", href: "/" }, ...(categories.data?.data ?? []).map((category) => ({ label: category.name, href: `/?category=${category.id}#pieces` }))];

  return (
    <>
      <header className="border-b border-line bg-white print:hidden">
        <div className="mx-auto grid h-[72px] max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 sm:px-8 lg:px-[78px]">
          <form onSubmit={search} role="search" className="relative w-full max-w-64 justify-self-start">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ash" strokeWidth={1.6} aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search"
              aria-label="Search the collection"
              className="h-11 w-full rounded-full bg-fog pr-4 pl-10 text-[14px] text-ink transition-colors placeholder:text-ash focus:bg-mist focus-visible:outline-none"
            />
          </form>
          <Wordmark />
          <div className="flex items-center gap-2 justify-self-end">
            <span className="hidden text-right text-[12px] leading-tight text-ash lg:block">
              {device.name}
              <span className="block font-medium text-navy">{device.branch.name}</span>
            </span>
            {staff && (
              <ProfileMenu
                name={staff.fullName || staff.username}
                role="Signed in on this tablet"
                detail={`${device.name} · ${device.branch.name}`}
                onSignOut={() => {
                  visits.forEach((visit) => endVisit(visit.id));
                  signOut();
                }}
              />
            )}
          </div>
        </div>
        <nav aria-label="Categories" className="no-scrollbar overflow-x-auto">
          <ul className="mx-auto flex w-max min-w-full items-center justify-center gap-9 px-5 pb-3.5 sm:gap-11">
            {links.map((link) => {
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    scroll={false}
                    className={cn(
                      "relative block py-1.5 text-[13px] whitespace-nowrap text-ash transition-colors hover:text-navy",
                      "after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-navy after:transition-transform after:duration-300 hover:after:scale-x-100",
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>
      <VisitBar />
    </>
  );
}
