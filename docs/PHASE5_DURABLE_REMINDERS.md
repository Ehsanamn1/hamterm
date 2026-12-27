# HamTerm Phase 5 — Durable Reminder Queue

Date: 2026-12-27

## Delivered
- Enabled pg_cron and scheduled hamterm-process-agent-jobs every minute.
- Added agent_jobs as a durable, per-user queue with allowed job types, bounded payload size, max 30 pending jobs per user, 3 attempts, and retry delay.
- Added notifications as a per-user inbox with immutable content and read/delete controls.
- Added a database worker using FOR UPDATE SKIP LOCKED to claim due jobs safely, create notifications, mark completion, and retry transient failures.
- Added owner cancellation with RLS and a restricted SECURITY INVOKER RPC.
- Added a reminder composer and notification center to More, including browser notification permission and in-tab polling.
- Verified the cron job is active and job_run_details shows successful executions.
- Verified the queue worker in a rollback-only RLS smoke test: it created a notification and completed the job.
- Verified owner cancellation in a rollback-only authenticated-role smoke test.

## Execution and privacy
- The database scheduler runs even when the browser is closed.
- The worker only creates in-app notification rows; it does not run arbitrary code, invoke the LLM, control Chrome, or send external messages.
- Notifications are scoped by user_id and protected by RLS.
- Browser notifications are delivered while the app is open and permission is granted. When the app is closed, the due notification is stored and shown on the next visit; Web Push is not configured.
- No service-role key, VAPID key, external API secret, or push provider was added.

## Remaining
- True push delivery while the PWA is closed requires Web Push subscription storage and VAPID credentials or a push provider.
- Background AI tasks, browser control and external form filling need a separately hosted worker, explicit integration credentials, and per-action approval.
