create extension if not exists pgcrypto;

create table if not exists public.factions (
  id text primary key,
  name_ar text not null,
  color_hex text not null check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  flag_type text not null
);

create table if not exists public.regions (
  id text primary key,
  name_ar text not null,
  faction_id text not null references public.factions(id),
  battle_damage_goal integer not null default 100 check (battle_damage_goal > 0)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(username) between 2 and 24),
  faction_id text not null references public.factions(id),
  health integer not null default 100 check (health >= 0),
  max_health integer not null default 100 check (max_health > 0),
  energy integer not null default 30 check (energy >= 0),
  max_energy integer not null default 30 check (max_energy > 0),
  entrepreneurship integer not null default 30 check (entrepreneurship >= 0),
  max_entrepreneurship integer not null default 30 check (max_entrepreneurship > 0),
  coins integer not null default 250 check (coins >= 0),
  political_points integer not null default 0 check (political_points >= 0),
  xp integer not null default 0 check (xp >= 0),
  attack_skill integer not null default 0 check (attack_skill >= 0),
  gold integer not null default 0 check (gold >= 0),
  cases integer not null default 1 check (cases >= 0),
  golden_cases integer not null default 0 check (golden_cases >= 0),
  combat_precision integer not null default 100 check (combat_precision >= 0),
  crit_chance integer not null default 10 check (crit_chance >= 0),
  crit_damage integer not null default 50 check (crit_damage >= 0),
  armor integer not null default 0 check (armor >= 0),
  dodge integer not null default 0 check (dodge >= 0),
  bunker_level integer not null default 0 check (bunker_level between 0 and 4),
  resistance integer not null default 50 check (resistance between 0 and 100),
  last_regen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists gold integer not null default 0 check (gold >= 0);
alter table public.profiles add column if not exists cases integer not null default 1 check (cases >= 0);
alter table public.profiles add column if not exists golden_cases integer not null default 0 check (golden_cases >= 0);
alter table public.profiles add column if not exists combat_precision integer not null default 100 check (combat_precision >= 0);
alter table public.profiles add column if not exists crit_chance integer not null default 10 check (crit_chance >= 0);
alter table public.profiles add column if not exists crit_damage integer not null default 50 check (crit_damage >= 0);
alter table public.profiles add column if not exists armor integer not null default 0 check (armor >= 0);
alter table public.profiles add column if not exists dodge integer not null default 0 check (dodge >= 0);
alter table public.profiles add column if not exists bunker_level integer not null default 0 check (bunker_level between 0 and 4);
alter table public.profiles add column if not exists resistance integer not null default 50 check (resistance between 0 and 100);

create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(username));

