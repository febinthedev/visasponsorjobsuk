-- Supabase's scheduler (pg_cron) starts the GitHub workflows, because GitHub's own schedule drops
-- most runs (docs/superpowers/specs/2026-12-10-supabase-scheduler-design.md). At each time it calls
-- private.start_workflow, which asks GitHub to run the workflow on main (a workflow_dispatch, the
-- same request as the "Run workflow" button). The GitHub key is read from Vault on each call.
-- Times are UTC (cron.timezone is GMT).

create extension if not exists pg_cron with schema pg_catalog;
--> statement-breakpoint
grant usage on schema cron to postgres;
--> statement-breakpoint
grant all privileges on all tables in schema cron to postgres;
--> statement-breakpoint
create extension if not exists pg_net with schema extensions;
--> statement-breakpoint

-- Not exposed by the Data API, and closed to the website's roles: anyone who could call the
-- function could start the workflows.
create schema if not exists private;
--> statement-breakpoint
revoke all on schema private from public, anon, authenticated;
--> statement-breakpoint

-- Without a key (the local test database) it sends nothing. It never puts the key in a message.
create or replace function private.start_workflow(file text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  token text;
begin
  select decrypted_secret into token
  from vault.decrypted_secrets
  where name = 'github_actions_dispatch_token';

  if token is null then
    raise notice 'No github_actions_dispatch_token in Vault, so % was not started', file;
    return;
  end if;

  perform net.http_post(
    url := 'https://api.github.com/repos/febinthedev/visasponsorjobsuk/actions/workflows/' || file || '/dispatches',
    body := '{"ref": "main"}'::jsonb,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || token,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'visasponsorjobsuk-scheduler',
      'Content-Type', 'application/json'
    ),
    timeout_milliseconds := 10000
  );
end;
$$;
--> statement-breakpoint
revoke all on function private.start_workflow(text) from public, anon, authenticated;
--> statement-breakpoint

-- The timetable. cron.schedule replaces a job of the same name, so running this again is safe.
select cron.schedule('start-register-sync', '0 5 * * *', $$select private.start_workflow('register-sync.yml')$$);
--> statement-breakpoint
select cron.schedule('start-discovery', '0 23 * * *', $$select private.start_workflow('discovery.yml')$$);
--> statement-breakpoint
-- 00:30, 06:30, 12:30, 18:30
select cron.schedule('start-collection', '30 */6 * * *', $$select private.start_workflow('collect-jobs.yml')$$);
--> statement-breakpoint
-- 02:30, 08:30, 14:30, 20:30: two hours after each collection starts
select cron.schedule('start-sponsorship-check', '30 2-23/6 * * *', $$select private.start_workflow('sponsorship-check.yml')$$);
--> statement-breakpoint
-- cron.job_run_details never empties itself: keep 7 days.
select cron.schedule('clean-cron-history', '45 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
