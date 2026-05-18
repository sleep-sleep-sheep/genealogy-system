<template>
  <main class="min-h-screen">
    <section v-if="!user" class="grid min-h-screen grid-cols-1 lg:grid-cols-[1fr_440px]">
      <div class="flex items-center px-8 lg:px-20">
        <div class="max-w-2xl">
          <div class="mb-7 inline-flex items-center gap-3 rounded-full border border-white/80 bg-white/75 px-4 py-2 text-sm font-semibold text-moss shadow-sm">
            <Sprout :size="18" /> 寻根溯源族谱管理系统
          </div>
          <h1 class="text-5xl font-black leading-tight text-ink sm:text-6xl">多人协作的族谱数据管理台</h1>
          <p class="mt-6 max-w-xl text-lg leading-8 text-stone-600">
            支持族谱创建、成员维护、父母子女关系、婚姻关系、祖先追溯、后代树预览和两人亲缘链路查询。
          </p>
        </div>
      </div>

      <div class="flex items-center justify-center px-6 py-10">
        <article class="panel w-full max-w-md p-8">
          <div class="mb-6 flex rounded-lg bg-stone-100 p-1">
            <button class="h-10 flex-1 rounded-md text-sm font-bold" :class="authMode === 'login' ? 'bg-white text-ink shadow-sm' : 'text-stone-500'" @click="authMode = 'login'">登录</button>
            <button class="h-10 flex-1 rounded-md text-sm font-bold" :class="authMode === 'register' ? 'bg-white text-ink shadow-sm' : 'text-stone-500'" @click="authMode = 'register'">注册</button>
          </div>
          <div class="space-y-4">
            <label v-if="authMode === 'register'"><span class="label">用户名</span><input v-model="authForm.username" class="field" /></label>
            <label><span class="label">{{ authMode === 'login' ? '用户名或邮箱' : '邮箱' }}</span><input v-model="authForm.account" class="field" /></label>
            <label><span class="label">密码</span><input v-model="authForm.password" class="field" type="password" @keyup.enter="submitAuth" /></label>
          </div>
          <button class="btn-primary mt-6 h-12 w-full" @click="submitAuth"><LogIn :size="18" />{{ authMode === 'login' ? '进入系统' : '创建账号' }}</button>
          <p v-if="message" class="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{{ message }}</p>
          <p class="mt-5 text-sm text-stone-500">演示账号：seed@example.com / Seed123456</p>
        </article>
      </div>
    </section>

    <section v-else class="grid min-h-screen grid-cols-[276px_1fr] max-lg:grid-cols-1">
      <aside class="border-r border-white/70 bg-white/70 p-5 backdrop-blur-xl">
        <div class="flex items-center gap-3 rounded-lg bg-ink p-4 text-white shadow-soft">
          <div class="grid h-11 w-11 place-items-center rounded-lg bg-cinnabar text-xl font-black">谱</div>
          <div>
            <h2 class="font-black">寻根溯源</h2>
            <p class="mt-1 text-xs text-white/65">{{ dbModeText }}</p>
          </div>
        </div>

        <nav class="mt-6 space-y-2">
          <button v-for="item in navItems" :key="item.key" class="nav-item w-full" :class="{ 'nav-active': view === item.key }" :disabled="item.needGenealogy && !activeGenealogy" @click="openView(item.key)">
            <component :is="item.icon" :size="18" />{{ item.label }}
          </button>
        </nav>

        <div class="mt-8">
          <div class="mb-3 flex items-center justify-between">
            <p class="text-sm font-black text-ink">我的族谱</p>
            <button class="rounded-md p-2 text-stone-500 hover:bg-white" title="新建族谱" @click="openGenealogyModal()"><Plus :size="17" /></button>
          </div>
          <div class="space-y-2">
            <button v-for="item in genealogies" :key="item.id" class="w-full rounded-lg border p-3 text-left transition" :class="item.id === activeId ? 'border-jade bg-emerald-50' : 'border-white/70 bg-white/65 hover:bg-white'" @click="selectGenealogy(item.id)">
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
        <header class="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p class="text-sm font-semibold text-jade">欢迎，{{ user.username }}</p>
            <h1 class="mt-1 text-3xl font-black text-ink">{{ pageTitle }}</h1>
          </div>
          <div class="flex flex-wrap gap-3">
            <button class="btn-soft" @click="openGenealogyModal()"><Plus :size="18" />新建族谱</button>
            <button v-if="activeGenealogy?.user_role === '创建者'" class="btn-soft" @click="openGenealogyModal(activeGenealogy)"><Settings :size="18" />编辑族谱</button>
            <button class="btn-soft" @click="logout"><LogOut :size="18" />退出</button>
          </div>
        </header>

        <p v-if="message" class="mb-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{{ message }}</p>

        <section v-if="view === 'dashboard'" class="space-y-5">
          <div v-if="!activeGenealogy" class="panel p-8 text-stone-500">请先创建或选择一个族谱。</div>
          <template v-else>
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <article class="stat-card"><Users :size="22" /><span>总人数</span><strong>{{ dashboard.stats?.total || 0 }}</strong></article>
              <article class="stat-card"><UserRound :size="22" /><span>男性</span><strong>{{ dashboard.stats?.male || 0 }}</strong></article>
              <article class="stat-card"><UserRoundCheck :size="22" /><span>女性</span><strong>{{ dashboard.stats?.female || 0 }}</strong></article>
              <article class="stat-card"><GitFork :size="22" /><span>亲缘关系</span><strong>{{ dashboard.relations?.parent_child || 0 }}</strong></article>
            </div>
            <div class="grid grid-cols-1 gap-5 xl:grid-cols-[1.2fr_.8fr]">
              <article class="panel p-5">
                <h3 class="section-title">男女比例</h3>
                <div class="mt-5 h-8 overflow-hidden rounded-lg bg-stone-100">
                  <div class="flex h-full">
                    <div class="bg-blue-500" :style="{ width: genderWidth('male') }"></div>
                    <div class="bg-rose-500" :style="{ width: genderWidth('female') }"></div>
                    <div class="bg-amber-500" :style="{ width: genderWidth('other') }"></div>
                  </div>
                </div>
                <p class="mt-3 text-sm text-stone-500">男 {{ genderPercent('male') }}，女 {{ genderPercent('female') }}，其他 {{ genderPercent('other') }}</p>
                <h3 class="section-title mt-7">世代分布</h3>
                <div class="mt-4 space-y-3">
                  <div v-for="row in dashboard.generations" :key="row.generation" class="grid grid-cols-[72px_1fr_64px] items-center gap-3 text-sm">
                    <span class="text-stone-500">第 {{ row.generation }} 代</span>
                    <div class="h-2 rounded-full bg-stone-100"><div class="h-2 rounded-full bg-jade" :style="{ width: generationWidth(row.total) }"></div></div>
                    <strong class="text-right text-ink">{{ row.total }}</strong>
                  </div>
                </div>
              </article>
              <article class="panel p-5">
                <h3 class="section-title">最近新增成员</h3>
                <div class="mt-4 space-y-3">
                  <div v-for="m in dashboard.recent" :key="m.id" class="rounded-lg border border-stone-100 bg-white p-3">
                    <strong class="text-ink">{{ m.name }}</strong>
                    <p class="mt-1 text-sm text-stone-500">#{{ m.id }} · {{ genderText(m.gender) }} · 第 {{ m.generation }} 代</p>
                  </div>
                </div>
              </article>
            </div>
          </template>
        </section>

        <section v-if="view === 'members' && activeGenealogy" class="grid grid-cols-1 gap-5 xl:grid-cols-[.88fr_1.12fr]">
          <article class="panel p-5">
            <div class="flex items-center justify-between gap-4">
              <h3 class="section-title">成员列表</h3>
              <button class="btn-soft" @click="resetMemberForm"><Plus :size="17" />新增</button>
            </div>
            <input v-model="keyword" class="field mt-4" placeholder="按姓名模糊查找，或输入成员 ID" @input="debouncedMembers" />
            <div class="mt-4 max-h-[58vh] space-y-2 overflow-auto pr-1">
              <button v-for="member in members" :key="member.id" class="w-full rounded-lg border p-4 text-left transition" :class="member.id === memberForm.id ? 'border-jade bg-emerald-50' : 'border-stone-100 bg-white hover:border-jade/40'" @click="editMember(member)">
                <div class="flex items-center justify-between gap-3">
                  <strong class="text-lg text-ink">{{ member.name }}</strong>
                  <span class="rounded-full bg-stone-100 px-2 py-1 text-xs text-stone-600">第 {{ member.generation }} 代</span>
                </div>
                <p class="mt-1 text-sm text-stone-500">{{ genderText(member.gender) }} · {{ member.birth_year || '生年未详' }} · ID {{ member.id }}</p>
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
            <h3 class="section-title">{{ memberForm.id ? '编辑成员' : '新增成员' }}</h3>
            <div class="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <label><span class="label">姓名</span><input v-model="memberForm.name" class="field" /></label>
              <label><span class="label">性别</span><select v-model="memberForm.gender" class="field"><option value="M">男</option><option value="F">女</option><option value="O">其他</option></select></label>
              <label><span class="label">出生年份</span><input v-model.number="memberForm.birth_year" type="number" class="field" /></label>
              <label><span class="label">逝世年份</span><input v-model.number="memberForm.death_year" type="number" class="field" /></label>
              <label><span class="label">世代</span><input v-model.number="memberForm.generation" type="number" min="1" class="field" /></label>
              <label><span class="label">成员 ID</span><input :value="memberForm.id || '保存后生成'" class="field" disabled /></label>
              <label class="md:col-span-2"><span class="label">生平简介</span><textarea v-model="memberForm.biography" class="textarea"></textarea></label>
            </div>
            <div class="mt-5 flex flex-wrap gap-3">
              <button class="btn-primary" @click="saveMember"><Save :size="17" />保存成员</button>
              <button v-if="memberForm.id" class="btn-danger" @click="deleteMember"><Trash2 :size="17" />删除成员</button>
            </div>

            <div v-if="memberForm.id" class="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div class="relation-box">
                <h4>父母</h4>
                <p v-for="r in memberRelations.parents" :key="r.relation_id">{{ r.name }} · {{ roleText(r.parent_role) }} <button @click="removeParentChild(r.relation_id)">删除</button></p>
              </div>
              <div class="relation-box">
                <h4>子女</h4>
                <p v-for="r in memberRelations.children" :key="r.relation_id">{{ r.name }} · {{ roleText(r.parent_role) }} <button @click="removeParentChild(r.relation_id)">删除</button></p>
              </div>
              <div class="relation-box">
                <h4>配偶</h4>
                <p v-for="r in memberRelations.spouses" :key="r.relation_id">{{ r.name }} <button @click="removeMarriage(r.relation_id)">删除</button></p>
              </div>
            </div>

            <div v-if="memberForm.id" class="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div class="rounded-lg border border-stone-200 bg-white p-4">
                <h4 class="font-black text-ink">添加父母/子女关系</h4>
                <div class="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_120px]">
                  <input v-model.number="relationForm.otherId" class="field" type="number" placeholder="另一位成员 ID" />
                  <select v-model="relationForm.mode" class="field"><option value="parent">对方是父母</option><option value="child">对方是子女</option></select>
                  <select v-model="relationForm.role" class="field md:col-span-2"><option value="father">父亲</option><option value="mother">母亲</option><option value="parent">父母</option></select>
                </div>
                <button class="btn-primary mt-3" @click="addParentChild">添加关系</button>
              </div>
              <div class="rounded-lg border border-stone-200 bg-white p-4">
                <h4 class="font-black text-ink">添加婚姻关系</h4>
                <div class="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  <input v-model.number="marriageForm.otherId" class="field" type="number" placeholder="配偶 ID" />
                  <input v-model.number="marriageForm.married_year" class="field" type="number" placeholder="结婚年" />
                  <input v-model.number="marriageForm.ended_year" class="field" type="number" placeholder="结束年" />
                </div>
                <button class="btn-primary mt-3" @click="addMarriage">添加婚姻</button>
              </div>
            </div>
          </article>
        </section>

        <section v-if="view === 'tree' && activeGenealogy" class="space-y-5">
          <article class="panel p-5">
            <div class="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_180px_150px_auto]">
              <input v-model="graphKeyword" class="field" placeholder="搜索根成员姓名或 ID" @input="debouncedRootSearch" />
              <select v-model.number="graphRootId" class="field"><option v-for="m in rootOptions" :key="m.id" :value="m.id">#{{ m.id }} {{ m.name }}</option></select>
              <select v-model.number="graphDepth" class="field"><option v-for="n in [2,3,4,5,6,7,8]" :key="n" :value="n">{{ n }} 层</option></select>
              <button class="btn-primary" @click="reloadGraph"><GitFork :size="17" />生成树</button>
            </div>
          </article>
          <FamilyGraph :members="graphMembers" :relations="relations" :marriages="graphMarriages" :root-id="graphRootId" />
        </section>

        <section v-if="view === 'ancestors' && activeGenealogy" class="grid grid-cols-1 gap-5 xl:grid-cols-[420px_1fr]">
          <article class="panel p-5">
            <h3 class="section-title">人物祖先查询</h3>
            <input v-model="queryKeyword" class="field mt-4" placeholder="搜索成员姓名或 ID" @input="debouncedQuerySearch" />
            <select v-model.number="queryMemberId" class="field mt-3"><option v-for="m in queryOptions" :key="m.id" :value="m.id">#{{ m.id }} {{ m.name }}</option></select>
            <button class="btn-primary mt-3" @click="loadAncestors"><Network :size="17" />查询祖先树</button>
          </article>
          <article class="panel p-5 min-w-0">
            <h3 class="section-title">父辈以上祖先树</h3>
            <div class="mt-4 rounded-lg bg-white p-6 overflow-auto">
              <div class="inline-block min-w-full">
                <AncestorNode v-if="ancestorTree" :node="ancestorTree" :is-root="true" />
                <p v-else class="text-sm text-stone-500">请在左侧搜索并选择成员后点击查询。</p>
              </div>
            </div>
          </article>
        </section>

        <section v-if="view === 'kinship' && activeGenealogy" class="grid grid-cols-1 gap-5 xl:grid-cols-[420px_1fr]">
          <article class="panel p-5">
            <h3 class="section-title">人物亲缘关系查询</h3>
            <p class="mt-1 text-sm text-stone-500">输入两位成员的姓名或 ID，系统将智能寻路并显示他们之间的亲缘连接链路。</p>
            
            <div class="mt-5 space-y-4">
              <!-- Member A Selection -->
              <div class="rounded-lg border border-stone-100 bg-stone-50/50 p-4">
                <label class="block">
                  <span class="label font-bold text-ink">第一位成员 (A)</span>
                  <input v-model="kinshipFromKeyword" class="field mt-2 bg-white" placeholder="输入成员 A 姓名或 ID 搜索..." @input="debouncedKinshipFromSearch" />
                </label>
                <div class="mt-2">
                  <span class="text-xs text-stone-400">请在搜索结果中选择：</span>
                  <select v-model.number="kinshipForm.fromId" class="field mt-1 bg-white">
                    <option v-for="m in kinshipFromOptions" :key="m.id" :value="m.id">
                      #{{ m.id }} {{ m.name }} (第 {{ m.generation }} 代 · {{ genderText(m.gender) }} · {{ m.birth_year || '生年不详' }}生)
                    </option>
                    <option v-if="!kinshipFromOptions.length" disabled value="">请输入关键字搜索成员</option>
                  </select>
                </div>
              </div>

              <!-- Member B Selection -->
              <div class="rounded-lg border border-stone-100 bg-stone-50/50 p-4">
                <label class="block">
                  <span class="label font-bold text-ink">第二位成员 (B)</span>
                  <input v-model="kinshipToKeyword" class="field mt-2 bg-white" placeholder="输入成员 B 姓名或 ID 搜索..." @input="debouncedKinshipToSearch" />
                </label>
                <div class="mt-2">
                  <span class="text-xs text-stone-400">请在搜索结果中选择：</span>
                  <select v-model.number="kinshipForm.toId" class="field mt-1 bg-white">
                    <option v-for="m in kinshipToOptions" :key="m.id" :value="m.id">
                      #{{ m.id }} {{ m.name }} (第 {{ m.generation }} 代 · {{ genderText(m.gender) }} · {{ m.birth_year || '生年不详' }}生)
                    </option>
                    <option v-if="!kinshipToOptions.length" disabled value="">请输入关键字搜索成员</option>
                  </select>
                </div>
              </div>

              <button class="btn-primary w-full h-11 mt-4" :disabled="!kinshipForm.fromId || !kinshipForm.toId" @click="loadKinship">
                <Route :size="18" />开始查询亲缘链路
              </button>
            </div>
          </article>
          <article class="panel p-5">
            <h3 class="section-title">亲缘链路</h3>
            <div v-if="kinshipResult && !kinshipResult.connected" class="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-700">两人之间未找到由血缘或婚姻关系连接的通路。</div>
            <div v-else-if="kinshipResult?.nodes?.length" class="mt-4 space-y-3">
              <template v-for="(node, index) in kinshipResult.nodes" :key="node.id">
                <div class="rounded-lg border border-stone-100 bg-white p-4">
                  <strong>{{ index + 1 }}. {{ node.name }}</strong>
                  <span class="ml-2 text-sm text-stone-500">#{{ node.id }} · {{ genderText(node.gender) }} · 第 {{ node.generation }} 代</span>
                </div>
                <div v-if="kinshipResult.edges[index]" class="pl-4 text-sm font-semibold text-jade">↓ {{ edgeText(kinshipResult.edges[index]) }}</div>
              </template>
            </div>
            <p v-else class="mt-4 text-sm text-stone-500">请输入两个成员 ID 后查询。</p>
          </article>
        </section>

        <section v-if="view === 'collaboration' && activeGenealogy" class="grid grid-cols-1 gap-5 xl:grid-cols-[420px_1fr]">
          <article class="panel p-5">
            <h3 class="section-title">邀请协作者</h3>
            <input v-model="inviteEmail" class="field mt-4" placeholder="对方注册邮箱" />
            <button class="btn-primary mt-3" :disabled="activeGenealogy.user_role !== '创建者'" @click="inviteCollaborator"><UserPlus :size="17" />发送邀请</button>
          </article>
          <article class="panel p-5">
            <h3 class="section-title">协作者列表</h3>
            <div class="mt-4 space-y-3">
              <div v-for="c in collaborators" :key="c.user_id" class="flex items-center justify-between rounded-lg border border-stone-100 bg-white p-4">
                <div><strong>{{ c.username }}</strong><p class="text-sm text-stone-500">{{ c.email }}</p></div>
                <button v-if="activeGenealogy.user_role === '创建者'" class="btn-danger h-9" @click="removeCollaborator(c.user_id)">移除</button>
              </div>
              <p v-if="!collaborators.length" class="text-sm text-stone-500">暂无协作者。</p>
            </div>
          </article>
        </section>
      </section>
    </section>

    <div v-if="showGenealogyModal" class="fixed inset-0 z-50 grid place-items-center bg-ink/35 p-4" @click.self="showGenealogyModal = false">
      <article class="panel w-full max-w-md p-6">
        <h3 class="section-title">{{ genealogyForm.id ? '编辑族谱' : '新建族谱' }}</h3>
        <div class="mt-5 space-y-4">
          <label><span class="label">谱名</span><input v-model="genealogyForm.name" class="field" /></label>
          <label><span class="label">姓氏</span><input v-model="genealogyForm.surname" class="field" /></label>
          <label><span class="label">修谱时间</span><input v-model="genealogyForm.revision_time" class="field" type="date" /></label>
        </div>
        <div class="mt-5 flex justify-between gap-3">
          <button v-if="genealogyForm.id" class="btn-danger" @click="deleteGenealogy">删除</button>
          <div class="ml-auto flex gap-3">
            <button class="btn-soft" @click="showGenealogyModal = false">取消</button>
            <button class="btn-primary" @click="saveGenealogy">保存</button>
          </div>
        </div>
      </article>
    </div>
  </main>
