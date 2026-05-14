# Product Requirements Document: Genealogy Management System

## 1. Product Summary
The system manages multiple genealogies. Each genealogy belongs to one family and records members, parent-child blood relations, marriage relations, and collaborator access. The application is a Flask web app backed by PostgreSQL.

## 2. Users And Permissions
- `REQ-AUTH-01`: Users can register with username, email, and password.
- `REQ-AUTH-02`: Users can log in and log out.
- `REQ-AUTH-03`: A user can only see genealogies they created or were invited to collaborate on.
- `REQ-AUTH-04`: Genealogy creators can invite registered users as editors.

## 3. Genealogy Management
- `REQ-GEN-01`: A genealogy stores name, surname, revision date, creator, and creation time.
- `REQ-GEN-02`: Authorized users can create, read, update, and delete genealogies. Deletion is creator-only.
- `REQ-GEN-03`: Dashboard shows total members and male/female ratios for each accessible genealogy.

## 4. Member And Relation Management
- `REQ-MEM-01`: A member stores name, gender, birth year, death year, generation, and biography.
- `REQ-MEM-02`: Authorized users can create, read, update, and delete members.
- `REQ-MEM-03`: Member deletion is blocked while parent-child or marriage relations reference that member.
- `REQ-MEM-04`: Name search supports fuzzy matching within one genealogy.
- `REQ-REL-01`: The system records parent-child relations with father, mother, or generic parent role.
- `REQ-REL-02`: The system records marriage relations between two members in the same genealogy.
- `REQ-REL-03`: Same-name members are valid and must be distinguished by member ID and generation.

## 5. Query Features
- `REQ-QRY-01`: Show a descendant branch as an indented tree.
- `REQ-QRY-02`: Given a member ID, show all ancestors using Recursive CTE in PostgreSQL.
- `REQ-QRY-03`: Given two member IDs, determine whether a relation path exists and display the path.
- `REQ-QRY-04`: Provide SQL for spouse/children lookup, ancestor lookup, generation lifespan statistics, older unmarried male search, and generation-average birth-year comparison.

## 6. Data Engineering
- `REQ-DATA-01`: Provide a Python generator that creates at least 10 genealogies.
- `REQ-DATA-02`: Generated data contains at least 100,000 members.
- `REQ-DATA-03`: At least one genealogy contains at least 50,000 members.
- `REQ-DATA-04`: At least one genealogy contains at least 30 generations.
- `REQ-DATA-05`: Every generated genealogy contains members connected by kinship.
- `REQ-DATA-06`: Provide PostgreSQL `COPY` import examples and branch export script.

## 7. Physical Design
- `REQ-PERF-01`: Provide a `pg_trgm` GIN index for fuzzy name search.
- `REQ-PERF-02`: Provide parent and child relation indexes for descendants and ancestors.
- `REQ-PERF-03`: Provide an `EXPLAIN ANALYZE` workflow comparing four-generation descendant queries before and after indexing.

## 8. Acceptance Criteria
- `AC-01`: A registered user can create a genealogy and see it on the dashboard.
- `AC-02`: A second registered user cannot see the genealogy until invited.
- `AC-03`: After invitation, the second user can open the genealogy and create members.
- `AC-04`: Fuzzy search returns matching names and does not cross genealogy boundaries.
- `AC-05`: A user can add parent-child and marriage relations using member IDs.
- `AC-06`: Descendant, ancestor, and two-person relationship pages return correct paths on a small hand-built family.
- `AC-07`: The generator emits CSV files satisfying `REQ-DATA-*`.
- `AC-08`: `sql/core_queries.sql` contains one SQL statement per required query.
- `AC-09`: `sql/performance_queries.sql` contains index drop/create and `EXPLAIN ANALYZE` steps.
