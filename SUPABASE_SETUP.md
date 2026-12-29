# RELAYRA Supabase setup (optional, free tier)

1. supabase.com par free project banayein.
2. SQL Editor mein ye chalaye:

```sql
create table if not exists relayra_queue (
  id text primary key,
  workspace_id text not null,
  payload jsonb not null,
  updated_at timestamptz default now()
);
create index if not exists relayra_queue_ws_idx on relayra_queue (workspace_id);
alter table relayra_queue enable row level security;
-- Koi public policy nahi: sirf service key (server) access karega.
```

3. Vercel relayra project env vars (Production):
   - `SUPABASE_URL` = project URL (https://xxxx.supabase.co)
   - `SUPABASE_SERVICE_KEY` = service_role key (Secret type; kabhi chat/frontend mein nahi)
   - `CRON_SECRET` = koi lambi random value
4. Redeploy. Phir `/api/queue/list?workspaceId=...` configured:true dega
   (Google/Facebook connected browser se), warna saaf 503 configured:false.

Note: queue sync ho jayegi lekin 24/7 server publish ke liye platform
tokens bhi server DB mein lane honge — woh agla phase hai.
