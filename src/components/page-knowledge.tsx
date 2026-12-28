"use client";

// Knowledge Base — faithful Tailwind/shadcn port of the handoff page-knowledge.jsx.
import { Term } from "@/components/term";
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";
import { createClient } from "@/lib/supabase/client";
import {
  listSources,
  createSource,
  createWebSource,
  processSource,
  deleteSource,
  type SourceRow,
  type SourceType,
} from "@/lib/actions/sources";
import { listInsights, deleteInsight, type InsightRow } from "@/lib/actions/insights";
import { listInterviews, inviteParticipant, type InterviewRow, type SteepTag } from "@/lib/actions/interviews";
import { extractInsightsForProject } from "@/lib/actions/ai-insights";
import { deriveForcesFromInsights } from "@/lib/actions/ai-signals-derive";
import { listResearchSuggestions, confirmResearchSuggestion, dismissResearchSuggestion, type ResearchSuggestionRow } from "@/lib/actions/ai-research-suggestions";
import { researchIndustry } from "@/lib/actions/ai-research-industry";
import { hasDraftedForces, suggestForces } from "@/lib/actions/ai-suggest-forces";

const TYPE_OPTIONS = [
  { id: "Docs", icon: <Icons.File size={16} />, label: "Docs" },
  { id: "Audio", icon: <Icons.Mic size={16} />, label: "Audio" },
  { id: "Survey", icon: <Icons.Survey size={16} />, label: "Survey" },
  { id: "Web", icon: <Icons.Link size={16} />, label: "Web" },
] as const;

// Drives both the file source's `type` column and the file picker's `accept` filter —
// the active tab is now the source of truth instead of guessing from the file itself.
const TYPE_CONFIG: Record<string, { sourceType: SourceType; accept: string }> = {
  Docs: { sourceType: "doc", accept: ".pdf,.txt,.docx" },
  Audio: { sourceType: "audio", accept: "audio/*,video/mp4" },
  Survey: { sourceType: "survey", accept: ".csv" },
};

const RIGHT_TABS = ["All", "Docs", "Audio", "Survey", "Web"] as const;
const STEEP_TAGS: SteepTag[] = ["Social", "Technology", "Economic", "Ecological", "Political"];

const STATUS_BADGE = "inline-flex items-center rounded px-[7px] py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em]";

function statusBadgeClass(status: SourceRow["status"] | null) {
  if (status === "complete") return "bg-[#ECFDF5] text-[#065F46]";
  if (status === "failed") return "bg-[#FEF2F2] text-[#7F1D1D]";
  if (status === "unsupported") return "bg-[#F3F4F6] text-[#4B5563]";
  if (status === "processing") return "bg-brand-orangeLight text-brand-orange700";
  return "";
}

function progressBarClass(status: SourceRow["status"]) {
  if (status === "complete") return "w-full bg-[#10B981]";
  if (status === "failed") return "w-full bg-[#EF4444]";
  if (status === "unsupported") return "w-full bg-[#D1D5DB]";
  return "w-1/3 bg-brand-orange"; // processing — indeterminate-looking partial fill
}

interface InviteForm {
  participantName: string;
  participantEmail: string;
  role: string;
  tag: SteepTag | "";
  keyQuote: string;
  sourceId: string;
}

const EMPTY_INVITE_FORM: InviteForm = { participantName: "", participantEmail: "", role: "", tag: "", keyQuote: "", sourceId: "" };

// Same window-global toast convention page-settings.tsx/page-monitoring.tsx already use
// (GlobalToast in app-shell.tsx).
interface FmWindow extends Window {
  FM_toast?: (opts: { message: string; actionText?: string; action?: string; duration?: number }) => void;
}

