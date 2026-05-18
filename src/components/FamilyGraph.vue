<template>
  <div class="rounded-lg border border-stone-200 bg-[#fbfaf4]">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-4 py-3">
      <p class="text-sm text-stone-500">
        {{ members.length ? `节点 ${members.length} 个，父母子女关系 ${relations.length} 条` : '请选择根成员生成关系树' }}
      </p>
      <div class="flex gap-2">
        <button class="btn-soft h-8 px-3" @click="zoomOut">缩小</button>
        <button class="btn-soft h-8 px-3" @click="resetZoom">{{ Math.round(zoom * 100) }}%</button>
        <button class="btn-soft h-8 px-3" @click="zoomIn">放大</button>
      </div>
    </div>

    <div class="h-[620px] overflow-auto p-5">
      <div v-if="!members.length" class="grid h-80 place-items-center text-stone-500">暂无可展示节点</div>
      <div v-else class="relative" :style="{ width: `${layout.width * zoom}px`, height: `${layout.height * zoom}px` }">
        <div class="absolute left-0 top-0 origin-top-left" :style="{ width: `${layout.width}px`, height: `${layout.height}px`, transform: `scale(${zoom})` }">
          <svg class="absolute inset-0" :width="layout.width" :height="layout.height">
            <path
              v-for="edge in layout.edges"
              :key="edge.key"
              :d="edge.path"
              fill="none"
              :stroke="edge.color || '#7a6142'"
              :stroke-width="edge.width || 2"
              :stroke-dasharray="edge.dash || 'none'"
              stroke-linecap="round"
            />
          </svg>

          <article
            v-for="node in layout.nodes"
            :key="node.id"
            class="absolute w-44 rounded-lg border bg-white p-3 shadow-lg shadow-stone-900/10"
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
            :style="{ top: `${level.y - 24}px`, width: `${layout.width}px` }"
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
  marriages: { type: Array, default: () => [] },
  rootId: { type: [Number, String, null], default: null }
});

const zoom = ref(0.9);
const cardWidth = 176;
const cardHeight = 98;
const xGap = 28;
const yGap = 34;
const levelGap = 60;

