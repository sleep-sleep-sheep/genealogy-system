<template>
  <main class="min-h-screen">
    <section v-if="!user" class="grid min-h-screen grid-cols-1 lg:grid-cols-[1.05fr_.95fr]">
      <div class="flex items-center px-8 lg:px-20">
        <div class="max-w-2xl">
          <div class="mb-8 inline-flex items-center gap-3 rounded-full border border-white/70 bg-white/70 px-4 py-2 text-sm font-semibold text-moss shadow-sm">
            <Sprout :size="18" /> PostgreSQL 族谱数据库
          </div>
          <h1 class="text-5xl font-black leading-tight text-ink sm:text-6xl">按需加载的族谱管理系统</h1>
          <p class="mt-6 max-w-xl text-lg leading-8 text-stone-600">
            成员分页查询，亲缘图按根成员展开子树，不再一次性加载万人数据。
          </p>
        </div>
      </div>

      <div class="flex items-center justify-center px-6 py-10">
        <article class="panel w-full max-w-md p-8">
          <div class="mb-6 flex rounded-xl bg-stone-100 p-1">
            <button class="h-10 flex-1 rounded-lg text-sm font-bold" :class="authMode === 'login' ? 'bg-white text-ink shadow-sm' : 'text-stone-500'" @click="authMode = 'login'">登录</button>
            <button class="h-10 flex-1 rounded-lg text-sm font-bold" :class="authMode === 'register' ? 'bg-white text-ink shadow-sm' : 'text-stone-500'" @click="authMode = 'register'">注册</button>
          </div>
          <div class="space-y-4">
            <label v-if="authMode === 'register'"><span class="label">用户名</span><input v-model="authForm.username" class="field" /></label>
            <label><span class="label">{{ authMode === 'login' ? '用户名或邮箱' : '邮箱' }}</span><input v-model="authForm.account" class="field" /></label>
            <label><span class="label">密码</span><input v-model="authForm.password" class="field" type="password" @keyup.enter="submitAuth" /></label>
          </div>
          <button class="btn-primary mt-6 h-12 w-full" @click="submitAuth"><LogIn :size="18" />{{ authMode === 'login' ? '进入系统' : '创建账号' }}</button>
          <p v-if="message" class="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{{ message }}</p>
          <p class="mt-5 text-sm text-stone-500">种子账号：seed@example.com / Seed123456</p>
        </article>
      </div>
    </section>

    <section v-else class="grid min-h-screen grid-cols-[280px_1fr] max-lg:grid-cols-1">
      <aside class="border-r border-white/70 bg-white/65 p-5 backdrop-blur-xl">
        <div class="flex items-center gap-3 rounded-2xl bg-ink p-4 text-white shadow-soft">
          <div class="grid h-12 w-12 place-items-center rounded-xl bg-cinnabar text-2xl font-black">谱</div>
          <div>
            <h2 class="font-black">族谱数据库</h2>
            <p class="mt-1 text-xs text-white/65">{{ dbModeText }}</p>
          </div>
        </div>

        <nav class="mt-6 space-y-2">
          <button class="nav-item w-full" :class="{ 'nav-active': view === 'home' }" @click="view = 'home'"><LayoutDashboard :size="18" />总览</button>
          <button class="nav-item w-full" :class="{ 'nav-active': view === 'members' }" :disabled="!activeGenealogy" @click="view = 'members'"><Users :size="18" />成员</button>
          <button class="nav-item w-full" :class="{ 'nav-active': view === 'graph' }" :disabled="!activeGenealogy" @click="openGraph"><GitFork :size="18" />亲缘树</button>
          <button class="nav-item w-full" :class="{ 'nav-active': view === 'query' }" :disabled="!activeGenealogy" @click="view = 'query'"><Search :size="18" />查询</button>
        </nav>

        <div class="mt-8">
          <div class="mb-3 flex items-center justify-between">
            <p class="text-sm font-black text-ink">我的族谱</p>
            <button class="rounded-lg p-2 text-stone-500 hover:bg-white" @click="showGenealogyModal = true"><Plus :size="17" /></button>
          </div>
          <div class="space-y-2">
            <button v-for="item in genealogies" :key="item.id" class="w-full rounded-xl border p-3 text-left transition" :class="item.id === activeId ? 'border-jade bg-emerald-50' : 'border-white/70 bg-white/60 hover:bg-white'" @click="selectGenealogy(item.id)">
              <div class="flex items-center justify-between gap-3">
                <strong class="truncate text-sm text-ink">{{ item.surname }}氏 · {{ item.name }}</strong>
                <span class="rounded-full bg-white px-2 py-1 text-xs text-stone-500">{{ item.user_role }}</span>
              </div>
              <p class="mt-2 text-xs text-stone-500">{{ item.member_count || 0 }} 名成员</p>
            </button>
          </div>
        </div>
      </aside>

      <section class="min-w-0 p-6 lg:p-8">
        <header class="mb-6 flex items-center justify-between gap-4">
          <div>
            <p class="text-sm font-semibold text-jade">欢迎，{{ user.username }}</p>
            <h1 class="mt-1 text-3xl font-black text-ink">{{ pageTitle }}</h1>
          </div>
          <div class="flex gap-3">
            <button class="btn-soft" @click="showGenealogyModal = true"><Plus :size="18" />新建族谱</button>
            <button class="btn-soft" @click="logout"><LogOut :size="18" />退出</button>
          </div>
        </header>

        <p v-if="message" class="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{{ message }}</p>

        <section v-if="view === 'home'" class="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <article v-for="item in genealogies" :key="item.id" class="panel p-6">
            <div class="flex items-start justify-between gap-4">
              <div>
                <h3 class="text-2xl font-black text-ink">{{ item.surname }}氏 · {{ item.name }}</h3>
                <p class="mt-2 text-sm text-stone-500">{{ item.member_count || 0 }} 名成员 · {{ item.user_role }}</p>
              </div>
              <button class="btn-primary" @click="selectGenealogy(item.id)">打开</button>
            </div>
          </article>
        </section>

        <section v-if="view === 'members' && activeGenealogy" class="grid grid-cols-1 gap-5 xl:grid-cols-[.92fr_1.08fr]">
          <article class="panel p-5">
            <div class="flex items-center justify-between gap-4">
              <h3 class="text-xl font-black text-ink">成员列表</h3>
              <button class="btn-soft" @click="resetMemberForm"><Plus :size="17" />新增</button>
            </div>
            <input v-model="keyword" class="field mt-4" placeholder="按姓名或编号搜索" @input="debouncedMembers" />
            <div class="mt-4 max-h-[58vh] space-y-2 overflow-auto pr-1">
              <button v-for="member in members" :key="member.id" class="w-full rounded-xl border p-4 text-left transition" :class="member.id === memberForm.id ? 'border-jade bg-emerald-50' : 'border-stone-100 bg-white hover:border-jade/40'" @click="editMember(member)">
                <div class="flex items-center justify-between gap-3">
                  <strong class="text-lg text-ink">{{ member.name }}</strong>
                  <span class="rounded-full bg-stone-100 px-2 py-1 text-xs text-stone-600">第 {{ member.generation }} 代</span>
                </div>
                <p class="mt-1 text-sm text-stone-500">{{ genderText(member.gender) }} · {{ member.birth_year || '生年未详' }} · 编号 {{ member.id }}</p>
              </button>
            </div>
            <div class="mt-4 flex items-center justify-between text-sm text-stone-500">
              <span>第 {{ memberPage }} 页 / 共 {{ memberTotal }} 人</span>
              <div class="flex gap-2">
                <button class="btn-soft h-9" :disabled="memberPage <= 1" @click="changePage(-1)">上一页</button>
                <button class="btn-soft h-9" :disabled="memberPage * pageSize >= memberTotal" @click="changePage(1)">下一页</button>
              </div>
            </div>
          </article>

          <article class="panel p-5">
            <h3 class="text-xl font-black text-ink">{{ memberForm.id ? '编辑成员' : '新增成员' }}</h3>
            <div class="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <label><span class="label">姓名</span><input v-model="memberForm.name" class="field" /></label>
              <label><span class="label">性别</span><select v-model="memberForm.gender" class="field"><option value="M">男</option><option value="F">女</option><option value="O">其他</option></select></label>
              <label><span class="label">出生年份</span><input v-model.number="memberForm.birth_year" type="number" class="field" /></label>
              <label><span class="label">逝世年份</span><input v-model.number="memberForm.death_year" type="number" class="field" /></label>
              <label><span class="label">世代</span><input v-model.number="memberForm.generation" type="number" min="1" class="field" /></label>
              <label><span class="label">编号</span><input :value="memberForm.id || '保存后生成'" class="field" disabled /></label>
              <label class="md:col-span-2"><span class="label">生平</span><textarea v-model="memberForm.biography" class="textarea"></textarea></label>
            </div>
            <div class="mt-5 flex flex-wrap gap-3">
              <button class="btn-primary" @click="saveMember"><Save :size="17" />保存成员</button>
              <button v-if="memberForm.id" class="btn-danger" @click="deleteMember"><Trash2 :size="17" />删除成员</button>
            </div>
          </article>
        </section>

        <section v-if="view === 'graph' && activeGenealogy" class="space-y-5">
          <article class="panel p-5">
            <div class="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_150px_150px_auto]">
              <input v-model="graphKeyword" class="field" placeholder="搜索根成员姓名或编号" @input="debouncedRootSearch" />
              <select v-model.number="graphRootId" class="field"><option v-for="m in rootOptions" :key="m.id" :value="m.id">#{{ m.id }} {{ m.name }}</option></select>
              <select v-model.number="graphDepth" class="field"><option :value="2">2 代</option><option :value="3">3 代</option><option :value="4">4 代</option><option :value="5">5 代</option></select>
              <button class="btn-primary" @click="reloadGraph"><GitFork :size="17" />生成亲缘树</button>
            </div>
            <div class="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-stone-500">
              <p>当前显示 {{ graphShown }} 个节点。可以继续加载同一根成员下的更多分支，也可以一次展示全部。</p>
              <div class="flex flex-wrap gap-2">
                <button class="btn-soft h-9" :disabled="!graphTruncated" @click="loadMoreGraph">再显示 100 个</button>
                <button class="btn-soft h-9" :disabled="!graphTruncated" @click="loadAllGraph">展示全部</button>
              </div>
            </div>
          </article>
          <p v-if="graphTruncated" class="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-700">当前分支较大，已按当前上限展示。可以继续加载更多节点。</p>
          <FamilyGraph :members="graphMembers" :relations="relations" :root-id="graphRootId" />
        </section>

        <section v-if="view === 'query' && activeGenealogy" class="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <article class="panel p-5">
            <h3 class="text-xl font-black text-ink">递归查询</h3>
            <input v-model="queryKeyword" class="field mt-4" placeholder="搜索成员姓名或编号" @input="debouncedQuerySearch" />
            <select v-model.number="queryMemberId" class="field mt-3"><option v-for="m in queryOptions" :key="m.id" :value="m.id">#{{ m.id }} {{ m.name }}</option></select>
            <div class="mt-3 flex gap-3">
              <button class="btn-primary" @click="loadDescendants">查后代</button>
              <button class="btn-soft" @click="loadAncestors">查祖先</button>
            </div>
            <pre class="mt-4 min-h-64 overflow-auto rounded-xl bg-ink p-4 text-sm leading-7 text-white">{{ queryText }}</pre>
          </article>
        </section>
      </section>
    </section>

    <div v-if="showGenealogyModal" class="fixed inset-0 z-50 grid place-items-center bg-ink/35 p-4" @click.self="showGenealogyModal = false">
      <article class="panel w-full max-w-md p-6">
        <h3 class="text-xl font-black text-ink">新建族谱</h3>
        <div class="mt-5 space-y-4">
          <label><span class="label">族谱名称</span><input v-model="genealogyForm.name" class="field" /></label>
          <label><span class="label">姓氏</span><input v-model="genealogyForm.surname" class="field" /></label>
        </div>
        <div class="mt-5 flex justify-end gap-3">
          <button class="btn-soft" @click="showGenealogyModal = false">取消</button>
          <button class="btn-primary" @click="createGenealogy">保存</button>
        </div>
      </article>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { GitFork, LayoutDashboard, LogIn, LogOut, Plus, Save, Search, Sprout, Trash2, Users } from 'lucide-vue-next';
