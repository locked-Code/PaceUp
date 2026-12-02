import { Eye } from "lucide-react";
import { Alert } from "@/components/ui/alert";

export function AdminReadOnly({ area }: { area: string }) {
  return (
    <Alert variant="info">
      <Eye />
      <span>
        You have view-only access to {area}. Editing controls are disabled — ask the super admin to switch this page to
        manage access.
      </span>
    </Alert>
  );
}
