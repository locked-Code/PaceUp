"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, FileText, FolderKanban, Search, UserRound, ListTodo, CornerDownLeft } from "lucide-react";
import { quickSearchAction } from "@/server/actions/quick-search";
import type { QuickHit, QuickSearchResult } from "@/server/services/quick-search";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const EMPTY: QuickSearchResult = { pages: [], projects: [], tasks: [], people: [], files: [] };

export function QuickSearch({ className }: { className?: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [result, setResult] = React.useState<QuickSearchResult>(EMPTY);
  const [loading, setLoading] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    if (!open) {
      setQuery("");
      setResult(EMPTY);
      setActive(0);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      const response = await quickSearchAction(query);
      if (cancelled) return;
      setLoading(false);
      if (response.ok && response.data) {
        setResult(response.data);
        setActive(0);
      }
    }, query ? 180 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const groups = React.useMemo(
    () =>
      [
        { key: "pages", label: "Pages", icon: Search, hits: result.pages },
        { key: "projects", label: "Projects", icon: FolderKanban, hits: result.projects },
        { key: "tasks", label: "Tasks", icon: ListTodo, hits: result.tasks },
        { key: "people", label: "People", icon: UserRound, hits: result.people },
        { key: "files", label: "Files", icon: FileText, hits: result.files },
      ].filter((group) => group.hits.length > 0),
    [result]
  );

  const flat = React.useMemo(() => groups.flatMap((group) => group.hits), [groups]);

  function go(hit: QuickHit | undefined) {
    if (!hit) return;
    setOpen(false);
    router.push(hit.href);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((prev) => (flat.length ? (prev + 1) % flat.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((prev) => (flat.length ? (prev - 1 + flat.length) % flat.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (flat[active]) go(flat[active]);
      else if (query.trim()) {
        setOpen(false);
        router.push(`/app/search?q=${encodeURIComponent(query.trim())}`);
      }
    }
  }

  React.useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [active]);

  let cursor = -1;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "hidden h-9 w-full items-center gap-2 rounded-[4px] border border-input bg-background px-2.5 text-left text-[13px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground sm:flex",
          className
        )}
        aria-label="Quick search and page links"
      >
        <Search className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">Search or jump to anything…</span>
        <kbd className="rounded-[3px] border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium">Ctrl K</kbd>
      </button>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid size-9 place-items-center rounded-[4px] text-muted-foreground hover:bg-muted hover:text-foreground sm:hidden"
        aria-label="Quick search"
      >
        <Search className="size-4" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[12%] max-w-[560px] translate-y-0 gap-0 overflow-hidden p-0">
          <DialogTitle className="sr-only">Quick search</DialogTitle>
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="size-4 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Jump to a page, project, task, person or file…"
              aria-label="Quick search query"
              className="h-11 border-0 bg-transparent px-0 text-[13px] focus-visible:ring-0"
              autoComplete="off"
            />
            {loading && <span className="shimmer-text text-[10px] font-medium">searching…</span>}
          </div>

          <div ref={listRef} className="scroll-fade max-h-[380px] overflow-y-auto p-1.5">
            {loading && flat.length === 0 && (
              <div className="space-y-1.5 p-1" aria-hidden>
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="shimmer h-8 rounded-[3px] bg-muted/50" />
                ))}
              </div>
            )}
            {!loading && flat.length === 0 && (
              <p className="px-3 py-8 text-center text-[12px] text-muted-foreground">
                {query.trim()
                  ? `Nothing in your workspace matches “${query.trim()}”.`
                  : "Type to search your workspace. Only your projects and their members are searched."}
              </p>
            )}
            {groups.map((group) => {
              const Icon = group.icon;
              return (
                <div key={group.key} className="pb-1">
                  <p className="px-2 pb-0.5 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70">
                    {group.label}
                  </p>
                  {group.hits.map((hit) => {
                    cursor += 1;
                    const index = cursor;
                    return (
                      <button
                        key={`${group.key}-${hit.id}`}
                        type="button"
                        data-index={index}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => go(hit)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-[3px] px-2 py-1.5 text-left text-[13px]",
                          active === index ? "bg-muted text-foreground" : "text-muted-foreground"
                        )}
                      >
                        <Icon className="size-3.5 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{hit.label}</span>
                        {hit.hint && <span className="hidden truncate text-[11px] text-muted-foreground sm:block">{hit.hint}</span>}
                        {active === index && <CornerDownLeft className="size-3 shrink-0 text-muted-foreground" />}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
            <span>↑↓ to move · Enter to open · Esc to close</span>
            <button
              type="button"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              onClick={() => {
                setOpen(false);
                router.push(query.trim() ? `/app/search?q=${encodeURIComponent(query.trim())}` : "/app/search");
              }}
            >
              Full search <ArrowRight className="size-3" />
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
