import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import { query, testConnection } from './db.js';

const app = express();
const port = Number(process.env.PORT || 3000);
let usePostgres = false;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

function tokenFor(user) {
  return Buffer.from(JSON.stringify({ id: user.id, t: Date.now() })).toString('base64url');
}

function userIdFrom(req) {
  try {
    const payload = JSON.parse(Buffer.from(req.headers.authorization || '', 'base64url').toString('utf8'));
    return Number(payload.id) || null;
  } catch {
    return null;
  }
}

function httpError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requireDatabase(req, res, next) {
  if (!usePostgres) return res.status(503).json({ message: 'PostgreSQL 尚未连接，请检查 .env 中的 DATABASE_URL。' });
  next();
}

function requireUser(req, res, next) {
  const userId = userIdFrom(req);
  if (!userId) return res.status(401).json({ message: '请先登录。' });
  req.userId = userId;
  next();
}

async function send(res, action) {
  try {
    res.json(await action());
  } catch (error) {
    const message = error.code === '23505' ? '数据已存在，请勿重复提交。' : error.message || '服务器错误。';
    res.status(error.status || 500).json({ message });
  }
}

async function ensureAccess(userId, genealogyId) {
  const rows = await query(
    `select g.creator_id = $2 as is_owner
     from genealogies g
     left join genealogy_collaborators c on c.genealogy_id = g.id and c.user_id = $2
     where g.id = $1 and (g.creator_id = $2 or c.user_id = $2)`,
    [genealogyId, userId]
  );
  if (!rows.length) throw httpError('无权访问该族谱。', 403);
  return rows[0];
}

async function ensureOwner(userId, genealogyId) {
  const rows = await query('select 1 from genealogies where id = $1 and creator_id = $2', [genealogyId, userId]);
  if (!rows.length) throw httpError('只有族谱创建者可以执行该操作。', 403);
}

async function memberInGenealogy(memberId, userId) {
  const rows = await query('select id, genealogy_id from members where id = $1', [memberId]);
  if (!rows.length) throw httpError('成员不存在。', 404);
  await ensureAccess(userId, rows[0].genealogy_id);
  return rows[0];
}

function orderedSpouses(a, b) {
  const left = Number(a);
  const right = Number(b);
  if (!left || !right || left === right) throw httpError('请选择两个不同的配偶成员。');
  return left < right ? [left, right] : [right, left];
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, dbMode: usePostgres ? 'postgres' : 'unconfigured' });
});

app.post('/api/auth/register', requireDatabase, (req, res) => send(res, async () => {
  const username = String(req.body.username || '').trim();
  const email = String(req.body.email || '').trim();
  const password = String(req.body.password || '');
  if (!username || !email || password.length < 6) throw httpError('请填写用户名、邮箱和至少 6 位密码。');
  const passwordHash = await bcrypt.hash(password, 10);
  const rows = await query(
    `insert into users(username, email, password_hash)
     values ($1, $2, $3)
     returning id, username, email, created_at`,
    [username, email, passwordHash]
  );
  return { ...rows[0], token: tokenFor(rows[0]) };
}));

app.post('/api/auth/login', requireDatabase, (req, res) => send(res, async () => {
  const account = String(req.body.account || '').trim();
  const password = String(req.body.password || '');
  const rows = await query(
    `select id, username, email, password_hash, created_at
     from users where username = $1 or email = $1`,
    [account]
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) throw httpError('账号或密码错误。', 401);
  delete user.password_hash;
  return { ...user, token: tokenFor(user) };
}));

app.get('/api/genealogies', requireDatabase, requireUser, (req, res) => send(res, async () => query(
  `select g.*,
     u.username as creator_name,
     count(m.id)::int as member_count,
     count(*) filter (where m.gender = 'M')::int as male_count,
     count(*) filter (where m.gender = 'F')::int as female_count,
     count(*) filter (where m.gender = 'O')::int as other_count,
     case when g.creator_id = $1 then '创建者' else '协作者' end as user_role
   from genealogies g
   join users u on u.id = g.creator_id
   left join members m on m.genealogy_id = g.id
   left join genealogy_collaborators c on c.genealogy_id = g.id and c.user_id = $1
   where g.creator_id = $1 or c.user_id = $1
   group by g.id, u.username, c.user_id
   order by g.created_at desc`,
  [req.userId]
)));

