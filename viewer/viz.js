// 看图页：一棵可以钻进去的树（旭日图）。
//
// 为什么只有树、没有"关系图"：881 个概念、出度最多 2、最大入度 12——
// 度数分布是平的，力导向在这种图上拉不出层次（第 84/87 轮的实测）。
// 而包里真实存在的层次是：类型 → 主题 → 条目。树把它画出来，就够了。
//
// 交互：点类型/主题钻进去，点条目看详情，输入搜索高亮。
;(function () {
  'use strict'

  // 信任层的中文说法与 /scribe lint 输出一致：同一件事，不要两套词。
  const STATUS_LABEL = { stable: '稳定', draft: '草稿', deprecated: '已弃用' };
  const TIER_LABEL = { 'human-reviewed': '人确认', 'machine-confirmed': '机器确认', unverified: '未核实' };

  // 主题：嵌入或手动传 ?theme=dark 时跟随；否则由设计令牌的 prefers-color-scheme 决定
  const themeParam = new URLSearchParams(location.search).get('theme');
  if (themeParam === 'dark' || themeParam === 'light') document.body.dataset.theme = themeParam;

  const bundle = window.BUNDLE;
  const bundleName = window.BUNDLE_NAME || 'bundle';
  document.title = `${bundleName} — OKF Viewer`;
  document.getElementById('bundle-name').textContent = bundleName;

  const leaves = bundle.nodes.map((n) => n.data);
  const nodeIndex = {};
  for (const n of bundle.nodes) nodeIndex[n.data.id] = n.data;

  // 反向链接：详情面板里的"被引用"
  const backlinks = {};
  for (const edge of bundle.edges) {
    const { source, target } = edge.data;
    (backlinks[target] ||= []).push(source);
  }

  // 类型下拉：和点扇区是同一件事（都是"钻进去"）
  const typeSelect = document.getElementById('filter-type');
  const typeCounts = new Map();
  for (const d of leaves) typeCounts.set(d.type, (typeCounts.get(d.type) || 0) + 1);
  const typeOrder = [...typeCounts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  for (const [t] of typeOrder) {
    const opt = document.createElement('option');
    opt.value = t;
    opt.textContent = `${t} (${typeCounts.get(t)})`;
    typeSelect.appendChild(opt);
  }

  // ---- 状态：当前钻到哪一层 ----
  const state = { type: null, tag: null, q: '' };

  const tagKeyOf = (d) => `${d.type}\u0000${(d.tags && d.tags[0]) || '未分类'}`;
  const tagNameOf = (d) => String((d.tags && d.tags[0]) || '未分类');

  function visibleLeaves() {
    let list = leaves;
    if (state.tag) return list.filter((d) => tagKeyOf(d) === state.tag);
    if (state.type) list = list.filter((d) => d.type === state.type);
    return list;
  }

  // ---- 画布 ----
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const C = 500; // viewBox 1000×1000 的中心
  const host = document.getElementById('tree');
  const tip = document.getElementById('tip');
  const crumbsEl = document.getElementById('crumbs');

  const polar = (r, a) => [C + r * Math.cos(a), C + r * Math.sin(a)];

  function el(name, attrs, text) {
    const node = document.createElementNS(SVG_NS, name);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, String(v));
    if (text != null) node.textContent = text;
    return node;
  }

  // 一段圆环
  function sectorPath(r0, r1, a0, a1) {
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = polar(r1, a0);
    const [x1, y1] = polar(r1, a1);
    const [x2, y2] = polar(r0, a1);
    const [x3, y3] = polar(r0, a0);
    return [
      `M${x0.toFixed(2)},${y0.toFixed(2)}`,
      `A${r1},${r1} 0 ${large} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`,
      `L${x2.toFixed(2)},${y2.toFixed(2)}`,
      `A${r0},${r0} 0 ${large} 0 ${x3.toFixed(2)},${y3.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  // 沿弧放文字：先归一化到 (-180,180]，再翻正，保证不倒着读
  function arcText(x, y, angle, cls, text) {
    let deg = (angle * 180) / Math.PI;
    deg = (((deg % 360) + 540) % 360) - 180;
    if (deg > 90 || deg < -90) deg += 180;
    return el(
      'text',
      { transform: `translate(${x.toFixed(2)},${y.toFixed(2)}) rotate(${deg.toFixed(1)})`, class: cls, 'text-anchor': 'middle', 'dominant-baseline': 'middle' },
      text,
    );
  }

  function showTip(evt, text) {
    tip.textContent = text;
    tip.hidden = false;
    const box = host.getBoundingClientRect();
    tip.style.left = `${evt.clientX - box.left + 12}px`;
    tip.style.top = `${evt.clientY - box.top + 14}px`;
  }
  function hideTip() {
    tip.hidden = true;
  }

  // ---- 渲染 ----
  function render() {
    if (state.tag) return renderList();
    const list = visibleLeaves();
    const rings = window.OKFTree.buildRings(list);
    host.innerHTML = '';

    const showTypes = !state.type && rings.types.length > 1;
    const showTags = !state.tag && rings.tags.length > 1;
    // 环的半径按"画几层"分配，钻得越深，剩下的环越宽
    const bands = showTypes && showTags ? { type: [92, 214], tag: [224, 344], tick: [354, 372] }
      : showTags ? { tag: [96, 300], tick: [312, 340] }
      : { tick: [140, 360] };
    const hole = showTypes ? 74 : 60;

    const svg = el('svg', { viewBox: '0 0 1000 1000', class: 'tree-svg', role: 'img' });
    svg.appendChild(el('title', {}, `${bundleName}：类型 → 主题 → 条目`));

    const q = state.q.toLowerCase();
    const hit = (d) => !q || `${d.label} ${d.id} ${(d.tags || []).join(' ')} ${d.type}`.toLowerCase().includes(q);

    if (showTypes) {
      const layer = el('g', { class: 'layer-type' });
      for (const t of rings.types) {
        const p = el('path', {
          d: sectorPath(bands.type[0], bands.type[1], t.angle, t.angle + t.span),
          fill: t.color || '#94a3b8',
          'fill-opacity': 0.18,
          stroke: '#ffffff',
          'stroke-width': 1.5,
          class: 'sector type',
        });
        p.addEventListener('click', () => drill('type', t.key));
        p.addEventListener('mousemove', (e) => showTip(e, `${t.label} · ${t.count}`));
        p.addEventListener('mouseleave', hideTip);
        layer.appendChild(p);
        if (t.span * 150 > 44) {
          const mid = t.angle + t.span / 2;
          const [x, y] = polar((bands.type[0] + bands.type[1]) / 2, mid);
          layer.appendChild(arcText(x, y, mid, 'tree-label type-label', `${t.label} ${t.count}`));
        }
      }
      svg.appendChild(layer);
    }

    if (showTags) {
      const layer = el('g', { class: 'layer-tag' });
      for (const g of rings.tags) {
        const p = el('path', {
          d: sectorPath(bands.tag[0], bands.tag[1], g.angle, g.angle + g.span),
          fill: g.color || '#94a3b8',
          'fill-opacity': g.index % 2 ? 0.42 : 0.16,
          stroke: '#ffffff',
          'stroke-width': 1,
          class: 'sector tag',
        });
        p.addEventListener('click', () => drill('tag', g.key));
        p.addEventListener('mousemove', (e) => showTip(e, `${g.type} › ${g.label} · ${g.count}`));
        p.addEventListener('mouseleave', hideTip);
        layer.appendChild(p);
        if (g.span * 280 > 52) {
          const mid = g.angle + g.span / 2;
          const [x, y] = polar((bands.tag[0] + bands.tag[1]) / 2, mid);
          layer.appendChild(arcText(x, y, mid, 'tree-label tag-label', `${g.label} ${g.count}`));
        }
      }
      svg.appendChild(layer);
    }

    // 叶子：外圈一根短线。名字不写在环上——881 个标题排成一圈，每个不到 3px，
    // 写了也读不出来；指到哪条看哪儿（悬停提示），点进去看详情。
    const leafLayer = el('g', { class: 'layer-leaf' });
    for (const d of rings.leaves) {
      const isHit = hit(d);
      const [x0, y0] = polar(bands.tick[0], d.angle);
      const [x1, y1] = polar(bands.tick[1], d.angle);
      const tick = el('line', {
        x1: x0.toFixed(2), y1: y0.toFixed(2), x2: x1.toFixed(2), y2: y1.toFixed(2),
        stroke: d.color || '#94a3b8',
        class: `leaf-tick${isHit ? '' : ' dim'}`,
      });
      tick.addEventListener('click', () => showDetail(d.id));
      tick.addEventListener('mousemove', (e) => showTip(e, d.label));
      tick.addEventListener('mouseleave', hideTip);
      leafLayer.appendChild(tick);
    }
    svg.appendChild(leafLayer);

    // 中心：当前层的名字和条数；点一下退一层
    const label = state.tag
      ? state.tag.split('\u0000')[1]
      : state.type || bundleName;
    const root = el('g', { class: 'layer-root' });
    const disc = el('circle', { cx: C, cy: C, r: hole, class: 'root-disc' });
    disc.addEventListener('click', () => up());
    disc.addEventListener('mousemove', (e) => showTip(e, state.type || state.tag ? '返回上一层' : `${bundleName} · ${rings.total}`));
    disc.addEventListener('mouseleave', hideTip);
    root.appendChild(disc);
    root.appendChild(el('text', { x: C, y: C - 4, class: 'root-count', 'text-anchor': 'middle' }, String(rings.total)));
    root.appendChild(el('text', { x: C, y: C + 14, class: 'root-name', 'text-anchor': 'middle' }, label));
    svg.appendChild(root);

    host.appendChild(svg);

    updateCrumbs(rings.total);
    updateHitCount(rings.leaves.filter(hit).length, rings.total);
  }

  // 面包屑：知道自己在哪里，也能一步退回去
  function updateCrumbs(total) {
    crumbsEl.innerHTML = '';
    const crumb = (text, onClick, last) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `crumb${last ? ' last' : ''}`;
      b.textContent = text;
      if (onClick) b.addEventListener('click', onClick);
      crumbsEl.appendChild(b);
      if (!last) {
        const sep = document.createElement('span');
        sep.className = 'crumb-sep';
        sep.textContent = '›';
        crumbsEl.appendChild(sep);
      }
    };
    crumb(`${bundleName} (${leaves.length})`, () => {
      state.type = null;
      state.tag = null;
      syncSelect();
      render();
    }, !state.type && !state.tag);
    if (state.type) {
      const count = leaves.filter((d) => d.type === state.type).length;
      crumb(`${state.type} (${count})`, () => {
        state.tag = null;
        render();
      }, !state.tag);
    }
    if (state.tag) {
      crumb(`${state.tag.split('\u0000')[1]} (${total})`, null, true);
    }
  }

  function updateHitCount(hits, total) {
    document.getElementById('hit-count').textContent = state.q ? `${hits} / ${total}` : '';
  }

  // ---- 主题层：列表 ----
  // 一个主题下常有几十上百条，环上放不下能读的标题（圆周长除以条数不到 10px）。
  // 这一层要的是"读"，不是"看比例"，所以直接给一张按标题排的列表。
  function renderList() {
    const list = visibleLeaves()
      .slice()
      .sort((a, b) => String(a.label).localeCompare(String(b.label)) || String(a.id).localeCompare(String(b.id)));
    const q = state.q.toLowerCase();
    const match = (d) => !q || `${d.label} ${d.id} ${(d.tags || []).join(' ')} ${d.type}`.toLowerCase().includes(q);

    host.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'leaf-grid';
    for (const d of list) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `chip${match(d) ? '' : ' dim'}`;
      chip.dataset.id = d.id;
      const dot = document.createElement('i');
      dot.className = 'chip-dot';
      dot.style.background = d.color || '#94a3b8';
      const title = document.createElement('span');
      title.className = 'chip-title';
      title.textContent = d.label;
      chip.append(dot, title);
      chip.addEventListener('click', () => {
        wrap.querySelectorAll('.chip.on').forEach((x) => x.classList.remove('on'));
        chip.classList.add('on');
        showDetail(d.id);
      });
      wrap.appendChild(chip);
    }
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'muted';
      empty.textContent = '这一层没有条目。';
      wrap.appendChild(empty);
    }
    host.appendChild(wrap);
    updateCrumbs(list.length);
    updateHitCount(list.filter(match).length, list.length);
  }

  function drill(level, key) {
    if (level === 'type') {
      state.type = key;
      state.tag = null;
    } else if (level === 'tag') {
      state.tag = key;
      state.type = key.split('\u0000')[0];
    }
    syncSelect();
    render();
  }

  function up() {
    if (state.tag) state.tag = null;
    else if (state.type) state.type = null;
    syncSelect();
    render();
  }

  function syncSelect() {
    typeSelect.value = state.type || '';
  }

  document.getElementById('search').addEventListener('input', (e) => {
    state.q = e.target.value.trim();
    render();
  });

  typeSelect.addEventListener('change', (e) => {
    const v = e.target.value;
    if (!v) {
      state.type = null;
      state.tag = null;
      render();
      return;
    }
    drill('type', v);
  });

  document.getElementById('reset').addEventListener('click', () => {
    state.type = null;
    state.tag = null;
    state.q = '';
    document.getElementById('search').value = '';
    syncSelect();
    render();
  });

  function showDetail(conceptId, center = true) {
    const data = nodeIndex[conceptId];
    if (!data) return;
    document.getElementById("detail-empty").hidden = true;
    const content = document.getElementById("detail-content");
    content.hidden = false;

    const chip = document.getElementById("detail-type");
    chip.textContent = data.type;
    chip.style.background = data.color;

    document.getElementById("detail-title").textContent = data.label;
    document.getElementById("detail-id").textContent = conceptId;
    document.getElementById("detail-description").textContent = data.description || "—";

    const resourceEl = document.getElementById("detail-resource");
    resourceEl.innerHTML = "";
    // resource 也来自 frontmatter，和别人写的一样不可信：过一遍协议白名单
    const resource = data.resource && SafeMarkdown.safeHref(data.resource);
    if (resource) {
      const a = document.createElement("a");
      a.href = resource;
      a.textContent = data.resource;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.className = "external";
      resourceEl.appendChild(a);
    } else {
      resourceEl.textContent = data.resource ? String(data.resource) : "—";
    }

    const tagsEl = document.getElementById("detail-tags");
    tagsEl.innerHTML = "";
    if (data.tags && data.tags.length) {
      for (const t of data.tags) {
        const span = document.createElement("span");
        span.className = "tag";
        span.textContent = t;
        tagsEl.appendChild(span);
      }
    } else {
      tagsEl.textContent = "—";
    }

    // OKF signal badges: status, trust tier, staleness.
    const badgesEl = document.getElementById("detail-badges");
    badgesEl.innerHTML = "";
    const status = data.status || "stable";
    badgesEl.appendChild(makeBadge(STATUS_LABEL[status] || status, "status-" + status));
    const tier = data.trust_tier || "unverified";
    badgesEl.appendChild(makeBadge(TIER_LABEL[tier] || tier, "trust-" + tier));
    if (data.stale) {
      const label = data.stale_after ? `已过期（${data.stale_after} 起）` : "已过期";
      badgesEl.appendChild(makeBadge(label, "stale"));
    } else if (data.stale_after) {
      badgesEl.appendChild(makeBadge(`${data.stale_after} 后过期`, "fresh"));
    }

    document.getElementById("detail-generated").textContent = formatActorEvent(data.generated);

    const verifiedEl = document.getElementById("detail-verified");
    const verified = data.verified || [];
    if (verified.length) {
      verifiedEl.textContent = verified.map(formatActorEvent).join("; ");
    } else {
      verifiedEl.textContent = "—";
    }

    const sourcesEl = document.getElementById("detail-sources");
    sourcesEl.innerHTML = "";
    const sources = data.sources || [];
    if (sources.length) {
      const ul = document.createElement("ul");
      ul.className = "sources-list";
      for (const s of sources) {
        const li = document.createElement("li");
        const label = s.title || s.resource || s.id || "source";
        if (s.resource && /^https?:\/\//.test(s.resource)) {
          const a = document.createElement("a");
          a.href = s.resource;
          a.textContent = label;
          a.target = "_blank";
          a.rel = "noopener";
          a.className = "external";
          li.appendChild(a);
        } else {
          li.textContent = s.resource ? `${label} (${s.resource})` : label;
        }
        ul.appendChild(li);
      }
      sourcesEl.appendChild(ul);
    } else {
      sourcesEl.textContent = "—";
    }

    const body = bundle.bodies[conceptId] || "";
    // 唯一一处把正文变成 DOM 的地方：SafeMarkdown 决定了能出现哪些标签和链接。
    const html = SafeMarkdown.render(marked, body);
    const bodyEl = document.getElementById("detail-body");
    bodyEl.innerHTML = html;
    rewriteInternalLinks(bodyEl, conceptId);

    const bl = backlinks[conceptId] || [];
    const blSection = document.getElementById("detail-backlinks");
    const blList = document.getElementById("backlinks-list");
    blList.innerHTML = "";
    if (bl.length) {
      blSection.hidden = false;
      for (const src of bl) {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.textContent = nodeIndex[src]?.label || src;
        a.dataset.target = src;
        a.addEventListener("click", () => showDetail(src));
        li.appendChild(a);
        const muted = document.createElement("span");
        muted.className = "muted";
        muted.textContent = ` (${src})`;
        li.appendChild(muted);
        blList.appendChild(li);
      }
    } else {
      blSection.hidden = true;
    }

    // 树的视图不动：详情面板只负责显示，点哪条不改变树的角度
    void center;
  }

  function makeBadge(text, cls) {
    const span = document.createElement("span");
    span.className = "badge " + cls;
    span.textContent = text;
    return span;
  }

  function formatActorEvent(event) {
    if (!event || !event.by) return "—";
    return event.at ? `${event.by} · ${event.at}` : String(event.by);
  }

  // Resolve a link target to a concept id (OKF v0.3 §6): a leading "/" is the
  // bundle root; any other target is relative to the linking concept.
  function resolveTarget(href, fromId) {
    let path = href.split("#")[0];
    if (!path.endsWith(".md") || /^[a-z][a-z0-9+.-]*:/i.test(path)) return null;
    try {
      path = decodeURIComponent(path);
    } catch (e) {
      return null;
    }
    const parts = path.startsWith("/") ? [] : fromId.split("/").slice(0, -1);
    for (const seg of path.split("/")) {
      if (seg === "" || seg === ".") continue;
      if (seg === "..") {
        if (!parts.length) return null;
        parts.pop();
      } else {
        parts.push(seg);
      }
    }
    return parts.join("/").slice(0, -3);
  }

  function rewriteInternalLinks(root, fromId) {
    root.querySelectorAll("a[href]").forEach((a) => {
      const href = a.getAttribute("href");
      if (!href) return;
      const target = resolveTarget(href, fromId);
      if (target && nodeIndex[target]) {
        a.className = "internal";
        // 不用 javascript:void(0)：那是一个"可执行"的 href，
        // 页面 CSP 允许内联脚本时就等于给自己开了一个口子。
        a.setAttribute("href", "#");
        a.setAttribute("role", "button");
        a.addEventListener("click", (e) => {
          e.preventDefault();
          showDetail(target);
        });
        return;
      }
      a.className = "external";
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener");
    });
  }

  // 默认打开连接最多的那个概念：它就是"这个包在讲什么"的入口。
  const degree = {};
  for (const edge of bundle.edges) {
    const { source, target } = edge.data;
    degree[source] = (degree[source] || 0) + 1;
    degree[target] = (degree[target] || 0) + 1;
  }
  const initial = bundle.nodes.slice().sort((a, b) => (degree[b.data.id] || 0) - (degree[a.data.id] || 0))[0];
  render();
  if (initial) showDetail(initial.data.id, false);
})();
