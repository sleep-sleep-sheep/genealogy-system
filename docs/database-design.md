# Database Design

## Conceptual Model
- User creates many genealogies: `users 1:N genealogies`.
- User collaborates on many genealogies and genealogy has many collaborators: `users M:N genealogies` through `genealogy_collaborators`.
- Genealogy contains many members: `genealogies 1:N members`.
- Members have parent-child blood relations inside one genealogy: `members M:N members` through `parent_child_relations`.
- Members have marriage relations inside one genealogy: `members M:N members` through `marriages`.

## Logical Schema
- `users(id, username, email, password_hash, created_at)`
- `genealogies(id, name, surname, revision_time, creator_id, created_at)`
- `genealogy_collaborators(genealogy_id, user_id, role, invited_at)`
- `members(id, genealogy_id, name, gender, birth_year, death_year, generation, biography, created_at)`
- `parent_child_relations(id, genealogy_id, parent_id, child_id, parent_role, created_at)`
- `marriages(id, genealogy_id, spouse1_id, spouse2_id, married_year, ended_year, created_at)`

## Normalization
The schema is in 3NF and close to BCNF for the modeled dependencies:
- User account data depends only on `users.id`.
- Genealogy attributes depend only on `genealogies.id`.
- Member attributes depend only on `members.id`; same-name people are not merged.
- M:N relationships are decomposed into relation tables.
- Repeating spouse, parent, or child groups are not stored in member rows.

## Constraints
- Primary keys on all entity tables.
- Foreign keys from genealogies to users, members to genealogies, collaborator table to both sides, and relation tables to genealogy-scoped members.
- `members.gender IN ('M', 'F', 'O')`.
- `members.birth_year <= members.death_year` when both are present.
- `members.generation >= 1`.
- `parent_child_relations.parent_id <> child_id`.
- `marriages.spouse1_id < spouse2_id` to canonicalize pair order.
- Trigger `trg_parent_birth_before_child` validates parent birth year is earlier than child birth year.

## Index Strategy
- `idx_members_name_trgm`: GIN trigram index for `%name%` fuzzy search.
- `idx_members_genealogy_generation`: supports generation statistics by genealogy.
- `idx_parent_child_parent`: supports descendant and child lookup.
- `idx_parent_child_child`: supports ancestor lookup.
- `idx_marriages_spouse1` and `idx_marriages_spouse2`: support spouse lookup and relation path graph traversal.
