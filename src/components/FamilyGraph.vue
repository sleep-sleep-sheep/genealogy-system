<template>
  <div class="rounded-2xl border border-stone-200 bg-[#fbfaf4]">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-4 py-3">
      <div class="text-sm text-stone-500">
        {{ members.length ? `节点 ${members.length} 个，关系 ${relations.length} 条` : '请选择根成员生成亲缘树' }}
      </div>
      <div class="flex gap-2">
        <button class="btn-soft h-8 px-3" @click="zoomOut">缩小</button>
        <button class="btn-soft h-8 px-3" @click="resetZoom">{{ Math.round(zoom * 100) }}%</button>
        <button class="btn-soft h-8 px-3" @click="zoomIn">放大</button>
      </div>
    </div>

    <div ref="viewport" class="h-[680px] overflow-auto p-6">
      <div v-if="!members.length" class="grid h-96 place-items-center text-stone-500">
        暂无可展示节点
      </div>
      <div v-else class="relative" :style="{ width: `${layout.width * zoom}px`, height: `${layout.height * zoom}px` }">
        <div class="absolute left-0 top-0 origin-top-left" :style="{ width: `${layout.width}px`, height: `${layout.height}px`, transform: `scale(${zoom})` }">
          <svg class="absolute inset-0" :width="layout.width" :height="layout.height">
            <path
              v-for="edge in layout.edges"
              :key="edge.key"
              :d="edge.path"
              fill="none"
              stroke="#8f6a2a"
              stroke-width="2.2"
              stroke-linecap="round"
              opacity="0.78"
            />
          </svg>

          <article
            v-for="node in layout.nodes"
            :key="node.id"
            class="absolute w-44 rounded-xl border bg-white p-3 shadow-lg shadow-stone-900/10"
            :class="node.gender === 'F' ? 'border-rose-200' : node.gender === 'M' ? 'border-blue-200' : 'border-amber-200'"
            :style="{ left: `${node.x - 88}px`, top: `${node.y}px` }"
          >
            <div class="flex items-center justify-between gap-2">
              <strong class="truncate text-base font-black text-ink">{{ node.name }}</strong>
              <span class="shrink-0 rounded-full px-2 py-0.5 text-xs font-bold" :class="badgeClass(node.gender)">
                {{ genderText(node.gender) }}
              </span>
            </div>
            <p class="mt-1 text-xs text-stone-500">#{{ node.id }} · 第 {{ node.generation }} 代</p>
            <p class="mt-2 text-xs leading-5 text-stone-600">{{ node.birth_year || '生年未详' }}</p>
          </article>

          <div
            v-for="level in layout.levels"
            :key="level.depth"
            class="absolute left-0 flex items-center gap-3 text-xs font-bold text-stone-400"
            :style="{ top: `${level.y - 26}px`, width: `${layout.width}px` }"
          >
            <span class="rounded-full bg-white px-3 py-1 shadow-sm">第 {{ level.depth + 1 }} 层</span>
            <span class="h-px flex-1 bg-stone-200"></span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';

const props = defineProps({
  members: { type: Array, default: () => [] },
  relations: { type: Array, default: () => [] },
  rootId: { type: [Number, String, null], default: null }
});

const zoom = ref(0.9);
const cardWidth = 176;
const cardHeight = 98;
const xGap = 28;
const yGap = 36;
const levelGap = 64;

const layout = computed(() => {
  const byId = new Map(props.members.map((m) => [Number(m.id), { ...m, children: [], depth: null }]));
  props.relations.forEach((r) => {
    const parent = byId.get(Number(r.parent_id));
    const child = byId.get(Number(r.child_id));
    if (parent && child && !parent.children.some((item) => Number(item.id) === Number(child.id))) parent.children.push(child);
  });

  const root = byId.get(Number(props.rootId)) || [...byId.values()].sort((a, b) => a.generation - b.generation || a.id - b.id)[0];
  if (!root) return { width: 980, height: 460, nodes: [], edges: [], levels: [] };

  const queue = [root];
  root.depth = 0;
  const visited = new Set([Number(root.id)]);
  while (queue.length) {
    const node = queue.shift();
    node.children.sort((a, b) => a.generation - b.generation || a.id - b.id);
    node.children.forEach((child) => {
      if (!visited.has(Number(child.id))) {
        child.depth = node.depth + 1;
        visited.add(Number(child.id));
        queue.push(child);
      }
    });
  }

  const nodes = [...byId.values()].filter((node) => node.depth !== null);
  const grouped = new Map();
  nodes.forEach((node) => {
    if (!grouped.has(node.depth)) grouped.set(node.depth, []);
    grouped.get(node.depth).push(node);
  });

  const maxCount = Math.max(...[...grouped.values()].map((items) => items.length), 1);
  const columns = Math.min(14, Math.max(4, Math.ceil(Math.sqrt(maxCount) * 1.8)));
  const width = Math.max(980, 80 + columns * cardWidth + (columns - 1) * xGap);
  let cursorY = 44;
  const levels = [];

  [...grouped.entries()].sort(([a], [b]) => a - b).forEach(([depth, items]) => {
    items.sort((a, b) => a.generation - b.generation || a.id - b.id);
    const rows = Math.ceil(items.length / columns);
    levels.push({ depth, y: cursorY });
    items.forEach((node, index) => {
      const row = Math.floor(index / columns);
      const col = index % columns;
      const countInRow = Math.min(columns, items.length - row * columns);
      const rowWidth = countInRow * cardWidth + (countInRow - 1) * xGap;
      const startX = (width - rowWidth) / 2;
      node.x = startX + col * (cardWidth + xGap) + cardWidth / 2;
      node.y = cursorY + row * (cardHeight + yGap);
    });
    cursorY += rows * (cardHeight + yGap) + levelGap;
  });

  const edges = [];
  props.relations.forEach((r) => {
    const parent = byId.get(Number(r.parent_id));
    const child = byId.get(Number(r.child_id));
    if (!parent || !child || parent.depth === null || child.depth === null) return;
    const startX = parent.x;
    const startY = parent.y + cardHeight;
    const endX = child.x;
    const endY = child.y;
    const midY = startY + Math.max(24, (endY - startY) / 2);
    edges.push({
      key: r.id,
      path: `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`
    });
  });

  return { width, height: Math.max(460, cursorY + 20), nodes, edges, levels };
});

function zoomIn() {
  zoom.value = Math.min(1.8, Number((zoom.value + 0.1).toFixed(2)));
}

function zoomOut() {
  zoom.value = Math.max(0.35, Number((zoom.value - 0.1).toFixed(2)));
}

function resetZoom() {
  zoom.value = 0.9;
}

function genderText(value) {
  return ({ M: '男', F: '女', O: '其他' })[value] || '未知';
}

function badgeClass(value) {
  return {
    M: 'bg-blue-50 text-blue-700',
    F: 'bg-rose-50 text-rose-700',
    O: 'bg-amber-50 text-amber-700'
  }[value] || 'bg-stone-100 text-stone-600';
}
</script>
