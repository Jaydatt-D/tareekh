"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SendNow({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="act small-act"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch(`/api/reminders/${id}/send`, { method: "POST" }).catch(() => undefined);
        setBusy(false);
        router.refresh();
      }}
    >
      {busy ? "…" : "Send now"}
    </button>
  );
}
