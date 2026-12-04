"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowDown } from "lucide-react";
import { useApi, useResource } from "@webfudge/auth/components";
import { LiveRateBoard } from "@webfudge/ui";
import type { Category, FloorItem } from "@webfudge/utils/api";
import { formatRupees } from "@webfudge/utils/formatters";
import { Feed } from "@/components/feed";
import { Shell } from "@/components/shell";
import { API_URL, mediaUrl } from "@/lib/device";
import { useFloor } from "@/lib/floor";

/** Deep blue band with the headline, and three pieces from the floor set into it. */
function Hero() {
  const api = useApi();
  const { branchId, device } = useFloor();
  const [picks, setPicks] = useState<FloorItem[]>([]);

  useEffect(() => {
    let alive = true;
    api
      .get<{ data: FloorItem[] }>(`/floor/pieces?branchId=${branchId}&sort=price_desc&pageSize=12`)
      .then((result) => alive && setPicks(result.data.filter((item) => item.image).slice(0, 3)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [api, branchId]);

  return (
    <section className="relative isolate overflow-hidden rounded-b-[2rem] bg-brand-wash text-white sm:rounded-b-[3rem]">
      <Shell className="grid min-h-[360px] items-center gap-10 py-12 md:grid-cols-[1.1fr_1fr] md:py-14 lg:min-h-[420px]">
        <div className="animate-rise">
          <h1 className="max-w-[14ch] text-[clamp(2.2rem,4.6vw,3.6rem)] leading-[1.08] font-light tracking-[-0.01em]">Every piece in the {device.branch.name} showroom</h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/80">Hallmarked and priced at today&apos;s rate. Tap Add on anything you like and it goes into your basket.</p>
          <div className="mt-8 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 p-1.5 backdrop-blur-md">
            <a href="#pieces" className="flex items-center gap-3 py-2 pr-1 pl-5 text-[13px] transition-colors hover:text-gold">
              Shop pieces
              <span className="grid size-8 place-items-center rounded-full bg-white text-navy">
                <ArrowDown className="size-4" aria-hidden />
              </span>
            </a>
            <a href="#explore" className="rounded-full bg-white px-5 py-2.5 text-[13px] font-medium text-navy transition-colors hover:bg-gold hover:text-ink">
              Collections
            </a>
          </div>
        </div>
        {picks.length > 0 && (
          <div className="animate-rise hidden grid-cols-3 gap-3 md:grid" style={{ animationDelay: "120ms" }}>
            {picks.map((item, index) => (
              <Link key={item.id} href={`/item/${item.id}`} className={`group block overflow-hidden rounded-2xl bg-white/10 ring-1 ring-white/20 ${index === 1 ? "mt-8" : ""}`}>
                <span className="relative block aspect-[3/4]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={mediaUrl(item.image!.url)} alt={item.name} className="size-full object-cover transition-transform duration-700 ease-[var(--ease-out-soft)] group-hover:scale-[1.04]" />
                </span>
                <span className="block bg-white/95 px-3 py-2.5 text-ink">
                  <span className="block truncate text-[12px] font-medium">{item.name}</span>
                  <span className="block text-[12px] text-ash tabular-nums">{item.price !== null ? formatRupees(item.price) : "At the counter"}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </Shell>
    </section>
  );
}

/** A round tile per category, each showing a piece from it, as on the website. */
function Explore({ active }: { active: number | null }) {
  const api = useApi();
  const { branchId } = useFloor();
  const categories = useResource<{ data: Category[] }>("/stock/categories");
  const [photos, setPhotos] = useState<Record<number, string>>({});

  useEffect(() => {
    const list = categories.data?.data ?? [];
    let alive = true;
    Promise.all(
      list.map((category) =>
        api
          .get<{ data: FloorItem[] }>(`/floor/pieces?branchId=${branchId}&categoryId=${category.id}&pageSize=1`)
          .then((result) => [category.id, result.data[0]?.image?.url ?? ""] as const)
          .catch(() => [category.id, ""] as const),
      ),
    ).then((pairs) => alive && setPhotos(Object.fromEntries(pairs.filter(([, url]) => url))));
    return () => {
      alive = false;
    };
  }, [api, branchId, categories.data]);

  const list = categories.data?.data ?? [];
  if (!list.length) return null;
  return (
    <section id="explore" className="scroll-mt-24 pt-14 sm:pt-16" aria-label="Collections">
      <Shell>
        <h2 className="text-center text-[clamp(1.7rem,3vw,2.4rem)] text-ink">Explore by style</h2>
      </Shell>
      <div className="no-scrollbar mt-8 overflow-x-auto">
        <ul className="mx-auto flex w-max min-w-full justify-center gap-6 px-5 sm:gap-8 sm:px-8">
          {list.map((category) => (
            <li key={category.id}>
              <Link href={active === category.id ? "/" : `/?category=${category.id}#pieces`} scroll={false} className="group flex w-[104px] flex-col items-center gap-3 sm:w-[124px]">
                <span
                  className={`relative block size-[104px] overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_35%,#ffffff,var(--color-fog)_70%)] ring-1 transition duration-500 ease-[var(--ease-out-soft)] group-hover:ring-4 group-hover:ring-mist-deep sm:size-[124px] ${active === category.id ? "ring-4 ring-navy" : "ring-line"}`}
                >
                  {photos[category.id] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mediaUrl(photos[category.id])} alt="" loading="lazy" className="size-full object-cover transition-transform duration-700 ease-[var(--ease-out-soft)] group-hover:scale-110" />
                  )}
                </span>
                <span className={`text-[13px] font-medium transition-colors group-hover:text-navy ${active === category.id ? "text-navy" : "text-ink"}`}>{category.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Home() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const category = Number(params.get("category")) || null;
  const categories = useResource<{ data: Category[] }>("/stock/categories");
  const name = category ? categories.data?.data.find((entry) => entry.id === category)?.name : null;

  return (
    <>
      <Hero />
      <Shell className="mt-6 hidden sm:block">
        <LiveRateBoard apiUrl={API_URL} variant="strip" only={["24KT", "22KT", "18KT", "999"]} />
      </Shell>
      <Explore active={category} />
      <section id="pieces" className="scroll-mt-24 pt-14 sm:pt-16" aria-label="Pieces">
        <Shell className="grid gap-8">
          <div>
            <h2 className="text-[clamp(1.7rem,3vw,2.4rem)] text-ink">{q ? `Results for “${q}”` : name ? name : "All pieces"}</h2>
            <p className="mt-2 text-[14px] text-ash">{q || name ? "Clear the search or pick another style above to see more." : "Everything on the floor today, newest first."}</p>
          </div>
          <Feed q={q} categoryId={category} />
        </Shell>
      </section>
    </>
  );
}

export default function HomePage() {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}