</template>

<script setup>
import { computed, defineComponent, h, onMounted, reactive, ref } from 'vue';
import { GitFork, LayoutDashboard, LogIn, LogOut, Network, Plus, Route, Save, Settings, Sprout, Trash2, UserPlus, UserRound, UserRoundCheck, Users } from 'lucide-vue-next';
import FamilyGraph from './components/FamilyGraph.vue';

const AncestorNode = defineComponent({
  name: 'AncestorNode',
  props: {
    node: { type: Object, required: true },
    isRoot: { type: Boolean, default: false }
  },
  setup(props) {
    const roleText = (role) => {
      if (props.isRoot) return '查询目标';
      if (role === 'father') return '父亲';
      if (role === 'mother') return '母亲';
      return '祖辈';
    };

    const roleClass = (role) => {
      if (props.isRoot) return 'border-emerald-400 bg-emerald-50/50 hover:bg-emerald-50 text-emerald-900';
      if (role === 'father') return 'border-blue-400 bg-blue-50/50 hover:bg-blue-50 text-blue-900';
      if (role === 'mother') return 'border-rose-400 bg-rose-50/50 hover:bg-rose-50 text-rose-900';
      return 'border-stone-300 bg-stone-50/50 hover:bg-stone-50 text-stone-900';
    };

    return () => h('div', { class: 'flex items-center gap-4 my-2' }, [
      // 1. Member Card
      h('div', {
        class: `w-56 shrink-0 rounded-xl border-2 p-3 shadow-md bg-white transition relative ${roleClass(props.node.relationRole)}`
      }, [
        h('div', { class: 'flex items-center justify-between' }, [
          h('strong', { class: 'text-base font-black text-ink truncate' }, props.node.name),
          h('span', { class: 'rounded-full px-2 py-0.5 text-xs font-bold bg-white border border-current shadow-sm' }, roleText(props.node.relationRole))
        ]),
        h('div', { class: 'mt-2 text-xs space-y-1 text-stone-600' }, [
          h('p', `ID: #${props.node.id} · 第 ${props.node.generation} 代 · ${genderText(props.node.gender)}`),
          h('p', { class: 'font-semibold' }, props.node.birth_year ? `${props.node.birth_year} 年生` + (props.node.death_year ? ` ~ ${props.node.death_year} 年卒` : ' (健在)') : '生卒年不详')
        ])
      ]),

      // 2. Connecting Line & Parent Trees
      props.node.parents?.length ? h('div', { class: 'flex items-center shrink-0' }, [
        // Left horizontal line from current node to parents container
        h('div', { class: 'w-6 h-0.5 bg-stone-300 relative shrink-0' }),
        // Vertical bracket connecting parents
        h('div', { class: 'flex flex-col gap-4 pl-4 border-l-2 border-dashed border-stone-300 py-2 shrink-0' }, 
          props.node.parents.map((parent) => h(AncestorNode, { node: parent, key: parent.id, isRoot: false }))
        )
      ]) : null
    ]);
  }
});

