import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = normalize(join(dirname(fileURLToPath(import.meta.url)), '..'));
const required = [
  'supabase/migrations/20261227130000_hamterm_agent_modes_and_multi_agent_rate_limit.sql', 'supabase/migrations/20261227140000_hamterm_background_jobs_and_notifications.sql', 'supabase/migrations/20261227141000_hamterm_background_job_owner_cancellation_security.sql', 'supabase/migrations/20261227142000_hamterm_background_worker_guard_exception.sql', 'supabase/migrations/20261227143000_hamterm_background_job_cancel_update_grant.sql', 'supabase/migrations/20261227150000_hamterm_university_moodle_vault_connector.sql', 'supabase/migrations/20261227152000_hamterm_university_vault_rpc_service_role_only.sql', 'supabase/migrations/20261227160000_hamterm_student_ideas.sql', 'supabase/migrations/20261227151000_ensure_supabase_vault_extension.sql', 'supabase/functions/hamterm-university/index.ts', 'supabase/migrations/20261227120000_hamterm_social_rooms_and_synced_study.sql', 'supabase/migrations/20261227121000_hamterm_social_privacy_and_rate_limits.sql', 'supabase/migrations/20261227122000_hamterm_social_profile_visibility_for_connections.sql', 'supabase/migrations/20261227123000_hamterm_social_realtime_publication.sql',
  'index.html', 'app.js', 'cloud-client.js', 'styles.css', 'tokens.css', 'companion.css', 'companion.js', 'phase1.js', 'phase1.css', 'product-v2.js', 'product-v2.css', 'workspace.js', 'workspace.css', 'supabase/functions/hamterm-agent/index.ts', 'manifest.webmanifest',
  'sw.js', 'assets/icon.svg', 'assets/hamterm-mascot.svg', 'assets/mascot-idle.svg', 'assets/mascot-thinking.svg', 'assets/mascot-wink.svg', 'assets/mascot-calm.svg', 'assets/mascot-surprise.svg', 'assets/mascot-sad.svg', 'assets/mascot-face-idle.svg', 'assets/mascot-face-thinking.svg', 'assets/mascot-face-calm.svg', 'assets/mascot-face-sad.svg', 'assets/mascot-face-surprise.svg', 'assets/mascot-face-wink.svg', 'supabase/functions/_shared/agent-tools.mjs', '.nojekyll'
];

for (const file of required) {
  const path = join(root, file);
  assert.ok(existsSync(path), `Missing required file: ${file}`);
  if (file !== '.nojekyll') assert.ok(statSync(path).size > 0, `Empty required file: ${file}`);
}

