# Core SQL Query Notes

The executable SQL lives in `sql/core_queries.sql`. Each required item is implemented as a single SQL statement using bind parameters.

## Parameters
- `:member_id`: member ID for member-centric queries.
- `:genealogy_id`: genealogy ID for genealogy-scoped statistics.
- `:source_member_id`, `:target_member_id`: member IDs for relationship path lookup.

## Queries
1. Spouse and children lookup: returns rows tagged as `spouse` or `child`.
2. Ancestor lookup: Recursive CTE follows child-to-parent edges.
3. Generation average lifespan: groups by `generation`, orders by average lifespan.
4. Older unmarried male members: filters male members older than 50 with no marriage row.
5. Earlier-than-generation-average birth year: window function compares each member with their generation average.
