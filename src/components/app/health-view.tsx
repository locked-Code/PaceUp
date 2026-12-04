import { CheckCircle2, Database, HardDrive, XCircle } from "lucide-react";
import type { SystemHealth } from "@/server/services/health";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function bytesLabel(bytes: number) {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

export function HealthView({ data }: { data: SystemHealth }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Backend", data.backend, data.nodeEnv],
          ["Documents", data.totalDocuments.toLocaleString(), `${data.collections.length} non-empty collections`],
          ["Files", data.storage.files.toLocaleString(), bytesLabel(data.storage.bytes)],
          ["Outbox", data.outbox.total.toLocaleString(), `${data.outbox.queued} queued · ${data.outbox.failed} failed`],
        ].map(([label, value, hint]) => (
          <Card key={label}>
            <CardContent className="p-4">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
              <p className="mt-1 text-xl font-semibold capitalize">{value}</p>
              <p className="text-[11px] text-muted-foreground">{hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Integrations</CardTitle>
          <CardDescription>
            Read from the server environment at request time. A missing key disables the feature with an honest
            message; it is never faked.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Service</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.integrations.map((integration) => (
                <TableRow key={integration.key}>
                  <TableCell className="whitespace-nowrap text-[12.5px] font-medium">{integration.name}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-[12px]">
                      {integration.configured ? (
                        <CheckCircle2 className="size-3.5 text-emerald-600" />
                      ) : (
                        <XCircle className="size-3.5 text-amber-600" />
                      )}
                      {integration.configured ? "Configured" : "Not configured"}
                    </span>
                  </TableCell>
                  <TableCell className="text-[12px] text-muted-foreground">{integration.mode}</TableCell>
                  <TableCell className="max-w-[520px] text-[11.5px] text-muted-foreground">{integration.note}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="size-4" /> Data volumes
            </CardTitle>
            <CardDescription>Live document counts per collection. Empty collections are hidden.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Collection</TableHead>
                  <TableHead className="text-right">Documents</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.collections.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center text-[12px] text-muted-foreground">
                      No documents yet.
                    </TableCell>
                  </TableRow>
                )}
                {data.collections.map((row) => (
                  <TableRow key={row.name}>
                    <TableCell className="font-mono text-[11.5px]">{row.name}</TableCell>
                    <TableCell className="text-right text-[12px] tabular-nums">{row.count.toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HardDrive className="size-4" /> Recommended Firestore indexes
            </CardTitle>
            <CardDescription>
              Only needed when PACEUP_BACKEND=firestore. The local JSON store ignores indexes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.indexes.map((index) => (
              <div key={`${index.collection}:${index.fields}`} className="rounded-[4px] border border-border p-2.5">
                <p className="font-mono text-[11.5px] font-medium">{index.collection}</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{index.fields}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{index.reason}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Scale guidance</CardTitle>
          <CardDescription>Operational notes for the next order of magnitude. No action is applied automatically.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.guidance.map((item) => (
            <div key={item.title} className="rounded-[4px] border border-border bg-muted/20 p-3">
              <p className="text-[12.5px] font-semibold">{item.title}</p>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">{item.detail}</p>
            </div>
          ))}
          <p className="pt-1 text-[11px] text-muted-foreground">
            Snapshot generated {new Date(data.generatedAt).toLocaleString()}.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