const layout = computed(() => {
  // 1. Build members byId Map
  const byId = new Map(props.members.map((m) => [Number(m.id), { ...m, children: [], depth: null, x: 0, y: 0, positioned: false }]));
  
  // 2. Map marriages
  const spouseOf = new Map();
  props.marriages.forEach((mar) => {
    const s1 = Number(mar.spouse1_id);
    const s2 = Number(mar.spouse2_id);
    spouseOf.set(s1, s2);
    spouseOf.set(s2, s1);
  });

  // 3. Build parent-child relationships
  props.relations.forEach((r) => {
    const parent = byId.get(Number(r.parent_id));
    const child = byId.get(Number(r.child_id));
    if (parent && child) {
      if (!parent.children.some((item) => Number(item.id) === Number(child.id))) {
        parent.children.push(child);
      }
    }
  });

  // 4. Find the root
  const root = byId.get(Number(props.rootId)) || [...byId.values()].sort((a, b) => a.generation - b.generation || a.id - b.id)[0];
  if (!root) return { width: 980, height: 420, nodes: [], edges: [], levels: [] };

  // 5. Assign depth levels (BFS)
  const queue = [root];
  const visited = new Set([Number(root.id)]);
  root.depth = 0;
  
  while (queue.length) {
    const node = queue.shift();
    node.children.sort((a, b) => a.generation - b.generation || a.id - b.id);
    node.children.forEach((child) => {
      if (visited.has(Number(child.id))) return;
      child.depth = node.depth + 1;
      visited.add(Number(child.id));
      queue.push(child);
    });
  }

  // Also assign same depth to spouses
  [...byId.values()].forEach((m) => {
    if (m.depth !== null) {
      const spId = spouseOf.get(Number(m.id));
      const spouse = byId.get(spId);
      if (spouse && spouse.depth === null) {
        spouse.depth = m.depth;
      }
    }
  });

  // 6. Recursive Couple-based Positioning
  const levelRightmostX = new Map();
  const spouseGap = 12; // Gap between husband and wife cards

  function positionSubtree(node, depth) {
    if (node.positioned) return;

    // Check if node has a spouse in our list of members
    const spId = spouseOf.get(Number(node.id));
    const spouse = byId.get(spId);

    if (spouse && !spouse.positioned) {
      // Treat as Couple Unit
      node.depth = depth;
      spouse.depth = depth;
      node.y = 42 + depth * (cardHeight + levelGap);
      spouse.y = node.y;

      // Combine children of both parents
      const childrenMap = new Map();
      node.children.forEach(c => childrenMap.set(c.id, c));
      spouse.children.forEach(c => childrenMap.set(c.id, c));
      const children = [...childrenMap.values()].sort((a, b) => a.generation - b.generation || a.id - b.id);

      if (children.length === 0) {
        // Leaf couple: place at next available X
        const startX = levelRightmostX.get(depth) || 28;
        // Total couple width = cardWidth * 2 + spouseGap
        const coupleWidth = cardWidth * 2 + spouseGap;
        const coupleX = startX + coupleWidth / 2;

        const leftSpouse = node.gender === 'M' ? node : spouse;
        const rightSpouse = node.gender === 'M' ? spouse : node;

        leftSpouse.x = coupleX - cardWidth / 2 - spouseGap / 2;
        rightSpouse.x = coupleX + cardWidth / 2 + spouseGap / 2;
        leftSpouse.parentX = coupleX; // Midpoint for child lines
        rightSpouse.parentX = coupleX;

        node.positioned = true;
        spouse.positioned = true;

        levelRightmostX.set(depth, startX + coupleWidth + xGap);
        return;
      }

      // Couple has children: position all children first recursively
      children.forEach((child) => {
        positionSubtree(child, depth + 1);
      });

      // Center couple above children
      const firstChild = children[0];
      const lastChild = children[children.length - 1];
      // Midpoint of children is centered on their horizontal positions
      const childrenCenter = ((firstChild.parentX || firstChild.x) + (lastChild.parentX || lastChild.x)) / 2;
      let coupleX = childrenCenter;

      const coupleWidth = cardWidth * 2 + spouseGap;
      const minXRequired = (levelRightmostX.get(depth) || 28) + coupleWidth / 2;

      if (coupleX < minXRequired) {
        const shiftAmount = minXRequired - coupleX;
        children.forEach((child) => {
          shiftSubtree(child, shiftAmount);
        });
        coupleX = minXRequired;
      }

      const leftSpouse = node.gender === 'M' ? node : spouse;
      const rightSpouse = node.gender === 'M' ? spouse : node;

      leftSpouse.x = coupleX - cardWidth / 2 - spouseGap / 2;
      rightSpouse.x = coupleX + cardWidth / 2 + spouseGap / 2;
      leftSpouse.parentX = coupleX;
      rightSpouse.parentX = coupleX;

      node.positioned = true;
      spouse.positioned = true;

      levelRightmostX.set(depth, coupleX + coupleWidth / 2 + xGap);

    } else if (!spouse) {
      // Single parent / individual
      node.depth = depth;
      node.y = 42 + depth * (cardHeight + levelGap);

      if (node.children.length === 0) {
        const nextX = (levelRightmostX.get(depth) || 28) + cardWidth / 2;
        node.x = nextX;
        node.parentX = nextX;
        node.positioned = true;
        levelRightmostX.set(depth, nextX + cardWidth / 2 + xGap);
        return;
      }

      node.children.forEach((child) => {
        positionSubtree(child, depth + 1);
      });

      const firstChild = node.children[0];
      const lastChild = node.children[node.children.length - 1];
      const childrenCenter = ((firstChild.parentX || firstChild.x) + (lastChild.parentX || lastChild.x)) / 2;
      let centeredX = childrenCenter;

      const minXRequired = (levelRightmostX.get(depth) || 28) + cardWidth / 2;
      if (centeredX < minXRequired) {
        const shiftAmount = minXRequired - centeredX;
        node.children.forEach((child) => {
          shiftSubtree(child, shiftAmount);
        });
        centeredX = minXRequired;
      }

      node.x = centeredX;
      node.parentX = centeredX;
      node.positioned = true;
      levelRightmostX.set(depth, centeredX + cardWidth / 2 + xGap);
    }
  }

  // Helper to shift a subtree
  function shiftSubtree(node, shiftAmount) {
    const spId = spouseOf.get(Number(node.id));
    const spouse = byId.get(spId);

    node.x += shiftAmount;
    if (node.parentX) node.parentX += shiftAmount;
    
    let currentRight = levelRightmostX.get(node.depth) || 0;
    levelRightmostX.set(node.depth, Math.max(currentRight, node.x + cardWidth / 2 + xGap));

    if (spouse && spouse.positioned && Math.abs(spouse.y - node.y) < 5) {
      spouse.x += shiftAmount;
      if (spouse.parentX) spouse.parentX += shiftAmount;
      levelRightmostX.set(spouse.depth, Math.max(levelRightmostX.get(spouse.depth) || 0, spouse.x + cardWidth / 2 + xGap));
    }

    node.children.forEach((child) => {
      shiftSubtree(child, shiftAmount);
    });
  }

  // Position starting from root
  positionSubtree(root, 0);

  // Gather nodes
  const nodes = [...byId.values()].filter((node) => node.x > 0);

  let maxWidth = 980;
  let maxHeight = 420;
  nodes.forEach((node) => {
    if (node.x + cardWidth / 2 + 72 > maxWidth) {
      maxWidth = node.x + cardWidth / 2 + 72;
    }
    if (node.y + cardHeight + 72 > maxHeight) {
      maxHeight = node.y + cardHeight + 72;
    }
  });

  const depths = [...new Set(nodes.map(n => n.depth))].sort((a, b) => a - b);
  const levels = depths.map(depth => ({
    depth,
    y: 42 + depth * (cardHeight + levelGap)
  }));

  // Build edges
  const edges = [];
  
  // A. Add marriage lines first
  const addedMarriages = new Set();
  props.marriages.forEach((mar) => {
    const s1 = byId.get(Number(mar.spouse1_id));
    const s2 = byId.get(Number(mar.spouse2_id));
    if (s1 && s2 && s1.x > 0 && s2.x > 0) {
      const pairKey = [s1.id, s2.id].sort().join('-');
      if (addedMarriages.has(pairKey)) return;
      addedMarriages.add(pairKey);

      const left = s1.x < s2.x ? s1 : s2;
      const right = s1.x < s2.x ? s2 : s1;

      const startX = left.x + cardWidth / 2;
      const startY = left.y + cardHeight / 2;
      const endX = right.x - cardWidth / 2;
      const endY = right.y + cardHeight / 2;

      edges.push({
        key: `mar-${mar.id}`,
        path: `M ${startX} ${startY} L ${endX} ${endY}`,
        color: '#b53f2f', // cinnabar
        width: 3,
        dash: '4,4'
      });
    }
  });

  // B. Add parent-child orthogonal lines
  const addedParentChild = new Set();
  props.relations.forEach((r) => {
    const parent = byId.get(Number(r.parent_id));
    const child = byId.get(Number(r.child_id));
    if (!parent || !child || parent.x === 0 || child.x === 0) return;

    const startX = parent.parentX || parent.x;
    const startY = parent.y + cardHeight;
    const endX = child.x;
    const endY = child.y;

    const relationKey = `${startX}-${child.id}`;
    if (addedParentChild.has(relationKey)) return;
    addedParentChild.add(relationKey);

    const midY = startY + levelGap / 2;
    edges.push({
      key: `pc-${r.id}`,
      path: `M ${startX} ${startY} L ${startX} ${midY} L ${endX} ${midY} L ${endX} ${endY}`,
      color: '#7a6142',
      width: 2
    });
  });

  return { width: maxWidth, height: maxHeight, nodes, edges, levels };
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