app.post('/api/genealogies', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const name = String(req.body.name || '').trim();
  const surname = String(req.body.surname || '').trim();
  if (!name || !surname) throw httpError('请填写谱名和姓氏。');
  const rows = await query(
    `insert into genealogies(name, surname, revision_time, creator_id)
     values ($1, $2, $3, $4) returning *`,
    [name, surname, req.body.revision_time || null, req.userId]
  );
  return rows[0];
}));

app.put('/api/genealogies/:id', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureOwner(req.userId, genealogyId);
  const rows = await query(
    `update genealogies set name=$2, surname=$3, revision_time=$4
     where id=$1 returning *`,
    [genealogyId, String(req.body.name || '').trim(), String(req.body.surname || '').trim(), req.body.revision_time || null]
  );
  return rows[0];
}));

app.delete('/api/genealogies/:id', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureOwner(req.userId, genealogyId);
  await query('delete from genealogies where id = $1', [genealogyId]);
  return { ok: true };
}));

app.get('/api/genealogies/:id/dashboard', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureAccess(req.userId, genealogyId);
  const [stats, generations, relations, recent] = await Promise.all([
    query(
      `select count(*)::int as total,
        count(*) filter (where gender = 'M')::int as male,
        count(*) filter (where gender = 'F')::int as female,
        count(*) filter (where gender = 'O')::int as other,
        min(generation)::int as min_generation,
        max(generation)::int as max_generation
       from members where genealogy_id = $1`,
      [genealogyId]
    ),
    query(
      `select generation, count(*)::int as total
       from members where genealogy_id = $1
       group by generation order by generation limit 16`,
      [genealogyId]
    ),
    query(
      `select
        (select count(*)::int from parent_child_relations where genealogy_id = $1) as parent_child,
        (select count(*)::int from marriages where genealogy_id = $1) as marriages,
        (select count(*)::int from genealogy_collaborators where genealogy_id = $1) as collaborators`,
      [genealogyId]
    ),
    query(
      `select id, name, gender, generation, birth_year, created_at
       from members where genealogy_id = $1
       order by created_at desc, id desc limit 6`,
      [genealogyId]
    )
  ]);
  return { stats: stats[0], generations, relations: relations[0], recent };
}));

app.get('/api/genealogies/:id/collaborators', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureAccess(req.userId, genealogyId);
  return query(
    `select c.user_id, c.role, c.invited_at, u.username, u.email
     from genealogy_collaborators c join users u on u.id = c.user_id
     where c.genealogy_id = $1 order by c.invited_at desc`,
    [genealogyId]
  );
}));

app.post('/api/genealogies/:id/collaborators', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureOwner(req.userId, genealogyId);
  const target = await query('select id from users where email = $1', [String(req.body.email || '').trim()]);
  if (!target.length) throw httpError('未找到该邮箱对应的用户。', 404);
  const rows = await query(
    `insert into genealogy_collaborators(genealogy_id, user_id, role)
     values ($1, $2, 'editor')
     on conflict (genealogy_id, user_id) do update set role = excluded.role
     returning *`,
    [genealogyId, target[0].id]
  );
  return rows[0];
}));

app.delete('/api/genealogies/:id/collaborators/:userId', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureOwner(req.userId, genealogyId);
  await query('delete from genealogy_collaborators where genealogy_id = $1 and user_id = $2', [genealogyId, Number(req.params.userId)]);
  return { ok: true };
}));

app.get('/api/genealogies/:id/members', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureAccess(req.userId, genealogyId);
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 30)));
  const offset = (page - 1) * pageSize;
  const term = String(req.query.q || '').trim();
  const keyword = `%${term}%`;
  const [items, countRows] = await Promise.all([
    query(
      `select * from members
       where genealogy_id = $1 and ($2 = '' or name ilike $3 or id::text = $2)
       order by generation, birth_year nulls last, id
       limit $4 offset $5`,
      [genealogyId, term, keyword, pageSize, offset]
    ),
    query(
      `select count(*)::int as total from members
       where genealogy_id = $1 and ($2 = '' or name ilike $3 or id::text = $2)`,
      [genealogyId, term, keyword]
    )
  ]);
  return { items, total: countRows[0].total, page, pageSize };
}));

