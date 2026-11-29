# GapFinder

Next.js 16 + TypeScript frontend with Supabase email/password Auth, Postgres,
private Storage, pgvector retrieval, and the `gapfinder-ai` Edge Function.
Groq generates questions, evaluates conceptual correctness, and writes cited explanations.
No OpenAI API key is used.

## Live hackathon presentation with Groq

Sign in, open **Study preferences**, and select **Import sample materials for live AI**.
This appends eight sample biology source files to the current Supabase account,
indexes them with MiniLM, and preserves existing materials. Re-running skips files
already imported and retries any failed indexing. No sample quiz scores are imported.
Use Diagnostic quiz and Study assistant for real Groq generation, evaluation,
and citations. New attempts, progress, and revision preferences persist in Supabase.

## Hackathon demo (no login required)

Open http://127.0.0.1:5173/demo or choose **Explore hackathon demo** on the login page.
The demo includes eight source files, six biology topics, three sample diagnostic
attempts and a five-day revision plan. Sample data is clearly labelled and is
stored only in this browser; it never writes to your Supabase account.

Suggested walkthrough: Overview > Topic map > Gap report > Revision plan >
Study assistant (ask "photosynthesis") > Diagnostic quiz. Open citations to show
where evidence came from. Submit a quiz to update mastery and progress, then use
**Reset demo** to restore the starting presentation. Sample quiz answers, in order:
Mitochondria; amino acids; four; stroma; oxygen; phloem.

Demo quizzes use prepared source-supported questions and sample-answer checks.
The demo assistant shows local source passages. Live Groq and pgvector remain
available in the authenticated account mode; the demo works without those services.

## Run locally

Use Node.js >=22.13.0. On Windows use `npm.cmd` if PowerShell blocks npm.ps1.

```powershell
npm.cmd run install:ci
npm.cmd run dev
```

Open http://127.0.0.1:5173. Production check: `npm.cmd run build` then
`npm.cmd start`. Do not run build and dev against the same `.next` directory concurrently.

## Public frontend configuration

The selected project is **igebra submission 3**, ref `lnrfzcpvzqwuwokfnbgv`.
The local `.env.local` has already been configured with this project's public URL
and publishable key. It is ignored and must never be committed.
For another checkout, copy `.env.example` to `.env.local` and fill:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Get the URL from Supabase Dashboard > Project Settings > Data API, and the
publishable key from Project Settings > API Keys. Never use a service-role or
secret key in a NEXT_PUBLIC variable. Restart Next.js after changing environment values.
`.env.example` contains variable names only, with no actual keys.

An existing `.env.local` directory containing an empty file was preserved as
`.env.local.directory-backup/` so `.env.local` can now be a configuration file.

## Groq secret: Supabase only

Open https://supabase.com/dashboard/project/lnrfzcpvzqwuwokfnbgv/functions/secrets
(Supabase Dashboard > Edge Functions > Secrets). Add:

- `GROQ_API_KEY`: your Groq API key.
- `GROQ_MODEL` (optional): defaults to `openai/gpt-oss-120b` (hosted by Groq; no OpenAI API key).

Do not put the Groq key in Next.js environment files, browser code, or git.
Supabase automatically provides SUPABASE_URL, SUPABASE_ANON_KEY and
SUPABASE_SERVICE_ROLE_KEY to the hosted Edge Function. The privileged key is used
only there, after verifying the bearer token and restricting queries by user ID.
The app itself needs only the two public variables above.

`gapfinder-ai` is already deployed. Source is in `supabase/functions/gapfinder-ai/`.
Its gateway JWT check is disabled to support current publishable-key clients;
every non-OPTIONS request validates the bearer token with Supabase Auth `getUser()`
before reading data or calling Groq. This does not permit anonymous generation.

## Authentication

Use a real Supabase email/password account, or Create account on the login page.
The old `igebra.ai` / `project` local credentials have been removed.
If email confirmation is enabled, confirm the email before signing in.
In Authentication > URL Configuration allow:

- `http://127.0.0.1:5173/auth/callback`
- your production origin followed by `/auth/callback`, when deploying.

Set Site URL to your app's origin. The callback exchanges the PKCE code for a
cookie session. The proxy refreshes sessions, and the workspace verifies the user
on the server. Users can sign out from the account panel.

## Existing schema decision -- do not rerun old migrations

Inspected the live public schema, migration history, storage policies, grants,
vector dimensions, and retrieval function on 2026-11-29. There are two groups:

- Selected: `gapfinder_workspaces`, `gapfinder_documents`, `gapfinder_chunks`,
  `gapfinder_quizzes`, `gapfinder_attempts`; bucket `gapfinder-materials`.