const apiBase = '/api';
const pageSize = 30;
const user = ref(null);
const authMode = ref('login');
const authForm = reactive({ username: '', account: '', password: '' });
const message = ref('');
const meta = ref({ dbMode: 'unconfigured' });
const view = ref('dashboard');
const genealogies = ref([]);
const activeId = ref(null);
const dashboard = ref({ stats: {}, relations: {}, generations: [], recent: [] });
const members = ref([]);
const memberTotal = ref(0);
const memberPage = ref(1);
const keyword = ref('');
const showGenealogyModal = ref(false);
const genealogyForm = reactive({ id: null, name: '', surname: '', revision_time: '' });
const memberForm = reactive(emptyMember());
const memberRelations = ref({ parents: [], children: [], spouses: [] });
const relationForm = reactive({ otherId: null, mode: 'parent', role: 'father' });
const marriageForm = reactive({ otherId: null, married_year: null, ended_year: null });
const graphMembers = ref([]);
const graphMarriages = ref([]);
const relations = ref([]);
const graphRootId = ref(null);
const graphDepth = ref(3);
const graphKeyword = ref('');
const rootOptions = ref([]);
const queryKeyword = ref('');
const queryOptions = ref([]);
const queryMemberId = ref(null);
const ancestorTree = ref(null);
const kinshipForm = reactive({ fromId: null, toId: null });
const kinshipResult = ref(null);
const kinshipFromKeyword = ref('');
const kinshipToKeyword = ref('');
const kinshipFromOptions = ref([]);
const kinshipToOptions = ref([]);
const collaborators = ref([]);
const inviteEmail = ref('');

