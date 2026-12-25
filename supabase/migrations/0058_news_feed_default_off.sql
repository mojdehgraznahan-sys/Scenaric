-- Daily news-feed scan OFF for every project (decision 2026-12-23, parked-work README §6).
--
-- The 06:00/07:00 crons were spending tokens on every project. 0056 put the indicator and
-- decision scans behind per-project toggles that default off; news-feed was left on
-- (suggest_from_news_feeds defaulted true) because flipping it would silently stop news for
-- projects relying on it. That trade-off is now accepted: it is turned off everywhere, and an
-- owner who wants it turns it back on in Settings › AI Analyst.
--
-- The app treats a project with no project_ai_settings row as OFF too (project-ai-settings.ts
-- DEFAULT_SETTINGS and ai-news-items.ts's `=== true` check), so no rows need inserting.
-- The Knowledge Base's manual "Pull recent news" button is not gated by this setting.
--
-- Safe to re-run.

alter table public.project_ai_settings alter column suggest_from_news_feeds set default false;

update public.project_ai_settings
set suggest_from_news_feeds = false
where suggest_from_news_feeds;
