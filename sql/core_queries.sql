-- 配偶与子女查询：参数 $1 = genealogy_id, $2 = member_id
select '配偶' as relation_type, m.*
from marriages r
join members m on m.id = case when r.spouse1_id = $2 then r.spouse2_id else r.spouse1_id end
where r.genealogy_id = $1 and ($2 in (r.spouse1_id, r.spouse2_id))
union all
select '子女' as relation_type, m.*
from parent_child_relations r
join members m on m.id = r.child_id
where r.genealogy_id = $1 and r.parent_id = $2;

-- 祖先查询：参数 $1 = genealogy_id, $2 = member_id
with recursive ancestors as (
  select m.*, 1 as depth
  from parent_child_relations r join members m on m.id = r.parent_id
  where r.genealogy_id = $1 and r.child_id = $2
  union all
  select m.*, a.depth + 1
  from ancestors a
  join parent_child_relations r on r.child_id = a.id and r.genealogy_id = $1
  join members m on m.id = r.parent_id
)
select * from ancestors order by depth, generation, id;

-- 世代平均寿命：参数 $1 = genealogy_id
select generation, round(avg(coalesce(death_year, extract(year from current_date)::int) - birth_year), 2) as average_lifespan
from members
where genealogy_id = $1 and birth_year is not null
group by generation
order by generation;

-- 年长未婚男性：参数 $1 = genealogy_id
select m.*
from members m
where m.genealogy_id = $1
  and m.gender = 'M'
  and m.birth_year <= extract(year from current_date)::int - 50
  and not exists (
    select 1 from marriages r
    where r.genealogy_id = m.genealogy_id and m.id in (r.spouse1_id, r.spouse2_id)
  )
order by m.birth_year, m.id;

-- 早于同世代平均出生年份：参数 $1 = genealogy_id
select *
from (
  select m.*, avg(birth_year) over (partition by genealogy_id, generation) as generation_average_birth_year
  from members m
  where genealogy_id = $1 and birth_year is not null
) t
where birth_year < generation_average_birth_year
order by generation, birth_year;