const html = readFileSync(join(root, 'index.html'), 'utf8');
const app = readFileSync(join(root, 'app.js'), 'utf8');
const serviceWorker = readFileSync(join(root, 'sw.js'), 'utf8');
const cloud = readFileSync(join(root, 'cloud-client.js'), 'utf8');
const companion = readFileSync(join(root, 'companion.js'), 'utf8');
const phase1 = readFileSync(join(root, 'phase1.js'), 'utf8');
const phase1Css = readFileSync(join(root, 'phase1.css'), 'utf8');
const productV2 = readFileSync(join(root, 'product-v2.js'), 'utf8');
const productV2Css = readFileSync(join(root, 'product-v2.css'), 'utf8');
const companionCss = readFileSync(join(root, 'companion.css'), 'utf8');
const workspace = readFileSync(join(root, 'workspace.js'), 'utf8');
const workspaceCss = readFileSync(join(root, 'workspace.css'), 'utf8');
const edgeFunction = readFileSync(join(root, 'supabase/functions/hamterm-agent/index.ts'), 'utf8');
const backgroundMigration = readFileSync(join(root, 'supabase/migrations/20261227140000_hamterm_background_jobs_and_notifications.sql'), 'utf8');
const universityMigration = readFileSync(join(root, 'supabase/migrations/20261227150000_hamterm_university_moodle_vault_connector.sql'), 'utf8');
const universitySecurityMigration = readFileSync(join(root, 'supabase/migrations/20261227152000_hamterm_university_vault_rpc_service_role_only.sql'), 'utf8');
const universityFunction = readFileSync(join(root, 'supabase/functions/hamterm-university/index.ts'), 'utf8');
const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
assert.deepEqual([...new Set(duplicates)], [], 'Duplicate HTML IDs found');
assert.match(html, /<html[^>]+lang="fa"[^>]+dir="rtl"/i, 'The app must be Persian RTL');
assert.match(html, /class="view active" id="view-assistant"/, 'The root workspace must open directly in chat');
assert.doesNotMatch(html, /cloud-auth-form|cloud-auth-toggle|auth-callback|signup/i, 'Login, signup, and auth callback UI must not be present');
assert.match(cloud, /persistSession:\s*true[\s\S]*?autoRefreshToken:\s*true[\s\S]*?detectSessionInUrl:\s*false/, 'Anonymous sessions must persist without an auth callback route');
assert.match(cloud, /client\.auth\.signInAnonymously\(/, 'A first visit must create an anonymous session');
assert.match(cloud, /client\.auth\.onAuthStateChange\(/, 'Auth state changes must be observed');
assert.doesNotMatch(cloud, /signInWithPassword|signUp\s*\(|authMode|renderAuth|cloud-auth-form|auth-callback/i, 'Email/password auth UI and callback handlers must be absent');
assert.match(html, /name="viewport"/, 'Missing responsive viewport');
assert.equal((html.match(/class="mobile-nav-item/g) || []).length, 4, 'Legacy mobile navigation shell must remain parseable before Product V2 hydration');
assert.match(app, /\$\$\('\.view'\)\.forEach/, 'View navigation must update every panel');
assert.match(app, /\$\$\('\.nav-item, \.mobile-nav-item'\)\.forEach/, 'Desktop and mobile nav selection must stay in sync');
assert.match(html, /id="main-content" tabindex="-1"/, 'Main content focus target is missing');
assert.match(html, /aria-pressed="false"><svg viewBox="0 0 24 24"/, 'Voice input must have a labeled semantic control');
assert.match(app, /function speakAssistantMessage\(/, 'Speech playback is missing');
assert.match(app, /setOrb\('speaking'\)/, 'Speaking state is not connected to the companion');
assert.match(html, /MVP 0\.6\.0/, 'HTML version label is out of date');
assert.equal((html.match(/class="mobile-nav-item/g) || []).length, 4, 'Mobile bottom navigation must have exactly four destinations');
assert.ok(!html.includes('id="companion-dock"'), 'Floating assistant dock must not be present');
assert.match(html, /id="theme-toggle"/, 'Quick theme toggle is missing');
assert.match(html, /id="memory-list"/, 'Persistent memory panel is missing');
assert.match(html, /data-mascot/, 'The live companion character is missing');
assert.match(companion, /hamterm:mascot-state/, 'Mascot state events are missing');
assert.match(html, /phase1\.css\?v=25/, 'Phase 1 design layer is not loaded');
assert.match(html, /phase1\.js\?v=25/, 'Phase 1 mascot runtime is not loaded');
assert.match(html, /product-v2\.js\?v=25/, 'Product V2 runtime is not loaded');
assert.match(html, /product-v2\.css\?v=25/, 'Product V2 styles are not loaded');
assert.match(productV2, /id="view-focus"[\s\S]*?id="focus-toggle"/, 'Functional focus timer UI is missing');
assert.match(productV2, /id="room-profile-form"/, 'Student profile and privacy controls are missing');
assert.match(productV2, /id="room-create-form"/, 'Study room creation UI is missing');
assert.match(productV2, /id="room-message-form"/, 'Room chat UI is missing');
assert.match(html, /id="live-mode-open"/, 'Live voice entry point is missing');
assert.match(productV2, /function liveBegin[\s\S]*?function livePause/, 'Hands-free live voice controller is missing');
assert.match(productV2Css, /ht-mouth-talk/, 'Speaking mascot animation is missing');
assert.match(html, /id="multi-agent-send"/, 'Multi-agent request control is missing');
assert.match(cloud, /mode: options\?\.mode === 'multi_agent'/, 'Cloud client does not send multi-agent mode');
assert.match(edgeFunction, /Promise\.allSettled\(specialists\.map/, 'Multi-agent specialist orchestration is missing');
assert.match(edgeFunction, /multi_agent_hourly_limit/, 'Multi-agent quota guard is missing');
assert.match(edgeFunction, /multiAgent: multiAgentMeta/, 'Multi-agent result metadata is missing');
assert.match(productV2, /data-post-reaction/, 'Study feed reactions are missing');
assert.match(productV2, /syncStudyData/, 'Cloud sync for focus sessions and goals is missing');
assert.match(productV2, /id="reminder-form"/, 'Durable reminder scheduling UI is missing');
assert.match(productV2, /id="focus-streak"/, 'Study streak stat is missing');
assert.match(productV2, /function studyStreak[\s\S]*?function renderFocusWeek/, 'Study streak calculation is missing');
assert.match(productV2, /id="agent-preferences-form"/, 'Agent name and tone settings are missing');
assert.match(productV2, /id="idea-form"/, 'Private idea notebook UI is missing');
assert.match(cloud, /async function listStudentIdeas[\s\S]*?from\('student_ideas'\)/, 'Private student idea API is missing');
assert.match(edgeFunction, /student_preferences[\s\S]*?agent_name[\s\S]*?agent_tone/, 'Saved agent identity and tone are not applied to the model prompt');
assert.match(productV2, /function renderNotifications[\s\S]*?function bindNotifications/, 'Notification center controller is missing');
assert.match(cloud, /async function scheduleAgentJob[\s\S]*?from\('agent_jobs'\)/, 'Reminder queue API is missing');
assert.match(cloud, /async function listNotifications[\s\S]*?from\('notifications'\)/, 'Notification retrieval API is missing');
assert.match(backgroundMigration, /cron\.schedule\('hamterm-process-agent-jobs'/, 'Background cron scheduler is missing');
assert.match(backgroundMigration, /for update skip locked/i, 'Background queue must claim jobs safely');
assert.match(productV2, /id="moodle-connect-form"/, 'Official Moodle connector UI is missing');
assert.match(cloud, /async function connectUniversity[\s\S]*?functions\.invoke\('hamterm-university'/, 'Moodle Edge Function client is missing');
assert.match(universityFunction, /core_webservice_get_site_info/, 'Moodle token verification is missing');
assert.match(universityFunction, /core_enrol_get_users_courses/, 'Moodle course synchronization is missing');
assert.match(universityFunction, /mod_assign_get_assignments/, 'Moodle assignment synchronization is missing');
assert.match(universityFunction, /SUPABASE_SECRET_KEYS/, 'Moodle token retrieval must use a server-side secret key');
assert.match(universityFunction, /admin\.rpc\("read_university_token"/, 'Moodle tokens must be read through the service-only Vault RPC');
assert.match(universityFunction, /method: "POST"[\s\S]*?form\.toString\(\)/, 'Moodle token must be sent in a POST body, not a URL');
assert.doesNotMatch(universityFunction, /console\.(?:log|error)\([^)]*token/i, 'Moodle token must never be logged');
assert.match(universityMigration, /vault\.create_secret/, 'Moodle tokens must be stored in Supabase Vault');
assert.match(universityMigration, /auth\.role\(\).*service_role/s, 'Moodle token read must be restricted to service role');
assert.match(universitySecurityMigration, /grant execute on function public\.store_university_token\(uuid,text\) to service_role/i, 'Token storage must be callable only by the server role');
assert.match(universitySecurityMigration, /grant execute on function public\.delete_university_token\(uuid\) to service_role/i, 'Token deletion must be callable only by the server role');
assert.match(universityFunction, /admin\.rpc\("store_university_token"/, 'Vault token storage must use the server-side service client');
assert.match(universityFunction, /admin\.rpc\("delete_university_token"/, 'Vault token deletion must use the server-side service client');
assert.doesNotMatch(universityFunction, /ctx\.supabase\.rpc\("(?:store|delete)_university_token"/, 'Browser-authenticated clients must not call Vault mutation RPCs');
assert.match(cloud, /async function subscribeRoomPresence[\s\S]*?private:true[\s\S]*?presenceState/, 'Private realtime presence subscription is missing');
assert.match(cloud, /async function createStudyRoom[\s\S]*?from\('study_rooms'\)/, 'Study room backend client is missing');
assert.match(cloud, /async function sendFriendRequest[\s\S]*?from\('friend_requests'\)/, 'Friend request backend client is missing');
assert.match(cloud, /async function createStudyPost[\s\S]*?from\('study_posts'\)/, 'Study feed backend client is missing');
assert.match(productV2Css, /\.social-profile-form[\s\S]*?@media\(max-width:680px\)/, 'Responsive social UI styles are missing');
assert.match(productV2, /id="goal-form"[\s\S]*?data-goal-step/, 'Goal tracking UI is missing');
assert.match(productV2, /parseIcs[\s\S]*?saveCalendarEvent/, 'ICS calendar import must persist to the real calendar backend');
assert.match(productV2, /\['room','اتاق'/, 'Study room navigation is missing');
assert.match(productV2Css, /@media\(max-width:680px\)/, 'Product V2 mobile layout is missing');
for (const state of ['idle','listening','thinking','working','success','error','sleeping','curious']) assert.ok(phase1Css.includes('data-state="'+state+'"'), `Missing mascot visual state: ${state}`);
assert.match(phase1, /180000/, 'Mascot sleep timeout must be three minutes');
assert.match(phase1, /hamterm:agent-run-started/, 'Mascot working state is not linked to agent runs');
assert.match(companionCss, /prefers-reduced-motion:reduce/, 'Reduced-motion support is missing');
assert.match(workspace, /listCalendarEvents/, 'Calendar workspace read integration is missing');
assert.match(workspace, /saveCalendarEvent/, 'Calendar workspace write integration is missing');
assert.match(workspace, /listAgentRuns/, 'Agent run center integration is missing');
assert.match(workspace, /pdfjsLib/, 'PDF extraction is missing');
assert.match(workspace, /ws-conversation-search/, 'Conversation search is missing');
assert.match(productV2, /hamterm-product-v2/, 'Product V2 local state namespace is missing');
assert.match(productV2, /data-focus-duration="1500"/, '25-minute focus preset is missing');
assert.match(productV2, /data-focus-duration="3000"/, '50-minute focus preset is missing');
assert.match(productV2, /data-focus-duration="5400"/, '90-minute focus preset is missing');
assert.match(productV2, /id="goal-form"/, 'Term goal form is missing');
assert.match(productV2, /async function saveIcs[\s\S]*?cloud\.saveCalendarEvent/, 'ICS import must persist selected events to Supabase');
assert.match(productV2, /پروفایلم در جست‌وجو دیده شود[\s\S]*?وضعیت آنلاینم در اتاق‌ها نمایش داده شود/, 'Opt-in profile discovery and presence controls are missing');
assert.match(productV2, /هیچ عضو یا حضور ساختگی نمایش داده نمی‌شود|حضور واقعی، فقط با اجازه/, 'Room UI must not imply fake live presence');
assert.match(productV2, /\['assistant','گفت‌وگو'[\s\S]*?\['calendar','برنامه'[\s\S]*?\['focus','تمرکز'[\s\S]*?\['room','اتاق'[\s\S]*?\['more','بیشتر'/, 'Five primary product destinations are missing');
assert.match(app, /data-edit-resend/, 'Edit-and-resend chat action is missing');
assert.match(app, /data-retry-response/, 'Retry response action is missing');
assert.match(workspaceCss, /@media\(max-width:680px\)/, 'Workspace mobile layout is missing');
assert.match(readFileSync(join(root, 'tokens.css'), 'utf8'), /--ht-color-blue-600:#2563EB/i, 'Generated UI Pro Max primary color token is missing');

for (const match of html.matchAll(/(?:href|src)="([^"#]+)"/g)) {
  const ref = match[1];
  if (/^(?:https?:|data:|mailto:)/i.test(ref)) continue;
  const localPath = ref.split(/[?#]/, 1)[0];
  assert.ok(existsSync(join(root, localPath)), `Broken local reference: ${ref}`);
}

assert.match(app, /\$\$\('\.view'\)\.forEach/, 'View navigation must update every panel');
assert.match(app, /\$\$\('\.nav-item, \.mobile-nav-item'\)\.forEach/, 'Desktop and mobile nav selection must stay in sync');
assert.match(app, /function normalizeState\(/, 'State normalization is missing');
assert.match(app, /function trapModalFocus\(/, 'Modal focus management is missing');
assert.match(app, /window\.addEventListener\('popstate'/, 'Browser history synchronization is missing');
assert.doesNotMatch(app, /(^|[^$])\$\([^)]*\)\.(?:forEach|map|filter|reduce|some|every)\(/, 'A single-element querySelector must not be used as a collection');
const cacheVersion = serviceWorker.match(/hamterm-static-v(\d+)/)?.[1];
assert.ok(cacheVersion, 'Service worker cache version is missing');
const appVersion = html.match(/app\.js\?v=(\d+)/)?.[1];
const cloudVersion = html.match(/cloud-client\.js\?v=(\d+)/)?.[1];
const companionVersion = html.match(/companion\.js\?v=(\d+)/)?.[1];
const workspaceVersion = html.match(/workspace\.js\?v=(\d+)/)?.[1];
const productVersion = html.match(/product-v2\.js\?v=(\d+)/)?.[1];
assert.ok(appVersion && cloudVersion && companionVersion && workspaceVersion && productVersion, 'Script cache-busting versions are missing');
assert.equal(appVersion, cloudVersion, 'App and cloud client cache versions must match');
assert.equal(appVersion, companionVersion, 'App and companion cache versions must match');
assert.equal(appVersion, workspaceVersion, 'App and workspace cache versions must match');
assert.equal(appVersion, productVersion, 'App and Product V2 cache versions must match');
assert.ok(Number(cacheVersion) >= Number(appVersion), 'Service worker cache version must not be older than app assets');
for (const file of required.filter(path => path.includes('mascot-face-'))) {
  assert.ok(serviceWorker.includes('./' + file), `Service worker does not precache: ${file}`);
}
assert.match(html, /controllerchange[\s\S]*?location\.reload\(\)/, 'A newly activated service worker must refresh the running page');
assert.match(serviceWorker, /request\.destination === 'script'[\s\S]*?fetch\(request, \{ cache: 'no-store' \}\)/, 'JavaScript assets must bypass stale browser cache entries');

assert.match(serviceWorker, /key\.startsWith\(CACHE_PREFIX\)/, 'Service worker cache cleanup must remain app-scoped');
assert.match(serviceWorker, /\.\/product-v2\.js\?v=25/, 'Service worker must precache Product V2 runtime');
assert.match(serviceWorker, /\.\/product-v2\.css\?v=25/, 'Service worker must precache Product V2 styles');
assert.match(app, /return window\.HamTermCloud\.send\(q\)/, 'Chat submit must await the cloud send result');
assert.match(cloud, /async function send\(message(?:,\s*options\s*=\s*\{\})?\)[\s\S]*?try \{[\s\S]*?currentApp\.addChat\('user', cleanMessage\)/, 'Chat setup and local persistence must be protected by the send error handler');
assert.match(cloud, /new AbortController\(\)/, 'AbortController must support stopping active chat fetches');
assert.match(cloud, /activeAgentController\?\.abort\(\)/, 'Confirmed server cancellation must abort the active client request');
assert.match(edgeFunction, /AbortSignal\.any\(\[req\.signal, AbortSignal\.timeout/, 'Client disconnect must be propagated to the model provider');
assert.match(cloud, /stage = 'ارتباط با سرور هوش مصنوعی'[\s\S]*?fetch\(SUPABASE_URL \+ '\/functions\/v1\/hamterm-agent'/, 'Chat send must report the direct Edge Function request stage');
assert.match(cloud, /finally \{[\s\S]*?sendingMessage = false;/, 'Chat send lock must always be released');
assert.match(cloud, /function setAgentBanner\(/, 'Agent connection banner must expose live state');
assert.match(cloud, /async function retryConnection\(/, 'Agent bootstrap must provide a retry action');
assert.match(cloud, /ناموفق بود: '\s*\+ detail/, 'Bootstrap failures must include their failing stage');
assert.match(cloud, /if \(bootstrapInFlight\) return bootstrapInFlight/, 'Cloud bootstrap must not run concurrently');

assert.doesNotMatch(cloud.slice(cloud.indexOf('async function bootstrapCloud'), cloud.indexOf('async function refreshCloud')), /data\.(?:taskCreated|instructionSaved)/, 'Bootstrap must not reference a message response payload');


console.log(`HamTerm validation passed: ${required.length} required files, ${ids.length} unique HTML IDs, local asset references, state safeguards, navigation, and cache policy.`);
