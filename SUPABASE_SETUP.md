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

-- Phase 10: server token storage (24/7 cron publish ke liye)
create table if not exists relayra_tokens (
  workspace_id text not null,
  provider text not null,
  encrypted_payload text not null,
  updated_at timestamptz default now(),
  primary key (workspace_id, provider)
);
alter table relayra_tokens enable row level security;
-- Koi public policy nahi. Payload AES-256-GCM encrypted hai
-- (key provider client secret se), plaintext token DB mein kabhi nahi.
```

3. Vercel relayra project env vars (Production):
   - `SUPABASE_URL` = project URL (https://xxxx.supabase.co)
   - `SUPABASE_SERVICE_KEY` = service_role key (Secret type; kabhi chat/frontend mein nahi)
   - `CRON_SECRET` = koi lambi random value
4. Redeploy. Phir `/api/queue/list?workspaceId=...` configured:true dega
   (Google/Facebook connected browser se), warna saaf 503 configured:false.

Phase 10 (24/7 publish):
- Upar wali relayra_tokens table banane ke BAAD Google + Facebook ko
  Integrations se ek dafa dobara Connect karein — tabhi tokens server
  par store honge. Pehle se connected cookie se server token nahi banta.
- Cron roz 03:00 UTC (08:00 PKT) chalta hai (Vercel Hobby daily limit),
  har run max 3 due posts (YouTube/Facebook) publish karta hai.
  Matlab: scheduled post exact minute par nahi, aglay cron run par
  publish hogi jab browser band ho. Browser khula ho to pehle wala
  60-second checker exact time par publish karta rahega; DB claim
  duplicate rokta hai.
- Instagram/TikTok server publish abhi nahi (IG public URL, TikTok audit).
