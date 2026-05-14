import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import { query, testConnection } from './db.js';

const app = express();
const port = Number(process.env.PORT || 3000);
let usePostgres = false;

app.use(cors());
app.use(express.json());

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

function requireDatabase(req, res, next) {
  if (!usePostgres) return res.status(503).json({ message: 'PostgreSQL 尚未连接' });
  next();
}

function requireUser(req, res, next) {
  const userId = userIdFrom(req);
  if (!userId) return res.status(401).json({ message: '请先登录' });
  req.userId = userId;
  next();
}

async function send(res, action) {
  try {
    res.json(await action());
  } catch (error) {
    const message = error.code === '23505' ? '数据已存在' : error.message || '服务器错误';
    res.status(error.status || 500).json({ message });
  }
}

async function ensureAccess(userId, genealogyId) {
  const rows = await query(
    `select 1
     from genealogies g
     left join genealogy_collaborators c on c.genealogy_id = g.id and c.user_id = $2
     where g.id = $1 and (g.creator_id = $2 or c.user_id = $2)`,
    [genealogyId, userId]
  );
  if (!rows.length) {
    const error = new Error('无权访问该族谱');
    error.status = 403;
    throw error;
  }
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, dbMode: usePostgres ? 'postgres' : 'unconfigured' });
});

app.post('/api/auth/register', requireDatabase, (req, res) => send(res, async () => {
  const username = String(req.body.username || '').trim();
  const email = String(req.body.email || '').trim();
  const password = String(req.body.password || '');
  if (!username || !email || password.length < 6) {
    const error = new Error('请填写用户名、邮箱和至少 6 位密码');
    error.status = 400;
    throw error;
  }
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
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    const error = new Error('账号或密码错误');
    error.status = 401;
    throw error;
  }
  delete user.password_hash;
  return { ...user, token: tokenFor(user) };
}));

app.get('/api/genealogies', requireDatabase, requireUser, (req, res) => send(res, async () => query(
  `select g.*,
     count(m.id)::int as member_count,
     count(*) filter (where m.gender = 'M')::int as male_count,
     count(*) filter (where m.gender = 'F')::int as female_count,
     count(*) filter (where m.gender = 'O')::int as other_count,
     case when g.creator_id = $1 then '创建者' else '协作者' end as user_role
   from genealogies g
   left join members m on m.genealogy_id = g.id
   left join genealogy_collaborators c on c.genealogy_id = g.id and c.user_id = $1
   where g.creator_id = $1 or c.user_id = $1
   group by g.id, c.user_id
   order by g.created_at desc`,
  [req.userId]
)));

app.post('/api/genealogies', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const rows = await query(
    `insert into genealogies(name, surname, revision_time, creator_id)
     values ($1, $2, now(), $3) returning *`,
    [String(req.body.name || '').trim(), String(req.body.surname || '').trim(), req.userId]
  );
  return rows[0];
}));

app.post('/api/genealogies/:id/collaborators', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  const owner = await query('select 1 from genealogies where id = $1 and creator_id = $2', [genealogyId, req.userId]);
  if (!owner.length) {
    const error = new Error('只有创建者可以邀请协作者');
    error.status = 403;
    throw error;
  }
  const target = await query('select id from users where email = $1', [String(req.body.email || '').trim()]);
  if (!target.length) {
    const error = new Error('未找到该邮箱对应的用户');
    error.status = 404;
    throw error;
  }
  const rows = await query(
    `insert into genealogy_collaborators(genealogy_id, user_id, role)
     values ($1, $2, 'editor')
     on conflict (genealogy_id, user_id) do update set role = excluded.role
     returning *`,
    [genealogyId, target[0].id]
  );
  return rows[0];
}));

app.get('/api/genealogies/:id/members', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureAccess(req.userId, genealogyId);
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize || 30)));
  const offset = (page - 1) * pageSize;
  const keyword = `%${String(req.query.q || '').trim()}%`;
  const [items, countRows] = await Promise.all([
    query(
      `select * from members
       where genealogy_id = $1 and ($2 = '%%' or name ilike $2 or id::text = trim(both '%' from $2))
       order by generation, birth_year nulls last, id
       limit $3 offset $4`,
      [genealogyId, keyword, pageSize, offset]
    ),
    query(
      `select count(*)::int as total from members
       where genealogy_id = $1 and ($2 = '%%' or name ilike $2 or id::text = trim(both '%' from $2))`,
      [genealogyId, keyword]
    )
  ]);
  return { items, total: countRows[0].total, page, pageSize };
}));

