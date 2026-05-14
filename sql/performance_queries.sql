-- 四代后代查询性能对比：参数按需替换 genealogy_id/member_id。
drop index if exists idx_parent_child_parent;

explain analyze
with recursive descendants as (
  select child_id, 1 as depth
  from parent_child_relations
  where genealogy_id = 1 and parent_id = 1
  union all
  select r.child_id, d.depth + 1
  from descendants d
  join parent_child_relations r on r.parent_id = d.child_id
  where r.genealogy_id = 1 and d.depth < 4
)
select * from descendants;

create index if not exists idx_parent_child_parent on parent_child_relations(genealogy_id, parent_id);

explain analyze
with recursive descendants as (
  select child_id, 1 as depth
  from parent_child_relations
  where genealogy_id = 1 and parent_id = 1
  union all
  select r.child_id, d.depth + 1
  from descendants d
  join parent_child_relations r on r.parent_id = d.child_id
  where r.genealogy_id = 1 and d.depth < 4
)
select * from descendants;
