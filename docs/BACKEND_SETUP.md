# HamTerm backend setup (MVP 0.3 / 0.4)

## Supabase project

- Project ref: `meumpgygyrwojcmupxec`
- Project URL: `https://meumpgygyrwojcmupxec.supabase.co`
- Actual region: `eu-west-1` (Ireland). This existing project cannot be moved in-place to `eu-central-1`.
- Frontend publishable key is supplied through the app's public configuration only; never use a Supabase secret/service-role key in the browser.

## Database

The live project has the initial schema applied:
- profiles, courses, tasks, standing_instructions
- agent_messages, memories, agent_runs, approvals, audit_events

RLS is enabled on all nine public tables. Policies scope each row to `auth.uid()`. Course ownership is also enforced on task-to-course references. New-user profile creation uses a locked-down trigger function.

## AI function

Function: `hamterm-agent`
- Requires a signed-in Supabase user JWT (`verify_jwt = true`).
- Calls Token Harbor using the OpenAI Chat Completions format.
- Model: `mimo-v2.6-flash:free`
- Base URL: `https://tokenharbor.ai/v1`
- Secret required in Supabase Edge Function Secrets: `TOKEN_HARBOR_API_KEY`

Set the secret in Supabase Dashboard > Edge Functions > Secrets (or the project secrets page). Do not commit it, put it in GitHub Actions, or expose it to browser JavaScript.

## Client integration state

The `feat/mvp-0.3-0.4` branch includes the browser sign-in/sign-up UI, password reset request, local-to-cloud migration prompt, course/task/instruction/profile sync, authenticated chat invocation, and conversation history loading. The client keeps local storage as a fallback and does not expose the Token Harbor key.

The public GitHub Pages app remains unchanged until the pull request is reviewed, automated validation passes, and the authenticated flow is tested with a real account and configured `TOKEN_HARBOR_API_KEY`. The initial sync is additive (upsert); explicit task/instruction deletions are propagated to the cloud.
