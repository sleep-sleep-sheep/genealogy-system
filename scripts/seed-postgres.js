import 'dotenv/config';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.error('Error: DATABASE_URL environment variable is not defined.');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

// Spouse surnames pool
const spouseSurnames = [
  '王', '张', '刘', '赵', '陈', '杨', '周', '黄', '吴', '徐', 
  '孙', '胡', '朱', '高', '林', '马', '何', '郭', '罗', '梁', 
  '宋', '郑', '谢', '韩', '唐', '冯', '于', '董', '萧', '程'
];

// Chinese given names
const maleNames = [
  '伟', '强', '建国', '建军', '国强', '国华', '国栋', '波', '欣', 
  '宇', '凯', '明', '军', '平', '辉', '超', '浩', '杰', '涛', '磊', 
  '洋', '鑫', '睿', '昊', '翔', '轩', '豪', '晨', '博', '彬', '鹏', 
  '飞', '学', '致远', '浩然', '俊杰', '子轩', '宇轩', '博文', '天宇'
];

const femaleNames = [
  '敏', '静', '丽', '娟', '艳', '兰', '红', '梅', '玲', '芳', '婷', 
  '英', '华', '玉', '美', '雪', '佳', '雅', '珊', '颖', '洁', '岚', 
  '萍', '凤', '珍', '莉', '娜', '丹', '燕', '婷婷', '欣怡', '梓萱', 
  '诗涵', '雨婷', '梦婷', '语嫣', '佳怡', '思琪', '雨桐', '雅欣'
];

// Generate a realistic name
function generateName(gender, surname = '李') {
  const pool = gender === 'M' ? maleNames : femaleNames;
  const given = pool[Math.floor(Math.random() * pool.length)];
  return surname + given;
}

// Bulk insert helper for members
async function bulkInsertMembers(client, membersList) {
  const chunkSize = 1000;
  for (let i = 0; i < membersList.length; i += chunkSize) {
    const chunk = membersList.slice(i, i + chunkSize);
    const valuePlaceholders = [];
    const values = [];
    let paramIndex = 1;

    for (const m of chunk) {
      valuePlaceholders.push(`($${paramIndex}, $${paramIndex+1}, $${paramIndex+2}, $${paramIndex+3}, $${paramIndex+4}, $${paramIndex+5}, $${paramIndex+6}, $${paramIndex+7})`);
      values.push(
        m.id,
        m.genealogy_id,
        m.name,
        m.gender,
        m.birth_year,
        m.death_year,
        m.generation,
        m.biography
      );
      paramIndex += 8;
    }

    const queryText = `INSERT INTO members (id, genealogy_id, name, gender, birth_year, death_year, generation, biography) VALUES ${valuePlaceholders.join(', ')}`;
    await client.query(queryText, values);
  }
}

// Bulk insert helper for marriages
async function bulkInsertMarriages(client, marriagesList) {
  const chunkSize = 1000;
  for (let i = 0; i < marriagesList.length; i += chunkSize) {
    const chunk = marriagesList.slice(i, i + chunkSize);
    const valuePlaceholders = [];
    const values = [];
    let paramIndex = 1;

    for (const mar of chunk) {
      const [s1, s2] = mar.spouse1Id < mar.spouse2Id ? [mar.spouse1Id, mar.spouse2Id] : [mar.spouse2Id, mar.spouse1Id];
      valuePlaceholders.push(`($${paramIndex}, $${paramIndex+1}, $${paramIndex+2}, $${paramIndex+3})`);
      values.push(
        mar.genealogy_id,
        s1,
        s2,
        mar.married_year
      );
      paramIndex += 4;
    }

    const queryText = `INSERT INTO marriages (genealogy_id, spouse1_id, spouse2_id, married_year) VALUES ${valuePlaceholders.join(', ')}`;
    await client.query(queryText, values);
  }
}

// Bulk insert helper for parent-child relations
async function bulkInsertRelations(client, relationsList) {
  const chunkSize = 1000;
  for (let i = 0; i < relationsList.length; i += chunkSize) {
    const chunk = relationsList.slice(i, i + chunkSize);
    const valuePlaceholders = [];
    const values = [];
    let paramIndex = 1;

    for (const rel of chunk) {
      valuePlaceholders.push(`($${paramIndex}, $${paramIndex+1}, $${paramIndex+2}, $${paramIndex+3})`);
      values.push(
        rel.genealogy_id,
        rel.parentId,
        rel.childId,
        rel.role
      );
      paramIndex += 4;
    }

    const queryText = `INSERT INTO parent_child_relations (genealogy_id, parent_id, child_id, parent_role) VALUES ${valuePlaceholders.join(', ')}`;
    await client.query(queryText, values);
  }
}