app.post('/api/genealogies/:id/members', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureAccess(req.userId, genealogyId);
  const rows = await query(
    `insert into members(genealogy_id, name, gender, birth_year, death_year, generation, biography)
     values ($1, $2, $3, $4, $5, $6, $7) returning *`,
    [genealogyId, req.body.name, req.body.gender, req.body.birth_year || null, req.body.death_year || null, req.body.generation || 1, req.body.biography || '']
  );
  return rows[0];
}));

app.put('/api/members/:id', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const member = await query('select genealogy_id from members where id = $1', [Number(req.params.id)]);
  if (!member.length) throw Object.assign(new Error('成员不存在'), { status: 404 });
  await ensureAccess(req.userId, member[0].genealogy_id);
  const rows = await query(
    `update members set name=$2, gender=$3, birth_year=$4, death_year=$5, generation=$6, biography=$7
     where id=$1 returning *`,
    [Number(req.params.id), req.body.name, req.body.gender, req.body.birth_year || null, req.body.death_year || null, req.body.generation || 1, req.body.biography || '']
  );
  return rows[0];
}));

app.delete('/api/members/:id', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const member = await query('select genealogy_id from members where id = $1', [Number(req.params.id)]);
  if (!member.length) return { ok: true };
  await ensureAccess(req.userId, member[0].genealogy_id);
  await query('delete from members where id = $1', [Number(req.params.id)]);
  return { ok: true };
}));

app.get('/api/genealogies/:id/graph', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.params.id);
  await ensureAccess(req.userId, genealogyId);
  const depth = Math.min(5, Math.max(1, Number(req.query.depth || 3)));
  const limit = Math.min(10000, Math.max(20, Number(req.query.limit || 120)));
  let rootId = Number(req.query.rootId || 0);
  if (!rootId) {
    const root = await query('select id from members where genealogy_id=$1 order by generation, id limit 1', [genealogyId]);
    rootId = Number(root[0]?.id || 0);
  }
  if (!rootId) return { rootId: null, members: [], parentChildRelations: [], truncated: false };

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
  const visible = members.slice(0, limit);
  const ids = visible.map((m) => Number(m.id));
  if (!ids.length) return { rootId, members: [], parentChildRelations: [], truncated: false };
  const relations = await query(
    `select * from parent_child_relations
     where genealogy_id = $1 and parent_id = any($2::bigint[]) and child_id = any($2::bigint[])
     order by parent_id, child_id`,
    [genealogyId, ids]
  );
  return { rootId, members: visible, parentChildRelations: relations, truncated: members.length > limit, limit, shown: visible.length };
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

app.get('/api/queries/descendants', requireDatabase, requireUser, (req, res) => send(res, async () => {
  const genealogyId = Number(req.query.genealogyId);
  await ensureAccess(req.userId, genealogyId);
  const depth = Math.min(8, Math.max(1, Number(req.query.depth || 4)));
  const limit = Math.min(500, Math.max(20, Number(req.query.limit || 200)));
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
  return query(
    `with recursive ancestors as (
       select m.*, 1 as depth
       from parent_child_relations r join members m on m.id = r.parent_id
       where r.genealogy_id = $1 and r.child_id = $2
       union all
       select m.*, a.depth + 1
       from ancestors a
       join parent_child_relations r on r.child_id = a.id and r.genealogy_id = $1
       join members m on m.id = r.parent_id
     )
     select * from ancestors order by depth, generation, id limit 200`,
    [genealogyId, Number(req.query.memberId)]
  );
}));

usePostgres = await testConnection();
app.listen(port, () => {
  console.log(`Genealogy DBMS API: http://localhost:${port}`);
  console.log(`Data mode: ${usePostgres ? 'PostgreSQL' : 'unconfigured'}`);
});
