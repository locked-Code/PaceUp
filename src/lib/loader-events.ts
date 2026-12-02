export const LOADER_BEGIN = "paceup:loader:begin";
export const LOADER_END = "paceup:loader:end";
export const ROUTE_LOADER_ID = "route";

export function beginLoader(id: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<{ id: string }>(LOADER_BEGIN, { detail: { id } }));
}

export function endLoader(id: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<{ id: string }>(LOADER_END, { detail: { id } }));
}