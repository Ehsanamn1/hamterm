# HamTerm Phase 6 — University of Tehran Moodle Connector

Date: 2026-12-27

## Delivered
- Added a per-user university_connections record and stable external IDs for imported courses, tasks and calendar events.
- Added a secure Moodle connector Edge Function (JWT required).
- Web Service tokens are stored encrypted in Supabase Vault through SECURITY DEFINER RPCs executable only by the server-side service role; the Edge Function validates the caller JWT before passing the authenticated user ID. Tokens are never returned to the browser or stored in localStorage.
- The Edge Function reads the token only with the Supabase secret key available server-side and verifies it with Moodle core_webservice_get_site_info.
- Syncs enrolled courses via core_enrol_get_users_courses.
- Attempts assignment sync via mod_assign_get_assignments and Moodle calendar events via core_calendar_get_calendar_events.
- Imports courses, assignments and calendar events idempotently using unique external IDs.
- Existing completed tasks and completed/cancelled calendar events are preserved on subsequent syncs; the connector updates source details without resetting user status.
- Disconnect deletes the Vault token but deliberately retains previously imported courses, tasks and events.
- Added connector UI, status, last-sync information and manual resync.

## Security
- No username/password or SSO credentials are collected.
- The token input is cleared after every connection attempt.
- The token is sent over HTTPS to the authenticated Edge Function and stored in Vault; no token is returned in responses or written to logs.
- The browser uses only the existing publishable key. The server-side secret key is read from Supabase's injected SUPABASE_SECRET_KEYS environment variable.
- Moodle endpoint is fixed to https://elearn.ut.ac.ir; no arbitrary URL or SSRF input is accepted.
- The function never submits assignments or changes grades. It only reads courses, assignments and calendar events.

## Prerequisites and limits
- University/Moodle administrators must enable Web Services and REST, create an External Service with the required functions, and issue a token for the student's account.
- If the service is disabled, the token lacks required functions, or the institution blocks API access, the connector reports an error without attempting SSO/CAPTCHA bypass.
- Moodle course/assignment/calendar APIs differ by site configuration. Course sync is the baseline; assignment and calendar sync can report partial warnings if those functions are not enabled.
- Behesan remains unavailable pending an official supported API or authorized integration.
