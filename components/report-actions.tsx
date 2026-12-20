"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui";

export function DeleteReportButton({
  reportId,
  labels,
  onDeleted,
}: {
  reportId: string;
  labels: Record<string, string>;
  onDeleted?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      loading={busy}
      onClick={async () => {
        if (!window.confirm(labels.deleteConfirm)) return;
        setBusy(true);
        const res = await fetch(`/api/reports/${reportId}/delete`, { method: "DELETE" });
        if (res.ok) {
          if (onDeleted) onDeleted();
          else router.refresh();
        }
        setBusy(false);
      }}
    >
      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14z" />
      </svg>
      {labels.delete}
    </Button>
  );
}

export function ExportButton({ data, label }: { data: unknown; label: string }) {
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "lablens-summary.json";
        a.click();
        URL.revokeObjectURL(url);
      }}
    >
      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4v12m0 0l-4-4m4 4l4-4M4 20h16" />
      </svg>
      {label}
    </Button>
  );
}