import FamilyGraph from './components/FamilyGraph.vue';

const apiBase = '/api';
const user = ref(null);
const authMode = ref('login');
const authForm = reactive({ username: '', account: '', password: '' });
const message = ref('');
const meta = ref({ dbMode: 'unconfigured' });
const view = ref('home');
const genealogies = ref([]);
const activeId = ref(null);
const members = ref([]);
const memberTotal = ref(0);
const memberPage = ref(1);
const pageSize = 30;
const keyword = ref('');
const showGenealogyModal = ref(false);
const graphMembers = ref([]);
const relations = ref([]);
const graphRootId = ref(null);
const graphDepth = ref(3);
const graphKeyword = ref('');
const rootOptions = ref([]);
const graphTruncated = ref(false);
const graphLimit = ref(120);
const graphShown = ref(0);
const queryKeyword = ref('');
const queryOptions = ref([]);
const queryMemberId = ref(null);
const queryRows = ref([]);
const queryMode = ref('');

const genealogyForm = reactive({ name: '', surname: '' });
const memberForm = reactive(emptyMember());

const activeGenealogy = computed(() => genealogies.value.find((item) => item.id === activeId.value));
const dbModeText = computed(() => meta.value.dbMode === 'postgres' ? 'PostgreSQL 已连接' : '等待 PostgreSQL');
const pageTitle = computed(() => view.value === 'home' ? '族谱总览' : activeGenealogy.value ? `${activeGenealogy.value.surname}氏 · ${activeGenealogy.value.name}` : '请选择族谱');
const queryText = computed(() => queryRows.value.length ? queryRows.value.map((m) => `${'  '.repeat(Math.max(0, m.depth - 1))}${m.name}（第 ${m.generation} 代，#${m.id}）`).join('\n') : '暂无结果');