- Preserved and unused: `documents`, `pages`, `chunks`, `embedding_cache`,
  `topics`, `past_questions`, `quizzes`, `quiz_questions`, `attempts`,
  `attempt_topic_scores`, `plans`, `plan_tasks`; bucket `materials`.

Both groups were empty at inspection. No existing migrations were rerun, no
persistent schema changes were necessary, and no existing user data was deleted.
The original `supabase-schema-from-rebuild.sql` is a historical reference, NOT an
installation command. The four already applied migrations remain unchanged.
The legacy Cloudflare/Vinext tooling remains in the recovered source for reference;
`dev`, `build`, `start` and the application no longer use it, R2, or ChatGPT sign-in.

The selected tables already have per-user RLS. Quiz answer keys have no client
SELECT grant; attempts have client SELECT only. The Edge Function stores verified
attempts and never trusts client-provided scores or answer keys.
The existing HNSW index and `gapfinder_match_chunks` RPC use vector(384).

## Data flow

1. Upload a text-based PDF, TXT or Markdown file (up to 1.5 MB), or paste text.
   Originals go to the private bucket under `userId/documentId/original`.
   Pasted text is saved as `source.txt`. Extracted text stays in the document row.
2. MiniLM (`Xenova/all-MiniLM-L6-v2`, quantized q8) runs locally via Transformers.js.
   The first use downloads public model/WASM files, so network access to the model
   host is required. Passages overlap by 200 characters and preserve PDF page numbers.
   Very long documents must be split (80,000 text characters / 120 passages maximum).
3. Normalized 384-dimension embeddings go into `gapfinder_chunks`. Documents move
   through pending/indexing/ready/failed. Failed indexes can be retried in My materials.
4. Syllabus lines define the topic map. Keyword source previews in the topic map
   and gap report are navigation aids. All Groq context is retrieved with pgvector:
   the client embeds the query, the Edge Function calls the ownership-filtered RPC,
   then sends the retrieved passages to Groq. The browser cannot supply source text.
5. Each topic diagnostic creates a saved server-side quiz. Answer keys are withheld
   until evaluation. Groq evaluates equivalent wording against saved sources;
   citation IDs are validated against retrieved IDs. Page/section/source citations
   open the passage in the interface.
6. Evaluated topic scores and feedback go to `gapfinder_attempts`; duplicate
   submissions return the existing evaluation. A six-topic diagnostic creates up to
   six persisted topic quizzes/attempts. Pending quiz screens are not restored on refresh.
7. Gap reports and progress derive from saved attempts. Revision task order derives
   from topic scores and past-paper frequency. Days, minutes and completed task IDs
   persist in `gapfinder_workspaces`. Topic maps and plan task lists are derived
   consistently from those saved records; they are not duplicated in the other schema.

## Verification and remaining checks

Passed:

- Next.js production build and TypeScript checks.
- Focused ESLint checks for new auth, Supabase, indexing and data modules.
- Three passage tests: PDF page metadata, overlap, and empty input.
- Actual MiniLM inference: 384 finite dimensions, normalized vector.
- Live database transactional checks: document/chunk ownership isolation,
  pgvector RPC isolation, inaccessible answer keys, no client attempt INSERT.
  All test fixtures were rolled back; no test data remains.
- Deployed Edge Function rejects unauthenticated requests with HTTP 401.
- Next.js login HTTP 200 and unauthenticated workspace redirects to login.

Live verification completed on 2026-11-29 using the user's existing account:
password authentication, Next.js session cookies and workspace redirect, private
Storage upload/download, MiniLM indexing of eight presentation sources, pgvector
retrieval, real Groq question generation, cited explanation, answer evaluation
(100% for the supplied source-supported answer), saved attempt and revision
preferences all passed. Credentials and tokens were kept out of logs. Existing
material was preserved; no temporary account was created. Tests exercised the
live service flow through HTTP and Supabase clients, not an automated browser.
Browser-only interactions and browser WASM performance remain unverified.

To finish: create/sign in to a Supabase account, add the Groq secret, upload a
syllabus and notes, verify indexing reaches ready, inspect a topic, generate and
submit a diagnostic, open citations, inspect the gap report and progress, complete
a revision task, then reload and sign in again to confirm saved data. Repeat with
a second account to confirm it cannot see the first account's records/files.

```powershell
npm.cmd test
npx.cmd tsc --noEmit
npm.cmd run build
```

Supabase's security advisor reports two informational no-policy findings on
`embedding_cache` and `quiz_questions`, in the unused table group. The selected
set has ownership policies; those unused tables were left untouched.
