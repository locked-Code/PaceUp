import * as React from "react";
import { Alert } from "@/components/ui/alert";

export function Notice({
  variant = "info",
  title,
  icon,
  children,
  action,
  className,
}: {
  variant?: "default" | "info" | "warning" | "destructive" | "success";
  title: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <Alert variant={variant} className={className}>
      {icon}
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="font-medium">{title}</p>
        {children ? <div className="text-[12px] leading-relaxed">{children}</div> : null}
      </div>
      {action ? <div className="ml-auto shrink-0 self-center">{action}</div> : null}
    </Alert>
  );
}
