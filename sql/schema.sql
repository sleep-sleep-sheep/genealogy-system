create extension if not exists pg_trgm;

create table if not exists users (
  id bigserial primary key,
  username text not null unique,
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists genealogies (
  id bigserial primary key,
  name text not null,
  surname text not null,
  revision_time timestamptz,
  creator_id bigint not null references users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists genealogy_collaborators (
  genealogy_id bigint not null references genealogies(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  role text not null default 'editor' check (role in ('editor')),
  invited_at timestamptz not null default now(),
  primary key (genealogy_id, user_id)
);

create table if not exists members (
  id bigserial primary key,
  genealogy_id bigint not null references genealogies(id) on delete cascade,
  name text not null,
  gender text not null check (gender in ('M', 'F', 'O')),
  birth_year int,
  death_year int,
  generation int not null check (generation >= 1),
  biography text not null default '',
  created_at timestamptz not null default now(),
  check (birth_year is null or death_year is null or birth_year <= death_year)
);

create table if not exists parent_child_relations (
  id bigserial primary key,
  genealogy_id bigint not null references genealogies(id) on delete cascade,
  parent_id bigint not null references members(id) on delete restrict,
  child_id bigint not null references members(id) on delete restrict,
  parent_role text not null default 'parent' check (parent_role in ('father', 'mother', 'parent')),
  created_at timestamptz not null default now(),
  check (parent_id <> child_id),
  unique (genealogy_id, parent_id, child_id)
);

create table if not exists marriages (
  id bigserial primary key,
  genealogy_id bigint not null references genealogies(id) on delete cascade,
  spouse1_id bigint not null references members(id) on delete restrict,
  spouse2_id bigint not null references members(id) on delete restrict,
  married_year int,
  ended_year int,
  created_at timestamptz not null default now(),
  check (spouse1_id < spouse2_id),
  check (married_year is null or ended_year is null or married_year <= ended_year),
  unique (genealogy_id, spouse1_id, spouse2_id)
);

create or replace function validate_relation_genealogy()
returns trigger as $$
begin
  if not exists (
    select 1
    from members p
    join members c on c.id = new.child_id
    where p.id = new.parent_id
      and p.genealogy_id = new.genealogy_id
      and c.genealogy_id = new.genealogy_id
  ) then
    raise exception '关系成员必须属于同一族谱';
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_parent_child_same_genealogy on parent_child_relations;
create trigger trg_parent_child_same_genealogy
before insert or update on parent_child_relations
for each row execute function validate_relation_genealogy();

create or replace function validate_parent_birth_before_child()
returns trigger as $$
declare
  parent_birth int;
  child_birth int;
begin
  select birth_year into parent_birth from members where id = new.parent_id;
  select birth_year into child_birth from members where id = new.child_id;
  if parent_birth is not null and child_birth is not null and parent_birth >= child_birth then
    raise exception '父母出生年份必须早于子女';
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_parent_birth_before_child on parent_child_relations;
create trigger trg_parent_birth_before_child
before insert or update on parent_child_relations
for each row execute function validate_parent_birth_before_child();

create index if not exists idx_members_name_trgm on members using gin (name gin_trgm_ops);
create index if not exists idx_members_genealogy_generation on members(genealogy_id, generation);
create index if not exists idx_parent_child_parent on parent_child_relations(genealogy_id, parent_id);
create index if not exists idx_parent_child_child on parent_child_relations(genealogy_id, child_id);
create index if not exists idx_marriages_spouse1 on marriages(genealogy_id, spouse1_id);
create index if not exists idx_marriages_spouse2 on marriages(genealogy_id, spouse2_id);
