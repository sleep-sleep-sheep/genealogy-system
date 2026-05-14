# Performance Report Template

## Target Query
Four-generation descendant query: start from a great-grandparent member and follow parent-child edges to depth 3.

## Baseline Without Indexes
Run:
```sql
\i sql/performance_queries.sql
```
Use the `DROP INDEX` block first, then run the first `EXPLAIN ANALYZE`.

Record:
- Planning time:
- Execution time:
- Join strategy:
- Sequential scans observed:

## Optimized With Indexes
Run the `CREATE INDEX` block, then run the second `EXPLAIN ANALYZE`.

Record:
- Planning time:
- Execution time:
- Index scans observed:
- Speedup:

## Expected Analysis
Without `idx_parent_child_parent`, PostgreSQL must scan or less selectively filter `parent_child_relations` repeatedly during the recursive traversal. With the parent index, each recursive expansion can locate children by `parent_id` and `genealogy_id` more directly.
