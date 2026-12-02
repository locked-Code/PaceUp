export default function AppSectionLoading() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading page">
      <div className="space-y-2">
        <div className="h-5 w-48 rounded-[4px] bg-muted" />
        <div className="h-3 w-80 max-w-full rounded-[4px] bg-muted/70" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-20 rounded-lg border border-border bg-card" />
        ))}
      </div>
      <div className="h-64 rounded-lg border border-border bg-card" />
    </div>
  );
}
