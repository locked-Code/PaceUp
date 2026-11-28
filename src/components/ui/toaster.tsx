"use client";

import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      closeButton
      richColors
      toastOptions={{
        classNames: {
          toast: "!rounded-md !border-border !text-sm !shadow-pop",
          description: "!text-muted-foreground",
        },
      }}
    />
  );
}
