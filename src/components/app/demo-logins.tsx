// For anyone trying Tareekh: the demo sign-in to use, in small print under the
// form, with a button that fills it in. Shown only while SHOW_DEMO_LOGINS=1.

export function DemoLogins({ rows, onFill }: { rows: { label: string; value: string }[]; onFill: () => void }) {
  return (
    <div className="mt-6 rounded-lg border border-dashed border-rule px-3 py-2.5 text-[0.75rem] leading-relaxed text-ink2">
      <p className="font-semibold text-ink">Try the demo</p>
      {rows.map((r) => (
        <p key={r.label}>
          {r.label}: <span className="font-mono text-ink select-all">{r.value}</span>
        </p>
      ))}
      <button type="button" onClick={onFill} className="mt-1 font-medium text-forest hover:underline">
        Fill in
      </button>
    </div>
  );
}
