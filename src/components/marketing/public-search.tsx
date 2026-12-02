"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import type { PublicSearchEntry } from "@/lib/public-search";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Search for the public website. It only matches the prebuilt index of
 * marketing pages, guides and legal documents — it never queries the console,
 * so no member projects, tasks, files or profiles can be reached from here.
 */
export function PublicSearch({ index }: { index: PublicSearchEntry[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);

  const results = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return index.filter((entry) => entry.group === "Pages").slice(0, 6);
    return index
      .filter(
        (entry) =>
          entry.label.toLowerCase().includes(needle) ||
          (entry.hint ?? "").toLowerCase().includes(needle) ||
          entry.href.toLowerCase().includes(needle)
      )
      .slice(0, 12);
  }, [index, query]);

  React.useEffect(() => setActive(0), [query]);

  function go(entry: PublicSearchEntry | undefined) {
    if (!entry) return;
    setOpen(false);
    setQuery("");
    router.push(entry.href);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      go(results[active]);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid size-8 place-items-center rounded-[4px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label="Search the website"
        title="Search pages and guides"
      >
        <Search className="size-4" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[12%] max-w-[520px] translate-y-0 gap-0 overflow-hidden p-0">
          <DialogTitle className="sr-only">Search PaceUp</DialogTitle>
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="size-4 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Search pricing, guides, policies…"
              aria-label="Search public pages"
              className="h-11 border-0 bg-transparent px-0 text-[13px] focus-visible:ring-0"
              autoComplete="off"
            />
          </div>
          <div className="scroll-fade max-h-[340px] overflow-y-auto p-1.5">
            {results.length === 0 && (
              <p className="px-3 py-8 text-center text-[12px] text-muted-foreground">
                No public page matches “{query.trim()}”. Public search never reaches private workspace data.
              </p>
            )}
            {results.map((entry, position) => (
              <button
                key={`${entry.group}-${entry.href}-${entry.label}`}
                type="button"
                onMouseEnter={() => setActive(position)}
                onClick={() => go(entry)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-[3px] px-2 py-2 text-left text-[13px]",
                  active === position ? "bg-muted text-foreground" : "text-muted-foreground"
                )}
              >
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{entry.label}</span>
                  {entry.hint && <span className="ml-2 text-[11px] text-muted-foreground">{entry.hint}</span>}
                </span>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground/70">{entry.group}</span>
                {active === position && <CornerDownLeft className="size-3 shrink-0" />}
              </button>
            ))}
          </div>
          <div className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
            ↑↓ move · Enter open · Esc close · Private workspace data is never indexed here.
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