app.get('/api/members/:id/relations', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const member = await memberInGenealogy(Number(req.params.id), req.userId);
  const [parents, children, spouses] = await Promise.all([
    query(
      `select r.id as relation_id, r.parent_role, m.*
       from parent_child_relations r join members m on m.id = r.parent_id
       where r.genealogy_id = $1 and r.child_id = $2 order by r.parent_role, m.id`,
      [member.genealogy_id, member.id]
    ),
    query(
      `select r.id as relation_id, r.parent_role, m.*
       from parent_child_relations r join members m on m.id = r.child_id
       where r.genealogy_id = $1 and r.parent_id = $2 order by m.generation, m.id`,
      [member.genealogy_id, member.id]
    ),
    query(
      `select ma.id as relation_id, ma.married_year, ma.ended_year, m.*
       from marriages ma
       join members m on m.id = case when ma.spouse1_id = $2 then ma.spouse2_id else ma.spouse1_id end
       where ma.genealogy_id = $1 and (ma.spouse1_id = $2 or ma.spouse2_id = $2)
       order by ma.married_year nulls last, m.id`,
      [member.genealogy_id, member.id]
    )
  ]);
  return { parents, children, spouses };
}));

app.post('/api/genealogies/:id/members', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureAccess(req.userId, genealogyId);
  const name = String(req.body.name || '').trim();
  if (!name) throw httpError('请填写成员姓名。');
  const rows = await query(
    `insert into members(genealogy_id, name, gender, birth_year, death_year, generation, biography)
     values ($1, $2, $3, $4, $5, $6, $7) returning *`,
    [genealogyId, name, req.body.gender || 'O', req.body.birth_year || null, req.body.death_year || null, req.body.generation || 1, req.body.biography || '']
  );
  return rows[0];
}));

app.put('/api/members/:id', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const member = await memberInGenealogy(Number(req.params.id), req.userId);
  const rows = await query(
    `update members set name=$2, gender=$3, birth_year=$4, death_year=$5, generation=$6, biography=$7
     where id=$1 returning *`,
    [member.id, req.body.name, req.body.gender, req.body.birth_year || null, req.body.death_year || null, req.body.generation || 1, req.body.biography || '']
  );
  return rows[0];
}));

app.delete('/api/members/:id', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const member = await memberInGenealogy(Number(req.params.id), req.userId);
  await query(
    `delete from parent_child_relations
     where genealogy_id = $1 and (parent_id = $2 or child_id = $2)`,
    [member.genealogy_id, member.id]
  );
  await query(
    `delete from marriages
     where genealogy_id = $1 and (spouse1_id = $2 or spouse2_id = $2)`,
    [member.genealogy_id, member.id]
  );
  await query('delete from members where id = $1', [member.id]);
  return { ok: true };
}));

