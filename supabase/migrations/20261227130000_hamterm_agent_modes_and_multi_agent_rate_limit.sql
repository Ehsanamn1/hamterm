alter table public.agent_runs add column if not exists mode text not null default 'single';
alter table public.agent_runs add constraint agent_runs_mode_allowed check(mode in ('single','multi_agent'));
create index if not exists agent_runs_user_mode_started_idx on public.agent_runs(user_id,mode,started_at desc);