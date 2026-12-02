"use client";

import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toIso(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseIso(value: string | null | undefined): Date | null {
  if (!value) return null;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function sameDay(a: Date | null, b: Date | null): boolean {
  if (!a || !b) return false;
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function Calendar({
  value,
  onChange,
  min,
}: {
  value: string | null;
  onChange: (value: string) => void;
  min?: string | null;
}) {
  const selected = parseIso(value);
  const minimum = parseIso(min);
  const [cursor, setCursor] = React.useState(() => {
    const base = selected ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();

  const cells: (Date | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => new Date(year, month, index + 1)),
  ];

  function shift(delta: number) {
    setCursor(new Date(year, month + delta, 1));
  }

  return (
    <div className="w-[248px] rounded-[6px] border border-border bg-popover p-2 shadow-pop">
      <div className="mb-1.5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => shift(-1)}
          className="grid size-7 place-items-center rounded-[3px] text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Previous month"
        >
          <ChevronLeft className="size-4" />
        </button>
        <p className="text-[12px] font-semibold">
          {cursor.toLocaleString("en-US", { month: "long" })} {year}
        </p>
        <button
          type="button"
          onClick={() => shift(1)}
          className="grid size-7 place-items-center rounded-[3px] text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Next month"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAYS.map((day) => (
          <span key={day} className="py-1 text-[10px] font-medium uppercase text-muted-foreground/70">
            {day}
          </span>
        ))}
        {cells.map((date, index) => {
          if (!date) return <span key={`blank-${index}`} />;
          const disabled = minimum ? date.getTime() < new Date(minimum.getFullYear(), minimum.getMonth(), minimum.getDate()).getTime() : false;
          const isSelected = sameDay(date, selected);
          const isToday = sameDay(date, today);
          return (
            <button
              key={toIso(date)}
              type="button"
              disabled={disabled}
              onClick={() => onChange(toIso(date))}
              aria-pressed={isSelected}
              className={cn(
                "grid size-8 place-items-center rounded-[3px] text-[12px] tabular-nums transition-colors",
                isSelected
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted disabled:cursor-not-allowed disabled:opacity-30",
                !isSelected && isToday && "ring-1 ring-inset ring-primary/40"
              )}
            >
              {date.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  min,
  label,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  min?: string | null;
  label?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const selected = parseIso(value);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={cn("h-9 w-full justify-start gap-2 font-normal", !value && "text-muted-foreground")}
        aria-label={label ?? placeholder}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <CalendarDays className="size-3.5" />
        <span className="flex-1 text-left">
          {selected
            ? selected.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
            : placeholder}
        </span>
        {value && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            className="rounded-[3px] p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={(event) => {
              event.stopPropagation();
              onChange(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onChange(null);
              }
            }}
          >
            <X className="size-3" />
          </span>
        )}
      </Button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" aria-hidden onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-10 z-50">
            <Calendar
              value={value}
              min={min}
              onChange={(next) => {
                onChange(next);
                setOpen(false);
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}