app.get('/api/genealogies/:id/graph', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureAccess(req.userId, genealogyId);
  const depth = Math.min(8, Math.max(1, Number(req.query.depth || 3)));
  const limit = Math.min(10000, Math.max(20, Number(req.query.limit || 120)));
  let rootId = Number(req.query.rootId || 0);
  if (!rootId) {
    const root = await query('select id from members where genealogy_id=$1 order by generation, id limit 1', [genealogyId]);
    rootId = Number(root[0]?.id || 0);
  }
  if (!rootId) return { rootId: null, members: [], parentChildRelations: [], marriages: [], truncated: false };

  const members = await query(
    `with recursive tree as (
       select m.*, 0 as depth
       from members m
       where m.genealogy_id = $1 and m.id = $2
       union all
       select child.*, tree.depth + 1
       from tree
       join parent_child_relations r on r.parent_id = tree.id and r.genealogy_id = $1
       join members child on child.id = r.child_id
       where tree.depth < $3
     )
     select distinct on (id) * from tree
     order by id, depth
     limit $4`,
    [genealogyId, rootId, depth, limit + 1]
  );
  
  const treeMembers = members.slice(0, limit);
  const treeIds = treeMembers.map((m) => Number(m.id));

  // Find all marriages for these descendants
  const marriages = treeIds.length ? await query(
    `select * from marriages
     where genealogy_id = $1 and (spouse1_id = any($2::bigint[]) or spouse2_id = any($2::bigint[]))`,
    [genealogyId, treeIds]
  ) : [];

  // Find spouse IDs who are not in the main treeMembers list
  const extraSpouseIds = [];
  marriages.forEach((m) => {
    const s1 = Number(m.spouse1_id);
    const s2 = Number(m.spouse2_id);
    if (treeIds.includes(s1) && !treeIds.includes(s2)) {
      extraSpouseIds.push(s2);
    } else if (treeIds.includes(s2) && !treeIds.includes(s1)) {
      extraSpouseIds.push(s1);
    }
  });

  let allMembers = [...treeMembers];
  if (extraSpouseIds.length) {
    const spouses = await query(
      `select * from members where id = any($1::bigint[])`,
      [extraSpouseIds]
    );
    allMembers = allMembers.concat(spouses);
  }

  const allIds = allMembers.map((m) => Number(m.id));
  const relations = allIds.length ? await query(
    `select * from parent_child_relations
     where genealogy_id = $1 and parent_id = any($2::bigint[]) and child_id = any($2::bigint[])
     order by parent_id, child_id`,
    [genealogyId, allIds]
  ) : [];

  return { 
    rootId, 
    members: allMembers, 
    parentChildRelations: relations, 
    marriages, 
    truncated: members.length > limit, 
    limit, 
    shown: allMembers.length 
  };
}));

app.post('/api/genealogies/:id/relations/parent-child', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureAccess(req.userId, genealogyId);
  const rows = await query(
    `insert into parent_child_relations(genealogy_id, parent_id, child_id, parent_role)
     values ($1, $2, $3, $4) returning *`,
    [genealogyId, Number(req.body.parent_id), Number(req.body.child_id), req.body.parent_role || 'parent']
  );
  return rows[0];
}));

app.delete('/api/relations/parent-child/:id', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const rows = await query('select genealogy_id from parent_child_relations where id = $1', [Number(req.params.id)]);
  if (!rows.length) return { ok: true };
  await ensureAccess(req.userId, rows[0].genealogy_id);
  await query('delete from parent_child_relations where id = $1', [Number(req.params.id)]);
  return { ok: true };
}));

app.post('/api/genealogies/:id/relations/marriage', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureAccess(req.userId, genealogyId);
  const [spouse1, spouse2] = orderedSpouses(req.body.spouse1_id, req.body.spouse2_id);
  const sameGenealogy = await query(
    `select count(*)::int as total from members
     where genealogy_id = $1 and id = any($2::bigint[])`,
    [genealogyId, [spouse1, spouse2]]
  );
  if (sameGenealogy[0].total !== 2) throw httpError('婚姻双方必须属于当前族谱。');
  const rows = await query(
    `insert into marriages(genealogy_id, spouse1_id, spouse2_id, married_year, ended_year)
     values ($1, $2, $3, $4, $5) returning *`,
    [genealogyId, spouse1, spouse2, req.body.married_year || null, req.body.ended_year || null]
  );
  return rows[0];
}));

app.delete('/api/relations/marriage/:id', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const rows = await query('select genealogy_id from marriages where id = $1', [Number(req.params.id)]);
  if (!rows.length) return { ok: true };
  await ensureAccess(req.userId, rows[0].genealogy_id);
  await query('delete from marriages where id = $1', [Number(req.params.id)]);
  return { ok: true };
}));

app.get('/api/queries/descendants', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.query.genealogyId);
  await ensureAccess(req.userId, genealogyId);
  const depth = Math.min(10, Math.max(1, Number(req.query.depth || 5)));
  const limit = Math.min(1000, Math.max(20, Number(req.query.limit || 300)));
  return query(
    `with recursive descendants as (
       select m.*, 1 as depth
       from parent_child_relations r join members m on m.id = r.child_id
       where r.genealogy_id = $1 and r.parent_id = $2
       union all
       select m.*, d.depth + 1
       from descendants d
       join parent_child_relations r on r.parent_id = d.id and r.genealogy_id = $1
       join members m on m.id = r.child_id
       where d.depth < $3
     )
     select * from descendants order by depth, generation, id limit $4`,
    [genealogyId, Number(req.query.memberId), depth, limit]
  );
}));