create table if not exists public.battles (
  id uuid primary key default gen_random_uuid(),
  region_id text not null references public.regions(id),
  attacker_faction_id text not null references public.factions(id),
  defender_faction_id text not null references public.factions(id),
  current_damage integer not null default 0 check (current_damage >= 0),
  goal_damage integer not null check (goal_damage > 0),
  round_number integer not null default 1 check (round_number between 1 and 3),
  attacker_pool integer not null default 0 check (attacker_pool >= 0),
  defender_pool integer not null default 0 check (defender_pool >= 0),
  attacker_round_wins integer not null default 0 check (attacker_round_wins between 0 and 2),
  defender_round_wins integer not null default 0 check (defender_round_wins between 0 and 2),
  defender_damage integer not null default 0 check (defender_damage >= 0),
  is_uprising boolean not null default false,
  round_started_at timestamptz not null default now(),
  status text not null default 'active'
    check (status in ('active', 'won', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.battles add column if not exists round_number integer not null default 1 check (round_number between 1 and 3);
alter table public.battles add column if not exists attacker_pool integer not null default 0 check (attacker_pool >= 0);
alter table public.battles add column if not exists defender_pool integer not null default 0 check (defender_pool >= 0);
alter table public.battles add column if not exists attacker_round_wins integer not null default 0 check (attacker_round_wins between 0 and 2);
alter table public.battles add column if not exists defender_round_wins integer not null default 0 check (defender_round_wins between 0 and 2);
alter table public.battles add column if not exists defender_damage integer not null default 0 check (defender_damage >= 0);
alter table public.battles add column if not exists is_uprising boolean not null default false;
alter table public.battles add column if not exists round_started_at timestamptz not null default now();

create unique index if not exists battles_one_active_per_region_idx
  on public.battles (region_id) where status = 'active';

create table if not exists public.battle_hits (
  id uuid primary key default gen_random_uuid(),
  battle_id uuid not null references public.battles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  damage integer not null check (damage > 0),
  is_crit boolean not null default false,
  hit_kind text not null default 'hit' check (hit_kind in ('miss', 'dodge', 'hit', 'critical')),
  created_at timestamptz not null default now()
);

alter table public.battle_hits add column if not exists hit_kind text not null default 'hit' check (hit_kind in ('miss', 'dodge', 'hit', 'critical'));

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name_ar text not null,
  product_type text not null,
  ae_level integer not null default 1 check (ae_level > 0),
  stored_pp integer not null default 0 check (stored_pp >= 0),
  last_ae_collect_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.laws (
  id text primary key,
  title text not null,
  description text not null,
  effect text not null check (effect in ('tax', 'production', 'damage')),
  yes_count integer not null default 0 check (yes_count >= 0),
  no_count integer not null default 0 check (no_count >= 0)
);

create table if not exists public.law_votes (
  law_id text not null references public.laws(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  choice boolean not null,
  created_at timestamptz not null default now(),
  primary key (law_id, user_id)
);

create table if not exists public.election_rounds (
  id uuid primary key default gen_random_uuid(),
  cycle_duration_months integer not null default 4 check (cycle_duration_months = 4),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  winner_faction_id text references public.factions(id),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create unique index if not exists election_one_open_round_idx
  on public.election_rounds ((status)) where status = 'open';

create table if not exists public.election_candidates (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.election_rounds(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  faction_id text not null references public.factions(id),
  created_at timestamptz not null default now(),
  unique (round_id, faction_id),
  unique (round_id, user_id)
);

create table if not exists public.election_votes (
  round_id uuid not null references public.election_rounds(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  candidate_id uuid not null references public.election_candidates(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (round_id, user_id)
);

create table if not exists public.missions (
  id text primary key,
  cadence text not null check (cadence in ('daily', 'weekly', 'monthly')),
  target integer not null check (target > 0),
  reward_xp integer not null check (reward_xp >= 0),
  reward_coins integer not null check (reward_coins >= 0),
  action_key text not null default 'battle_hit',
  variant_1_action text,
  variant_1_target integer,
  variant_2_action text,
  variant_2_target integer
);

alter table public.missions add column if not exists action_key text not null default 'battle_hit';
alter table public.missions add column if not exists variant_1_action text;
alter table public.missions add column if not exists variant_1_target integer;
alter table public.missions add column if not exists variant_2_action text;
alter table public.missions add column if not exists variant_2_target integer;

create table if not exists public.user_missions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  mission_id text not null references public.missions(id) on delete cascade,
  period_start date not null,
  progress integer not null default 0 check (progress >= 0),
  claimed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, mission_id, period_start)
);

create table if not exists public.user_mission_boards (
  user_id uuid not null references public.profiles(id) on delete cascade,
  cadence text not null check (cadence in ('daily', 'weekly', 'monthly')),
  period_start date not null,
  rerolls_used integer not null default 0 check (rerolls_used >= 0),
  bonus_claimed boolean not null default false,
  variants jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, cadence, period_start)
);

insert into public.missions (
  id, cadence, target, reward_xp, reward_coins, action_key,
  variant_1_action, variant_1_target, variant_2_action, variant_2_target
) values
  ('daily-battles', 'daily', 3, 10, 10, 'battle_hit', 'battle_hit', 5, 'battle_damage', 100),
  ('daily-company', 'daily', 1, 10, 10, 'company', 'bunker', 1, 'production', 20),
  ('daily-politics', 'daily', 1, 10, 10, 'vote', 'vote', 2, 'chat', 1),
  ('daily-damage', 'daily', 250, 10, 10, 'battle_damage', 'battle_damage', 400, 'battle_hit', 8),
  ('daily-ammo', 'daily', 3, 10, 10, 'ammo', 'ammo', 5, 'round_win', 1),
  ('daily-heal', 'daily', 1, 10, 10, 'heal', 'heal', 2, 'case', 1),
  ('daily-case', 'daily', 1, 10, 10, 'case', 'case', 2, 'login', 1),
  ('daily-login', 'daily', 1, 10, 10, 'login', 'chat', 1, 'company', 1),
  ('daily-chat', 'daily', 1, 10, 10, 'chat', 'vote', 1, 'bunker', 1),
  ('daily-bunker', 'daily', 1, 10, 10, 'bunker', 'bunker', 2, 'ammo', 4),
  ('weekly-damage', 'weekly', 1500, 50, 25, 'battle_damage', 'battle_damage', 2500, 'battle_hit', 35),
  ('weekly-production', 'weekly', 150, 50, 25, 'production', 'production', 250, 'company', 10),
  ('weekly-capture', 'weekly', 1, 50, 25, 'capture', 'capture', 2, 'round_win', 3),
  ('weekly-uprising', 'weekly', 2, 50, 25, 'uprising', 'uprising', 4, 'bunker', 5),
  ('weekly-rounds', 'weekly', 3, 50, 25, 'round_win', 'round_win', 6, 'battle_hit', 25),
  ('weekly-ammo', 'weekly', 15, 50, 25, 'ammo', 'ammo', 25, 'battle_damage', 1000),
  ('weekly-training', 'weekly', 3, 50, 25, 'training', 'training', 5, 'vote', 5),
  ('weekly-heal', 'weekly', 5, 50, 25, 'heal', 'heal', 8, 'case', 5),
  ('weekly-vote', 'weekly', 5, 50, 25, 'vote', 'vote', 8, 'chat', 5),
  ('weekly-bunker', 'weekly', 3, 50, 25, 'bunker', 'bunker', 6, 'uprising', 3),
  ('monthly-level-five', 'monthly', 5, 100, 50, 'level', 'level', 8, 'daily_claim', 10),
  ('monthly-daily-missions', 'monthly', 5, 100, 50, 'daily_claim', 'daily_claim', 10, 'vote', 20),
  ('monthly-upgrade', 'monthly', 1, 100, 50, 'training', 'training', 3, 'production', 1000),
  ('monthly-uprising', 'monthly', 10, 100, 50, 'uprising', 'uprising', 15, 'capture', 5),
  ('monthly-rounds', 'monthly', 15, 100, 50, 'round_win', 'round_win', 25, 'battle_damage', 10000),
  ('monthly-ammo', 'monthly', 50, 100, 50, 'ammo', 'ammo', 75, 'battle_hit', 100),
  ('monthly-cases', 'monthly', 10, 100, 50, 'case', 'case', 20, 'heal', 20),
  ('monthly-chat', 'monthly', 10, 100, 50, 'chat', 'chat', 20, 'vote', 20),
  ('monthly-bunker', 'monthly', 10, 100, 50, 'bunker', 'bunker', 20, 'production', 1000),
  ('monthly-company', 'monthly', 30, 100, 50, 'company', 'company', 50, 'bunker', 15)
on conflict (id) do update set
  cadence = excluded.cadence,
  target = excluded.target,
  reward_xp = excluded.reward_xp,
  reward_coins = excluded.reward_coins,
  action_key = excluded.action_key,
  variant_1_action = excluded.variant_1_action,
  variant_1_target = excluded.variant_1_target,
  variant_2_action = excluded.variant_2_action,
  variant_2_target = excluded.variant_2_target;

alter table public.factions enable row level security;
alter table public.regions enable row level security;
alter table public.profiles enable row level security;
alter table public.battles enable row level security;
alter table public.battle_hits enable row level security;
alter table public.companies enable row level security;
alter table public.laws enable row level security;
alter table public.law_votes enable row level security;
alter table public.election_rounds enable row level security;
alter table public.election_candidates enable row level security;
alter table public.election_votes enable row level security;
alter table public.missions enable row level security;
alter table public.user_missions enable row level security;
alter table public.user_mission_boards enable row level security;

drop policy if exists factions_read_all on public.factions;
create policy factions_read_all on public.factions for select using (true);
drop policy if exists regions_read_all on public.regions;
create policy regions_read_all on public.regions for select using (true);
drop policy if exists profiles_read_own on public.profiles;
create policy profiles_read_own on public.profiles for select
  using (id = (select auth.uid()));
drop policy if exists battles_read_all on public.battles;
create policy battles_read_all on public.battles for select using (true);
drop policy if exists battle_hits_read_all on public.battle_hits;
create policy battle_hits_read_all on public.battle_hits for select using (true);
drop policy if exists companies_read_own on public.companies;
create policy companies_read_own on public.companies for select
  using (owner_id = (select auth.uid()));
drop policy if exists laws_read_all on public.laws;
create policy laws_read_all on public.laws for select using (true);
drop policy if exists law_votes_read_own on public.law_votes;
create policy law_votes_read_own on public.law_votes for select
  using (user_id = (select auth.uid()));
drop policy if exists election_rounds_read_all on public.election_rounds;
create policy election_rounds_read_all on public.election_rounds for select using (true);
drop policy if exists election_candidates_read_all on public.election_candidates;
create policy election_candidates_read_all on public.election_candidates for select using (true);
drop policy if exists election_votes_read_own on public.election_votes;
create policy election_votes_read_own on public.election_votes for select
  using (user_id = (select auth.uid()));
drop policy if exists missions_read_all on public.missions;
create policy missions_read_all on public.missions for select using (true);
drop policy if exists user_missions_read_own on public.user_missions;
create policy user_missions_read_own on public.user_missions for select
  using (user_id = (select auth.uid()));
drop policy if exists user_mission_boards_read_own on public.user_mission_boards;
create policy user_mission_boards_read_own on public.user_mission_boards for select
  using (user_id = (select auth.uid()));

revoke insert, update, delete, truncate, references, trigger on
  public.factions, public.regions, public.profiles, public.battles,
  public.battle_hits, public.companies, public.laws, public.law_votes,
  public.election_rounds, public.election_candidates, public.election_votes,
  public.missions, public.user_missions, public.user_mission_boards from anon, authenticated;
grant select on public.factions, public.regions, public.battles,
  public.battle_hits, public.laws, public.election_rounds,
  public.election_candidates, public.missions to anon, authenticated;
grant select on public.profiles, public.companies, public.law_votes,
  public.election_votes, public.user_missions, public.user_mission_boards to authenticated;

create or replace function public.mission_period_start(p_cadence text)
returns date
language sql
stable
set search_path = public, pg_temp
as $$
  select case p_cadence
    when 'daily' then (now() at time zone 'UTC')::date
    when 'weekly' then date_trunc('week', now() at time zone 'UTC')::date
    when 'monthly' then date_trunc('month', now() at time zone 'UTC')::date
    else null
  end
$$;

create or replace function public.regenerate_profile_stats(p_user_id uuid)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_periods integer;
begin
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then raise exception 'Player profile not found'; end if;
  v_periods := floor(extract(epoch from (now() - v_profile.last_regen_at)) / 300)::integer;
  if v_periods > 0 then
    update public.profiles
    set health = least(max_health, health + v_periods),
        energy = least(max_energy, energy + v_periods),
        entrepreneurship = least(max_entrepreneurship, entrepreneurship + v_periods),
        last_regen_at = last_regen_at + make_interval(mins => v_periods * 5),
        updated_at = now()
    where id = p_user_id
    returning * into v_profile;
  end if;
  return v_profile;
end;
$$;

create or replace function public.increment_user_mission(
  p_user_id uuid,
  p_mission_id text,
  p_amount integer
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cadence text;
  v_period_start date;
  v_target integer;
begin
  select cadence, target into v_cadence, v_target
  from public.missions where id = p_mission_id;
  if not found or p_amount <= 0 then return; end if;
  v_period_start := public.mission_period_start(v_cadence);
  insert into public.user_missions (user_id, mission_id, period_start, progress)
  values (p_user_id, p_mission_id, v_period_start, least(v_target, p_amount))
  on conflict (user_id, mission_id, period_start) do update
    set progress = least(v_target, public.user_missions.progress + p_amount),
        updated_at = now();
end;
$$;

create or replace function public.record_mission_action(
  p_action text,
  p_amount integer default 1
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mission public.missions;
  v_period_start date;
  v_variant integer;
  v_action text;
  v_target integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_amount <= 0 or p_amount > 100000 then
    raise exception 'Invalid mission progress amount';
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Complete your player profile first';
  end if;
  for v_mission in
    select * from public.missions
    where action_key = p_action
      or variant_1_action = p_action
      or variant_2_action = p_action
  loop
    v_period_start := public.mission_period_start(v_mission.cadence);
    insert into public.user_mission_boards (user_id, cadence, period_start)
      values (auth.uid(), v_mission.cadence, v_period_start)
      on conflict do nothing;
    select coalesce((variants ->> v_mission.id)::integer, 0)
      into v_variant
      from public.user_mission_boards
      where user_id = auth.uid()
        and cadence = v_mission.cadence
        and period_start = v_period_start;
    v_action := case v_variant
      when 1 then coalesce(v_mission.variant_1_action, v_mission.action_key)
      when 2 then coalesce(v_mission.variant_2_action, v_mission.action_key)
      else v_mission.action_key
    end;
    v_target := case v_variant
      when 1 then coalesce(v_mission.variant_1_target, v_mission.target)
      when 2 then coalesce(v_mission.variant_2_target, v_mission.target)
      else v_mission.target
    end;
    if v_action <> p_action then continue; end if;
    insert into public.user_missions (
      user_id, mission_id, period_start, progress
    ) values (
      auth.uid(), v_mission.id, v_period_start, least(v_target, p_amount)
    )
    on conflict (user_id, mission_id, period_start) do update
      set progress = least(v_target, public.user_missions.progress + p_amount),
          updated_at = now();
  end loop;
end;
$$;

create or replace function public.get_user_mission_boards()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_boards jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into public.user_mission_boards (user_id, cadence, period_start)
  select auth.uid(), periods.cadence, public.mission_period_start(periods.cadence)
    from unnest(array['daily', 'weekly', 'monthly']) as periods(cadence)
  on conflict do nothing;
  select coalesce(jsonb_agg(jsonb_build_object(
      'cadence', cadence,
      'period_start', period_start,
      'rerolls_used', rerolls_used,
      'bonus_claimed', bonus_claimed,
      'variants', variants
    ) order by cadence), '[]'::jsonb)
    into v_boards
    from public.user_mission_boards
    where user_id = auth.uid()
      and period_start = public.mission_period_start(cadence);
  return v_boards;
end;
$$;

create or replace function public.sync_user_level_mission(p_xp integer)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_period_start date := public.mission_period_start('monthly');
  v_target integer;
  v_variant integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select coalesce((board.variants ->> mission.id)::integer, 0)
    into v_variant
    from public.missions mission
    left join public.user_mission_boards board
      on board.user_id = auth.uid()
      and board.cadence = 'monthly'
      and board.period_start = v_period_start
    where mission.id = 'monthly-level-five';
  select case v_variant
      when 1 then coalesce(variant_1_target, target)
      when 2 then coalesce(variant_2_target, target)
      else target
    end
    into v_target
    from public.missions where id = 'monthly-level-five';
  if v_target is null then return; end if;
  insert into public.user_missions (user_id, mission_id, period_start, progress)
    values (
      auth.uid(),
      'monthly-level-five',
      v_period_start,
      least(v_target, floor(greatest(0, p_xp) / 1000)::integer + 1)
    )
    on conflict (user_id, mission_id, period_start) do update
      set progress = greatest(public.user_missions.progress, excluded.progress),
          updated_at = now();
end;
$$;

create or replace function public.reroll_mission(
  p_cadence text,
  p_mission_id text,
  p_variant_index integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_mission public.missions;
  v_board public.user_mission_boards;
  v_period_start date;
  v_current_variant integer;
  v_cost integer := 0;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_mission from public.missions
    where id = p_mission_id and cadence = p_cadence;
  if not found then raise exception 'Mission not found on this board'; end if;
  if p_variant_index not between 0 and 2 then
    raise exception 'Invalid mission reroll variant';
  end if;
  if (p_variant_index = 1 and v_mission.variant_1_action is null)
    or (p_variant_index = 2 and v_mission.variant_2_action is null) then
    raise exception 'Mission variant is unavailable';
  end if;
  v_period_start := public.mission_period_start(p_cadence);
  insert into public.user_mission_boards (user_id, cadence, period_start)
    values (auth.uid(), p_cadence, v_period_start)
    on conflict do nothing;
  select * into v_board from public.user_mission_boards
    where user_id = auth.uid() and cadence = p_cadence
      and period_start = v_period_start for update;
  v_current_variant := coalesce((v_board.variants ->> p_mission_id)::integer, 0);
  if p_variant_index = v_current_variant then
    raise exception 'Choose a different mission objective';
  end if;
  if v_board.rerolls_used > 0 then
    v_cost := 2;
    update public.profiles set gold = gold - v_cost, updated_at = now()
      where id = auth.uid() and gold >= v_cost
      returning * into v_profile;
    if not found then raise exception 'Not enough gold to reroll'; end if;
  else
    select * into v_profile from public.profiles where id = auth.uid();
    if not found then raise exception 'Player profile not found'; end if;
  end if;
  update public.user_mission_boards
    set rerolls_used = rerolls_used + 1,
        variants = jsonb_set(variants, array[p_mission_id], to_jsonb(p_variant_index), true),
        updated_at = now()
    where user_id = auth.uid() and cadence = p_cadence
      and period_start = v_period_start;
  insert into public.user_missions (
    user_id, mission_id, period_start, progress, claimed
  ) values (auth.uid(), p_mission_id, v_period_start, 0, false)
  on conflict (user_id, mission_id, period_start) do update
    set progress = 0, claimed = false, updated_at = now();
  return jsonb_build_object('gold', v_profile.gold, 'rerolls_used', v_board.rerolls_used + 1);
end;
$$;

create or replace function public.claim_mission_set_bonus(p_cadence text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_period_start date;
  v_board public.user_mission_boards;
  v_mission public.missions;
  v_completed integer;
  v_variant integer;
  v_target integer;
  v_reward_xp integer;
  v_reward_gold integer;
  v_reward_cases integer;
  v_reward_golden_cases integer;
  v_profile public.profiles;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_cadence not in ('daily', 'weekly', 'monthly') then
    raise exception 'Invalid mission cadence';
  end if;
  v_period_start := public.mission_period_start(p_cadence);
  insert into public.user_mission_boards (user_id, cadence, period_start)
    values (auth.uid(), p_cadence, v_period_start)
    on conflict do nothing;
  select * into v_board from public.user_mission_boards
    where user_id = auth.uid() and cadence = p_cadence
      and period_start = v_period_start for update;
  if v_board.bonus_claimed then raise exception 'Set bonus already claimed'; end if;
  select count(*) into v_completed
    from public.missions mission
    left join public.user_missions progress
      on progress.user_id = auth.uid()
      and progress.mission_id = mission.id
      and progress.period_start = v_period_start
    where mission.cadence = p_cadence
      and coalesce(progress.progress, 0) >= case
        coalesce((v_board.variants ->> mission.id)::integer, 0)
        when 1 then coalesce(mission.variant_1_target, mission.target)
        when 2 then coalesce(mission.variant_2_target, mission.target)
        else mission.target
      end;
  if v_completed < 7 then raise exception 'Set bonus is not ready to claim'; end if;
  select
    case p_cadence when 'daily' then 100 when 'weekly' then 500 else 1000 end,
    case p_cadence when 'daily' then 10 when 'weekly' then 30 else 50 end,
    case p_cadence when 'daily' then 1 when 'weekly' then 3 else 0 end,
    case p_cadence when 'monthly' then 5 else 0 end
    into v_reward_xp, v_reward_gold, v_reward_cases, v_reward_golden_cases;
  update public.profiles set
      xp = xp + v_reward_xp,
      gold = gold + v_reward_gold,
      cases = cases + v_reward_cases,
      golden_cases = golden_cases + v_reward_golden_cases,
      updated_at = now()
    where id = auth.uid()
    returning * into v_profile;
  if not found then raise exception 'Player profile not found'; end if;
  perform public.sync_user_level_mission(v_profile.xp);
  update public.user_mission_boards
    set bonus_claimed = true, updated_at = now()
    where user_id = auth.uid() and cadence = p_cadence
      and period_start = v_period_start;
  return jsonb_build_object(
    'xp', v_profile.xp,
    'gold', v_profile.gold,
    'cases', v_profile.cases,
    'golden_cases', v_profile.golden_cases
  );
end;
$$;

create or replace function public.complete_profile(p_username text, p_faction_id text)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(trim(p_username)) not between 2 and 24 then
    raise exception 'Username must be between 2 and 24 characters';
  end if;
  if not exists (select 1 from public.factions where id = p_faction_id and id <> 'neutral') then
    raise exception 'Invalid faction';
  end if;
  insert into public.profiles (id, username, faction_id)
  values (auth.uid(), trim(p_username), p_faction_id)
  on conflict (id) do update
    set username = excluded.username,
        faction_id = excluded.faction_id,
        updated_at = now()
  returning * into v_profile;
  return v_profile;
end;
$$;

create or replace function public.join_faction(p_faction_id text)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_profile public.profiles;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.factions where id = p_faction_id and id <> 'neutral') then
    raise exception 'Invalid faction';
  end if;
  update public.profiles
    set faction_id = p_faction_id, updated_at = now()
    where id = auth.uid() returning * into v_profile;
  if not found then raise exception 'Complete your player profile first'; end if;
  return v_profile;
end;
$$;

create or replace function public.create_faction(p_name_ar text, p_color_hex text, p_kind text)
returns public.factions
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_faction public.factions;
  v_faction_id text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(trim(p_name_ar)) not between 2 and 40 then
    raise exception 'Faction name must be between 2 and 40 characters';
  end if;
  if p_color_hex !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'Invalid faction color';
  end if;
  if p_kind not in ('party', 'opposition') then
    raise exception 'Invalid faction type';
  end if;
  select * into v_profile from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'Complete your player profile first'; end if;
  v_faction_id := 'movement-' || replace(gen_random_uuid()::text, '-', '');
  insert into public.factions (id, name_ar, color_hex, flag_type)
    values (v_faction_id, trim(p_name_ar), lower(p_color_hex), 'custom_' || p_kind)
    returning * into v_faction;
  update public.profiles set faction_id = v_faction_id, updated_at = now()
    where id = auth.uid();
  return v_faction;
end;
$$;

drop function if exists public.start_region_battle(text);

create or replace function public.start_region_battle(
  p_region_id text,
  p_is_uprising boolean default false
)
returns public.battles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_region public.regions;
  v_battle public.battles;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_profile from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'Complete your player profile first'; end if;
  select * into v_region from public.regions where id = p_region_id for update;
  if not found then raise exception 'Region not found'; end if;
  if v_region.faction_id = v_profile.faction_id then
    raise exception 'This region is already controlled by your faction';
  end if;
  select * into v_battle from public.battles
    where region_id = p_region_id and status = 'active' for update;
  if found then
    if v_battle.attacker_faction_id <> v_profile.faction_id then
      raise exception 'Another faction is already attacking this region';
    end if;
    update public.battles
      set goal_damage = 300, is_uprising = is_uprising or p_is_uprising,
          updated_at = now()
      where id = v_battle.id
      returning * into v_battle;
    return v_battle;
  end if;
  insert into public.battles (
    region_id, attacker_faction_id, defender_faction_id, goal_damage, is_uprising
  )
  values (
    p_region_id, v_profile.faction_id, v_region.faction_id,
    300, p_is_uprising
  )
  returning * into v_battle;
  return v_battle;
end;
$$;

create or replace function public.execute_battle_action(
  p_region_id text,
  p_weapon_tier text,
  p_ammo_tier text,
  p_hits integer,
  p_supply_penalty integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_battle public.battles;
  v_law_bonus integer := 0;
  v_weapon_bonus integer;
  v_weapon_cost integer;
  v_ammo_bonus numeric;
  v_ammo_cost integer;
  v_bonus integer;
  v_raw_damage numeric;
  v_damage integer;
  v_health_cost integer;
  v_armor numeric;
  v_dodge numeric;
  v_precision integer;
  v_critical_chance integer;
  v_critical_damage integer;
  v_rank_multiplier numeric;
  v_kind text;
  v_is_critical boolean;
  v_attacker_pool integer;
  v_defender_pool integer;
  v_attacker_wins integer;
  v_defender_wins integer;
  v_round_number integer;
  v_defender_damage integer;
  v_health integer;
  v_coins integer;
  v_cases integer;
  v_total_damage integer := 0;
  v_ticks integer;
  v_index integer := 0;
  v_hits jsonb := '[]'::jsonb;
  v_status text := 'active';
  v_captured boolean := false;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_supply_penalty not in (0, 25) then
    raise exception 'Invalid supply-line penalty';
  end if;
  if p_hits not in (0, 1, 5) then raise exception 'Invalid attack burst'; end if;
  v_weapon_bonus := case p_weapon_tier
    when 'standard' then 0
    when 'assault' then 8
    when 'precision' then 14
    else null
  end;
  v_weapon_cost := case p_weapon_tier
    when 'standard' then 0
    when 'assault' then 3
    when 'precision' then 6
    else null
  end;
  v_ammo_bonus := case p_ammo_tier
    when 'none' then 0
    when 'light' then 0.1
    when 'medium' then 0.2
    when 'heavy' then 0.4
    else null
  end;
  v_ammo_cost := case p_ammo_tier
    when 'none' then 0
    when 'light' then 1
    when 'medium' then 2
    when 'heavy' then 4
    else null
  end;
  if v_weapon_bonus is null or v_ammo_bonus is null then
    raise exception 'Invalid weapon or ammunition tier';
  end if;
  v_profile := public.regenerate_profile_stats(auth.uid());
  select * into v_battle from public.battles
    where region_id = p_region_id and status = 'active' for update;
  if not found then raise exception 'No active battle for this region'; end if;
  if v_battle.attacker_faction_id <> v_profile.faction_id then
    raise exception 'Your faction is not attacking this region';
  end if;
  select case when yes_count > no_count then 20 else 0 end
    into v_law_bonus from public.laws where id = 'damage';
  v_law_bonus := coalesce(v_law_bonus, 0);
  v_bonus := 20 + v_law_bonus + v_profile.attack_skill * 2
    + least(25, 5 + v_profile.bunker_level * 5)
    + case when v_battle.is_uprising
        then least(30, round(v_profile.resistance * 0.3)::integer)
        else 0 end
    - p_supply_penalty;
  v_precision := v_profile.combat_precision;
  v_critical_chance := v_profile.crit_chance;
  v_critical_damage := v_profile.crit_damage
    + greatest(0, v_critical_chance - 100) * 4;
  v_armor := least(0.95, v_profile.armor::numeric / (v_profile.armor + 40));
  v_dodge := v_profile.dodge::numeric / (v_profile.dodge + 40);
  v_rank_multiplier := 1 + floor(v_profile.xp / 5000.0) * 0.1;
  v_attacker_pool := v_battle.attacker_pool;
  v_defender_pool := v_battle.defender_pool;
  v_attacker_wins := v_battle.attacker_round_wins;
  v_defender_wins := v_battle.defender_round_wins;
  v_round_number := v_battle.round_number;
  v_defender_damage := v_battle.defender_damage;
  v_health := v_profile.health;
  v_coins := v_profile.coins;
  v_cases := v_profile.cases;
  v_ticks := least(
    25,
    greatest(0, floor(extract(epoch from (now() - v_battle.round_started_at)) / 6)::integer)
  );
  if v_ticks > 0 then
    v_defender_pool := least(300, v_defender_pool + v_ticks * 12);
    v_defender_damage := v_defender_damage + v_ticks * 12;
    if v_defender_pool >= 300 then
      v_defender_wins := v_defender_wins + 1;
      v_defender_pool := 0;
      v_attacker_pool := 0;
      v_round_number := least(3, v_round_number + 1);
      if v_defender_wins >= 2 then v_status := 'cancelled'; end if;
    end if;
    update public.battles set round_started_at = now() where id = v_battle.id;
  end if;
  while v_index < p_hits and v_status = 'active' loop
    exit when v_coins < v_weapon_cost + v_ammo_cost or v_health < 1;
    v_index := v_index + 1;
    v_kind := 'hit';
    v_damage := 0;
    v_health_cost := 0;
    v_is_critical := false;
    if random() < v_dodge then
      v_kind := 'dodge';
    else
      v_raw_damage := (
        14 + v_profile.attack_skill * 2 + v_weapon_bonus
        + greatest(0, v_precision - 100) * 4
      ) * (1 + v_ammo_bonus) * v_rank_multiplier
        * greatest(0, 1 + v_bonus / 100.0);
      v_health_cost := greatest(1, ceil(10 * (1 - v_armor))::integer);
      if v_health < v_health_cost then
        v_index := v_index - 1;
        exit;
      end if;
      if random() * 100 >= least(100, v_precision) then
        v_kind := 'miss';
        v_damage := greatest(1, round(v_raw_damage * 0.5)::integer);
      else
        if random() * 100 < least(100, v_critical_chance) then
          v_is_critical := true;
          v_kind := 'critical';
        end if;
        v_damage := greatest(1, round(
          v_raw_damage * case when v_is_critical
            then 1 + v_critical_damage / 100.0
            else 1
          end
        )::integer);
      end if;
    end if;
    v_coins := v_coins - v_weapon_cost - v_ammo_cost;
    v_health := v_health - v_health_cost;
    v_attacker_pool := least(300, v_attacker_pool + v_damage);
    v_total_damage := v_total_damage + v_damage;
    if random() < 0.05 then v_cases := v_cases + 1; end if;
    v_hits := v_hits || jsonb_build_array(jsonb_build_object(
      'kind', v_kind,
      'damage', v_damage,
      'health_cost', v_health_cost
    ));
    if v_damage > 0 then
      insert into public.battle_hits (battle_id, user_id, damage, is_crit, hit_kind)
        values (v_battle.id, auth.uid(), v_damage, v_is_critical, v_kind);
    end if;
    if v_attacker_pool >= 300 then
      v_attacker_wins := v_attacker_wins + 1;
      v_attacker_pool := 0;
      v_defender_pool := 0;
      v_round_number := least(3, v_round_number + 1);
      if v_attacker_wins >= 2 then
        v_status := 'won';
        update public.regions set faction_id = v_battle.attacker_faction_id
          where id = v_battle.region_id;
        v_captured := true;
      end if;
      if v_status = 'active' then
        update public.battles set round_started_at = now() where id = v_battle.id;
      end if;
    end if;
  end loop;
  update public.profiles
    set health = v_health, coins = v_coins, cases = v_cases, updated_at = now()
    where id = auth.uid();
  if v_status = 'active' and v_defender_wins >= 2 then v_status := 'cancelled'; end if;
  update public.battles
    set round_number = v_round_number,
        attacker_pool = v_attacker_pool,
        defender_pool = v_defender_pool,
        attacker_round_wins = v_attacker_wins,
        defender_round_wins = v_defender_wins,
        defender_damage = v_defender_damage,
        current_damage = v_attacker_pool,
        goal_damage = 300,
        status = v_status,
        updated_at = now()
    where id = v_battle.id;
  return jsonb_build_object(
    'hits', v_hits,
    'status', v_status,
    'captured', v_captured,
    'health', v_health,
    'coins', v_coins,
    'cases', v_cases,
    'attacker_pool', v_attacker_pool,
    'defender_pool', v_defender_pool,
    'attacker_round_wins', v_attacker_wins,
    'defender_round_wins', v_defender_wins,
    'defender_damage', v_defender_damage,
    'round_number', v_round_number,
    'damage', v_total_damage
  );
end;
$$;

create or replace function public.use_food()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_profile public.profiles;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.profiles
    set health = least(max_health, health + 45),
        coins = coins - 20,
        updated_at = now()
    where id = auth.uid() and coins >= 20 and health < max_health
    returning * into v_profile;
  if not found then raise exception 'Not enough coins or health is already full'; end if;
  return jsonb_build_object('health', v_profile.health, 'coins', v_profile.coins);
end;
$$;

create or replace function public.support_bunker()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_profile public.profiles;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.profiles
    set bunker_level = bunker_level + 1,
        coins = coins - 100,
        updated_at = now()
    where id = auth.uid() and coins >= 100 and bunker_level < 4
    returning * into v_profile;
  if not found then raise exception 'Not enough coins or bunker is already at max level'; end if;
  return jsonb_build_object(
    'coins', v_profile.coins,
    'bunker_level', v_profile.bunker_level
  );
end;
$$;

create or replace function public.open_player_case(p_golden boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_coins_reward integer;
  v_gold_reward integer := 0;
  v_xp_reward integer := 0;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_profile from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'Player profile not found'; end if;
  if p_golden then
    if v_profile.golden_cases < 1 then raise exception 'No golden cases available'; end if;
    v_coins_reward := 75 + floor(random() * 76)::integer;
    v_gold_reward := 5;
    v_xp_reward := 50;
    update public.profiles
      set golden_cases = golden_cases - 1,
          coins = coins + v_coins_reward,
          gold = gold + v_gold_reward,
          xp = xp + v_xp_reward,
          updated_at = now()
      where id = auth.uid()
      returning * into v_profile;
  else
    if v_profile.cases < 1 then raise exception 'No cases available'; end if;
    v_coins_reward := 20 + floor(random() * 31)::integer;
    update public.profiles
      set cases = cases - 1,
          coins = coins + v_coins_reward,
          updated_at = now()
      where id = auth.uid()
      returning * into v_profile;
  end if;
  perform public.sync_user_level_mission(v_profile.xp);
  return jsonb_build_object(
    'coins', v_profile.coins,
    'gold', v_profile.gold,
    'cases', v_profile.cases,
    'golden_cases', v_profile.golden_cases,
    'xp', v_profile.xp,
    'earned_coins', v_coins_reward,
    'earned_gold', v_gold_reward,
    'earned_xp', v_xp_reward
  );
end;
$$;

create or replace function public.execute_battle_hit(p_region_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_battle public.battles;
  v_hit_count integer;
  v_damage integer;
  v_actual_damage integer;
  v_new_damage integer;
  v_yes integer;
  v_no integer;
  v_captured boolean := false;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  v_profile := public.regenerate_profile_stats(auth.uid());
  if v_profile.health < 10 then raise exception 'Not enough health to attack'; end if;
  select * into v_battle from public.battles
    where region_id = p_region_id and status = 'active' for update;
  if not found then raise exception 'No active battle for this region'; end if;
  if v_battle.attacker_faction_id <> v_profile.faction_id then
    raise exception 'Your faction is not attacking this region';
  end if;
  select count(*) into v_hit_count from public.battle_hits
    where battle_id = v_battle.id and user_id = auth.uid();
  select yes_count, no_count into v_yes, v_no from public.laws where id = 'damage';
  v_damage := round(
    (14 + (v_hit_count % 4) * 5) *
    (1 + (v_profile.attack_skill * 2 +
      case when coalesce(v_yes, 0) > coalesce(v_no, 0) then 20 else 0 end) / 100.0)
  )::integer;
  v_new_damage := least(v_battle.goal_damage, v_battle.current_damage + v_damage);
  v_actual_damage := v_new_damage - v_battle.current_damage;
  update public.profiles set health = health - 10, updated_at = now()
    where id = auth.uid() returning * into v_profile;
  insert into public.battle_hits (battle_id, user_id, damage)
    values (v_battle.id, auth.uid(), v_actual_damage);
  update public.battles
    set current_damage = v_new_damage,
        status = case when v_new_damage >= goal_damage then 'won' else 'active' end,
        updated_at = now()
    where id = v_battle.id returning * into v_battle;
  if v_battle.status = 'won' then
    update public.regions set faction_id = v_battle.attacker_faction_id
      where id = v_battle.region_id;
    v_captured := true;
  end if;
  return jsonb_build_object(
    'damage', v_actual_damage,
    'current_damage', v_battle.current_damage,
    'goal_damage', v_battle.goal_damage,
    'status', v_battle.status,
    'captured', v_captured,
    'attacker_faction_id', v_battle.attacker_faction_id,
    'health', v_profile.health
  );
end;
$$;

create or replace function public.work_salary(p_salary integer, p_pp integer)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_tax integer;
  v_bonus integer;
  v_coins integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if (p_salary, p_pp) not in ((35, 8), (55, 12), (45, 10)) then
    raise exception 'Invalid work assignment';
  end if;
  v_profile := public.regenerate_profile_stats(auth.uid());
  if v_profile.energy < 5 or v_profile.entrepreneurship < 5 then
    raise exception 'Not enough energy or entrepreneurship';
  end if;
  select case when yes_count > no_count then 8 else 0 end
    into v_tax from public.laws where id = 'tax';
  select case when yes_count > no_count then 25 else 0 end
    into v_bonus from public.laws where id = 'production';
  v_bonus := coalesce(v_bonus, 0) + v_profile.attack_skill * 5;
  v_coins := round(p_salary * (1 + v_bonus / 100.0) *
    (1 - coalesce(v_tax, 0) / 100.0))::integer;
  update public.profiles
    set energy = energy - 5,
        entrepreneurship = entrepreneurship - 5,
        coins = coins + v_coins,
        political_points = political_points + p_pp,
        updated_at = now()
    where id = auth.uid() returning * into v_profile;
  return jsonb_build_object(
    'coins', v_profile.coins, 'energy', v_profile.energy,
    'entrepreneurship', v_profile.entrepreneurship,
    'political_points', v_profile.political_points, 'earned_coins', v_coins
  );
end;
$$;

create or replace function public.work_company(p_company_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_company public.companies;
  v_pp integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  perform public.regenerate_profile_stats(auth.uid());
  select * into v_company from public.companies
    where id = p_company_id and owner_id = auth.uid() for update;
  if not found then raise exception 'Company not found'; end if;
  v_pp := floor(extract(epoch from (now() - v_company.last_ae_collect_at)) / 3600)
    ::integer * v_company.ae_level;
  if v_pp <= 0 then raise exception 'No production is ready to collect'; end if;
  update public.companies
    set stored_pp = stored_pp + v_pp, last_ae_collect_at = now()
    where id = p_company_id returning * into v_company;
  update public.profiles set political_points = political_points + v_pp,
    updated_at = now() where id = auth.uid();
  return jsonb_build_object('collected_pp', v_pp, 'stored_pp', v_company.stored_pp);
end;
$$;

create or replace function public.upgrade_attack_skill()
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_profile public.profiles;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.profiles
    set coins = coins - 100, attack_skill = attack_skill + 1, updated_at = now()
    where id = auth.uid() and coins >= 100 returning * into v_profile;
  if not found then raise exception 'Not enough coins to upgrade'; end if;
  return v_profile;
end;
$$;

create or replace function public.claim_mission(p_mission_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mission public.missions;
  v_profile public.profiles;
  v_period_start date;
  v_mission_state public.user_missions;
  v_board public.user_mission_boards;
  v_variant integer;
  v_target integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_mission from public.missions where id = p_mission_id;
  if not found then raise exception 'Mission not found'; end if;
  v_period_start := public.mission_period_start(v_mission.cadence);
  insert into public.user_mission_boards (user_id, cadence, period_start)
    values (auth.uid(), v_mission.cadence, v_period_start)
    on conflict do nothing;
  select * into v_board from public.user_mission_boards
    where user_id = auth.uid() and cadence = v_mission.cadence
      and period_start = v_period_start;
  v_variant := coalesce((v_board.variants ->> p_mission_id)::integer, 0);
  v_target := case v_variant
    when 1 then coalesce(v_mission.variant_1_target, v_mission.target)
    when 2 then coalesce(v_mission.variant_2_target, v_mission.target)
    else v_mission.target
  end;
  insert into public.user_missions (user_id, mission_id, period_start)
    values (auth.uid(), p_mission_id, v_period_start)
    on conflict do nothing;
  select * into v_mission_state from public.user_missions
    where user_id = auth.uid() and mission_id = p_mission_id
      and period_start = v_period_start for update;
  if v_mission_state.claimed or v_mission_state.progress < v_target then
    raise exception 'Mission is not ready to claim';
  end if;
  update public.user_missions set claimed = true, updated_at = now()
    where user_id = auth.uid() and mission_id = p_mission_id
      and period_start = v_period_start;
  update public.profiles set xp = xp + v_mission.reward_xp,
    coins = coins + v_mission.reward_coins, updated_at = now()
    where id = auth.uid() returning * into v_profile;
  perform public.sync_user_level_mission(v_profile.xp);
  return jsonb_build_object(
    'xp', v_profile.xp, 'coins', v_profile.coins,
    'reward_xp', v_mission.reward_xp, 'reward_coins', v_mission.reward_coins
  );
end;
$$;

create or replace function public.get_user_missions()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_progress jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  perform public.sync_user_level_mission(
    (select xp from public.profiles where id = auth.uid())
  );
  select coalesce(jsonb_agg(jsonb_build_object(
      'mission_id', mission.id,
      'progress', coalesce(user_mission.progress, 0),
      'claimed', coalesce(user_mission.claimed, false),
      'variant', coalesce((board.variants ->> mission.id)::integer, 0)
    ) order by mission.id), '[]'::jsonb)
    into v_progress
    from public.missions mission
    left join public.user_missions user_mission
      on user_mission.mission_id = mission.id
      and user_mission.user_id = auth.uid()
      and user_mission.period_start = public.mission_period_start(mission.cadence)
    left join public.user_mission_boards board
      on board.user_id = auth.uid()
      and board.cadence = mission.cadence
      and board.period_start = public.mission_period_start(mission.cadence);
  return v_progress;
end;
$$;

create or replace function public.cast_law_vote(p_law_id text, p_choice boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_law public.laws;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Complete your player profile first';
  end if;
  insert into public.law_votes (law_id, user_id, choice)
    values (p_law_id, auth.uid(), p_choice);
  update public.laws
    set yes_count = yes_count + case when p_choice then 1 else 0 end,
        no_count = no_count + case when p_choice then 0 else 1 end
    where id = p_law_id returning * into v_law;
  if not found then raise exception 'Law not found'; end if;
  return jsonb_build_object('yes', v_law.yes_count, 'no', v_law.no_count);
end;
$$;

create or replace function public.register_election_candidate(p_faction_id text)
returns public.election_candidates
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_round public.election_rounds;
  v_profile public.profiles;
  v_candidate public.election_candidates;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_profile from public.profiles where id = auth.uid();
  if not found or v_profile.faction_id <> p_faction_id then
    raise exception 'You can only represent your joined faction';
  end if;
  select * into v_round from public.election_rounds
    where status = 'open' and ends_at > now() for update;
  if not found then raise exception 'No election is open'; end if;
  insert into public.election_candidates (round_id, user_id, faction_id)
    values (v_round.id, auth.uid(), p_faction_id)
    on conflict (round_id, faction_id) do update set faction_id = excluded.faction_id
    returning * into v_candidate;
  return v_candidate;
end;
$$;

create or replace function public.cast_election_vote(p_faction_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_round public.election_rounds;
  v_candidate public.election_candidates;
  v_old_candidate uuid;
  v_vote_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_round from public.election_rounds
    where status = 'open' and ends_at > now() for update;
  if not found then raise exception 'No election is open'; end if;
  select * into v_candidate from public.election_candidates
    where round_id = v_round.id and faction_id = p_faction_id;
  if not found then raise exception 'Candidate not found'; end if;
  select candidate_id into v_old_candidate from public.election_votes
    where round_id = v_round.id and user_id = auth.uid();
  insert into public.election_votes (round_id, user_id, candidate_id)
    values (v_round.id, auth.uid(), v_candidate.id)
    on conflict (round_id, user_id) do update
      set candidate_id = excluded.candidate_id, created_at = now();
  select count(*) into v_vote_count from public.election_votes
    where round_id = v_round.id and candidate_id = v_candidate.id;
  return jsonb_build_object('vote_count', v_vote_count, 'round_id', v_round.id);
end;
$$;

create or replace function public.get_election_status()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_round public.election_rounds;
  v_candidates jsonb;
  v_my_vote text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_round from public.election_rounds
    where status = 'open'
    order by created_at desc limit 1;
  if not found then
    select * into v_round from public.election_rounds
      order by created_at desc limit 1;
  end if;
  if not found then return jsonb_build_object('status', 'closed'); end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'faction_id', tally.faction_id,
      'vote_count', tally.vote_count
    ) order by tally.faction_id), '[]'::jsonb)
    into v_candidates
    from (
      select candidate.faction_id, count(vote.user_id) as vote_count
      from public.election_candidates candidate
      left join public.election_votes vote on vote.candidate_id = candidate.id
        and vote.round_id = v_round.id
      where candidate.round_id = v_round.id
      group by candidate.faction_id
    ) tally;
  select candidate.faction_id into v_my_vote
    from public.election_votes vote
    join public.election_candidates candidate on candidate.id = vote.candidate_id
    where vote.round_id = v_round.id and vote.user_id = auth.uid();
  return jsonb_build_object(
    'round_id', v_round.id,
    'cycle_duration_months', v_round.cycle_duration_months,
    'starts_at', v_round.starts_at,
    'ends_at', v_round.ends_at,
    'status', v_round.status,
    'winner_faction_id', v_round.winner_faction_id,
    'candidates', coalesce(v_candidates, '[]'::jsonb),
    'my_vote_faction_id', v_my_vote
  );
end;
$$;

create or replace function public.close_election_round()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_round public.election_rounds;
  v_incumbent text;
  v_winner text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_round from public.election_rounds
    where status = 'open' order by created_at desc limit 1 for update;
  if not found then raise exception 'No election is open'; end if;
  select winner_faction_id into v_incumbent from public.election_rounds
    where status = 'closed' and winner_faction_id is not null
    order by created_at desc limit 1;
  select candidate.faction_id into v_winner
    from public.election_candidates candidate
    left join public.election_votes vote on vote.candidate_id = candidate.id
      and vote.round_id = v_round.id
    where candidate.round_id = v_round.id
    group by candidate.faction_id
    order by count(vote.user_id) desc,
      (candidate.faction_id = coalesce(v_incumbent, 'gamma')) desc,
      candidate.faction_id
    limit 1;
  v_winner := coalesce(v_winner, v_incumbent, 'gamma');
  update public.election_rounds
    set status = 'closed', winner_faction_id = v_winner
    where id = v_round.id;
  return jsonb_build_object(
    'winner_faction_id', v_winner,
    'round_id', v_round.id,
    'status', 'closed'
  );
end;
$$;

create or replace function public.start_election_round()
returns public.election_rounds
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_round public.election_rounds;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if exists (select 1 from public.election_rounds where status = 'open') then
    raise exception 'An election is already open';
  end if;
  insert into public.election_rounds (
    cycle_duration_months, starts_at, ends_at, status
  ) values (4, now(), now() + interval '4 months', 'open')
  returning * into v_round;
  return v_round;
end;
$$;

revoke all on function public.regenerate_profile_stats(uuid) from public, anon, authenticated;
revoke all on function public.increment_user_mission(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.mission_period_start(text) from public, anon;
revoke all on function public.record_mission_action(text, integer) from public, anon;
revoke all on function public.get_user_mission_boards() from public, anon;
revoke all on function public.sync_user_level_mission(integer) from public, anon, authenticated;
revoke all on function public.reroll_mission(text, text, integer) from public, anon;
revoke all on function public.claim_mission_set_bonus(text) from public, anon;
revoke all on function public.complete_profile(text, text) from public, anon;
revoke all on function public.join_faction(text) from public, anon;
revoke all on function public.create_faction(text, text, text) from public, anon;
revoke all on function public.start_region_battle(text, boolean) from public, anon;
revoke all on function public.execute_battle_action(text, text, text, integer, integer) from public, anon;
revoke all on function public.use_food() from public, anon;
revoke all on function public.support_bunker() from public, anon;
revoke all on function public.open_player_case(boolean) from public, anon;
revoke all on function public.execute_battle_hit(text) from public, anon;
revoke all on function public.work_salary(integer, integer) from public, anon;
revoke all on function public.work_company(uuid) from public, anon;
revoke all on function public.upgrade_attack_skill() from public, anon;
revoke all on function public.claim_mission(text) from public, anon;
revoke all on function public.get_user_missions() from public, anon;
revoke all on function public.cast_law_vote(text, boolean) from public, anon;
revoke all on function public.register_election_candidate(text) from public, anon;
revoke all on function public.cast_election_vote(text) from public, anon;
revoke all on function public.get_election_status() from public, anon;
revoke all on function public.close_election_round() from public, anon;
revoke all on function public.start_election_round() from public, anon;
grant execute on function public.complete_profile(text, text) to authenticated;
grant execute on function public.join_faction(text) to authenticated;
grant execute on function public.create_faction(text, text, text) to authenticated;
grant execute on function public.start_region_battle(text, boolean) to authenticated;
grant execute on function public.execute_battle_action(text, text, text, integer, integer) to authenticated;
grant execute on function public.use_food() to authenticated;
grant execute on function public.support_bunker() to authenticated;
grant execute on function public.open_player_case(boolean) to authenticated;
grant execute on function public.execute_battle_hit(text) to authenticated;
grant execute on function public.work_salary(integer, integer) to authenticated;
grant execute on function public.work_company(uuid) to authenticated;
grant execute on function public.upgrade_attack_skill() to authenticated;
grant execute on function public.claim_mission(text) to authenticated;
grant execute on function public.get_user_missions() to authenticated;
grant execute on function public.record_mission_action(text, integer) to authenticated;
grant execute on function public.get_user_mission_boards() to authenticated;
grant execute on function public.reroll_mission(text, text, integer) to authenticated;
grant execute on function public.claim_mission_set_bonus(text) to authenticated;
grant execute on function public.cast_law_vote(text, boolean) to authenticated;
grant execute on function public.register_election_candidate(text) to authenticated;
grant execute on function public.cast_election_vote(text) to authenticated;
grant execute on function public.get_election_status() to authenticated;
grant execute on function public.close_election_round() to authenticated;
grant execute on function public.start_election_round() to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'regions'
  ) then
    alter publication supabase_realtime add table public.regions;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'factions'
  ) then
    alter publication supabase_realtime add table public.factions;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'battles'
  ) then
    alter publication supabase_realtime add table public.battles;
  end if;
end;
$$;
