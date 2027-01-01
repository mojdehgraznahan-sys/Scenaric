// Hand-written Supabase types for the tables this step (backend build order §14 item 1)
// actually queries from the app. supabase/migrations/0001_schema.sql has the full
// 15-table schema; the remaining tables get typed here as their build-order steps wire
// them up (items 4-10) rather than hand-maintaining 15 tables' worth of types now.
// matrix_dots/axes/scenarios added by the Matrix backend build (Step 4, §7-§8).
// Shared with Tables.projects.Row and Functions.list_projects_with_progress.Returns —
// list_projects_with_progress (supabase/migrations/0005_steps_complete_gate.sql) returns
// the same column shape as the projects table itself, just with steps_complete computed.
type ProjectRowShape = {
  id: string;
  org_id: string;
  name: string;
  focal_question: string;
  refined_focal_question: string | null;
  horizon: string;
  // Nullable since 0060: required in the app, but a pre-v3 project the user never chose one for
  // has none, and Settings › Project asks for it.
  industry: string | null;
  summary: string;
  steps_complete: number;
  archived: boolean;
  dashboard_last_viewed_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

// Org-level role (0057_roles_invites_super_admin.sql). Super admin is a separate platform flag
// (profiles.is_super_admin), not one of these.
export type OrgRole = "owner" | "editor" | "viewer";

export interface Database {
  public: {
    Tables: {
      orgs: {
        Row: { id: string; name: string; plan: string; created_at: string; scheduled_ai_monthly_limit_usd: number; is_sample: boolean };
        Insert: { id?: string; name: string; plan?: string; created_at?: string; scheduled_ai_monthly_limit_usd?: number; is_sample?: boolean };
        Update: { id?: string; name?: string; plan?: string; created_at?: string; scheduled_ai_monthly_limit_usd?: number; is_sample?: boolean };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          org_id: string;
          name: string | null;
          email: string;
          role: OrgRole;
          home_view: "setup" | "ceo" | null;
          is_super_admin: boolean;
          viewing_org_id: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          org_id: string;
          name?: string | null;
          email: string;
          role?: OrgRole;
          home_view?: "setup" | "ceo" | null;
          created_at?: string;
        };
        // Only name/home_view are column-granted to authenticated users (0057); role, org_id,
        // is_super_admin and viewing_org_id change through RPCs only.
        Update: {
          name?: string | null;
          home_view?: "setup" | "ceo" | null;
        };
        Relationships: [];
      };
      projects: {
        // company added by 0060 — not part of list_projects_with_progress's fixed return shape.
        Row: ProjectRowShape & { company: string | null };
        Insert: {
          id?: string;
          org_id: string;
          name: string;
          focal_question?: string;
          refined_focal_question?: string | null;
          horizon?: string;
          industry?: string | null;
          company?: string | null;
          summary?: string;
          steps_complete?: number;
          archived?: boolean;
          dashboard_last_viewed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          name?: string;
          focal_question?: string;
          refined_focal_question?: string | null;
          horizon?: string;
          industry?: string | null;
          company?: string | null;
          summary?: string;
          steps_complete?: number;
          archived?: boolean;
          dashboard_last_viewed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      sources: {
        Row: {
          id: string;
          project_id: string;
          name: string;
          type: "doc" | "audio" | "survey" | "web" | "web_feed" | "external_research";
          status: "processing" | "complete" | "failed" | "unsupported";
          storage_url: string | null;
          extracted_text: string | null;
          uploaded_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          name: string;
          type: "doc" | "audio" | "survey" | "web" | "web_feed" | "external_research";
          status?: "processing" | "complete" | "failed" | "unsupported";
          storage_url?: string | null;
          extracted_text?: string | null;
          uploaded_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          name?: string;
          type?: "doc" | "audio" | "survey" | "web" | "web_feed" | "external_research";
          status?: "processing" | "complete" | "failed" | "unsupported";
          storage_url?: string | null;
          extracted_text?: string | null;
          uploaded_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      insights: {
        Row: {
          id: string;
          project_id: string;
          source_id: string | null;
          text: string;
          quote: string | null;
          actor_type: string | null;
          category: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | "local_actor" | null;
          confidence: "high" | "medium" | "low" | null;
          source_type: "Docs" | "Audio" | "Survey" | "Web" | null;
          speaker_name: string | null;
          speaker_role: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          source_id?: string | null;
          text: string;
          quote?: string | null;
          actor_type?: string | null;
          category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | "local_actor" | null;
          confidence?: "high" | "medium" | "low" | null;
          source_type?: "Docs" | "Audio" | "Survey" | "Web" | null;
          speaker_name?: string | null;
          speaker_role?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          source_id?: string | null;
          text?: string;
          quote?: string | null;
          actor_type?: string | null;
          category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | "local_actor" | null;
          confidence?: "high" | "medium" | "low" | null;
          source_type?: "Docs" | "Audio" | "Survey" | "Web" | null;
          speaker_name?: string | null;
          speaker_role?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      signals: {
        Row: {
          id: string;
          project_id: string;
          category: "Social" | "Technology" | "Economic" | "Ecological" | "Political";
          source: string;
          title: string;
          pole_a: string | null;
          pole_b: string | null;
          body: string;
          impact: number | null;
          uncertainty: "Low" | "Medium" | "High" | null;
          ai_impact: number | null;
          ai_uncertainty: "Low" | "Medium" | "High" | null;
          user_impact: number | null;
          user_uncertainty: "Low" | "Medium" | "High" | null;
          origin: "ai" | "user" | "insight" | "external_pattern" | "external_research";
          status: string;
          created_at: string;
          // 0080: the signal as a plain question whose two answers are its ends.
          question: string | null;
        };
        Insert: {
          id?: string;
          project_id: string;
          category: "Social" | "Technology" | "Economic" | "Ecological" | "Political";
          source: string;
          title: string;
          question?: string | null;
          pole_a?: string | null;
          pole_b?: string | null;
          body?: string;
          impact?: number | null;
          uncertainty?: "Low" | "Medium" | "High" | null;
          ai_impact?: number | null;
          ai_uncertainty?: "Low" | "Medium" | "High" | null;
          user_impact?: number | null;
          user_uncertainty?: "Low" | "Medium" | "High" | null;
          origin?: "ai" | "user" | "insight" | "external_pattern" | "external_research";
          status?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political";
          source?: string;
          title?: string;
          question?: string | null;
          pole_a?: string | null;
          pole_b?: string | null;
          body?: string;
          impact?: number | null;
          uncertainty?: "Low" | "Medium" | "High" | null;
          ai_impact?: number | null;
          ai_uncertainty?: "Low" | "Medium" | "High" | null;
          user_impact?: number | null;
          user_uncertainty?: "Low" | "Medium" | "High" | null;
          origin?: "ai" | "user" | "insight" | "external_pattern" | "external_research";
          status?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          id: string;
          project_id: string;
          title: string;
          description: string | null;
          category: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          status: "observed" | "possible";
          is_wildcard: boolean;
          occurred_on: string | null;
          window_label: string | null;
          impact: number | null;
          likelihood: "Low" | "Medium" | "High" | null;
          precursor: string | null;
          source: string | null;
          created_via: "manual" | "news_match" | "ai" | "insight" | "chain";
          insight_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          title: string;
          description?: string | null;
          category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          status: "observed" | "possible";
          is_wildcard?: boolean;
          occurred_on?: string | null;
          window_label?: string | null;
          impact?: number | null;
          likelihood?: "Low" | "Medium" | "High" | null;
          precursor?: string | null;
          source?: string | null;
          created_via?: "manual" | "news_match" | "ai" | "insight" | "chain";
          insight_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          title?: string;
          description?: string | null;
          category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          status?: "observed" | "possible";
          is_wildcard?: boolean;
          occurred_on?: string | null;
          window_label?: string | null;
          impact?: number | null;
          likelihood?: "Low" | "Medium" | "High" | null;
          precursor?: string | null;
          source?: string | null;
          created_via?: "manual" | "news_match" | "ai" | "insight" | "chain";
          insight_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      event_signal_links: {
        Row: {
          id: string;
          project_id: string;
          event_id: string;
          signal_id: string;
          side: "a" | "b" | null;
          toward: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          event_id: string;
          signal_id: string;
          side?: "a" | "b" | null;
          toward?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          event_id?: string;
          signal_id?: string;
          side?: "a" | "b" | null;
          toward?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      force_proposals: {
        Row: {
          id: string;
          project_id: string;
          kind: "new_force" | "attach";
          title: string;
          category: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          pole_a: string | null;
          pole_b: string | null;
          member_links: { event_id: string; side: "a" | "b" }[];
          event_id: string | null;
          target_signal_id: string | null;
          target_side: "a" | "b" | null;
          rationale: string;
          status: "proposed" | "confirmed" | "dismissed";
          batch_id: string;
          created_signal_id: string | null;
          grounded_insight_ids: string[];
          // 0060: where the proposal came from; wider_view = not from the team's answers or sources.
          wider_view: boolean;
          source: "inbox" | "knowledge_base" | "story" | "wider_view" | "research" | null;
          // 0079: the research finding a research-based suggestion rests on.
          citation_title: string | null;
          citation_url: string | null;
          // 0080: the suggestion worded as a question; when its events were drafted (even if none).
          question: string | null;
          events_drafted_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          kind: "new_force" | "attach";
          title: string;
          category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          pole_a?: string | null;
          pole_b?: string | null;
          member_links?: { event_id: string; side: "a" | "b" }[];
          event_id?: string | null;
          target_signal_id?: string | null;
          target_side?: "a" | "b" | null;
          rationale: string;
          status?: "proposed" | "confirmed" | "dismissed";
          batch_id: string;
          created_signal_id?: string | null;
          grounded_insight_ids?: string[];
          wider_view?: boolean;
          source?: "inbox" | "knowledge_base" | "story" | "wider_view" | "research" | null;
          citation_title?: string | null;
          citation_url?: string | null;
          question?: string | null;
          events_drafted_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          kind?: "new_force" | "attach";
          title?: string;
          category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          pole_a?: string | null;
          pole_b?: string | null;
          member_links?: { event_id: string; side: "a" | "b" }[];
          event_id?: string | null;
          target_signal_id?: string | null;
          target_side?: "a" | "b" | null;
          rationale?: string;
          status?: "proposed" | "confirmed" | "dismissed";
          batch_id?: string;
          created_signal_id?: string | null;
          grounded_insight_ids?: string[];
          wider_view?: boolean;
          source?: "inbox" | "knowledge_base" | "story" | "wider_view" | "research" | null;
          citation_title?: string | null;
          citation_url?: string | null;
          question?: string | null;
          events_drafted_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      event_proposals: {
        Row: {
          id: string;
          project_id: string;
          // 0080: null while the event belongs to a suggested signal (force_proposal_id) not yet kept.
          signal_id: string | null;
          force_proposal_id: string | null;
          side: "a" | "b";
          title: string;
          body: string | null;
          window_label: string | null;
          likelihood: "Low" | "Medium" | "High" | null;
          impact: number | null;
          precursor: string | null;
          citation_title: string | null;
          citation_url: string | null;
          status: "proposed" | "added" | "dismissed";
          created_event_id: string | null;
          event_status: "observed" | "possible";
          occurred_on: string | null;
          insight_id: string | null;
          wildcard: boolean;
          // 0060: what the draft rests on — shown as a badge; 'imagined' has no source.
          basis: "source" | "knowledge_base" | "story" | "imagined" | null;
          rationale: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          signal_id?: string | null;
          force_proposal_id?: string | null;
          side: "a" | "b";
          title: string;
          body?: string | null;
          window_label?: string | null;
          likelihood?: "Low" | "Medium" | "High" | null;
          impact?: number | null;
          precursor?: string | null;
          citation_title?: string | null;
          citation_url?: string | null;
          status?: "proposed" | "added" | "dismissed";
          created_event_id?: string | null;
          event_status?: "observed" | "possible";
          occurred_on?: string | null;
          insight_id?: string | null;
          wildcard?: boolean;
          basis?: "source" | "knowledge_base" | "story" | "imagined" | null;
          rationale?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          signal_id?: string | null;
          force_proposal_id?: string | null;
          side?: "a" | "b";
          title?: string;
          body?: string | null;
          window_label?: string | null;
          likelihood?: "Low" | "Medium" | "High" | null;
          impact?: number | null;
          precursor?: string | null;
          citation_title?: string | null;
          citation_url?: string | null;
          status?: "proposed" | "added" | "dismissed";
          created_event_id?: string | null;
          event_status?: "observed" | "possible";
          occurred_on?: string | null;
          insight_id?: string | null;
          wildcard?: boolean;
          basis?: "source" | "knowledge_base" | "story" | "imagined" | null;
          rationale?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      matrix_dots: {
        Row: {
          id: string;
          project_id: string;
          signal_id: string;
          x: number;
          y: number;
          is_critical_axis: boolean;
          axis_label: "x" | "y" | null;
          bucket: "critical_uncertainty" | "predetermined" | "background" | "wildcard" | null;
          bucket_rationale: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          signal_id: string;
          x: number;
          y: number;
          is_critical_axis?: boolean;
          axis_label?: "x" | "y" | null;
          bucket?: "critical_uncertainty" | "predetermined" | "background" | "wildcard" | null;
          bucket_rationale?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          signal_id?: string;
          x?: number;
          y?: number;
          is_critical_axis?: boolean;
          axis_label?: "x" | "y" | null;
          bucket?: "critical_uncertainty" | "predetermined" | "background" | "wildcard" | null;
          bucket_rationale?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      axes: {
        Row: {
          id: string;
          project_id: string;
          x_signal_id: string | null;
          y_signal_id: string | null;
          x_label: string | null;
          y_label: string | null;
          independence_state: "independent" | "correlated" | "uncertain" | null;
          independence_rationale: string | null;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          x_signal_id?: string | null;
          y_signal_id?: string | null;
          x_label?: string | null;
          y_label?: string | null;
          independence_state?: "independent" | "correlated" | "uncertain" | null;
          independence_rationale?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          x_signal_id?: string | null;
          y_signal_id?: string | null;
          x_label?: string | null;
          y_label?: string | null;
          independence_state?: "independent" | "correlated" | "uncertain" | null;
          independence_rationale?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      // Matrix Phase 4 (0059_ranking_questions.sql) — the two ranking questions worded for one
      // force, cached against the wording they were drafted from. PK is (project_id, signal_id).
      ranking_questions: {
        Row: {
          project_id: string;
          signal_id: string;
          q1: string;
          q2: string;
          checked_title: string;
          checked_pole_a: string;
          checked_pole_b: string;
          checked_choices: string[];
          drafted_at: string;
        };
        Insert: {
          project_id: string;
          signal_id: string;
          q1: string;
          q2: string;
          checked_title: string;
          checked_pole_a?: string;
          checked_pole_b?: string;
          checked_choices?: string[];
          drafted_at?: string;
        };
        Update: {
          q1?: string;
          q2?: string;
          checked_title?: string;
          checked_pole_a?: string;
          checked_pole_b?: string;
          checked_choices?: string[];
          drafted_at?: string;
        };
        Relationships: [];
      };
      // Matrix force-qualification gate (0055_force_checks.sql) — one cached verdict per force
      // on whether it's shaped like a driving force at all. PK is (project_id, signal_id).
      force_checks: {
        Row: {
          project_id: string;
          signal_id: string;
          verdict: "force" | "event" | "ambiguous";
          source: "rules" | "ai";
          reason: string;
          proposed_title: string | null;
          proposed_pole_a: string | null;
          proposed_pole_b: string | null;
          evidence_for: string | null;
          checked_title: string;
          checked_pole_a: string;
          checked_pole_b: string;
          dismissed_at: string | null;
          checked_at: string;
        };
        Insert: {
          project_id: string;
          signal_id: string;
          verdict: "force" | "event" | "ambiguous";
          source: "rules" | "ai";
          reason: string;
          proposed_title?: string | null;
          proposed_pole_a?: string | null;
          proposed_pole_b?: string | null;
          evidence_for?: string | null;
          checked_title: string;
          checked_pole_a?: string;
          checked_pole_b?: string;
          dismissed_at?: string | null;
          checked_at?: string;
        };
        Update: {
          project_id?: string;
          signal_id?: string;
          verdict?: "force" | "event" | "ambiguous";
          source?: "rules" | "ai";
          reason?: string;
          proposed_title?: string | null;
          proposed_pole_a?: string | null;
          proposed_pole_b?: string | null;
          evidence_for?: string | null;
          checked_title?: string;
          checked_pole_a?: string;
          checked_pole_b?: string;
          dismissed_at?: string | null;
          checked_at?: string;
        };
        Relationships: [];
      };
      // Matrix v3 (0054_matrix_v3_strategic_choices.sql) — the project's strategic choices, the
      // list the impact question is ticked against. Archived, never deleted: matrix_placements
      // .choice_ids references these ids.
      strategic_choices: {
        Row: {
          id: string;
          project_id: string;
          title: string;
          detail: string | null;
          position: number;
          source: "ai" | "user";
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          title: string;
          detail?: string | null;
          position?: number;
          source?: "ai" | "user";
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          title?: string;
          detail?: string | null;
          position?: number;
          source?: "ai" | "user";
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      // Matrix v2 (0039_matrix_v2_placements_and_headlines.sql) — the two-question placement
      // replacing drag-to-position. No surrogate id: primary key is (project_id, signal_id).
      matrix_placements: {
        Row: {
          project_id: string;
          signal_id: string;
          x: number;
          y: number;
          impact_answer: "no" | "somewhat" | "completely" | null;
          plausible: "both" | "a" | "b" | null;
          confirmed: boolean;
          // Matrix v3 (0054): null = never answered with the "which choices would this change?"
          // question (a star-rating or legacy-v2 placement); [] = answered, changes none.
          choice_ids: string[] | null;
          bet: number | null;
          // Matrix v4 (0068): 'drag' = placed by dragging (free x/y); null = a v2/v3 row.
          placed_by: "drag" | null;
          assessed_event_ids: string[] | null;
          assessed_by: string | null;
          assessed_at: string | null;
          updated_at: string;
        };
        Insert: {
          project_id: string;
          signal_id: string;
          x: number;
          y: number;
          impact_answer?: "no" | "somewhat" | "completely" | null;
          plausible?: "both" | "a" | "b" | null;
          confirmed?: boolean;
          choice_ids?: string[] | null;
          bet?: number | null;
          placed_by?: "drag" | null;
          assessed_event_ids?: string[] | null;
          assessed_by?: string | null;
          assessed_at?: string | null;
          updated_at?: string;
        };
        Update: {
          project_id?: string;
          signal_id?: string;
          x?: number;
          y?: number;
          impact_answer?: "no" | "somewhat" | "completely" | null;
          plausible?: "both" | "a" | "b" | null;
          confirmed?: boolean;
          choice_ids?: string[] | null;
          bet?: number | null;
          placed_by?: "drag" | null;
          assessed_event_ids?: string[] | null;
          assessed_by?: string | null;
          assessed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      // Primary key (project_id, signal_id, side) — see 0039's enforce_axis_headline_event trigger.
      axis_headlines: {
        Row: {
          project_id: string;
          signal_id: string;
          side: "a" | "b";
          event_id: string;
          created_at: string;
        };
        Insert: {
          project_id: string;
          signal_id: string;
          side: "a" | "b";
          event_id: string;
          created_at?: string;
        };
        Update: {
          project_id?: string;
          signal_id?: string;
          side?: "a" | "b";
          event_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      scenarios: {
        Row: {
          id: string;
          project_id: string;
          axes_id: string | null;
          quadrant: "TL" | "TR" | "BL" | "BR";
          name: string;
          tagline: string | null;
          summary: string | null;
          narrative: string | null;
          color: string | null;
          logic: string | null;
          plausible: boolean | null;
          implausibility_note: string | null;
          is_archived: boolean;
          reaxed_at: string | null;
          narrative_edited_by_user: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          axes_id?: string | null;
          quadrant: "TL" | "TR" | "BL" | "BR";
          name: string;
          tagline?: string | null;
          summary?: string | null;
          narrative?: string | null;
          color?: string | null;
          logic?: string | null;
          plausible?: boolean | null;
          implausibility_note?: string | null;
          is_archived?: boolean;
          reaxed_at?: string | null;
          narrative_edited_by_user?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          axes_id?: string | null;
          quadrant?: "TL" | "TR" | "BL" | "BR";
          name?: string;
          tagline?: string | null;
          summary?: string | null;
          narrative?: string | null;
          color?: string | null;
          logic?: string | null;
          plausible?: boolean | null;
          implausibility_note?: string | null;
          is_archived?: boolean;
          reaxed_at?: string | null;
          narrative_edited_by_user?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      // Futures + Event chains (0052_futures_chains.sql) — replaces Canvas/Storyline/Narrative.
      futures_state: {
        Row: {
          project_id: string;
          target_year: number | null;
          generated_at: string | null;
          chain_scenario_id: string | null;
          updated_at: string;
        };
        Insert: {
          project_id: string;
          target_year?: number | null;
          generated_at?: string | null;
          chain_scenario_id?: string | null;
          updated_at?: string;
        };
        Update: {
          project_id?: string;
          target_year?: number | null;
          generated_at?: string | null;
          chain_scenario_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      scenario_postcards: {
        Row: {
          scenario_id: string;
          project_id: string;
          headline: string;
          story: string;
          day: string;
          us: string;
          updated_by: "ai" | "user";
          updated_at: string;
        };
        Insert: {
          scenario_id: string;
          project_id: string;
          headline: string;
          story: string;
          day: string;
          us: string;
          updated_by: "ai" | "user";
          updated_at?: string;
        };
        Update: {
          scenario_id?: string;
          project_id?: string;
          headline?: string;
          story?: string;
          day?: string;
          us?: string;
          updated_by?: "ai" | "user";
          updated_at?: string;
        };
        Relationships: [];
      };
      scenario_narratives: {
        Row: {
          scenario_id: string;
          project_id: string;
          story: unknown;
          life: unknown;
          us_up: unknown;
          us_down: unknown;
          postcard_headline: string | null;
          updated_by: "ai" | "user";
          updated_at: string;
        };
        Insert: {
          scenario_id: string;
          project_id: string;
          story: unknown;
          life: unknown;
          us_up: unknown;
          us_down: unknown;
          postcard_headline?: string | null;
          updated_by: "ai" | "user";
          updated_at?: string;
        };
        Update: {
          scenario_id?: string;
          project_id?: string;
          story?: unknown;
          life?: unknown;
          us_up?: unknown;
          us_down?: unknown;
          postcard_headline?: string | null;
          updated_by?: "ai" | "user";
          updated_at?: string;
        };
        Relationships: [];
      };
      scenario_ratings: {
        Row: {
          scenario_id: string;
          project_id: string;
          desirability: number | null;
          stance: "want" | "live" | "avoid";
          rated_by: string | null;
          rated_at: string | null;
        };
        Insert: {
          scenario_id: string;
          project_id: string;
          desirability?: number | null;
          rated_by?: string | null;
          rated_at?: string | null;
        };
        Update: {
          scenario_id?: string;
          project_id?: string;
          desirability?: number | null;
          rated_by?: string | null;
          rated_at?: string | null;
        };
        Relationships: [];
      };
      scenario_early_signs: {
        Row: {
          scenario_id: string;
          signal_id: string;
          project_id: string;
          sort: number;
        };
        Insert: {
          scenario_id: string;
          signal_id: string;
          project_id: string;
          sort?: number;
        };
        Update: {
          scenario_id?: string;
          signal_id?: string;
          project_id?: string;
          sort?: number;
        };
        Relationships: [];
      };
      chain_events: {
        Row: {
          id: string;
          project_id: string;
          scenario_id: string;
          start_year: number;
          target_year: number;
          year: number;
          title: string;
          why: string | null;
          forces: string[];
          indicator: string | null;
          threshold: string | null;
          influence: "high" | "some" | "none";
          move: string | null;
          likelihood: number | null;
          impact: number | null;
          created_by: "ai" | "user";
          sort: number;
          analog: string | null;
          promoted_event_id: string | null;
          // 0081: what the step rests on — a Signals event, a new step, or an imagined one.
          basis: "evidence" | "new" | "imagined" | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          scenario_id: string;
          start_year: number;
          target_year: number;
          year: number;
          title: string;
          why?: string | null;
          forces?: string[];
          indicator?: string | null;
          threshold?: string | null;
          influence: "high" | "some" | "none";
          move?: string | null;
          likelihood?: number | null;
          impact?: number | null;
          created_by?: "ai" | "user";
          sort?: number;
          analog?: string | null;
          promoted_event_id?: string | null;
          basis?: "evidence" | "new" | "imagined" | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          scenario_id?: string;
          start_year?: number;
          target_year?: number;
          year?: number;
          title?: string;
          why?: string | null;
          forces?: string[];
          indicator?: string | null;
          threshold?: string | null;
          influence?: "high" | "some" | "none";
          move?: string | null;
          likelihood?: number | null;
          impact?: number | null;
          created_by?: "ai" | "user";
          sort?: number;
          analog?: string | null;
          promoted_event_id?: string | null;
          basis?: "evidence" | "new" | "imagined" | null;
          created_at?: string;
        };
        Relationships: [];
      };
      chain_event_links: {
        Row: {
          from_event_id: string;
          to_event_id: string;
          project_id: string;
          created_at: string;
        };
        Insert: {
          from_event_id: string;
          to_event_id: string;
          project_id: string;
          created_at?: string;
        };
        Update: {
          from_event_id?: string;
          to_event_id?: string;
          project_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      storyline_nodes: {
        Row: {
          id: string;
          project_id: string;
          scenario_id: string;
          phase: "precursors" | "catalysts" | "first_order" | "second_order" | "realized";
          category: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          title: string;
          body: string | null;
          year: number | null;
          strength: string | null;
          signal_id: string | null;
          event_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          scenario_id: string;
          phase: "precursors" | "catalysts" | "first_order" | "second_order" | "realized";
          category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          title: string;
          body?: string | null;
          year?: number | null;
          strength?: string | null;
          signal_id?: string | null;
          event_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          scenario_id?: string;
          phase?: "precursors" | "catalysts" | "first_order" | "second_order" | "realized";
          category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          title?: string;
          body?: string | null;
          year?: number | null;
          strength?: string | null;
          signal_id?: string | null;
          event_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      storyline_edges: {
        Row: {
          id: string;
          project_id: string;
          scenario_id: string;
          from_node_id: string;
          to_node_id: string;
          relationship: "Leads to" | "Enables" | "Amplifies" | "Blocks";
          confidence: "Strong" | "Moderate" | "Weak";
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          scenario_id: string;
          from_node_id: string;
          to_node_id: string;
          relationship: "Leads to" | "Enables" | "Amplifies" | "Blocks";
          confidence: "Strong" | "Moderate" | "Weak";
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          scenario_id?: string;
          from_node_id?: string;
          to_node_id?: string;
          relationship?: "Leads to" | "Enables" | "Amplifies" | "Blocks";
          confidence?: "Strong" | "Moderate" | "Weak";
          created_at?: string;
        };
        Relationships: [];
      };
      implications: {
        Row: {
          id: string;
          project_id: string;
          scenario_id: string;
          text: string;
          category: "capital" | "hiring" | "tech" | "partners" | "other" | null;
          grounded_in_text: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          scenario_id: string;
          text: string;
          category?: "capital" | "hiring" | "tech" | "partners" | "other" | null;
          grounded_in_text: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          scenario_id?: string;
          text?: string;
          category?: "capital" | "hiring" | "tech" | "partners" | "other" | null;
          grounded_in_text?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      indicators: {
        Row: {
          id: string;
          project_id: string;
          scenario_id: string | null;
          name: string;
          status: "On track" | "Watch" | "Alert";
          trend: "up" | "flat" | "down" | null;
          note: string | null;
          grounded_in: string | null;
          trigger_condition: string | null;
          source_type: "project" | "news_feed";
          created_via: "ai" | "manual";
          last_checked: string | null;
          created_at: string;
          event_id: string | null;
        };
        Insert: {
          id?: string;
          project_id: string;
          scenario_id?: string | null;
          name: string;
          status?: "On track" | "Watch" | "Alert";
          trend?: "up" | "flat" | "down" | null;
          note?: string | null;
          grounded_in?: string | null;
          trigger_condition?: string | null;
          source_type?: "project" | "news_feed";
          created_via?: "ai" | "manual";
          last_checked?: string | null;
          created_at?: string;
          event_id?: string | null;
        };
        Update: {
          id?: string;
          project_id?: string;
          scenario_id?: string | null;
          name?: string;
          status?: "On track" | "Watch" | "Alert";
          trend?: "up" | "flat" | "down" | null;
          note?: string | null;
          grounded_in?: string | null;
          trigger_condition?: string | null;
          source_type?: "project" | "news_feed";
          created_via?: "ai" | "manual";
          last_checked?: string | null;
          created_at?: string;
          event_id?: string | null;
        };
        Relationships: [];
      };
      indicator_readings: {
        Row: {
          id: string;
          project_id: string;
          indicator_id: string;
          date: string;
          value: number;
          status_at_time: "On track" | "Watch" | "Alert";
          grounded_in: string | null;
          rationale: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          indicator_id: string;
          date: string;
          value: number;
          status_at_time: "On track" | "Watch" | "Alert";
          grounded_in?: string | null;
          rationale?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          indicator_id?: string;
          date?: string;
          value?: number;
          status_at_time?: "On track" | "Watch" | "Alert";
          grounded_in?: string | null;
          rationale?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      signposts: {
        Row: {
          id: string;
          project_id: string;
          scenario_id: string;
          storyline_id: string | null;
          name: string;
          rationale: string | null;
          status: "On track" | "Watch" | "Alert";
          citations: unknown;
          generated_at: string;
          created_at: string;
          state: "not_yet" | "approaching" | "hit" | null;
          hit_at: string | null;
          source_event_id: string | null;
        };
        Insert: {
          id?: string;
          project_id: string;
          scenario_id: string;
          storyline_id?: string | null;
          name: string;
          rationale?: string | null;
          status?: "On track" | "Watch" | "Alert";
          citations?: unknown;
          generated_at?: string;
          created_at?: string;
          state?: "not_yet" | "approaching" | "hit" | null;
          hit_at?: string | null;
          source_event_id?: string | null;
        };
        Update: {
          id?: string;
          project_id?: string;
          scenario_id?: string;
          storyline_id?: string | null;
          name?: string;
          rationale?: string | null;
          status?: "On track" | "Watch" | "Alert";
          citations?: unknown;
          generated_at?: string;
          created_at?: string;
          state?: "not_yet" | "approaching" | "hit" | null;
          hit_at?: string | null;
          source_event_id?: string | null;
        };
        Relationships: [];
      };
      plausibility_checks: {
        Row: {
          id: string;
          project_id: string;
          scenario_id: string;
          storyline_id: string | null;
          score: number;
          rationale: string;
          citations: unknown;
          checked_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          scenario_id: string;
          storyline_id?: string | null;
          score: number;
          rationale: string;
          citations?: unknown;
          checked_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          scenario_id?: string;
          storyline_id?: string | null;
          score?: number;
          rationale?: string;
          citations?: unknown;
          checked_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      scenario_storylines: {
        Row: {
          id: string;
          project_id: string;
          scenario_id: string;
          status: "not_generated" | "generating" | "completed" | "failed";
          generated_at: string | null;
          error_message: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          scenario_id: string;
          status?: "not_generated" | "generating" | "completed" | "failed";
          generated_at?: string | null;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          scenario_id?: string;
          status?: "not_generated" | "generating" | "completed" | "failed";
          generated_at?: string | null;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      interviews: {
        Row: {
          id: string;
          project_id: string;
          source_id: string | null;
          participant_name: string;
          participant_email: string | null;
          role: string | null;
          transcript: string | null;
          tag: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          key_quote: string | null;
          invited_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          source_id?: string | null;
          participant_name: string;
          participant_email?: string | null;
          role?: string | null;
          transcript?: string | null;
          tag?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          key_quote?: string | null;
          invited_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          source_id?: string | null;
          participant_name?: string;
          participant_email?: string | null;
          role?: string | null;
          transcript?: string | null;
          tag?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          key_quote?: string | null;
          invited_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      signal_insight_links: {
        Row: { project_id: string; signal_id: string; insight_id: string };
        Insert: { project_id: string; signal_id: string; insight_id: string };
        Update: { project_id?: string; signal_id?: string; insight_id?: string };
        Relationships: [];
      };
      strategic_options: {
        Row: {
          id: string;
          project_id: string;
          name: string;
          notes: string | null;
          risk: "Low" | "Medium" | "High" | null;
          cost: "Low" | "Medium" | "High" | null;
          created_via: "ai" | "manual";
          is_primary: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          name: string;
          notes?: string | null;
          risk?: "Low" | "Medium" | "High" | null;
          cost?: "Low" | "Medium" | "High" | null;
          created_via?: "ai" | "manual";
          is_primary?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          name?: string;
          notes?: string | null;
          risk?: "Low" | "Medium" | "High" | null;
          cost?: "Low" | "Medium" | "High" | null;
          created_via?: "ai" | "manual";
          is_primary?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      strategy_scenario_scores: {
        Row: {
          id: string;
          project_id: string;
          strategy_id: string;
          scenario_id: string;
          robust: boolean;
          rationale: string;
          grounded_in: string[];
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          strategy_id: string;
          scenario_id: string;
          robust: boolean;
          rationale: string;
          grounded_in?: string[];
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          strategy_id?: string;
          scenario_id?: string;
          robust?: boolean;
          rationale?: string;
          grounded_in?: string[];
          created_at?: string;
        };
        Relationships: [];
      };
      strategy_recommendations: {
        Row: {
          id: string;
          project_id: string;
          primary_option_id: string;
          pairing_option_id: string | null;
          rationale: string;
          generated_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          primary_option_id: string;
          pairing_option_id?: string | null;
          rationale: string;
          generated_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          primary_option_id?: string;
          pairing_option_id?: string | null;
          rationale?: string;
          generated_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      ai_runs: {
        Row: {
          id: string;
          project_id: string | null;
          step: string;
          prompt_version: string;
          input_hash: string;
          output_json: unknown | null;
          model: string | null;
          confidence: string | null;
          batch_id: string | null;
          used_web_search: boolean;
          page: string | null;
          input_tokens: number | null;
          output_tokens: number | null;
          cache_creation_input_tokens: number | null;
          cache_read_input_tokens: number | null;
          org_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id?: string | null;
          org_id?: string | null;
          step: string;
          prompt_version: string;
          input_hash: string;
          output_json?: unknown | null;
          model?: string | null;
          confidence?: string | null;
          batch_id?: string | null;
          used_web_search?: boolean;
          page?: string | null;
          input_tokens?: number | null;
          output_tokens?: number | null;
          cache_creation_input_tokens?: number | null;
          cache_read_input_tokens?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string | null;
          step?: string;
          prompt_version?: string;
          input_hash?: string;
          output_json?: unknown | null;
          model?: string | null;
          confidence?: string | null;
          batch_id?: string | null;
          used_web_search?: boolean;
          page?: string | null;
          input_tokens?: number | null;
          output_tokens?: number | null;
          cache_creation_input_tokens?: number | null;
          cache_read_input_tokens?: number | null;
          created_at?: string;
        };
        Relationships: [];
      };
      onboarding_answers: {
        Row: {
          project_id: string;
          company_name: string | null;
          keeps_awake: string | null;
          decision_5to10yr: string | null;
          owner_and_deadline: string | null;
          if_wrong_breaks: string | null;
          oracle_q1: string | null;
          oracle_q2: string | null;
          oracle_q3: string | null;
          best_case_and_path: string | null;
          worst_case_and_pivots: string | null;
          turning_points: string | null;
          inevitable: string | null;
          genuinely_uncertain: string | null;
          dependencies: string | null;
          // 0060 (onboarding v3): "most unsure about" and "need to know today" + setup status.
          uncertain_most: string | null;
          need_to_know: string | null;
          completed_at: string | null;
          updated_at: string;
          updated_by: string | null;
          created_at: string;
        };
        Insert: {
          project_id: string;
          company_name?: string | null;
          keeps_awake?: string | null;
          decision_5to10yr?: string | null;
          owner_and_deadline?: string | null;
          if_wrong_breaks?: string | null;
          oracle_q1?: string | null;
          oracle_q2?: string | null;
          oracle_q3?: string | null;
          best_case_and_path?: string | null;
          worst_case_and_pivots?: string | null;
          turning_points?: string | null;
          inevitable?: string | null;
          genuinely_uncertain?: string | null;
          dependencies?: string | null;
          uncertain_most?: string | null;
          need_to_know?: string | null;
          completed_at?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          created_at?: string;
        };
        Update: {
          project_id?: string;
          company_name?: string | null;
          keeps_awake?: string | null;
          decision_5to10yr?: string | null;
          owner_and_deadline?: string | null;
          if_wrong_breaks?: string | null;
          oracle_q1?: string | null;
          oracle_q2?: string | null;
          oracle_q3?: string | null;
          best_case_and_path?: string | null;
          worst_case_and_pivots?: string | null;
          turning_points?: string | null;
          inevitable?: string | null;
          genuinely_uncertain?: string | null;
          dependencies?: string | null;
          uncertain_most?: string | null;
          need_to_know?: string | null;
          completed_at?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      signal_score_proposals: {
        Row: {
          id: string;
          project_id: string;
          signal_id: string;
          dimension: "impact" | "uncertainty";
          proposed_impact: number | null;
          proposed_uncertainty: "Low" | "Medium" | "High" | null;
          rationale: string;
          low_confidence: boolean;
          disagrees_with_user_classification: string | null;
          status: "proposed" | "confirmed" | "dismissed";
          batch_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          signal_id: string;
          dimension: "impact" | "uncertainty";
          proposed_impact?: number | null;
          proposed_uncertainty?: "Low" | "Medium" | "High" | null;
          rationale: string;
          low_confidence?: boolean;
          disagrees_with_user_classification?: string | null;
          status?: "proposed" | "confirmed" | "dismissed";
          batch_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          signal_id?: string;
          dimension?: "impact" | "uncertainty";
          proposed_impact?: number | null;
          proposed_uncertainty?: "Low" | "Medium" | "High" | null;
          rationale?: string;
          low_confidence?: boolean;
          disagrees_with_user_classification?: string | null;
          status?: "proposed" | "confirmed" | "dismissed";
          batch_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      research_suggestions: {
        Row: {
          id: string;
          project_id: string;
          step: "key_forces" | "driving_forces" | "find";
          status: "suggested" | "confirmed" | "dismissed";
          source: string;
          title: string;
          body: string;
          category: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          actor_type: "competitor" | "regulator" | "customer" | "supplier" | "partner" | "internal_capability" | null;
          citation_title: string | null;
          citation_url: string | null;
          confirmed_signal_id: string | null;
          confirmed_insight_id: string | null;
          grounded_in_insight_ids: string[];
          pole_a: string | null;
          pole_b: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          step: "key_forces" | "driving_forces" | "find";
          status?: "suggested" | "confirmed" | "dismissed";
          source?: string;
          title: string;
          body?: string;
          category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          actor_type?: "competitor" | "regulator" | "customer" | "supplier" | "partner" | "internal_capability" | null;
          citation_title?: string | null;
          citation_url?: string | null;
          confirmed_signal_id?: string | null;
          confirmed_insight_id?: string | null;
          grounded_in_insight_ids?: string[];
          pole_a?: string | null;
          pole_b?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          step?: "key_forces" | "driving_forces" | "find";
          status?: "suggested" | "confirmed" | "dismissed";
          source?: string;
          title?: string;
          body?: string;
          category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political" | null;
          actor_type?: "competitor" | "regulator" | "customer" | "supplier" | "partner" | "internal_capability" | null;
          citation_title?: string | null;
          citation_url?: string | null;
          confirmed_signal_id?: string | null;
          confirmed_insight_id?: string | null;
          grounded_in_insight_ids?: string[];
          pole_a?: string | null;
          pole_b?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      news_items: {
        Row: {
          id: string;
          project_id: string;
          title: string;
          source: string;
          url: string;
          published_at: string | null;
          impact: "HIGH" | "MED" | "LOW" | null;
          impact_cited_phrase: string | null;
          steep_category: "Social" | "Technology" | "Economic" | "Ecological" | "Political";
          summary: string;
          added_to_signals: boolean;
          source_id: string | null;
          signal_id: string | null;
          event_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          title: string;
          source: string;
          url: string;
          published_at?: string | null;
          impact?: "HIGH" | "MED" | "LOW" | null;
          impact_cited_phrase?: string | null;
          steep_category: "Social" | "Technology" | "Economic" | "Ecological" | "Political";
          summary: string;
          added_to_signals?: boolean;
          source_id?: string | null;
          signal_id?: string | null;
          event_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          title?: string;
          source?: string;
          url?: string;
          published_at?: string | null;
          impact?: "HIGH" | "MED" | "LOW" | null;
          impact_cited_phrase?: string | null;
          steep_category?: "Social" | "Technology" | "Economic" | "Ecological" | "Political";
          summary?: string;
          added_to_signals?: boolean;
          source_id?: string | null;
          signal_id?: string | null;
          event_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      project_visits: {
        Row: {
          project_id: string;
          profile_id: string;
          last_seen_at: string;
          previous_seen_at: string | null;
        };
        Insert: {
          project_id: string;
          profile_id: string;
          last_seen_at?: string;
          previous_seen_at?: string | null;
        };
        Update: {
          project_id?: string;
          profile_id?: string;
          last_seen_at?: string;
          previous_seen_at?: string | null;
        };
        Relationships: [];
      };
      digest_recipients: {
        Row: {
          project_id: string;
          profile_id: string;
          created_at: string;
        };
        Insert: {
          project_id: string;
          profile_id: string;
          created_at?: string;
        };
        Update: {
          project_id?: string;
          profile_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      early_access_requests: {
        Row: {
          id: string;
          name: string;
          email: string;
          company: string | null;
          role: string | null;
          message: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          email: string;
          company?: string | null;
          role?: string | null;
          message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          email?: string;
          company?: string | null;
          role?: string | null;
          message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      ai_service_status: {
        Row: {
          id: boolean;
          credits_exhausted_at: string | null;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          credits_exhausted_at?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          credits_exhausted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      scheduled_job_runs: {
        Row: {
          id: string;
          project_id: string;
          org_id: string;
          job: "news_feed" | "decision_scan" | "indicator_monitoring" | "digest";
          trigger: "schedule" | "manual";
          status: "done" | "failed" | "skipped_limit";
          error: string | null;
          batch_id: string | null;
          cost_usd: number;
          ran_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          org_id: string;
          job: "news_feed" | "decision_scan" | "indicator_monitoring" | "digest";
          trigger: "schedule" | "manual";
          status: "done" | "failed" | "skipped_limit";
          error?: string | null;
          batch_id?: string | null;
          cost_usd?: number;
          ran_at?: string;
        };
        Update: Partial<{
          status: "done" | "failed" | "skipped_limit";
          error: string | null;
          cost_usd: number;
        }>;
        Relationships: [];
      };
      project_ai_settings: {
        Row: {
          project_id: string;
          auto_extract_insights: boolean;
          suggest_from_news_feeds: boolean;
          weekly_digest: boolean;
          daily_decision_scan: boolean;
          daily_indicator_monitoring: boolean;
          strict_schwartz_mode: boolean;
          news_feed_frequency: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          decision_scan_frequency: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          indicator_monitoring_frequency: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          digest_frequency: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          updated_at: string;
        };
        Insert: {
          project_id: string;
          auto_extract_insights?: boolean;
          suggest_from_news_feeds?: boolean;
          weekly_digest?: boolean;
          daily_decision_scan?: boolean;
          daily_indicator_monitoring?: boolean;
          strict_schwartz_mode?: boolean;
          news_feed_frequency?: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          decision_scan_frequency?: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          indicator_monitoring_frequency?: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          digest_frequency?: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          updated_at?: string;
        };
        Update: {
          project_id?: string;
          auto_extract_insights?: boolean;
          suggest_from_news_feeds?: boolean;
          weekly_digest?: boolean;
          daily_decision_scan?: boolean;
          daily_indicator_monitoring?: boolean;
          strict_schwartz_mode?: boolean;
          news_feed_frequency?: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          decision_scan_frequency?: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          indicator_monitoring_frequency?: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          digest_frequency?: "off" | "weekly" | "monthly" | "quarterly" | "yearly";
          updated_at?: string;
        };
        Relationships: [];
      };
      project_integrations: {
        Row: {
          project_id: string;
          slack_webhook_url: string | null;
          slack_connected_at: string | null;
          rss_feed_url: string | null;
          rss_connected_at: string | null;
          updated_at: string;
        };
        Insert: {
          project_id: string;
          slack_webhook_url?: string | null;
          slack_connected_at?: string | null;
          rss_feed_url?: string | null;
          rss_connected_at?: string | null;
          updated_at?: string;
        };
        Update: {
          project_id?: string;
          slack_webhook_url?: string | null;
          slack_connected_at?: string | null;
          rss_feed_url?: string | null;
          rss_connected_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      // ---- Decision layer (0042_decision_layer.sql) ----
      event_likelihood_history: {
        Row: {
          id: string;
          project_id: string;
          event_id: string;
          level: number;
          observed_at: string;
          source_title: string | null;
          source_name: string | null;
          source_url: string | null;
          cite: string | null;
          changed_by: "scan" | "user";
          changed_by_user_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          event_id: string;
          level: number;
          observed_at?: string;
          source_title?: string | null;
          source_name?: string | null;
          source_url?: string | null;
          cite?: string | null;
          changed_by: "scan" | "user";
          changed_by_user_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          event_id?: string;
          level?: number;
          observed_at?: string;
          source_title?: string | null;
          source_name?: string | null;
          source_url?: string | null;
          cite?: string | null;
          changed_by?: "scan" | "user";
          changed_by_user_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      event_scenario_links: {
        Row: {
          id: string;
          project_id: string;
          event_id: string;
          scenario_id: string;
          phase: "precursors" | "catalysts" | "first_order" | "second_order" | "realized";
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          event_id: string;
          scenario_id: string;
          phase: "precursors" | "catalysts" | "first_order" | "second_order" | "realized";
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          event_id?: string;
          scenario_id?: string;
          phase?: "precursors" | "catalysts" | "first_order" | "second_order" | "realized";
          created_at?: string;
        };
        Relationships: [];
      };
      event_levers: {
        Row: {
          id: string;
          project_id: string;
          event_id: string;
          lever: "shape" | "influence" | "watch";
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          event_id: string;
          lever: "shape" | "influence" | "watch";
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          event_id?: string;
          lever?: "shape" | "influence" | "watch";
          created_at?: string;
        };
        Relationships: [];
      };
      discovered_events: {
        Row: {
          id: string;
          project_id: string;
          title: string;
          body: string | null;
          source_name: string | null;
          source_url: string | null;
          found_at: string;
          status: "observed" | "possible";
          likelihood: "Low" | "Medium" | "High" | null;
          proposed_force_id: string | null;
          proposed_side: "a" | "b" | null;
          proposed_scenarios: string[];
          fits: boolean;
          proposal: string | null;
          dc_status: "pending" | "confirmed" | "sent_to_signals" | "rejected";
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_event_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          title: string;
          body?: string | null;
          source_name?: string | null;
          source_url?: string | null;
          found_at?: string;
          status?: "observed" | "possible";
          likelihood?: "Low" | "Medium" | "High" | null;
          proposed_force_id?: string | null;
          proposed_side?: "a" | "b" | null;
          proposed_scenarios?: string[];
          fits: boolean;
          proposal?: string | null;
          dc_status?: "pending" | "confirmed" | "sent_to_signals" | "rejected";
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_event_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          title?: string;
          body?: string | null;
          source_name?: string | null;
          source_url?: string | null;
          found_at?: string;
          status?: "observed" | "possible";
          likelihood?: "Low" | "Medium" | "High" | null;
          proposed_force_id?: string | null;
          proposed_side?: "a" | "b" | null;
          proposed_scenarios?: string[];
          fits?: boolean;
          proposal?: string | null;
          dc_status?: "pending" | "confirmed" | "sent_to_signals" | "rejected";
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_event_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      action_cards: {
        Row: {
          id: string;
          project_id: string;
          urgency: "urgent" | "high" | "medium";
          audience: "ceo" | "cso";
          scenario_id: string | null;
          trigger_kind:
            | "target_catalyst_weakening"
            | "blocker_rising"
            | "influenceable_gaining"
            | "event_threshold"
            | "signpost_hit"
            | "frame_check"
            | "momentum_flip";
          evidence_event_id: string | null;
          evidence_discovery_id: string | null;
          title: string;
          body: string;
          effect: unknown;
          status: "pending" | "accepted" | "deferred" | "dismissed";
          owner_id: string | null;
          due_on: string | null;
          decided_by: string | null;
          decided_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          urgency: "urgent" | "high" | "medium";
          audience: "ceo" | "cso";
          scenario_id?: string | null;
          trigger_kind:
            | "target_catalyst_weakening"
            | "blocker_rising"
            | "influenceable_gaining"
            | "event_threshold"
            | "signpost_hit"
            | "frame_check"
            | "momentum_flip";
          evidence_event_id?: string | null;
          evidence_discovery_id?: string | null;
          title: string;
          body: string;
          effect?: unknown;
          status?: "pending" | "accepted" | "deferred" | "dismissed";
          owner_id?: string | null;
          due_on?: string | null;
          decided_by?: string | null;
          decided_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          urgency?: "urgent" | "high" | "medium";
          audience?: "ceo" | "cso";
          scenario_id?: string | null;
          trigger_kind?:
            | "target_catalyst_weakening"
            | "blocker_rising"
            | "influenceable_gaining"
            | "event_threshold"
            | "signpost_hit"
            | "frame_check"
            | "momentum_flip";
          evidence_event_id?: string | null;
          evidence_discovery_id?: string | null;
          title?: string;
          body?: string;
          effect?: unknown;
          status?: "pending" | "accepted" | "deferred" | "dismissed";
          owner_id?: string | null;
          due_on?: string | null;
          decided_by?: string | null;
          decided_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      strategy_targets: {
        Row: {
          project_id: string;
          scenario_id: string;
          chosen_by: string | null;
          chosen_at: string;
        };
        Insert: {
          project_id: string;
          scenario_id: string;
          chosen_by?: string | null;
          chosen_at?: string;
        };
        Update: {
          project_id?: string;
          scenario_id?: string;
          chosen_by?: string | null;
          chosen_at?: string;
        };
        Relationships: [];
      };
      route_moves: {
        Row: {
          id: string;
          project_id: string;
          scenario_id: string;
          lane: "noregret" | "shaping" | "hedge";
          horizon: "now" | "2027" | "2028" | "2029_30";
          title: string;
          link_kind: "event" | "signpost" | "option" | "initiative";
          link_id: string;
          pushes: boolean;
          status: "active" | "planned" | "held" | "armed" | "paused";
          initiative_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          scenario_id: string;
          lane: "noregret" | "shaping" | "hedge";
          horizon: "now" | "2027" | "2028" | "2029_30";
          title: string;
          link_kind: "event" | "signpost" | "option" | "initiative";
          link_id: string;
          pushes?: boolean;
          status?: "active" | "planned" | "held" | "armed" | "paused";
          initiative_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          scenario_id?: string;
          lane?: "noregret" | "shaping" | "hedge";
          horizon?: "now" | "2027" | "2028" | "2029_30";
          title?: string;
          link_kind?: "event" | "signpost" | "option" | "initiative";
          link_id?: string;
          pushes?: boolean;
          status?: "active" | "planned" | "held" | "armed" | "paused";
          initiative_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      initiatives: {
        Row: {
          id: string;
          project_id: string;
          kind: "shape" | "influence" | "research" | "hedge";
          title: string;
          why: string;
          question: string | null;
          informs: string | null;
          force_label: string | null;
          pole_label: string | null;
          owner: string | null;
          cost: string | null;
          time_label: string | null;
          early_sign: string;
          stop_if: string;
          wind: Record<string, "helps" | "neutral" | "hurts">;
          evidence: { source: string; cite: string }[];
          status: "approved" | "dismissed" | null;
          created_by: "ai" | "user";
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          kind: "shape" | "influence" | "research" | "hedge";
          title: string;
          why: string;
          question?: string | null;
          informs?: string | null;
          force_label?: string | null;
          pole_label?: string | null;
          owner?: string | null;
          cost?: string | null;
          time_label?: string | null;
          early_sign: string;
          stop_if: string;
          wind: Record<string, "helps" | "neutral" | "hurts">;
          evidence: { source: string; cite: string }[];
          status?: "approved" | "dismissed" | null;
          created_by: "ai" | "user";
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          kind?: "shape" | "influence" | "research" | "hedge";
          title?: string;
          why?: string;
          question?: string | null;
          informs?: string | null;
          force_label?: string | null;
          pole_label?: string | null;
          owner?: string | null;
          cost?: string | null;
          time_label?: string | null;
          early_sign?: string;
          stop_if?: string;
          wind?: Record<string, "helps" | "neutral" | "hurts">;
          evidence?: { source: string; cite: string }[];
          status?: "approved" | "dismissed" | null;
          created_by?: "ai" | "user";
          created_at?: string;
        };
        Relationships: [];
      };
      initiative_targets: {
        Row: {
          id: string;
          project_id: string;
          initiative_id: string;
          event_id: string | null;
          title: string | null;
          control: "shape" | "influence" | "watch";
        };
        Insert: {
          id?: string;
          project_id: string;
          initiative_id: string;
          event_id?: string | null;
          title?: string | null;
          control: "shape" | "influence" | "watch";
        };
        Update: {
          id?: string;
          project_id?: string;
          initiative_id?: string;
          event_id?: string | null;
          title?: string | null;
          control?: "shape" | "influence" | "watch";
        };
        Relationships: [];
      };
      strategy_revisions: {
        Row: {
          id: string;
          project_id: string;
          since: string;
          items: unknown;
          status: "proposed" | "applied" | "dismissed";
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          since?: string;
          items?: unknown;
          status?: "proposed" | "applied" | "dismissed";
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          since?: string;
          items?: unknown;
          status?: "proposed" | "applied" | "dismissed";
          created_at?: string;
        };
        Relationships: [];
      };
      briefings: {
        Row: {
          id: string;
          project_id: string;
          audience: "ceo" | "cso";
          period_start: string;
          period_end: string;
          payload: unknown;
          sent_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          audience: "ceo" | "cso";
          period_start: string;
          period_end: string;
          payload?: unknown;
          sent_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          audience?: "ceo" | "cso";
          period_start?: string;
          period_end?: string;
          payload?: unknown;
          sent_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      momentum_snapshots: {
        Row: {
          id: string;
          project_id: string;
          scenario_id: string;
          taken_at: string;
          score: number;
          label: "Building" | "Edging up" | "Steady" | "Easing" | "Fading";
          progress: number;
        };
        Insert: {
          id?: string;
          project_id: string;
          scenario_id: string;
          taken_at?: string;
          score: number;
          label: "Building" | "Edging up" | "Steady" | "Easing" | "Fading";
          progress?: number;
        };
        Update: {
          id?: string;
          project_id?: string;
          scenario_id?: string;
          taken_at?: string;
          score?: number;
          label?: "Building" | "Edging up" | "Steady" | "Easing" | "Fading";
          progress?: number;
        };
        Relationships: [];
      };
      scan_runs: {
        Row: {
          id: string;
          project_id: string;
          ran_at: string;
          sources_scanned: number;
          changes: number;
          cards_created: number;
        };
        Insert: {
          id?: string;
          project_id: string;
          ran_at?: string;
          sources_scanned?: number;
          changes?: number;
          cards_created?: number;
        };
        Update: {
          id?: string;
          project_id?: string;
          ran_at?: string;
          sources_scanned?: number;
          changes?: number;
          cards_created?: number;
        };
        Relationships: [];
      };
      // 0057_roles_invites_super_admin.sql
      org_invites: {
        Row: {
          id: string;
          org_id: string;
          email: string;
          role: OrgRole;
          token_hash: string;
          invited_by: string | null;
          created_at: string;
          expires_at: string;
          accepted_at: string | null;
          accepted_by: string | null;
          revoked_at: string | null;
        };
        Insert: {
          id?: string;
          org_id: string;
          email: string;
          role: OrgRole;
          token_hash: string;
          invited_by?: string | null;
          created_at?: string;
          expires_at?: string;
          accepted_at?: string | null;
          accepted_by?: string | null;
          revoked_at?: string | null;
        };
        Update: {
          role?: OrgRole;
          token_hash?: string;
          expires_at?: string;
          revoked_at?: string | null;
        };
        Relationships: [];
      };
      admin_access_log: {
        Row: { id: string; admin_id: string; org_id: string; entered_at: string; exited_at: string | null };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      // 0060 — onboarding v3 narrative, one row per project, plus its version history (last 20).
      project_narratives: {
        Row: {
          project_id: string;
          situation: string;
          worry: string;
          uncertainties: string;
          motion: string;
          hope: string;
          focal: string;
          edited: boolean;
          source: "ai" | "template";
          updated_at: string;
          updated_by: string | null;
          // 0069 — when forces were last suggested from this story; null = never.
          forces_suggested_at: string | null;
        };
        Insert: {
          project_id: string;
          situation: string;
          worry: string;
          uncertainties: string;
          motion: string;
          hope: string;
          focal: string;
          edited?: boolean;
          source?: "ai" | "template";
          updated_at?: string;
          updated_by?: string | null;
          forces_suggested_at?: string | null;
        };
        Update: {
          situation?: string;
          worry?: string;
          uncertainties?: string;
          motion?: string;
          hope?: string;
          focal?: string;
          edited?: boolean;
          source?: "ai" | "template";
          updated_at?: string;
          updated_by?: string | null;
          forces_suggested_at?: string | null;
        };
        Relationships: [];
      };
      project_narrative_versions: {
        Row: {
          id: string;
          project_id: string;
          sections: { situation: string; worry: string; uncertainties: string; motion: string; hope: string; focal: string };
          reason: "generated" | "regenerated" | "autosave" | "undo";
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          sections: { situation: string; worry: string; uncertainties: string; motion: string; hope: string; focal: string };
          reason: "generated" | "regenerated" | "autosave" | "undo";
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      // 0060 — industry research (the one web-search step in onboarding/Settings).
      research_runs: {
        Row: {
          id: string;
          project_id: string;
          industry: string;
          status: "running" | "done" | "failed";
          error: string | null;
          started_at: string;
          finished_at: string | null;
        };
        Insert: {
          id?: string;
          project_id: string;
          industry: string;
          status?: "running" | "done" | "failed";
          error?: string | null;
          started_at?: string;
          finished_at?: string | null;
        };
        Update: {
          status?: "running" | "done" | "failed";
          error?: string | null;
          finished_at?: string | null;
        };
        Relationships: [];
      };
      research_findings: {
        Row: {
          id: string;
          run_id: string;
          project_id: string;
          category: string;
          text: string;
          source_url: string;
          source_title: string | null;
          published_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          run_id: string;
          project_id: string;
          category: string;
          text: string;
          source_url: string;
          source_title?: string | null;
          published_at?: string | null;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: {
      event_likelihood_current: {
        Row: Database["public"]["Tables"]["event_likelihood_history"]["Row"];
        Relationships: [];
      };
      // Adds derived `quadrant`/`settled_pole` on top of matrix_placements — see 0040's
      // `with (security_invoker = true)` comment for why this view is safe to query directly.
      matrix_placements_v: {
        Row: Database["public"]["Tables"]["matrix_placements"]["Row"] & {
          quadrant: "critical" | "predetermined" | "monitor" | "background";
          settled_pole: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      sample_project_id: { Args: Record<string, never>; Returns: string | null };
      list_projects_with_progress: {
        Args: Record<PropertyKey, never>;
        Returns: ProjectRowShape[];
      };
      compute_steps_complete: {
        Args: { p_project_id: string };
        Returns: number;
      };
      workspace_ai_usage: {
        Args: Record<PropertyKey, never>;
        Returns: {
          project_id: string | null;
          project_name: string | null;
          month: string;
          call_count: number;
          input_tokens: number;
          output_tokens: number;
          cache_creation_input_tokens: number;
          cache_read_input_tokens: number;
        }[];
      };
      compute_step_status: {
        Args: { p_project_id: string };
        Returns: Record<string, boolean>;
      };
      set_primary_strategic_option: {
        Args: { p_project_id: string; p_option_id: string; p_is_primary: boolean };
        Returns: Database["public"]["Tables"]["strategic_options"]["Row"];
      };
      // Matrix v2 (0040_matrix_v2_placement_and_axis_functions.sql).
      place_force: {
        Args: { p_project: string; p_signal: string; p_impact: string; p_plausible: string; p_event_ids: string[] };
        Returns: Database["public"]["Tables"]["matrix_placements"]["Row"];
      };
      // Matrix v3 (0054_matrix_v3_strategic_choices.sql) — derives x/y/impact_answer/plausible
      // from the two v3 answers server-side. place_force above stays callable for v2 rows.
      place_force_v3: {
        Args: { p_project: string; p_signal: string; p_choice_ids: string[]; p_bet: number; p_event_ids: string[] };
        Returns: Database["public"]["Tables"]["matrix_placements"]["Row"];
      };
      // Matrix v4 (0068_matrix_v4_drag.sql) — free x/y; the server derives impact_answer and
      // normalises plausible (right of centre → 'both').
      place_force_drag: {
        Args: { p_project: string; p_signal: string; p_x: number; p_y: number; p_plausible: "a" | "b" | "both" | null };
        Returns: Database["public"]["Tables"]["matrix_placements"]["Row"];
      };
      set_axes: {
        Args: { p_project: string; p_ids: string[] };
        Returns: Database["public"]["Tables"]["axes"]["Row"];
      };
      // Futures + Event chains (0052_futures_chains.sql) — replaces all chain_events rows for
      // one (scenario_id, target_year) in a single call.
      save_chain: {
        Args: { p_scenario: string; p_start_year: number; p_target_year: number; p_events: unknown };
        Returns: Database["public"]["Tables"]["chain_events"]["Row"][];
      };
      // Settings → Billing's per-project AI usage rollup (0051_ai_runs_token_usage.sql).
      project_ai_token_totals: {
        Args: { p_project_id: string };
        Returns: {
          call_count: number;
          input_tokens: number;
          output_tokens: number;
          cache_creation_input_tokens: number;
          cache_read_input_tokens: number;
        }[];
      };
      // Roles, invites, super admin (0057_roles_invites_super_admin.sql).
      current_org_id: { Args: Record<PropertyKey, never>; Returns: string };
      current_org_role: { Args: Record<PropertyKey, never>; Returns: OrgRole };
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      get_invite_preview: {
        Args: { p_token: string };
        Returns: {
          org_name: string;
          inviter_name: string | null;
          email: string;
          role: OrgRole;
          status: "valid" | "revoked" | "accepted" | "expired";
        }[];
      };
      accept_invite: { Args: { p_token: string }; Returns: string };
      change_member_role: { Args: { p_user_id: string; p_role: OrgRole }; Returns: undefined };
      remove_member: { Args: { p_user_id: string }; Returns: undefined };
      admin_list_orgs: {
        Args: Record<PropertyKey, never>;
        Returns: {
          org_id: string;
          org_name: string;
          plan: string;
          created_at: string;
          members: { id: string; name: string | null; email: string; role: OrgRole }[];
          pending_invites: number;
          projects: { id: string; name: string; steps_complete: number; archived: boolean; updated_at: string }[];
          last_activity: string | null;
        }[];
      };
      admin_set_viewing_org: { Args: { p_org_id: string | null }; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
