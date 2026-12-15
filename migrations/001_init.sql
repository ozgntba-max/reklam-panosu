create table if not exists platform_connections (
  viewer_sub text not null,
  stage text not null,
  platform text not null,
  access_token text not null,
  refresh_token text,
  expires_at timestamptz,
  external_user_id text,
  external_user_name text,
  login_customer_id text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (viewer_sub, stage, platform)
);

create table if not exists tracked_accounts (
  viewer_sub text not null,
  stage text not null,
  account_id text not null,
  tracked boolean not null,
  updated_at timestamptz not null default now(),
  primary key (viewer_sub, stage, account_id)
);

create table if not exists entity_overrides (
  viewer_sub text not null,
  stage text not null,
  account_id text not null,
  entity_type text not null,
  entity_id text not null,
  status text,
  daily_budget numeric,
  updated_at timestamptz not null default now(),
  primary key (viewer_sub, stage, account_id, entity_type, entity_id)
);

create table if not exists action_log (
  id text primary key,
  viewer_sub text not null,
  stage text not null,
  viewer_name text not null,
  created_at timestamptz not null default now(),
  platform text not null,
  account_id text not null,
  account_name text not null,
  entity_type text not null,
  entity_id text not null,
  entity_name text not null,
  action text not null,
  before_value text not null,
  after_value text not null,
  mode text not null,
  suggestion_id text,
  result text not null
);

create index if not exists action_log_viewer_idx on action_log (viewer_sub, stage, created_at desc);

create table if not exists suggestion_decisions (
  viewer_sub text not null,
  stage text not null,
  suggestion_id text not null,
  decision text not null,
  decided_at timestamptz not null default now(),
  primary key (viewer_sub, stage, suggestion_id)
);

create table if not exists oauth_states (
  state text primary key,
  viewer_sub text not null,
  stage text not null,
  platform text not null,
  redirect_uri text not null,
  created_at timestamptz not null default now()
);
