# Specification Driven Development Plan

## Requirement Mapping
| Requirement | Implementation Surface | Verification |
| --- | --- | --- |
| `REQ-AUTH-*` | `app/auth/routes.py`, `app/models.py` | `tests/test_auth_permissions.py` |
| `REQ-GEN-*` | `app/genealogies/routes.py` | route tests, manual browser flow |
| `REQ-MEM-*` | `app/members/routes.py`, `app/models.py` | `tests/test_queries.py` |
| `REQ-REL-*` | `ParentChildRelation`, `Marriage`, relation forms | relation tests |
| `REQ-QRY-*` | `app/queries.py`, `sql/core_queries.sql` | query tests plus PostgreSQL execution |
| `REQ-DATA-*` | `scripts/generate_mock_data.py`, `scripts/import_copy.sql`, `scripts/export_branch.py` | generator count checks |
| `REQ-PERF-*` | `sql/schema.sql`, `sql/performance_queries.sql` | `EXPLAIN ANALYZE` report |

## Development Sequence
1. Establish Flask app factory, configuration, extensions, models, and access-control helpers.
2. Implement registration/login/logout and genealogy visibility rules.
3. Implement genealogy CRUD, collaborator invitation, dashboard statistics, and member fuzzy search.
4. Implement member CRUD and relationship creation by member ID.
5. Implement descendant tree, ancestor lookup, and relationship path lookup.
6. Add PostgreSQL schema assets: extensions, constraints, indexes, and core SQL statements.
7. Add mock data generation plus `COPY` import/export workflow.
8. Add focused tests and run verification in the `mm` conda environment.

## Testable Scenarios
- Create owner and invited editor, verify access before and after invitation.
- Create same-name members in different generations and verify all relation forms use IDs.
- Build a three-generation family and verify ancestor, descendant, and relationship path output.
- Run mock-data generator with default settings and validate row counts in generated CSV files.
- In PostgreSQL, run performance query before and after indexes and record the plan in `docs/performance-report.md`.

## Implementation Defaults
- PostgreSQL is the source-of-truth database for production and coursework evidence.
- SQLite is allowed only for lightweight local unit tests.
- `generation` is stored on `members` to support required generation statistics directly.
- Parent birth-year-before-child validation uses a PostgreSQL trigger because ordinary `CHECK` constraints cannot compare rows across tables.
