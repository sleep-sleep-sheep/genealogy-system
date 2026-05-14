import 'dotenv/config';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const MEMBER_COUNT = Number(process.env.SEED_MEMBER_COUNT || 10000);
const BATCH_SIZE = 500;
const SURNAMES = ['张', '王', '李', '赵', '陈', '刘', '周', '吴', '郑', '孙'];
const GIVEN_LEFT = ['承', '守', '文', '明', '启', '若', '景', '知', '嘉', '远', '修', '怀', '正', '清', '望', '德'];
const GIVEN_RIGHT = ['安', '宁', '轩', '泽', '林', '川', '然', '诚', '航', '瑜', '衡', '舒', '庭', '晖', '行', '越'];

if (!process.env.DATABASE_URL) {
  console.error('缺少 DATABASE_URL，请先配置 .env。');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

function pick(list, index) {
  return list[index % list.length];
}

function memberName(index) {
  const surname = pick(SURNAMES, Math.floor(index / 1000));
  return `${surname}${pick(GIVEN_LEFT, index)}${pick(GIVEN_RIGHT, Math.floor(index / GIVEN_LEFT.length))}`;
}

function generationOf(index) {
  return Math.floor(index / 300) + 1;
}

function birthYearOf(generation, index) {
  return 1810 + generation * 5 + (index % 5);
}

function deathYearOf(birthYear, index) {
  if (birthYear > 1965 || index % 7 === 0) return null;
  return birthYear + 58 + (index % 31);
}

async function insertBatch(client, sqlPrefix, rows, valueBuilder) {
  const values = [];
  const placeholders = rows.map((row, rowIndex) => {
    const built = valueBuilder(row);
    values.push(...built);
    const offset = rowIndex * built.length;
    return `(${built.map((_, i) => `$${offset + i + 1}`).join(', ')})`;
  });
  return client.query(`${sqlPrefix} ${placeholders.join(', ')} returning id`, values);
}

async function main() {
  const client = await pool.connect();
  try {
    await client.query('begin');

    const passwordHash = await bcrypt.hash('Seed123456', 10);
    const userResult = await client.query(
      `insert into users(username, email, password_hash)
       values ($1, $2, $3)
       on conflict (email) do update set username = excluded.username
       returning id`,
      ['演示种子用户', 'seed@example.com', passwordHash]
    );
    const creatorId = userResult.rows[0].id;

    const surname = '张';
    const genealogyResult = await client.query(
      `insert into genealogies(name, surname, revision_time, creator_id)
       values ($1, $2, now(), $3)
       returning id`,
      [`万人演示族谱 ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`, surname, creatorId]
    );
    const genealogyId = genealogyResult.rows[0].id;

    const memberRows = Array.from({ length: MEMBER_COUNT }, (_, i) => {
      const generation = generationOf(i);
      const birthYear = birthYearOf(generation, i);
      return {
        genealogy_id: genealogyId,
        name: memberName(i),
        gender: i % 2 === 0 ? 'M' : 'F',
        birth_year: birthYear,
        death_year: deathYearOf(birthYear, i),
        generation,
        biography: `第 ${generation} 代成员，批量生成用于族谱查询、亲缘关系图和数据库性能测试。`
      };
    });

    const insertedMembers = [];
    for (let i = 0; i < memberRows.length; i += BATCH_SIZE) {
      const batch = memberRows.slice(i, i + BATCH_SIZE);
      const result = await insertBatch(
        client,
        `insert into members(genealogy_id, name, gender, birth_year, death_year, generation, biography) values`,
        batch,
        (row) => [row.genealogy_id, row.name, row.gender, row.birth_year, row.death_year, row.generation, row.biography]
      );
      insertedMembers.push(...result.rows.map((row, offset) => ({ id: row.id, ...batch[offset] })));
      console.log(`成员已插入 ${insertedMembers.length}/${MEMBER_COUNT}`);
    }

    const byGeneration = new Map();
    insertedMembers.forEach((member) => {
      if (!byGeneration.has(member.generation)) byGeneration.set(member.generation, []);
      byGeneration.get(member.generation).push(member);
    });

    const relations = [];
    for (const member of insertedMembers) {
      if (member.generation <= 1) continue;
      const previous = byGeneration.get(member.generation - 1) || [];
      if (!previous.length) continue;
      const fatherCandidates = previous.filter((item) => item.gender === 'M');
      const motherCandidates = previous.filter((item) => item.gender === 'F');
      const father = fatherCandidates[member.id % fatherCandidates.length] || previous[member.id % previous.length];
      const mother = motherCandidates[(member.id + 7) % motherCandidates.length];
      relations.push({ genealogy_id: genealogyId, parent_id: father.id, child_id: member.id, parent_role: father.gender === 'M' ? 'father' : 'parent' });
      if (mother && mother.id !== father.id) {
        relations.push({ genealogy_id: genealogyId, parent_id: mother.id, child_id: member.id, parent_role: 'mother' });
      }
    }

    for (let i = 0; i < relations.length; i += BATCH_SIZE) {
      const batch = relations.slice(i, i + BATCH_SIZE);
      await insertBatch(
        client,
        `insert into parent_child_relations(genealogy_id, parent_id, child_id, parent_role) values`,
        batch,
        (row) => [row.genealogy_id, row.parent_id, row.child_id, row.parent_role]
      );
      console.log(`亲缘关系已插入 ${Math.min(i + BATCH_SIZE, relations.length)}/${relations.length}`);
    }

    await client.query('commit');
    console.log(`完成：族谱 ID ${genealogyId}，成员 ${MEMBER_COUNT} 条，亲缘关系 ${relations.length} 条。`);
    console.log('登录账号：seed@example.com');
    console.log('登录密码：Seed123456');
  } catch (error) {
    await client.query('rollback');
    console.error('插入失败，已回滚：', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
