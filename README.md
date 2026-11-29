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


