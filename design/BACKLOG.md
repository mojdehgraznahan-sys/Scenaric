# Backlog

Future work that has been planned but deliberately not started. Each item says why it's parked,
what was already decided, and what's still open, so it can be picked up cold. Move an item out
(or delete it) once it's built.

---

## Import company documents from Google Drive / SharePoint into the Knowledge Base

**Added:** 2026-12-26 · **Status:** planned, parked by the user · **Size:** about 3 focused sessions plus provider setup

### The idea

On the Knowledge Base, instead of downloading files and uploading them, the user points the app at
their company's documents in Google Drive or SharePoint/OneDrive. The app copies them, reads them
and extracts insights, exactly as it does for uploads today.

### Decided in planning

- **Pick, don't crawl.** The user chooses files in the provider's own file picker. The app never
  scans a whole drive. Reasons:
  - **Approval.** Google's full-drive read scope is "restricted" and needs a paid third-party
    security assessment (weeks to months). The picker only needs `drive.file`, which doesn't.
    On Microsoft, `Sites.Read.All` usually needs the customer's IT admin to approve it.
  - **Cost.** Every document read uses AI credits, so a whole drive would hit the monthly limit
    in one go.
  - **Noise.** HR, legal and old drafts would pollute the insights.
  - **Trust.** "Pick the 10 documents that matter" is an easier ask of a CEO than "read
    everything".
- **Reuse the existing pipeline.** Each imported file becomes a `sources` row with
  `extracted_text` (`src/lib/actions/sources.ts`). "Extract insights" and the Knowledge Base's
  "Find what could shape my future" banner then work with no further changes.
- **Phase 1 is a one-time copy with no stored login.** The picker's short-lived access token is
  used once in a server action and discarded. Keeping imports up to date comes later, and it's
  the first phase that needs stored, encrypted tokens. Today integrations live in plain table
  rows (`0028_project_integrations.sql`), which is not acceptable for drive tokens.

### Phases

0. **Read Word files (and probably PowerPoint) in the existing pipeline.**
   - Today only `.pdf` and `.txt` are read; `.docx` is marked "unsupported"
     (`processSource` in `sources.ts`). Most company documents are Office or Google formats.
   - Needed regardless, and it improves normal uploads too. Excel stays limited, as tables are
     today.
1. **Google Drive, one-time import.**
   - The Google Picker in the browser returns file IDs and a short-lived token.
   - A server action downloads each file once:
     - Google Docs → text, Sheets → CSV, Slides → text, via Drive's export.
     - PDF and Word files go through the existing reading step.
   - Files are processed one at a time from the browser, as uploads are, so a long import can't
     hit the serverless time limit.
   - Limits: up to 20 files per import, and the existing 100,000-character cap per file.
   - Migration on `sources`: add `origin` (`upload` / `web` / `google_drive` / `sharepoint`),
     `external_id`, `external_url` and `external_modified_at`. These record where each copy came
     from, prevent importing the same file twice per project, and let the source row show a
     provider icon and an "Open in Drive" link. Make the migration safe to re-run, per the
     working agreement in `design/parked_work_2026-12-23/README.md`.
2. **SharePoint / OneDrive.**
   - Same flow, with Microsoft's file picker (v8) and Microsoft Graph.
   - Graph can convert Word, PowerPoint and Excel files to PDF on download
     (`/content?format=pdf`), which simplifies reading them.
3. **Keep imports up to date (only if users ask).**
   - A scheduled job re-checks imported files' modified times and re-extracts changed ones.
   - Needs long-lived refresh tokens, encrypted (e.g. Supabase Vault).
   - Natural home for a "watch this folder" option.

### Watch-outs

- **Only the importer's access counts.** Once copied, a document's text is visible to everyone
  on the project, including teammates who can't open the original. The import screen should
  say so, and each source row should show who imported it.
- **Setup the product owner must do** (Claude can write step-by-step instructions, but only the
  owner can create the accounts):
  - **Google:** a Google Cloud project, an OAuth consent screen (with brand verification for
    production) and a Picker API key.
  - **Microsoft:** a multi-tenant Entra app registration and publisher verification. Some
    customer organisations will still need their IT admin to approve the app.

### Open decisions (ask the user when this is picked up)

1. **Which provider first?** The recommendation was Google, to prove the flow quickly, then
   SharePoint, unless early customers are on Microsoft. Target users are executives at larger
   companies, who are more often on SharePoint.
2. **Is a one-time copy enough at first** (re-import when a document changes), with keeping
   imports up to date deferred to Phase 3? The recommendation was yes.