let memberTimer;
let rootTimer;
let queryTimer;
let kinshipFromTimer;
let kinshipToTimer;

const navItems = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, needGenealogy: false },
  { key: 'members', label: '成员管理', icon: Users, needGenealogy: true },
  { key: 'tree', label: '树形预览', icon: GitFork, needGenealogy: true },
  { key: 'ancestors', label: '祖先查询', icon: Network, needGenealogy: true },
  { key: 'kinship', label: '亲缘查询', icon: Route, needGenealogy: true },
  { key: 'collaboration', label: '协作邀请', icon: UserPlus, needGenealogy: true }
];

const activeGenealogy = computed(() => genealogies.value.find((item) => Number(item.id) === Number(activeId.value)));
const dbModeText = computed(() => meta.value.dbMode === 'postgres' ? 'PostgreSQL 已连接' : '等待 PostgreSQL');
const pageTitle = computed(() => activeGenealogy.value ? `${activeGenealogy.value.surname}氏 · ${activeGenealogy.value.name}` : '族谱总览');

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
  ancestorTree.value = null;
  kinshipResult.value = null;
  kinshipFromKeyword.value = '';
  kinshipToKeyword.value = '';
  kinshipForm.fromId = null;
  kinshipForm.toId = null;
  if (switchView) view.value = 'dashboard';
  await Promise.all([
    loadDashboard(),
    loadMembers(),
    loadRootOptions(),
    loadQueryOptions(),
    loadCollaborators(),
    loadKinshipFromOptions(),
    loadKinshipToOptions()
  ]);
}