export function PageKnowledge() {
  const store = useStore();
  const navigate = useNavigate();
  const projectId = store.activeProjectId;
  const [sources, setSources] = React.useState<SourceRow[]>([]);
  const [insights, setInsights] = React.useState<InsightRow[]>([]);
  const [interviews, setInterviews] = React.useState<InterviewRow[]>([]);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [extracting, setExtracting] = React.useState(false);
  const [extractResult, setExtractResult] = React.useState<string | null>(null);
  // Step 2 exploratory research (SCHWARTZ_METHODOLOGY_SKILL.md's research-mode policy) — a
  // live web scan for local actors, staged as unconfirmed research_suggestions, never
  // auto-inserted as insights. suggestions holds only status:'suggested' rows; Confirm/Dismiss
  // below is the required confirm-before-merge step. The scan itself (and "Pull recent news")
  // now runs from the Ask AI panel (ask-ai.tsx's context="knowledge") rather than a toolbar
  // button here — this page only owns reviewing/confirming what it finds, refreshed via the
  // fm:knowledge-updated listener below.
  const [suggestions, setSuggestions] = React.useState<ResearchSuggestionRow[]>([]);
  const [workingSuggestionId, setWorkingSuggestionId] = React.useState<string | null>(null);
  // Cold-start convenience for a project with zero uploaded sources — runs the news pull and
  // local-force scan above together (ai-research-industry.ts), so a user with nothing to
  // upload isn't left guessing they need two separate, easy-to-miss buttons. Neither
  // underlying action's data-writing/confirm semantics change — this is purely a combined
  // trigger + combined status message.
  const [researchingIndustry, setResearchingIndustry] = React.useState(false);
  const [researchIndustryResult, setResearchIndustryResult] = React.useState<string | null>(null);
  // Onboarding hand-off: a project that chose "Add my material first" has no forces yet. Until it
  // does, a banner offers to draft them from the story and this material together (one
  // suggestForces pass), and "Extract insights" leaves force drafting to that banner. null while
  // loading, so the banner never flashes.
  const [forcesDrafted, setForcesDrafted] = React.useState<boolean | null>(null);
  const [findingForces, setFindingForces] = React.useState(false);
  const [activeType, setActiveType] = React.useState("Docs");
  const [dragOver, setDragOver] = React.useState(false);
  const [tab, setTab] = React.useState<(typeof RIGHT_TABS)[number]>("All");
  const [webUrl, setWebUrl] = React.useState("");
  const [addingWeb, setAddingWeb] = React.useState(false);
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [inviteForm, setInviteForm] = React.useState<InviteForm>(EMPTY_INVITE_FORM);
  const [inviteError, setInviteError] = React.useState<string | null>(null);
  const [inviteSubmitting, setInviteSubmitting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Guards against a project switch that happens while this fetch is in flight: without
  // checking projectIdRef right before committing state, a slow fetch for the project the user
  // just switched AWAY from can resolve after the new project's own fetch and silently
  // overwrite its state with the stale project's sources/insights/interviews/suggestions —
  // the exact "Knowledge Base shows the other project's data" symptom.
  const projectIdRef = React.useRef(projectId);
  React.useEffect(() => {
    projectIdRef.current = projectId;
  }, [projectId]);

  const refresh = React.useCallback(async () => {
    if (!projectId) return;
    const requestedFor = projectId;
    const [nextSources, nextInsights, nextInterviews, nextSuggestions, nextForcesDrafted] = await Promise.all([
      listSources(requestedFor),
      listInsights(requestedFor),
      listInterviews(requestedFor),
      listResearchSuggestions(requestedFor, "key_forces"),
      hasDraftedForces(requestedFor).catch(() => true), // on error, just don't show the banner
    ]);
    if (projectIdRef.current !== requestedFor) return;
    setForcesDrafted(nextForcesDrafted);
    setSources(nextSources);
    setInsights(nextInsights);
    setInterviews(nextInterviews);
    setSuggestions(nextSuggestions);
  }, [projectId]);

  React.useEffect(() => {
    refresh();
  }, [refresh]);

  // Resync when the Ask AI panel's Knowledge-mode tasks (scan/pull/research — ask-ai.tsx's
  // context="knowledge") write new sources/insights/research_suggestions, same lightweight
  // cross-component convention page-settings.tsx's fm:project-settings-updated already uses.
  React.useEffect(() => {
    if (!projectId) return;
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.projectId === projectId) refresh();
    };
    window.addEventListener("fm:knowledge-updated", onUpdated);
    return () => window.removeEventListener("fm:knowledge-updated", onUpdated);
  }, [projectId, refresh]);

  const onFiles = async (files: FileList) => {
    if (!projectId) return;
    setUploadError(null);
    const sourceType = TYPE_CONFIG[activeType]?.sourceType ?? "doc";
    const supabase = createClient();
    for (const file of Array.from(files)) {
      const path = `${projectId}/${crypto.randomUUID()}-${file.name}`;
      const { error: uploadErr } = await supabase.storage.from("sources").upload(path, file);
      if (uploadErr) {
        setUploadError(`Couldn't upload ${file.name}: ${uploadErr.message}`);
        continue;
      }
      try {
        const created = await createSource({ projectId, name: file.name, type: sourceType, storageUrl: path });
        await processSource(created.id);
      } catch (err) {
        console.error("[knowledge] failed to record or process source", err);
        setUploadError(`Uploaded ${file.name} but failed to process it — try again.`);
      }
    }
    await refresh();
  };

  const onAddWebSource = async () => {
    if (!projectId || !webUrl.trim()) return;
    setUploadError(null);
    setAddingWeb(true);
    try {
      const source = await createWebSource({ projectId, url: webUrl.trim() });
      if (source.status === "failed") {
        setUploadError(`Couldn't fetch ${webUrl.trim()} — check the URL and try again.`);
      } else {
        setWebUrl("");
      }
    } catch (err) {
      console.error("[knowledge] failed to add web source", err);
      setUploadError("Couldn't add that URL — try again.");
    } finally {
      setAddingWeb(false);
      await refresh();
    }
  };

  const onDeleteSource = async (id: string) => {
    if (!projectId) return;
    await deleteSource(projectId, id);
    await refresh();
  };

  const onDeleteInsight = async (id: string) => {
    if (!projectId) return;
    await deleteInsight(projectId, id);
    await refresh();
  };

  const sourceName = (sourceId: string | null) => sources.find((s) => s.id === sourceId)?.name ?? "Unknown source";

  const onExtractInsights = async () => {
    if (!projectId) return;
    setExtracting(true);
    setExtractResult(null);
    try {
      const result = await extractInsightsForProject(projectId);
      if (result.sourcesProcessed === 0) {
        setExtractResult("No new sources to extract from.");
      } else {
        const failureNote = result.failures.length ? ` (${result.failures.length} source(s) failed — try again later)` : "";
        let message = `Extracted ${result.insightsCreated} insight(s) from ${result.sourcesProcessed} source(s)${failureNote}.`;
        if (result.insightsCreated > 0 && forcesDrafted === false) {
          // The hand-off banner drafts forces from the story and these insights in one pass.
          message = `${message} They'll be used when you find what could shape your future.`;
        } else if (result.insightsCreated > 0) {
          setExtractResult(`${message} Building your forces…`);
          try {
            const derived = await deriveForcesFromInsights(projectId);
            message = derived.proposalCount > 0 ? `${message} ${derived.proposalCount} force(s) ready in Signals.` : message;
          } catch (err) {
            console.error("[knowledge] force derivation failed", err);
          }
        }
        setExtractResult(message);
      }
      await refresh();
    } catch (err) {
      console.error("[knowledge] insight extraction failed", err);
      setExtractResult("Couldn't extract insights right now — try again in a moment.");
    } finally {
      setExtracting(false);
    }
  };

  const onFindForces = async () => {
    if (!projectId) return;
    setFindingForces(true);
    // A failure still goes on to Signals, whose own "✦ Suggest forces" can run it again.
    try {
      // Read anything added but not yet extracted, so it counts (a no-op when nothing's new).
      await extractInsightsForProject(projectId).catch((err) => console.error("[knowledge] insight extraction failed", err));
      await suggestForces(projectId);
    } catch (err) {
      console.error("[knowledge] failed to suggest forces", err);
    }
    navigate("/signals");
  };

  const onResearchIndustry = async () => {
    if (!projectId) return;
    setResearchingIndustry(true);
    setResearchIndustryResult(null);
    try {
      const result = await researchIndustry(projectId);
      const newsMsg =
        "failed" in result.news
          ? `News search failed: ${result.news.error}`
          : result.news.sufficientEvidence
            ? `Pulled ${result.news.sourcesCreated} news item(s), extracted ${result.news.insightsCreated} insight(s).`
            : result.news.gap || "No relevant recent news found.";
      const forcesMsg =
        "failed" in result.localForces
          ? `Local actor search failed: ${result.localForces.error}`
          : result.localForces.sufficientEvidence
            ? `Found ${result.localForces.suggestionsCreated} local actor(s) to review below.`
            : result.localForces.gap || "No new local actors found.";
      setResearchIndustryResult(`${newsMsg} ${forcesMsg}`);
      await refresh();
    } catch (err) {
      console.error("[knowledge] research industry failed", err);
      setResearchIndustryResult("Couldn't research your industry right now — try again in a moment.");
    } finally {
      setResearchingIndustry(false);
    }
  };

  const onConfirmSuggestion = async (id: string) => {
    if (!projectId) return;
    setWorkingSuggestionId(id);
    try {
      await confirmResearchSuggestion(projectId, id);
      await refresh();
    } catch (err) {
      console.error("[knowledge] failed to confirm research suggestion", err);
    } finally {
      setWorkingSuggestionId(null);
    }
  };

  const onDismissSuggestion = async (id: string) => {
    if (!projectId) return;
    setWorkingSuggestionId(id);
    try {
      await dismissResearchSuggestion(projectId, id);
      await refresh();
    } catch (err) {
      console.error("[knowledge] failed to dismiss research suggestion", err);
    } finally {
      setWorkingSuggestionId(null);
    }
  };

  const onSubmitInvite = async () => {
    if (!inviteForm.participantName.trim()) {
      setInviteError("Participant name is required.");
      return;
    }
    if (!inviteForm.participantEmail.trim()) {
      setInviteError("Participant email is required to send an invite.");
      return;
    }
    if (!projectId) {
      setInviteError("No active project.");
      return;
    }
    setInviteSubmitting(true);
    setInviteError(null);
    try {
      const result = await inviteParticipant({
        projectId,
        participantName: inviteForm.participantName.trim(),
        participantEmail: inviteForm.participantEmail.trim(),
        role: inviteForm.role.trim() || null,
        tag: inviteForm.tag || null,
        keyQuote: inviteForm.keyQuote.trim() || null,
        sourceId: inviteForm.sourceId || null,
      });
      setInviteOpen(false);
      setInviteForm(EMPTY_INVITE_FORM);
      await refresh();
      const w = window as FmWindow;
      if (w.FM_toast) {
        w.FM_toast(
          result.emailSent
            ? { message: `Invite sent to ${result.interview.participant_email}` }
            : { message: "Saved — but the invite email failed to send.", duration: 6000 }
        );
      }
      if (!result.emailSent) console.error("[knowledge] invite email failed", result.emailError);
    } catch (err) {
      console.error("[knowledge] failed to invite participant", err);
      setInviteError("Couldn't save that — try again.");
    } finally {
      setInviteSubmitting(false);
    }
  };

  const latestInsight = insights[0];

  const filteredInsights = insights.filter((i) => tab === "All" || i.source_type === tab);
  // Which insights have already become a real event (via the "+ Add to Signals" flow below,
  // or a KB-derived observed event) — drives the "✓ In Signals" done-state.
  const linkedInsightIds = React.useMemo(() => new Set(store.events.filter((e) => e.insightId).map((e) => e.insightId as string)), [store.events]);

  const stats = [
    { label: "Sources", value: sources.length },
    { label: "Interviews", value: interviews.length },
    { label: "Insights", value: insights.length },
    { label: "Voices", value: new Set(interviews.map((i) => i.participant_name)).size },
  ];

  return (
    <div className="scroll-y flex-1 overflow-y-auto p-5">
      <div className="rounded-xl border border-border bg-card p-5 shadow-card">
        <div className="mb-[18px] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.01em]">Knowledge Base</h2>
            <div className="mt-0.5 text-[13px] text-muted-foreground">Everything the AI Analyst reads from.</div>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setInviteOpen(true)}>
              Invite participant
            </Button>
            <Button variant="soft" size="sm" onClick={onExtractInsights} disabled={extracting || !projectId}>
              <Icons.Sparkle size={12} /> {extracting ? "Extracting…" : "Extract insights"}
            </Button>
            <Button variant="primary" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Icons.Plus size={12} /> Add source
            </Button>
          </div>
        </div>

        {forcesDrafted === false && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-[#FCFCFB] px-4 py-3.5">
            <div>
              <div className="text-[13.5px] font-semibold">Ready when you are</div>
              <div className="mt-0.5 text-xs leading-[1.5] text-muted-foreground">
                Add what you have, then let the AI read it alongside your story and pick out the big unknowns that could change how your
                future turns out.
              </div>
            </div>
            <Button
              variant={sources.length === 0 ? "soft" : "primary"}
              size="sm"
              className="flex-shrink-0"
              onClick={onFindForces}
              disabled={findingForces || extracting || !projectId}
            >
              {findingForces ? <Icons.Loader size={12} className="animate-spin" /> : <Icons.Sparkle size={12} />}{" "}
              {findingForces ? "Reading your material…" : "Find what could shape my future"}
            </Button>
          </div>
        )}

        {sources.length === 0 && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-dashed border-brand-orange100 bg-brand-orangeLight px-4 py-3.5">
            <div>
              <div className="text-[13.5px] font-semibold text-brand-orange700">Nothing uploaded yet?</div>
              <div className="mt-0.5 text-xs text-brand-orange700">
                Get a head start — pull recent <Term id="steep">STEEP</Term> news and scan for local actors relevant to this project, both via live web
                research.
              </div>
            </div>
            <Button variant="primary" size="sm" className="flex-shrink-0" onClick={onResearchIndustry} disabled={researchingIndustry || !projectId}>
              {researchingIndustry ? <Icons.Loader size={12} className="animate-spin" /> : <Icons.Sparkle size={12} />}{" "}
              {researchingIndustry ? "Researching…" : "Research my industry"}
            </Button>
          </div>
        )}

        {/* Stats row */}
        <div className="mb-4 grid grid-cols-4 gap-3">
          {stats.map((s) => (
            <div key={s.label} className="rounded-[10px] border border-border bg-white px-3.5 py-3">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] text-text-3">{s.label}</div>
              <div className="mt-0.5 text-[26px] font-semibold tracking-[-0.02em]">{s.value}</div>
            </div>
          ))}
        </div>

        {/* Type selectors */}
        <div className="mb-3.5 grid grid-cols-4 gap-2.5">
          {TYPE_OPTIONS.map((t) => {
            const active = activeType === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveType(t.id)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-[10px] transition-[background] duration-[120ms]",
                  active
                    ? "border-[1.5px] border-brand-orange bg-brand-orangeLight px-3 py-[11.5px] text-brand-orange700"
                    : "border border-border bg-white px-3 py-3 text-muted-foreground"
                )}
              >
                {t.icon}
                <span className="text-xs font-semibold">{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          {/* Left: dropzone + sources — self-start + sticky so this column pins near the top of
              the page's scroll container instead of leaving blank space once the (often much
              longer) Insights column on the right needs to scroll. Capped at the visible height
              with its own scroll: a pinned column taller than the window (e.g. after "Research my
              industry" adds its local actors) otherwise can't be scrolled at all (2026-12-26). */}
          <div className="scroll-y sticky top-0 max-h-[calc(100vh-8rem)] self-start overflow-y-auto pr-1">
            {activeType === "Web" ? (
              <div className="rounded-xl border-2 border-dashed border-border bg-white p-7 text-center">
                <Icons.Link size={20} stroke="#9CA3AF" className="mx-auto mb-2" />
                <div className="mb-[3px] text-sm font-semibold">Add a web source</div>
                <div className="mb-3 text-xs text-muted-foreground">AI reads and extracts insights automatically</div>
                <div className="mx-auto flex max-w-[360px] gap-2">
                  <input
                    type="url"
                    value={webUrl}
                    onChange={(e) => setWebUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") onAddWebSource();
                    }}
                    placeholder="https://example.com/article"
                    className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm outline-none focus:border-brand-orange"
                  />
                  <Button variant="primary" size="sm" onClick={onAddWebSource} disabled={addingWeb || !webUrl.trim()}>
                    {addingWeb ? "Adding…" : "Add"}
                  </Button>
                </div>
              </div>
            ) : (
              <div
                className={cn(
                  "cursor-pointer rounded-xl border-2 border-dashed bg-white p-7 text-center transition-[border,background] duration-150",
                  dragOver ? "border-brand-orange bg-brand-orangeLight" : "border-border hover:border-brand-orange hover:bg-brand-orangeLight"
                )}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  if (e.dataTransfer.files) onFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={TYPE_CONFIG[activeType]?.accept}
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) onFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                <Icons.Upload size={20} stroke="#9CA3AF" className="mx-auto mb-2" />
                <div className="mb-[3px] text-sm font-semibold">Drop files or click to upload</div>
                <div className="text-xs text-muted-foreground">AI reads and extracts insights automatically</div>
                <div className="mt-2 font-mono text-[10px] tracking-[0.04em] text-text-3">
                  {activeType === "Audio" ? "MP3 · MP4 · WAV" : activeType === "Survey" ? "CSV" : "PDF · TXT"}
                </div>
              </div>
            )}

            {uploadError && (
              <div className="mt-2.5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#7F1D1D]">{uploadError}</div>
            )}

            {extractResult && (
              <div className="mt-2.5 rounded-[10px] border border-brand-orange100 bg-brand-orangeLight px-3 py-2 text-xs text-brand-orange700">
                {extractResult}
              </div>
            )}

            {researchIndustryResult && (
              <div className="mt-2.5 rounded-[10px] border border-brand-orange100 bg-brand-orangeLight px-3 py-2 text-xs text-brand-orange700">
                {researchIndustryResult}
              </div>
            )}

            {suggestions.length > 0 && (
              <div className="mt-3.5 rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] p-3">
                <div className="mb-2 text-xs font-semibold text-[#92400E]">
                  {suggestions.length} local actor{suggestions.length === 1 ? "" : "s"} found via web research — review before adding
                </div>
                <div className="flex flex-col gap-2">
                  {suggestions.map((s) => (
                    <div key={s.id} className="rounded-[9px] border border-[#FDE68A] bg-white px-3 py-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-semibold text-brand-dark">{s.title}</div>
                          <div className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.04em] text-text-3">{s.actor_type}</div>
                          <div className="mt-1 text-xs text-muted-foreground">{s.body}</div>
                          {s.citation_url && (
                            <a href={s.citation_url} target="_blank" rel="noreferrer" className="mt-1 block truncate text-[11px] text-brand-orange">
                              {s.citation_title || s.citation_url}
                            </a>
                          )}
                        </div>
                        <div className="flex flex-shrink-0 gap-1.5">
                          <Button variant="ghost" size="sm" onClick={() => onDismissSuggestion(s.id)} disabled={workingSuggestionId === s.id}>
                            Dismiss
                          </Button>
                          <Button variant="primary" size="sm" onClick={() => onConfirmSuggestion(s.id)} disabled={workingSuggestionId === s.id}>
                            Confirm
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-3.5 flex flex-col gap-2">
              {sources.map((s) => {
                const icon =
                  s.type === "audio" ? (
                    <Icons.Mic size={14} />
                  ) : s.type === "survey" ? (
                    <Icons.Survey size={14} />
                  ) : s.type === "web" ? (
                    <Icons.Link size={14} />
                  ) : s.type === "web_feed" ? (
                    <Icons.Radio size={14} />
                  ) : (
                    <Icons.File size={14} />
                  );
                return (
                  <div key={s.id} className="rounded-[10px] border border-border bg-white px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-bg text-muted-foreground">{icon}</span>
                      <div className="min-w-0 flex-1 truncate text-[13px] font-medium">{s.name}</div>
                      <span className={cn(STATUS_BADGE, statusBadgeClass(s.status))}>{s.status}</span>
                      <button
                        type="button"
                        onClick={() => onDeleteSource(s.id)}
                        className="border-0 bg-transparent text-muted-foreground hover:text-brand-dark"
                        aria-label={`Delete ${s.name}`}
                      >
                        <Icons.Trash size={14} />
                      </button>
                    </div>
                    <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[#F3F4F6]">
                      <div className={cn("h-full rounded-full transition-[width] duration-300", progressBarClass(s.status))} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: AI insights banner + tabs */}
          <div>
            {latestInsight && (
              <div className="mb-3 rounded-[10px] border border-brand-orange100 bg-brand-orangeLight px-3.5 py-3">
                <div className="mb-1.5 flex items-center gap-2">
                  <Icons.Sparkle size={12} stroke="#C2410C" />
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-brand-orange700">
                    AI extracted insights (latest)
                  </span>
                </div>
                <div className="text-[13px] leading-[1.55] text-brand-orange700">
                  &quot;{latestInsight.quote || latestInsight.text}&quot;
                </div>
              </div>
            )}

            <div className="mb-2.5 flex border-b border-border">
              {RIGHT_TABS.map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={cn(
                    "mx-3.5 -mb-px border-b-2 px-0.5 py-2 text-[13px] font-medium first:ml-0",
                    tab === t ? "border-brand-orange text-brand-orange" : "border-transparent text-muted-foreground"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2.5">
              {filteredInsights.length === 0 && (
                <div className="rounded-[10px] border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No insights yet — extract some from your sources.
                </div>
              )}
              {filteredInsights.map((i) => {
                return (
                  <div key={i.id} className="rounded-[10px] border border-border bg-white p-3">
                    <div className="mb-2 flex items-center gap-1.5">
                      {i.source_type && (
                        <span className="inline-flex items-center rounded px-[7px] py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] bg-[#F3F4F6] text-[#4B5563]">
                          {i.source_type}
                        </span>
                      )}
                      {i.actor_type && (
                        <span className="inline-flex items-center rounded px-[7px] py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] bg-[#EFF6FF] text-[#1D4ED8]">
                          {i.actor_type}
                        </span>
                      )}
                      {i.confidence && (
                        <span
                          className={cn(
                            "inline-flex items-center rounded px-[7px] py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em]",
                            i.confidence === "high"
                              ? "bg-[#ECFDF5] text-[#065F46]"
                              : i.confidence === "medium"
                                ? "bg-brand-orangeLight text-brand-orange700"
                                : "bg-[#F3F4F6] text-[#4B5563]"
                          )}
                        >
                          {i.confidence}
                        </span>
                      )}
                      <span className="ml-auto font-mono text-[11px] text-text-3">{sourceName(i.source_id)}</span>
                      <button
                        type="button"
                        onClick={() => onDeleteInsight(i.id)}
                        className="border-0 bg-transparent text-muted-foreground hover:text-brand-dark"
                        aria-label="Delete insight"
                      >
                        <Icons.Trash size={14} />
                      </button>
                    </div>
                    <div className="mb-1.5 text-[12.5px] italic leading-[1.5] text-brand-dark">
                      &quot;{i.quote || i.text}&quot;
                    </div>
                    {i.quote && <div className="mb-2 text-[12px] leading-[1.5] text-muted-foreground">{i.text}</div>}
                    <div className="flex items-center justify-end">
                      {linkedInsightIds.has(i.id) ? (
                        <span className="text-xs font-medium text-[#059669]">✓ In Signals</span>
                      ) : (
                        <button
                          className="border-0 bg-transparent text-xs font-medium text-brand-orange"
                          onClick={() => navigate(`/signals?mergeInsight=${i.id}`)}
                        >
                          + Add to Signals →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Invite participant modal */}
      <Dialog
        open={inviteOpen}
        onOpenChange={(o) => {
          setInviteOpen(o);
          if (!o) {
            setInviteForm(EMPTY_INVITE_FORM);
            setInviteError(null);
          }
        }}
      >
        <DialogContent className="max-w-[480px] rounded-2xl p-6">
          <DialogTitle className="mb-4 text-lg font-semibold tracking-[-0.01em]">Invite participant</DialogTitle>
          <div className="flex flex-col gap-3.5">
            <div>
              <Label htmlFor="participant-name" className="mb-1.5 block text-xs">
                Name
              </Label>
              <Input
                id="participant-name"
                autoFocus
                value={inviteForm.participantName}
                onChange={(e) => setInviteForm((f) => ({ ...f, participantName: e.target.value }))}
                placeholder="e.g. Jan Oosterom"
              />
            </div>
            <div>
              <Label htmlFor="participant-email" className="mb-1.5 block text-xs">
                Email
              </Label>
              <Input
                id="participant-email"
                type="email"
                value={inviteForm.participantEmail}
                onChange={(e) => setInviteForm((f) => ({ ...f, participantEmail: e.target.value }))}
                placeholder="e.g. jan@example.com"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="participant-role" className="mb-1.5 block text-xs">
                  Role
                </Label>
                <Input
                  id="participant-role"
                  value={inviteForm.role}
                  onChange={(e) => setInviteForm((f) => ({ ...f, role: e.target.value }))}
                  placeholder="e.g. CEO"
                />
              </div>
              <div>
                <Label className="mb-1.5 block text-xs">
                  <Term id="steep">STEEP</Term> tag
                </Label>
                <Select value={inviteForm.tag || "none"} onValueChange={(v) => setInviteForm((f) => ({ ...f, tag: v === "none" ? "" : (v as SteepTag) }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {STEEP_TAGS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="participant-quote" className="mb-1.5 block text-xs">
                Key quote
              </Label>
              <Textarea
                id="participant-quote"
                rows={3}
                value={inviteForm.keyQuote}
                onChange={(e) => setInviteForm((f) => ({ ...f, keyQuote: e.target.value }))}
                placeholder="A notable quote from this conversation"
                className="min-h-[70px]"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-xs">Link to source</Label>
              <Select
                value={inviteForm.sourceId || "none"}
                onValueChange={(v) => setInviteForm((f) => ({ ...f, sourceId: v === "none" ? "" : v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {sources.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {inviteError && (
              <div className="rounded-[7px] border border-[#FECACA] bg-[#FEF2F2] px-[11px] py-2 text-[12.5px] text-[#EF4444]">{inviteError}</div>
            )}
            <div className="mt-1 flex gap-2">
              <Button variant="primary" className="flex-1" onClick={onSubmitInvite} disabled={inviteSubmitting}>
                {inviteSubmitting ? "Sending…" : "Send invite"}
              </Button>
              <Button variant="ghost" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
