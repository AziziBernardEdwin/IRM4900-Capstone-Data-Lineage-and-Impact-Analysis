-- ============================================================================
-- DataLine: Data Lineage & Impact Analysis
-- Supabase (PostgreSQL) Initial Schema & Access Control Foundation
-- ============================================================================

-- 1. Role-Based Access Control (RBAC)
create table if not exists public.rbac_roles (
    role_id text primary key,
    display_name text not null,
    can_view_pii boolean not null default false,
    can_ingest boolean not null default false,
    can_override_block boolean not null default false
);

-- 2. Data Assets (Tables, Pipelines, Warehouses, Reports)
create table if not exists public.data_assets (
    id text primary key,
    name text not null,
    asset_type text not null default 'table',
    layer text not null check (layer in ('source', 'transformation', 'warehouse', 'consumption')),
    schema_name text default '',
    description text default '',
    owner text not null default 'Unassigned',
    sensitivity text not null default 'internal' check (sensitivity in ('public', 'internal', 'confidential', 'pii')),
    columns_json jsonb not null default '[]'::jsonb,
    transformation_sql text default '',
    updated_at timestamptz not null default now()
);

-- 3. Directed Lineage Edges (Source -> Target)
create table if not exists public.lineage_edges (
    id text primary key,
    source_asset_id text not null references public.data_assets(id) on delete cascade,
    target_asset_id text not null references public.data_assets(id) on delete cascade,
    relation text not null default 'DERIVES_FROM',
    unique (source_asset_id, target_asset_id)
);

-- 4. Guardrail Simulation Logs
create table if not exists public.guardrail_logs (
    id serial primary key,
    target_asset_id text not null,
    sql_statement text default '',
    decision text not null check (decision in ('AUTO_APPROVE', 'WARN_CONFIRM', 'BLOCKED')),
    risk_score numeric(5,2) not null default 0,
    direct_count integer not null default 0,
    cascading_count integer not null default 0,
    actor_role text not null default 'analyst',
    message text default '',
    created_at timestamptz not null default now()
);

-- Default RBAC roles
insert into public.rbac_roles (role_id, display_name, can_view_pii, can_ingest, can_override_block) values
    ('admin', 'Platform Admin', true, true, true),
    ('engineer', 'Data Engineer', false, true, false),
    ('analyst', 'Data Analyst', false, false, false)
on conflict (role_id) do nothing;

-- Baseline Supabase Row-Level Security
alter table public.data_assets enable row level security;
alter table public.lineage_edges enable row level security;
alter table public.guardrail_logs enable row level security;

create policy "Authenticated users can read assets"
    on public.data_assets for select using (auth.role() in ('authenticated', 'service_role'));

create policy "Service role manages assets"
    on public.data_assets for all using (auth.role() = 'service_role');