async function openView(next) {
  view.value = next;
  if (next === 'tree') await reloadGraph();
  if (next === 'collaboration') await loadCollaborators();
  if (next === 'dashboard') await loadDashboard();
  if (next === 'kinship') {
    await Promise.all([loadKinshipFromOptions(), loadKinshipToOptions()]);
  }
}

async function loadDashboard() {
  if (!activeId.value) return;
  await guard(async () => { dashboard.value = await request(`/genealogies/${activeId.value}/dashboard`); });
}

async function loadMembers() {
  if (!activeId.value) return;
  await guard(async () => {
    const data = await request(`/genealogies/${activeId.value}/members?page=${memberPage.value}&pageSize=${pageSize}&q=${encodeURIComponent(keyword.value)}`);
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

function emptyMember() {
  return { id: null, name: '', gender: 'M', birth_year: null, death_year: null, generation: 1, biography: '' };
}

function resetMemberForm() {
  Object.assign(memberForm, emptyMember());
  memberRelations.value = { parents: [], children: [], spouses: [] };
}

async function editMember(member) {
  Object.assign(memberForm, member);
  await loadMemberRelations();
}

async function saveMember() {
  await guard(async () => {
    const path = memberForm.id ? `/members/${memberForm.id}` : `/genealogies/${activeId.value}/members`;
    const saved = await request(path, { method: memberForm.id ? 'PUT' : 'POST', body: JSON.stringify(memberForm) });
    Object.assign(memberForm, saved);
    await Promise.all([loadMembers(), loadGenealogies(), loadDashboard()]);
    await loadMemberRelations();
  });
}

async function deleteMember() {
  if (!memberForm.id || !confirm('确定删除该成员？相关关系会受数据库约束影响。')) return;
  await guard(async () => {
    await request(`/members/${memberForm.id}`, { method: 'DELETE' });
    resetMemberForm();
    await Promise.all([loadMembers(), loadGenealogies(), loadDashboard()]);
  });
}

async function loadMemberRelations() {
  if (!memberForm.id) return;
  await guard(async () => { memberRelations.value = await request(`/members/${memberForm.id}/relations`); });
}

async function addParentChild() {
  await guard(async () => {
    const payload = relationForm.mode === 'parent'
      ? { parent_id: relationForm.otherId, child_id: memberForm.id, parent_role: relationForm.role }
      : { parent_id: memberForm.id, child_id: relationForm.otherId, parent_role: relationForm.role };
    await request(`/genealogies/${activeId.value}/relations/parent-child`, { method: 'POST', body: JSON.stringify(payload) });
    relationForm.otherId = null;
    await Promise.all([loadMemberRelations(), loadDashboard()]);
  });
}

async function removeParentChild(id) {
  await guard(async () => {
    await request(`/relations/parent-child/${id}`, { method: 'DELETE' });
    await Promise.all([loadMemberRelations(), loadDashboard()]);
  });
}

async function addMarriage() {
  await guard(async () => {
    await request(`/genealogies/${activeId.value}/relations/marriage`, {
      method: 'POST',
      body: JSON.stringify({ spouse1_id: memberForm.id, spouse2_id: marriageForm.otherId, married_year: marriageForm.married_year, ended_year: marriageForm.ended_year })
    });
    Object.assign(marriageForm, { otherId: null, married_year: null, ended_year: null });
    await Promise.all([loadMemberRelations(), loadDashboard()]);
  });
}

async function removeMarriage(id) {
  await guard(async () => {
    await request(`/relations/marriage/${id}`, { method: 'DELETE' });
    await Promise.all([loadMemberRelations(), loadDashboard()]);
  });
}

function openGenealogyModal(item = null) {
  Object.assign(genealogyForm, item ? {
    id: item.id,
    name: item.name,
    surname: item.surname,
    revision_time: item.revision_time ? String(item.revision_time).slice(0, 10) : ''
  } : { id: null, name: '', surname: '', revision_time: '' });
  showGenealogyModal.value = true;
}

async function saveGenealogy() {
  await guard(async () => {
    const path = genealogyForm.id ? `/genealogies/${genealogyForm.id}` : '/genealogies';
    const item = await request(path, { method: genealogyForm.id ? 'PUT' : 'POST', body: JSON.stringify(genealogyForm) });
    showGenealogyModal.value = false;
    await loadGenealogies();
    await selectGenealogy(item.id);
  });
}

async function deleteGenealogy() {
  if (!confirm('确定删除该族谱及其所有成员和关系？')) return;
  await guard(async () => {
    await request(`/genealogies/${genealogyForm.id}`, { method: 'DELETE' });
    showGenealogyModal.value = false;
    activeId.value = null;
    await loadGenealogies();
  });
}

async function loadRootOptions() {
  if (!activeId.value) return;
  const data = await request(`/genealogies/${activeId.value}/members?page=1&pageSize=30&q=${encodeURIComponent(graphKeyword.value)}`);
  rootOptions.value = data.items;
  if (data.items.length && !data.items.some(item => item.id === graphRootId.value)) {
    graphRootId.value = data.items[0].id;
  } else if (!data.items.length) {
    graphRootId.value = null;
  }
}

function debouncedRootSearch() {
  clearTimeout(rootTimer);
  rootTimer = setTimeout(loadRootOptions, 250);
}

async function reloadGraph() {
  if (!activeId.value) return;
  await loadRootOptions();
  await guard(async () => {
    const data = await request(`/genealogies/${activeId.value}/graph?rootId=${graphRootId.value || ''}&depth=${graphDepth.value}&limit=500`);
    graphRootId.value = data.rootId;
    graphMembers.value = data.members;
    relations.value = data.parentChildRelations;
    graphMarriages.value = data.marriages || [];
  });
}

async function loadQueryOptions() {
  if (!activeId.value) return;
  const data = await request(`/genealogies/${activeId.value}/members?page=1&pageSize=30&q=${encodeURIComponent(queryKeyword.value)}`);
  queryOptions.value = data.items;
  if (data.items.length && !data.items.some(item => item.id === queryMemberId.value)) {
    queryMemberId.value = data.items[0].id;
  } else if (!data.items.length) {
    queryMemberId.value = null;
  }
}

function debouncedQuerySearch() {
  clearTimeout(queryTimer);
  queryTimer = setTimeout(loadQueryOptions, 250);
}

async function loadAncestors() {
  await guard(async () => {
    const data = await request(`/queries/ancestors?genealogyId=${activeId.value}&memberId=${queryMemberId.value}`);
    ancestorTree.value = buildAncestorTree(data.root, data.members, data.parentChildRelations);
  });
}

function buildAncestorTree(root, ancestors, parentChildRelations) {
  if (!root) return null;
  const byId = new Map([root, ...ancestors].map((m) => [Number(m.id), { ...m, parents: [] }]));
  parentChildRelations.forEach((r) => {
    const child = byId.get(Number(r.child_id));
    const parent = byId.get(Number(r.parent_id));
    if (child && parent && !child.parents.some((item) => Number(item.id) === Number(parent.id))) {
      child.parents.push({ ...parent, relationRole: r.parent_role });
    }
  });
  return byId.get(Number(root.id));
}

async function loadKinship() {
  await guard(async () => {
    kinshipResult.value = await request(`/queries/kinship?genealogyId=${activeId.value}&fromId=${kinshipForm.fromId}&toId=${kinshipForm.toId}`);
  });
}

async function loadKinshipFromOptions() {
  if (!activeId.value) return;
  const data = await request(`/genealogies/${activeId.value}/members?page=1&pageSize=30&q=${encodeURIComponent(kinshipFromKeyword.value)}`);
  kinshipFromOptions.value = data.items;
  if (data.items.length && !data.items.some(item => item.id === kinshipForm.fromId)) {
    kinshipForm.fromId = data.items[0].id;
  }
}

function debouncedKinshipFromSearch() {
  clearTimeout(kinshipFromTimer);
  kinshipFromTimer = setTimeout(loadKinshipFromOptions, 250);
}

async function loadKinshipToOptions() {
  if (!activeId.value) return;
  const data = await request(`/genealogies/${activeId.value}/members?page=1&pageSize=30&q=${encodeURIComponent(kinshipToKeyword.value)}`);
  kinshipToOptions.value = data.items;
  if (data.items.length && !data.items.some(item => item.id === kinshipForm.toId)) {
    kinshipForm.toId = data.items[0].id;
  }
}

function debouncedKinshipToSearch() {
  clearTimeout(kinshipToTimer);
  kinshipToTimer = setTimeout(loadKinshipToOptions, 250);
}

async function loadCollaborators() {
  if (!activeId.value) return;
  await guard(async () => { collaborators.value = await request(`/genealogies/${activeId.value}/collaborators`); });
}

async function inviteCollaborator() {
  await guard(async () => {
    await request(`/genealogies/${activeId.value}/collaborators`, { method: 'POST', body: JSON.stringify({ email: inviteEmail.value }) });
    inviteEmail.value = '';
    await loadCollaborators();
  });
}

async function removeCollaborator(userId) {
  await guard(async () => {
    await request(`/genealogies/${activeId.value}/collaborators/${userId}`, { method: 'DELETE' });
    await loadCollaborators();
  });
}

function genderText(value) {
  return ({ M: '男', F: '女', O: '其他' })[value] || '未知';
}

function roleText(value) {
  return ({ father: '父亲', mother: '母亲', parent: '父母' })[value] || '父母';
}

function edgeText(edge) {
  if (edge.type === 'marriage') return '婚姻关系';
  if (edge.direction === 'parent-to-child') return `${roleText(edge.parent_role)} → 子女`;
  return `子女 → ${roleText(edge.parent_role)}`;
}

function genderTotal() {
  const stats = dashboard.value.stats || {};
  return Math.max(1, Number(stats.total || 0));
}

function genderPercent(key) {
  const stats = dashboard.value.stats || {};
  const value = Number(stats[key] || 0);
  return `${Math.round((value / genderTotal()) * 100)}%`;
}

function genderWidth(key) {
  return genderPercent(key);
}

function generationWidth(value) {
  const max = Math.max(...dashboard.value.generations.map((item) => Number(item.total)), 1);
  return `${Math.max(3, Math.round((Number(value) / max) * 100))}%`;
}
</script>