async function seed() {
  console.log('Connecting to the database...');
  const client = await pool.connect();

  try {
    console.log('Beginning transaction...');
    await client.query('BEGIN');

    // 1. Clean existing tables (in correct order of foreign keys)
    console.log('Cleaning up existing data...');
    await client.query('DELETE FROM parent_child_relations');
    await client.query('DELETE FROM marriages');
    await client.query('DELETE FROM members');
    await client.query('DELETE FROM genealogy_collaborators');
    await client.query('DELETE FROM genealogies');
    await client.query('DELETE FROM users');

    // 2. Create the seed user
    console.log('Creating demo user...');
    const email = 'seed@example.com';
    const username = 'seed';
    const passwordHash = await bcrypt.hash('Seed123456', 10);
    
    const userRes = await client.query(
      `INSERT INTO users (username, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [username, email, passwordHash]
    );
    const userId = userRes.rows[0].id;
    console.log(`Demo user created with ID: ${userId}`);

    // 3a. Create primary genealogy
    console.log('Creating main genealogy (Li Family)...');
    const genealogyRes = await client.query(
      `INSERT INTO genealogies (name, surname, revision_time, creator_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      ['世系图', '李', new Date(), userId]
    );
    const genealogyId = genealogyRes.rows[0].id;
    console.log(`Main genealogy created with ID: ${genealogyId}`);

    // 3b. Create secondary genealogy
    console.log('Creating secondary genealogy (Chen Family)...');
    const secondGenealogyRes = await client.query(
      `INSERT INTO genealogies (name, surname, revision_time, creator_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      ['陈氏家谱', '陈', new Date(), userId]
    );
    const secondGenealogyId = secondGenealogyRes.rows[0].id;
    console.log(`Secondary genealogy created with ID: ${secondGenealogyId}`);

    // 4. Procedurally generate a massive strictly monogamous, highly consistent family tree
    const TARGET_MEMBER_COUNT = 50200; // Over 50,000 members for the main tree!
    console.log(`Generating exactly ${TARGET_MEMBER_COUNT}+ family tree entries procedurally...`);
    
    const members = [];
    const marriages = [];
    const relations = [];

    // Add Gen 1 for main tree
    const rootHusband = {
      id: 1,
      genealogy_id: genealogyId,
      name: '李祖',
      gender: 'M',
      birth_year: 1880,
      death_year: 1960,
      generation: 1,
      biography: '李氏家族第一代创始人，德高望重，开基立业。'
    };
    const rootWife = {
      id: 2,
      genealogy_id: genealogyId,
      name: '王淑兰',
      gender: 'F',
      birth_year: 1883,
      death_year: 1965,
      generation: 1,
      biography: '李祖之妻，勤劳持家，共同创立家业。'
    };
    
    members.push(rootHusband, rootWife);
    marriages.push({
      genealogy_id: genealogyId,
      spouse1Id: 1,
      spouse2Id: 2,
      married_year: 1904
    });

    let currentGenCouples = [{ husbandId: 1, wifeId: 2, gen: 1 }];
    let nextLocalId = 3;

    // Loop through generations for main tree (expanding generations to easily cover 50k)
    for (let g = 1; g < 30; g++) {
      if (members.length >= TARGET_MEMBER_COUNT) {
        console.log(`Target member count reached: ${members.length} members generated.`);
        break;
      }
      
      const nextGenCouples = [];
      console.log(`  Generating Generation ${g + 1}... current total members: ${members.length}`);

      for (const couple of currentGenCouples) {
        if (members.length >= TARGET_MEMBER_COUNT) break;

        const father = members.find(m => m.id === couple.husbandId);
        const mother = members.find(m => m.id === couple.wifeId);
        if (!father || !mother) continue;
        const avgParentBirth = Math.floor((father.birth_year + mother.birth_year) / 2);

        // Child generation logic: average of 2.2 children per couple for progressive exponential growth
        const rand = Math.random();
        const numChildren = rand < 0.12 ? 1 : rand < 0.68 ? 2 : 3;

        for (let c = 0; c < numChildren; c++) {
          const childGender = Math.random() < 0.5 ? 'M' : 'F';
          const childBirth = avgParentBirth + 24 + Math.floor(Math.random() * 7);
          const childDeath = childBirth + 72 + Math.floor(Math.random() * 18);
          const isAlive = childBirth > 1950 && Math.random() < 0.75 || childBirth > 2005;

          const child = {
            id: nextLocalId++,
            genealogy_id: genealogyId,
            name: generateName(childGender, '李'),
            gender: childGender,
            birth_year: childBirth,
            death_year: isAlive ? null : childDeath,
            generation: g + 1,
            biography: `李氏家族第 ${g + 1} 代成员。`
          };
          members.push(child);

          // Add parent-child relations
          relations.push({
            genealogy_id: genealogyId,
            parentId: couple.husbandId,
            childId: child.id,
            role: 'father'
          });
          relations.push({
            genealogy_id: genealogyId,
            parentId: couple.wifeId,
            childId: child.id,
            role: 'mother'
          });

          // Generate spouse and marriage for this child (if under member cap and not final generation)
          if (members.length < TARGET_MEMBER_COUNT) {
            const spouseGender = childGender === 'M' ? 'F' : 'M';
            const spouseSurname = spouseSurnames[Math.floor(Math.random() * spouseSurnames.length)];
            const spouseBirth = childBirth + (Math.random() < 0.5 ? -1 : 1) * Math.floor(Math.random() * 4); // ±3 years
            const spouseDeath = spouseBirth + 72 + Math.floor(Math.random() * 18);
            const spouseIsAlive = spouseBirth > 1950 && Math.random() < 0.75 || spouseBirth > 2005;

            const spouse = {
              id: nextLocalId++,
              genealogy_id: genealogyId,
              name: generateName(spouseGender, spouseSurname),
              gender: spouseGender,
              birth_year: spouseBirth,
              death_year: spouseIsAlive ? null : spouseDeath,
              generation: g + 1,
              biography: `${child.name}的配偶。`
            };
            members.push(spouse);

            // Marriage (married at age 22 to 27)
            const marriedYear = Math.max(childBirth, spouseBirth) + 22 + Math.floor(Math.random() * 6);
            marriages.push({
              genealogy_id: genealogyId,
              spouse1Id: childGender === 'M' ? child.id : spouse.id,
              spouse2Id: childGender === 'M' ? spouse.id : child.id,
              married_year: marriedYear
            });

            // Add this couple to breed the next generation
            nextGenCouples.push({
              husbandId: childGender === 'M' ? child.id : spouse.id,
              wifeId: childGender === 'M' ? spouse.id : child.id,
              gen: g + 1
            });
          }
        }
      }
      currentGenCouples = nextGenCouples;
    }

    // Add a second, small genealogy for complete testing (so multiple genealogies exist)
    console.log('Generating secondary genealogy entries (Chen Family)...');
    const g2Members = [
      { id: nextLocalId++, genealogy_id: secondGenealogyId, name: '陈祖', gender: 'M', birth_year: 1940, death_year: 2020, generation: 1, biography: '陈氏始祖。' },
      { id: nextLocalId++, genealogy_id: secondGenealogyId, name: '林秀兰', gender: 'F', birth_year: 1943, death_year: 2022, generation: 1, biography: '陈祖之妻。' },
      { id: nextLocalId++, genealogy_id: secondGenealogyId, name: '陈建国', gender: 'M', birth_year: 1970, death_year: null, generation: 2, biography: '直系长子。' }
    ];
    members.push(...g2Members);
    
    marriages.push({
      genealogy_id: secondGenealogyId,
      spouse1Id: g2Members[0].id,
      spouse2Id: g2Members[1].id,
      married_year: 1965
    });

    relations.push({
      genealogy_id: secondGenealogyId,
      parentId: g2Members[0].id,
      childId: g2Members[2].id,
      role: 'father'
    });
    relations.push({
      genealogy_id: secondGenealogyId,
      parentId: g2Members[1].id,
      childId: g2Members[2].id,
      role: 'mother'
    });

    console.log(`✓ Procedural tree generation completed:`);
    console.log(`  - Total Members: ${members.length}`);
    console.log(`  - Total Marriages: ${marriages.length}`);
    console.log(`  - Total Relations: ${relations.length}`);

    // 5. Bulk insert Members
    console.log('\nInserting family members into database (via fast batch chunking)...');
    await bulkInsertMembers(client, members);
    console.log(`✓ Successfully inserted ${members.length} family members.`);

    // 6. Bulk insert Marriages
    console.log('\nInserting marriages into database (via fast batch chunking)...');
    await bulkInsertMarriages(client, marriages);
    console.log(`✓ Successfully inserted ${marriages.length} marriages.`);

    // 7. Bulk insert Parent-Child Relations
    console.log('\nInserting parent-child relations into database (via fast batch chunking)...');
    await bulkInsertRelations(client, relations);
    console.log(`✓ Successfully inserted ${relations.length} parent-child relations.`);

    // 8. Reset Auto-Increment Sequences to prevent key violations
    console.log('\nResetting PostgreSQL auto-incrementing serial primary keys...');
    await client.query(`SELECT setval('members_id_seq', (SELECT max(id) FROM members))`);
    await client.query(`SELECT setval('marriages_id_seq', (SELECT max(id) FROM marriages))`);
    await client.query(`SELECT setval('parent_child_relations_id_seq', (SELECT max(id) FROM parent_child_relations))`);
    console.log('✓ Successfully reset auto-increment counters.');

    await client.query('COMMIT');
    console.log('\n======================================================');
    console.log('Database seeding successfully completed! All transactions committed.');
    console.log(`Total Members: ${members.length}`);
    console.log(`Total Marriages: ${marriages.length}`);
    console.log(`Total Relationships: ${relations.length}`);
    console.log('======================================================');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Database seeding failed. Transaction rolled back.', error);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