app.get('/api/queries/ancestors', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.query.genealogyId);
  await ensureAccess(req.userId, genealogyId);
  const memberId = Number(req.query.memberId);
  const rows = await query(
    `with recursive ancestors as (
       select p.*, r.child_id, r.parent_role, 1 as depth
       from parent_child_relations r join members p on p.id = r.parent_id
       where r.genealogy_id = $1 and r.child_id = $2
       union all
       select p.*, r.child_id, r.parent_role, a.depth + 1
       from ancestors a
       join parent_child_relations r on r.child_id = a.id and r.genealogy_id = $1
       join members p on p.id = r.parent_id
       where a.depth < 12
     )
     select distinct on (id, child_id) * from ancestors
     order by id, child_id, depth
     limit 500`,
    [genealogyId, memberId]
  );
  const rootRows = await query('select * from members where genealogy_id = $1 and id = $2', [genealogyId, memberId]);
  const ids = [memberId, ...rows.map((r) => Number(r.id))];
  const relations = ids.length ? await query(
    `select * from parent_child_relations
     where genealogy_id = $1 and parent_id = any($2::bigint[]) and child_id = any($2::bigint[])
     order by child_id, parent_role`,
    [genealogyId, ids]
  ) : [];
  return { root: rootRows[0] || null, members: rows, parentChildRelations: relations };
}));

app.get('/api/queries/kinship', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.query.genealogyId);
  await ensureAccess(req.userId, genealogyId);
  const fromId = Number(req.query.fromId);
  const toId = Number(req.query.toId);
  if (!fromId || !toId) throw httpError('请输入两位成员 ID。');
  if (fromId === toId) {
    const member = await query('select * from members where genealogy_id = $1 and id = $2', [genealogyId, fromId]);
    return { connected: Boolean(member.length), nodes: member, edges: [] };
  }

  const [members, parentRows, marriageRows] = await Promise.all([
    query('select * from members where genealogy_id = $1', [genealogyId]),
    query('select * from parent_child_relations where genealogy_id = $1', [genealogyId]),
    query('select * from marriages where genealogy_id = $1', [genealogyId])
  ]);
  const byId = new Map(members.map((m) => [Number(m.id), m]));
  if (!byId.has(fromId) || !byId.has(toId)) throw httpError('成员 ID 不存在或不属于当前族谱。', 404);

  const graph = new Map();
  const add = (a, b, edge) => {
    if (!graph.has(a)) graph.set(a, []);
    graph.get(a).push({ next: b, edge });
  };
  for (const r of parentRows) {
    add(Number(r.parent_id), Number(r.child_id), { type: 'parent-child', direction: 'parent-to-child', ...r });
    add(Number(r.child_id), Number(r.parent_id), { type: 'parent-child', direction: 'child-to-parent', ...r });
  }
  for (const m of marriageRows) {
    add(Number(m.spouse1_id), Number(m.spouse2_id), { type: 'marriage', ...m });
    add(Number(m.spouse2_id), Number(m.spouse1_id), { type: 'marriage', ...m });
  }

  const queue = [fromId];
  const prev = new Map([[fromId, null]]);
  while (queue.length && !prev.has(toId)) {
    const current = queue.shift();
    for (const item of graph.get(current) || []) {
      if (prev.has(item.next)) continue;
      prev.set(item.next, { id: current, edge: item.edge });
      queue.push(item.next);
      if (item.next === toId) break;
    }
  }
  if (!prev.has(toId)) return { connected: false, nodes: [], edges: [] };

  const nodeIds = [];
  const edges = [];
  for (let cursor = toId; cursor !== null; cursor = prev.get(cursor)?.id ?? null) {
    nodeIds.push(cursor);
    const step = prev.get(cursor);
    if (step) edges.push({ from: step.id, to: cursor, ...step.edge });
  }
  nodeIds.reverse();
  edges.reverse();
  return { connected: true, nodes: nodeIds.map((id) => byId.get(id)), edges };
}));

usePostgres = await testConnection();
app.listen(port, () => {
  console.log(`Genealogy DBMS API: http://localhost:${port}`);
  console.log(`Data mode: ${usePostgres ? 'PostgreSQL' : 'unconfigured'}`);
});