let memberTimer;
let rootTimer;
let queryTimer;

onMounted(async () => {
  await loadMeta();
  const saved = localStorage.getItem('genealogy-user');
  if (saved) {
    user.value = JSON.parse(saved);
    await loadGenealogies();
  }
});

async function request(path, options = {}) {
  const res = await fetch(`${apiBase}${path}`, {
    headers: { 'Content-Type': 'application/json', Authorization: user.value?.token || '', ...(options.headers || {}) },
    ...options
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || '请求失败');
  return body;
}

async function guard(action) {
  message.value = '';
  try {
    return await action();
  } catch (error) {
    message.value = error.message;
    return null;
  }
}

async function loadMeta() {
  await guard(async () => { meta.value = await request('/health'); });
}

async function submitAuth() {
  await guard(async () => {
    const payload = authMode.value === 'login'
      ? { account: authForm.account, password: authForm.password }
      : { username: authForm.username, email: authForm.account, password: authForm.password };
    user.value = await request(authMode.value === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', body: JSON.stringify(payload) });
    localStorage.setItem('genealogy-user', JSON.stringify(user.value));
    await loadGenealogies();
  });
}

function logout() {
  user.value = null;
  localStorage.removeItem('genealogy-user');
}

async function loadGenealogies() {
  await guard(async () => {
    genealogies.value = await request('/genealogies');
    if (!activeId.value && genealogies.value.length) await selectGenealogy(genealogies.value[0].id, false);
  });
}

async function selectGenealogy(id, switchView = true) {
  activeId.value = id;
  memberPage.value = 1;
  graphRootId.value = null;
  if (switchView) view.value = 'members';
  await loadMembers();
  await loadRootOptions();
  await loadQueryOptions();
}

async function loadMembers() {
  if (!activeId.value) return;
  await guard(async () => {
    const q = encodeURIComponent(keyword.value);
    const data = await request(`/genealogies/${activeId.value}/members?page=${memberPage.value}&pageSize=${pageSize}&q=${q}`);
    members.value = data.items;
    memberTotal.value = data.total;
  });
}

function debouncedMembers() {
  clearTimeout(memberTimer);
  memberTimer = setTimeout(() => {
    memberPage.value = 1;
    loadMembers();
  }, 250);
}

function changePage(delta) {
  memberPage.value += delta;
  loadMembers();
}

async function loadRootOptions() {
  const data = await request(`/genealogies/${activeId.value}/members?page=1&pageSize=30&q=${encodeURIComponent(graphKeyword.value)}`);
  rootOptions.value = data.items;
  graphRootId.value = graphRootId.value || data.items[0]?.id || null;
}

function debouncedRootSearch() {
  clearTimeout(rootTimer);
  rootTimer = setTimeout(loadRootOptions, 250);
}

async function openGraph() {
  view.value = 'graph';
  graphLimit.value = 120;
  await loadRootOptions();
  await loadGraph();
}

async function loadGraph() {
  if (!activeId.value) return;
  await guard(async () => {
    const data = await request(`/genealogies/${activeId.value}/graph?rootId=${graphRootId.value || ''}&depth=${graphDepth.value}&limit=${graphLimit.value}`);
    graphRootId.value = data.rootId;
    graphMembers.value = data.members;
    relations.value = data.parentChildRelations;
    graphTruncated.value = data.truncated;
    graphShown.value = data.shown || data.members.length;
  });
}

async function reloadGraph() {
  graphLimit.value = 120;
  await loadGraph();
}

async function loadMoreGraph() {
  graphLimit.value += 100;
  await loadGraph();
}

async function loadAllGraph() {
  graphLimit.value = Number(activeGenealogy.value?.member_count || 10000);
  await loadGraph();
}

async function loadQueryOptions() {
  const data = await request(`/genealogies/${activeId.value}/members?page=1&pageSize=30&q=${encodeURIComponent(queryKeyword.value)}`);
  queryOptions.value = data.items;
  queryMemberId.value = queryMemberId.value || data.items[0]?.id || null;
}

function debouncedQuerySearch() {
  clearTimeout(queryTimer);
  queryTimer = setTimeout(loadQueryOptions, 250);
}

async function loadDescendants() {
  queryMode.value = '后代';
  await guard(async () => {
    queryRows.value = await request(`/queries/descendants?genealogyId=${activeId.value}&memberId=${queryMemberId.value}&depth=5&limit=200`);
  });
}

async function loadAncestors() {
  queryMode.value = '祖先';
  await guard(async () => {
    queryRows.value = await request(`/queries/ancestors?genealogyId=${activeId.value}&memberId=${queryMemberId.value}`);
  });
}

function emptyMember() {
  return { id: null, name: '', gender: 'M', birth_year: null, death_year: null, generation: 1, biography: '' };
}

function resetMemberForm() {
  Object.assign(memberForm, emptyMember());
}

function editMember(member) {
  Object.assign(memberForm, member);
}

async function saveMember() {
  await guard(async () => {
    const path = memberForm.id ? `/members/${memberForm.id}` : `/genealogies/${activeId.value}/members`;
    await request(path, { method: memberForm.id ? 'PUT' : 'POST', body: JSON.stringify(memberForm) });
    resetMemberForm();
    await Promise.all([loadMembers(), loadGenealogies()]);
  });
}

async function deleteMember() {
  await guard(async () => {
    await request(`/members/${memberForm.id}`, { method: 'DELETE' });
    resetMemberForm();
    await Promise.all([loadMembers(), loadGenealogies()]);
  });
}

async function createGenealogy() {
  await guard(async () => {
    const item = await request('/genealogies', { method: 'POST', body: JSON.stringify(genealogyForm) });
    Object.assign(genealogyForm, { name: '', surname: '' });
    showGenealogyModal.value = false;
    await loadGenealogies();
    await selectGenealogy(item.id);
  });
}

function genderText(value) {
  return ({ M: '男', F: '女', O: '其他' })[value] || '未知';
}
</script>
