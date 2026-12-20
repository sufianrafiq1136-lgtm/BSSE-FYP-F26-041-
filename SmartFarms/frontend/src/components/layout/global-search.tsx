"use client";

import {
  AlertTriangle,
  Building2,
  Compass,
  Cpu,
  Home,
  Layers,
  Loader2,
  Search,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { getSearchablePagesForRole } from "@/lib/navigation";
import {
  fetchGlobalSearch,
  type GlobalSearchResult,
} from "@/lib/overview-api";
import { useAuth } from "@/providers/auth-provider";
import { useScopeFilter } from "@/providers/scope-provider";

const CATEGORY_LABELS: Record<GlobalSearchResult["category"], string> = {
  page: "Pages",
  farm: "Farms",
  shed: "Sheds",
  batch: "Batches",
  team: "Team",
  device: "Devices",
  alert: "Alerts",
  owner: "Farm Owners",
};

function CategoryIcon({
  category,
}: {
  category: GlobalSearchResult["category"];
}) {
  const props = { size: 14, strokeWidth: 2, "aria-hidden": true as const };
  switch (category) {
    case "page":
      return <Compass {...props} />;
    case "farm":
      return <Building2 {...props} />;
    case "shed":
      return <Home {...props} />;
    case "batch":
      return <Layers {...props} />;
    case "team":
    case "owner":
      return <Users {...props} />;
    case "device":
      return <Cpu {...props} />;
    case "alert":
      return <AlertTriangle {...props} />;
  }
}

export function GlobalSearch() {
  const { primaryRole } = useAuth();
  const { farmId, shedId, buildHref } = useScopeFilter();
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverResults, setServerResults] = useState<GlobalSearchResult[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [retryTick, setRetryTick] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);

  const canSearch =
    primaryRole === "SUPER_ADMIN" ||
    primaryRole === "FARM_OWNER" ||
    primaryRole === "FARM_MANAGER";

  const pageMatches = useMemo<GlobalSearchResult[]>(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed || !canSearch) return [];
    return getSearchablePagesForRole(primaryRole)
      .filter(
        (p) =>
          p.label.toLowerCase().includes(trimmed) ||
          p.group.toLowerCase().includes(trimmed),
      )
      .slice(0, 4)
      .map((p) => ({
        id: `page-${p.href}-${p.label}`,
        category: "page" as const,
        title: p.label,
        subtitle: p.group,
        href: primaryRole === "SUPER_ADMIN" ? p.href : buildHref(p.href),
      }));
  }, [query, primaryRole, canSearch, buildHref]);

  useEffect(() => {
    if (!canSearch) return;
    const trimmed = query.trim();
    if (trimmed.length < 1) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      void fetchGlobalSearch({
        q: trimmed,
        farmId: primaryRole === "SUPER_ADMIN" ? undefined : farmId || undefined,
        shedId: primaryRole === "SUPER_ADMIN" ? undefined : shedId || undefined,
      })
        .then((res) => {
          if (cancelled) return;
          setServerResults(res.results);
          setLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setServerResults([]);
          setError("Could not load search results right now.");
          setLoading(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, farmId, shedId, primaryRole, canSearch, retryTick]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const combinedResults = useMemo(
    () => (query.trim().length > 0 ? [...pageMatches, ...serverResults] : []),
    [query, pageMatches, serverResults],
  );

  const safeActiveIndex =
    combinedResults.length > 0
      ? Math.min(activeIndex, combinedResults.length - 1)
      : 0;

  if (!canSearch) return null;

  const placeholder =
    primaryRole === "SUPER_ADMIN"
      ? "Search farms, owners, pages..."
      : "Search farms, sheds, batches, alerts...";

  const navigateTo = (item: GlobalSearchResult) => {
    setOpen(false);
    setQuery("");
    router.push(item.href);
  };

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1 sm:w-64 sm:flex-none lg:w-72">
      <div className="relative flex items-center">
        <Search
          size={15}
          aria-hidden="true"
          className="pointer-events-none absolute left-3 text-[#657a70]"
        />
        <input
          type="text"
          role="combobox"
          aria-label="Global search"
          aria-expanded={open && query.trim().length > 0}
          aria-controls="sf-global-search-results"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const nextVal = e.target.value;
            setQuery(nextVal);
            setActiveIndex(0);
            if (!nextVal.trim()) {
              setServerResults([]);
              setError(null);
              setLoading(false);
            }
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              return;
            }
            if (!open || combinedResults.length === 0) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex((prev) => (prev + 1) % combinedResults.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex(
                (prev) =>
                  (prev - 1 + combinedResults.length) % combinedResults.length,
              );
            } else if (e.key === "Enter") {
              e.preventDefault();
              const chosen = combinedResults[safeActiveIndex];
              if (chosen) navigateTo(chosen);
            }
          }}
          placeholder={placeholder}
          className="h-9 w-full rounded-[8px] border border-[#d6e3d8] bg-white pr-8 pl-9 text-xs text-[#173d30] placeholder:text-[#657a70] outline-none transition focus:border-[#24684d] focus:ring-2 focus:ring-[#24684d]/15"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setServerResults([]);
              setError(null);
            }}
            className="absolute right-2 rounded p-0.5 text-[#657a70] hover:bg-[#f3f6f3] hover:text-[#173d30]"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {open && query.trim().length > 0 && (
        <div
          id="sf-global-search-results"
          role="listbox"
          className="absolute right-0 left-0 z-50 mt-2 max-h-96 overflow-y-auto rounded-xl border border-[#e2ebe3] bg-white p-2 shadow-lg sm:left-auto sm:w-96"
        >
          {loading && (
            <div className="flex items-center gap-2 px-3 py-3 text-xs text-[#657a70]">
              <Loader2 size={14} className="animate-spin text-[#24684d]" />
              <span>Searching authorized records…</span>
            </div>
          )}

          {error && !loading && (
            <div className="rounded-lg bg-[#fef2f2] p-3 text-xs text-[#991b1b]">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => setRetryTick((t) => t + 1)}
                className="mt-1.5 font-semibold underline"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !error && combinedResults.length === 0 && (
            <div className="px-3 py-4 text-center text-xs text-[#657a70]">
              No matching records or pages found for &ldquo;{query.trim()}&rdquo;.
            </div>
          )}

          {combinedResults.length > 0 && (
            <ul className="space-y-1">
              {combinedResults.map((item, idx) => (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={idx === safeActiveIndex}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => navigateTo(item)}
                    className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                      idx === safeActiveIndex
                        ? "bg-[#e5f2e8] text-[#173d30]"
                        : "hover:bg-[#f3f6f3]"
                    }`}
                  >
                    <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[7px] bg-[#ddebdd] text-[#24684d]">
                      <CategoryIcon category={item.category} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-[#173d30]">
                          {item.title}
                        </span>
                        <span className="shrink-0 rounded bg-[#f3f6f3] px-1.5 py-0.5 text-[10px] font-semibold text-[#657a70]">
                          {item.badge ?? CATEGORY_LABELS[item.category]}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-[#657a70]">
                        {CATEGORY_LABELS[item.category]} · {item.subtitle}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
