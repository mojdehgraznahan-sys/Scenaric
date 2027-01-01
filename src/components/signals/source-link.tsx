// "Source: <page title> ↗" under an AI suggestion that rests on research, so the user can check
// where it came from before keeping it (design/2027-01-01-signals-events-flow, Phase 2).
export function SourceLink({ url, title }: { url: string; title: string | null }) {
  const label = title && title.length > 60 ? title.slice(0, 58) + "…" : title || "Open source";
  return (
    <span className="text-meta leading-[1.4] text-muted-foreground">
      Source:{" "}
      <a href={url} target="_blank" rel="noreferrer noopener" className="text-brand-orange700 underline underline-offset-2">
        {label} ↗
      </a>
    </span>
  );
}
