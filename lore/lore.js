/** 世界观设定集：把 modules.js 的 MODULES 画成页面。加内容请改 modules.js。 */
(function () {
  "use strict";

  const ALL = "全部";
  const state = { category: ALL, query: "", activeId: null };
  const $ = (id) => document.getElementById(id);
  /** 分类去重前的正规化：去掉前后空白，空白归到“未分类” */
  const catOf = (mod) => String(mod.category || "").trim() || "未分类";

  /* ---------- 文字 ---------- */

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /** 跳脱后，认 **强调** 与站内 [文字](#MOD-XX) 连结 */
  const rich = (str) =>
    esc(str)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\((#MOD-[\w-]+)\)/g, '<a href="$2">$1</a>');

  const itemId = (mod, i) => `${mod.id}-${i + 1}`;

  /** 条目的可搜寻文字（含图表内容） */
  function itemText(item) {
    const figs = [...(item.figure ? [item.figure] : []), ...(item.figures || [])];
    return [
      item.title,
      ...(item.text || []),
      ...figs.flatMap((f) => [
        f.title,
        f.caption,
        f.note,
        ...(f.head || []),
        ...(f.rows || []).flat(),
        ...(f.steps || []).flatMap((s) => [s.title, s.text]),
        ...(f.sides || []).flatMap((s) => [s.title, ...(s.points || [])]),
      ]),
      ...(item.related || []).flatMap((r) => [r.book, r.chapter, r.note]),
    ]
      .filter(Boolean)
      .join("\n")
      .replace(/\*\*/g, "")
      .toLowerCase();
  }

  /* ---------- SVG 图 ---------- */

  function box(x, y, w, h, title, sub, cls) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    return (
      `<g class="node ${cls || ""}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>` +
      `<text class="node-title" x="${cx}" y="${sub ? cy - 4 : cy + 5}">${esc(title)}</text>` +
      (sub ? `<text class="node-sub" x="${cx}" y="${cy + 17}">${esc(sub)}</text>` : "") +
      "</g>"
    );
  }

  /** both＝双向虚线（私下换汇） */
  function edge(uid, x1, y1, x2, y2, both) {
    const start = both ? ` marker-start="url(#${uid}-arrow)"` : "";
    return `<line class="edge${both ? " is-dashed" : ""}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${start} marker-end="url(#${uid}-arrow)"/>`;
  }

  const label = (x, y, str, anchor) =>
    `<text class="edge-label" x="${x}" y="${y}" text-anchor="${anchor || "middle"}">${esc(str)}</text>`;

  function svg(uid, w, h, cls, desc, body) {
    return (
      `<svg class="diagram ${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(desc)}">` +
      `<defs><marker id="${uid}-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
      '<path d="M0 0 10 5 0 10z"/></marker></defs>' +
      `${body}</svg>`
    );
  }

  const FLOW_LEGEND =
    '<p class="legend"><span><i class="line"></i>公开流向（单向）</span>' +
    '<span><i class="line is-dashed"></i>私下议价（双向）</span></p>';

  const DIAGRAMS = {
    "gringotts-flow": {
      title: "古灵阁单向兑换与食材供应链流向图",
      render() {
        const desc =
          "麻瓜货币经古灵阁单向兑换，用于采购麻瓜食材，再供应巫师民生市场。另有虚线：巫师货币与麻瓜种或混麻瓜界巫师之间私下议价换汇。";
        // 同一张图的横式（电脑）与直式（手机），由 CSS 择一显示
        const wide = svg(
          "flow-w", 960, 320, "diagram-wide", desc,
          box(10, 40, 185, 84, "麻瓜货币", "由持有者拿来兑换") +
            edge("flow-w", 195, 82, 260, 82) + label(227, 70, "兑换") +
            box(262, 40, 185, 84, "古灵阁", "单向兑换，付出巫师货币", "is-key") +
            edge("flow-w", 447, 82, 512, 82) + label(479, 70, "采购") +
            box(514, 40, 185, 84, "麻瓜食材", "妖精以麻瓜货币购入") +
            edge("flow-w", 699, 82, 764, 82) + label(731, 70, "供货") +
            box(766, 40, 184, 84, "巫师民生市场", "供应链由妖精掌控") +
            '<line class="divider" x1="10" y1="172" x2="950" y2="172"/>' +
            box(120, 210, 220, 78, "巫师货币", "古灵阁不提供反向兑换", "is-private") +
            edge("flow-w", 344, 249, 616, 249, true) +
            label(480, 236, "私下议价换汇") + label(480, 273, "汇率自谈，官方不管") +
            box(620, 210, 220, 78, "麻瓜种／混麻瓜界巫师", "同意后才成交", "is-private")
        );
        const tall = svg(
          "flow-n", 340, 650, "diagram-tall", desc,
          box(50, 8, 240, 68, "麻瓜货币", "由持有者拿来兑换") +
            edge("flow-n", 170, 76, 170, 118) + label(182, 101, "兑换", "start") +
            box(50, 120, 240, 68, "古灵阁", "单向兑换，付出巫师货币", "is-key") +
            edge("flow-n", 170, 188, 170, 230) + label(182, 213, "采购", "start") +
            box(50, 232, 240, 68, "麻瓜食材", "妖精以麻瓜货币购入") +
            edge("flow-n", 170, 300, 170, 342) + label(182, 325, "供货", "start") +
            box(50, 344, 240, 68, "巫师民生市场", "供应链由妖精掌控") +
            '<line class="divider" x1="10" y1="440" x2="330" y2="440"/>' +
            box(50, 466, 240, 62, "巫师货币", "古灵阁不提供反向兑换", "is-private") +
            edge("flow-n", 170, 531, 170, 579, true) + label(182, 560, "私下议价换汇", "start") +
            box(50, 582, 240, 62, "麻瓜种／混麻瓜界巫师", "汇率自谈，官方不管", "is-private")
        );
        return wide + tall + FLOW_LEGEND;
      },
    },

    "money-cycle": {
      title: "资金与物资循环图",
      render() {
        const desc =
          "一、麻瓜货币单向兑换流入古灵阁；二、妖精用麻瓜货币采购麻瓜食材；三、食材供应巫师食材市场；四、巫师付出的加隆回到妖精手中。五、地下管道：一般巫师以巫师货币向麻瓜种或混麻瓜界巫师私下议价，换回麻瓜货币。";
        return (
          svg(
            "cycle", 400, 416, "diagram-cycle", desc,
            '<rect class="zone" x="4" y="4" width="190" height="408" rx="8"/>' +
              '<rect class="zone" x="206" y="4" width="190" height="408" rx="8"/>' +
              '<text class="zone-name" x="99" y="28">麻瓜界一侧</text>' +
              '<text class="zone-name" x="301" y="28">巫师界一侧</text>' +
              box(18, 46, 150, 66, "麻瓜货币", "持有者前往兑换") +
              edge("cycle", 168, 79, 230, 79) + label(199, 70, "① 兑换") +
              box(232, 46, 150, 66, "古灵阁", "妖精经营", "is-key") +
              edge("cycle", 256, 112, 132, 192) + label(172, 142, "② 麻瓜货币采购", "end") +
              box(18, 194, 150, 66, "麻瓜食材", "妖精向麻瓜买入") +
              edge("cycle", 168, 227, 230, 227) + label(199, 218, "③ 供货") +
              box(232, 194, 150, 66, "巫师食材市场", "幕后老板是妖精") +
              edge("cycle", 306, 194, 306, 114) + label(314, 158, "④ 加隆回流", "start") +
              '<line class="divider" x1="14" y1="286" x2="386" y2="286"/>' +
              '<text class="zone-name" x="200" y="312">地下管道（官方不管）</text>' +
              box(18, 328, 150, 66, "换回麻瓜货币", "麻瓜种／混麻瓜界巫师", "is-private") +
              edge("cycle", 171, 361, 229, 361, true) + label(200, 352, "⑤ 议价") +
              box(232, 328, 150, 66, "巫师货币", "想换回麻瓜货币者", "is-private")
          ) + FLOW_LEGEND
        );
      },
    },

    "family-loop": {
      title: "纯血大家族运作与风险结构图",
      render() {
        const desc =
          "地产、经商与店面收租加上防护成本分摊，导向长子继承制与家主握有大头调配权。正常时期由家主照顾全族并挹注菁英；家主缺位时期，在血脉魔法与古老家族契约的压制下，旁系亲属能够合法动用的权限和家族资源非常有限。";
        const wide = svg(
          "fam-w", 960, 270, "diagram-wide", desc,
          box(10, 24, 240, 80, "地产／经商／店面收租", "人口少，多数家族须维持现金流") +
            box(10, 144, 240, 80, "防护成本分摊与魔力分工", "聚居分摊阵法、男前女后分工") +
            '<path class="edge" fill="none" d="M250,64 H285 V124 H332" marker-end="url(#fam-w-arrow)"/>' +
            '<path class="edge" fill="none" d="M250,184 H285 V124"/>' +
            label(308, 112, "促成") +
            box(335, 84, 255, 80, "长子继承制与家主握有大头", "资源集中，绑定财产调配权", "is-key") +
            '<path class="edge" fill="none" d="M590,124 H635 V64 H677" marker-end="url(#fam-w-arrow)"/>' +
            '<path class="edge is-dashed" fill="none" d="M590,124 H635 V184 H677" marker-end="url(#fam-w-arrow)"/>' +
            label(656, 52, "正常") +
            label(656, 172, "缺位") +
            box(680, 24, 270, 80, "正常时期：发放月例与挹注菁英", "照顾全族，培养有生力量") +
            box(680, 144, 270, 80, "家主缺位时期", "旁系仅能合法动用非常有限的资源", "is-private")
        );
        const tall = svg(
          "fam-n", 340, 560, "diagram-tall", desc,
          box(25, 8, 290, 68, "地产／经商／店面收租", "人口少，多数家族须维持现金流") +
            label(170, 96, "＋") +
            box(25, 108, 290, 68, "防护成本分摊与魔力分工", "聚居分摊阵法、男前女后分工") +
            edge("fam-n", 170, 176, 170, 218) + label(182, 202, "促成", "start") +
            box(25, 220, 290, 68, "长子继承制与家主握有大头", "资源集中，绑定财产调配权", "is-key") +
            edge("fam-n", 170, 288, 170, 330) + label(182, 314, "正常时期", "start") +
            box(25, 332, 290, 68, "发放月例与挹注菁英", "照顾全族，培养有生力量") +
            edge("fam-n", 170, 400, 170, 442, false) + label(182, 426, "若家主缺位（如入狱）", "start") +
            box(25, 444, 290, 68, "旁系权限与资源非常有限", "血脉魔法与古老家族契约压制", "is-private")
        );
        return wide + tall;
      },
    },
    "seized-auction-flow": {
      title: "查扣物资处置与优先购买顺位流程图",
      render() {
        const desc =
          "查扣物资分流：高危品（诅咒物与非法药剂）移交魔法事故管理司销毁；灰区良质魔材进入部内拍卖系统，依顺位 1 现场查获之傲罗小组、顺位 2 具查缉合作关系的研究机构、顺位 3 部内通报清单依序消化。";
        const wide = svg(
          "auc-w", 960, 310, "diagram-wide", desc,
          box(10, 56, 165, 76, "查扣物资分类", "依法查扣之违规物资") +
            '<path class="edge" fill="none" d="M175,94 H210 V52 H247" marker-end="url(#auc-w-arrow)"/>' +
            '<path class="edge" fill="none" d="M175,94 H210 V156 H247" marker-end="url(#auc-w-arrow)"/>' +
            label(228, 42, "高危") +
            label(228, 146, "灰区") +
            box(250, 14, 240, 76, "高危品（诅咒物／非法药剂）", "具明确高度危险性", "is-private") +
            edge("auc-w", 490, 52, 558, 52) + label(524, 42, "移交") +
            box(560, 14, 230, 76, "魔法事故管理司销毁", "统一销毁，不流入市场", "is-private") +
            box(250, 118, 240, 76, "灰区良质魔材", "品质良好、处于法律模糊地带", "is-key") +
            edge("auc-w", 490, 156, 558, 156) + label(524, 146, "变现") +
            box(560, 118, 230, 76, "部内拍卖系统", "依固定阶序进行内部消化", "is-key") +
            '<path class="edge" fill="none" d="M675,194 V212 H155 V228" marker-end="url(#auc-w-arrow)"/>' +
            box(10, 230, 290, 68, "顺位 1：现场查获之傲罗小组", "第一优先购买权") +
            edge("auc-w", 300, 264, 333, 264) +
            box(335, 230, 290, 68, "顺位 2：查缉合作研究机构", "具查缉合作关系者") +
            edge("auc-w", 625, 264, 658, 264) +
            box(660, 230, 290, 68, "顺位 3：部内通报清单", "其余部内合格登记对象")
        );
        const tall = svg(
          "auc-n", 340, 640, "diagram-tall", desc,
          box(25, 8, 290, 64, "查扣物资分类", "依法查扣之违规物资") +
            edge("auc-n", 170, 72, 170, 108) + label(182, 95, "高危品（诅咒物／非法药剂）", "start") +
            box(25, 110, 290, 64, "魔法事故管理司销毁", "统一移交销毁，不流入市场", "is-private") +
            '<line class="divider" x1="25" y1="192" x2="315" y2="192"/>' +
            box(25, 208, 290, 64, "灰区良质魔材", "品质良好、处于法律模糊地带", "is-key") +
            edge("auc-n", 170, 272, 170, 308) + label(182, 295, "进入拍卖变现", "start") +
            box(25, 310, 290, 64, "部内拍卖系统", "固定阶序内部消化", "is-key") +
            edge("auc-n", 170, 374, 170, 404) +
            box(25, 406, 290, 60, "顺位 1：现场查获之傲罗小组", "第一优先购买权") +
            edge("auc-n", 170, 466, 170, 492) +
            box(25, 494, 290, 60, "顺位 2：查缉合作研究机构", "具查缉合作关系者") +
            edge("auc-n", 170, 554, 170, 580) +
            box(25, 582, 290, 54, "顺位 3：部内通报清单", "")
        );
        return wide + tall;
      },
    },
  };

  /* ---------- 图表 ---------- */

  function renderFigure(fig) {
    let body = "";
    if (fig.type === "table") {
      const [first, ...cols] = fig.head;
      body =
        `<table><thead><tr>${fig.head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>` +
        fig.rows
          .map(
            ([name, ...cells]) =>
              `<tr><th scope="row" data-label="${esc(first)}">${esc(name)}</th>` +
              cells.map((c, i) => `<td data-label="${esc(cols[i])}">${rich(c)}</td>`).join("") +
              "</tr>"
          )
          .join("") +
        "</tbody></table>";
    } else if (fig.type === "chain") {
      body =
        '<ol class="chain">' +
        fig.steps.map((s) => `<li><strong>${esc(s.title)}</strong><span>${rich(s.text)}</span></li>`).join("") +
        "</ol>" +
        (fig.note ? `<p class="chain-note">${rich(fig.note)}</p>` : "");
    } else if (fig.type === "compare") {
      body =
        '<div class="compare">' +
        fig.sides
          .map(
            (s) =>
              `<div class="compare-card"><h4>${esc(s.title)}</h4><ul>` +
              (s.points || []).map((p) => `<li>${rich(p)}</li>`).join("") +
              "</ul></div>"
          )
          .join("") +
        "</div>";
    } else if (fig.type === "diagram" && DIAGRAMS[fig.name]) {
      body = DIAGRAMS[fig.name].render();
    } else {
      return "";
    }
    return (
      `<figure class="figure"><p class="figure-title">${esc(fig.title)}</p>${body}` +
      (fig.caption ? `<figcaption>${rich(fig.caption)}</figcaption>` : "") +
      "</figure>"
    );
  }

  /* ---------- 模组详细区 ---------- */

  const chapterHref = (r) =>
    `../#/book/${encodeURIComponent(r.book)}/read/${encodeURIComponent(r.chapter)}`;
  const relatedOf = (item) => (item.related || []).filter((r) => r && r.book && r.chapter);
  /** ch07 → 7；不是这种格式就排到最后 */
  const chapterNo = (id) => {
    const m = /^ch0*(\d+)$/.exec(id || "");
    return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
  };
  const relatedLink = (r) =>
    `<a data-related data-book="${esc(r.book)}" data-chapter="${esc(r.chapter)}" href="${esc(chapterHref(r))}">${esc(r.chapter)}</a>`;

  function renderRelated(item) {
    const rel = relatedOf(item);
    if (!rel.length) return "";
    return (
      '<div class="related"><span class="related-name">正文出处</span><ul>' +
      rel
        .map((r) => `<li>${relatedLink(r)}${r.note ? `<span class="related-note"> — ${esc(r.note)}</span>` : ""}</li>`)
        .join("") +
      "</ul></div>"
    );
  }

  function renderItem(mod, item, i) {
    const head = `<span class="item-no">${i + 1}</span><span class="item-title">${esc(item.title)}</span>`;
    const hasBody = item.text && item.text.length;
    const card = hasBody
      ? `<details class="item" id="${esc(itemId(mod, i))}"${item.open ? " open" : ""}><summary>${head}</summary>` +
        `<div class="item-body">${item.text.map((p) => `<p>${rich(p)}</p>`).join("")}</div></details>`
      : `<div class="item is-outline" id="${esc(itemId(mod, i))}">${head}</div>`;
    const figs = [...(item.figure ? [item.figure] : []), ...(item.figures || [])];
    return card + figs.map(renderFigure).join("");
  }

  /** 模组底部的相关章节：汇总所有条目的出处（同一章只列一次），依书分组 */
  function renderCta(mod) {
    const cta = mod.cta || {};
    const groups = new Map();
    (mod.items || []).forEach((item) =>
      relatedOf(item).forEach((r) => {
        if (!groups.has(r.book)) groups.set(r.book, new Map());
        const chapters = groups.get(r.book);
        if (!chapters.has(r.chapter)) chapters.set(r.chapter, { ...r, notes: [] });
        if (r.note) chapters.get(r.chapter).notes.push({ item: item.title, note: r.note });
      })
    );
    const list = groups.size
      ? [...groups]
          .map(
            ([book, chapters]) =>
              `<div class="cta-group"><h4 data-book-title="${esc(book)}">${esc(book)}</h4><ul>` +
              [...chapters.values()]
                .sort((a, b) => chapterNo(a.chapter) - chapterNo(b.chapter) || String(a.chapter).localeCompare(String(b.chapter)))
                .map(
                  (c) =>
                    `<li>${relatedLink(c)}${c.notes
                      .map((n) => `<span class="related-note"> — ${esc(n.note)}（见〈${esc(n.item)}〉）</span>`)
                      .join("")}</li>`
                )
                .join("") +
              "</ul></div>"
          )
          .join("")
      : '<p class="cta-empty">相关章节整理中。</p>';
    return (
      `<aside class="cta"><p>${esc(cta.title || "想看这些规则如何在剧情中运作？")}</p>` +
      `<div class="cta-related">${list}</div>` +
      `<a class="btn btn-solid" href="${esc(cta.href || "../")}">${esc(cta.label || "前往正文目录选书")}</a></aside>`
    );
  }

  function renderModule(mod, open) {
    const items = mod.items || [];
    const top = DIAGRAMS[mod.diagramType];
    return (
      `<details class="module" id="${esc(mod.id)}"${open ? " open" : ""}>` +
      `<summary><span class="module-meta">${esc(mod.id)}　${esc(catOf(mod))}</span>` +
      `<h3>${esc(mod.title)}</h3></summary><div class="module-body">` +
      (top ? renderFigure({ type: "diagram", title: top.title, name: mod.diagramType }) : "") +
      (items.some((it) => it.text && it.text.length)
        ? '<div class="item-tools"><button type="button" data-toggle="open">全部展开</button>' +
          '<button type="button" data-toggle="close">全部收合</button></div>'
        : "") +
      items.map((it, i) => renderItem(mod, it, i)).join("") +
      (mod.cta || items.some((it) => relatedOf(it).length) ? renderCta(mod) : "") +
      '<div class="module-foot"><button type="button" class="btn" data-back-toc>↑ 回到目录</button></div>' +
      "</div></details>"
    );
  }

  /* ---------- 筛选与目录卡片 ---------- */

  /** 符合搜寻的条目索引 */
  function hits(mod) {
    if (!state.query) return [];
    return (mod.items || []).map((it, i) => (itemText(it).includes(state.query) ? i : -1)).filter((i) => i >= 0);
  }

  function matches(mod) {
    if (state.category !== ALL && catOf(mod) !== state.category) return false;
    if (!state.query) return true;
    const head = `${mod.id}\n${mod.title}\n${catOf(mod)}\n${mod.summary || ""}`.toLowerCase();
    return head.includes(state.query) || hits(mod).length > 0;
  }

  function renderCard(mod) {
    const found = hits(mod);
    return (
      `<article class="card"><button type="button" class="card-main" data-go="${esc(mod.id)}">` +
      `<span class="module-meta">${esc(mod.id)}　${esc(catOf(mod))}</span>` +
      `<span class="card-title">${esc(mod.title)}</span>` +
      `<span class="card-summary">${esc(mod.summary)}</span>` +
      `<span class="card-foot">${(mod.items || []).length} 个条目，展开阅读</span></button>` +
      (found.length
        ? '<ul class="card-hits">' +
          found
            .map((i) => `<li><button type="button" data-go="${esc(itemId(mod, i))}">${i + 1}. ${esc(mod.items[i].title)}</button></li>`)
            .join("") +
          "</ul>"
        : "") +
      "</article>"
    );
  }

  function showModule(modId) {
    state.activeId = modId || null;
    $("details-section").hidden = !state.activeId;
    MODULES.forEach((mod) => {
      const el = $(mod.id);
      if (el) el.hidden = mod.id !== state.activeId;
    });
  }

  function update() {
    const list = MODULES.filter(matches);
    $("cards").innerHTML = list.map(renderCard).join("");
    $("result-count").textContent = list.length
      ? `显示 ${list.length}／${MODULES.length} 个模组`
      : "没有符合条件的模组，请换个关键字或筛选条件。";
    if (state.activeId && !list.some((m) => m.id === state.activeId)) {
      showModule(null);
    }
  }

  function buildChips(boxEl, key, options) {
    boxEl.innerHTML = options
      .map(([value, text]) => `<button type="button" class="chip" data-value="${esc(value)}" aria-pressed="${value === ALL}">${esc(text)}</button>`)
      .join("");
    boxEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      state[key] = btn.dataset.value;
      boxEl.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      update();
    });
  }

  /* ---------- 展开并卷动 ---------- */

  function goTo(id) {
    const el = $(id);
    if (!el) return;
    const modEl = el.closest(".module");
    if (modEl) showModule(modEl.id);
    for (let d = el.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
    history.replaceState(null, "", `#${id}`);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    const focusEl = el.querySelector("summary");
    if (focusEl) focusEl.focus({ preventScroll: true });
  }

  function backToToc() {
    showModule(null);
    history.replaceState(null, "", location.pathname + location.search);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    $("library").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  }

  function openFromHash() {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && $("details").querySelector(`#${CSS.escape(id)}`)) goTo(id);
  }

  /** 连结先显示章节 id；抓到书库资料后补上“第 N 章《标题》”与书名（抓不到就保持原样） */
  async function resolveRelated() {
    const links = [...document.querySelectorAll("[data-related]")];
    const heads = [...document.querySelectorAll("[data-book-title]")];
    if (!links.length && !heads.length) return;
    try {
      const cat = await (await fetch("../books/catalog.json", { cache: "no-cache" })).json();
      const byId = new Map((cat.books || []).map((b) => [b.id, b]));
      heads.forEach((h) => {
        const b = byId.get(h.dataset.bookTitle);
        if (b && b.title) h.textContent = b.title;
      });
      const found = new Map();
      const futureLabels = new Map();
      const loaded = new Set();
      const d = new Date();
      const today = [d.getFullYear(), d.getMonth() + 1, d.getDate()]
        .map((n) => String(n).padStart(2, "0"))
        .join("-");
      await Promise.all(
        [...new Set(links.map((a) => a.dataset.book))].map(async (id) => {
          const entry = byId.get(id);
          if (!entry) return;
          try {
            const bk = await (
              await fetch(`../books/${entry.folder || id}/book.json`, { cache: "no-cache" })
            ).json();
            const list = [...(bk.chapters || [])].sort(
              (a, b) =>
                (a.order || 0) - (b.order || 0) || String(a.id).localeCompare(String(b.id))
            );
            list.forEach((ch, i) => {
              const lab = String(ch.label || "").trim();
              // 未到发布日的当作还没有，不泄漏标题（与阅读器一致）；label 可用来显示「番外 N」
              if (ch.publishDate && ch.publishDate > today) {
                if (lab) futureLabels.set(`${id}/${ch.id}`, lab);
                return;
              }
              found.set(`${id}/${ch.id}`, { n: i + 1, title: ch.title || ch.id, label: lab });
            });
            loaded.add(id);
          } catch (_) {}
        })
      );
      links.forEach((a) => {
        const c = found.get(`${a.dataset.book}/${a.dataset.chapter}`);
        if (c) {
          a.textContent = c.label ? `${c.label}《${c.title}》` : `第 ${c.n} 章《${c.title}》`;
        } else if (loaded.has(a.dataset.book)) {
          // 还没上线的章节不能点：阅读器找不到章节时会跳到第 1 章
          const key = `${a.dataset.book}/${a.dataset.chapter}`;
          const num = /^ch0*(\d+)$/.exec(a.dataset.chapter);
          const name = futureLabels.get(key) || (num ? `第 ${num[1]} 章` : a.dataset.chapter);
          a.textContent = `${name}（尚未发布）`;
          a.removeAttribute("href");
        }
      });
    } catch (_) {}
  }

  /* ---------- 启动 ---------- */

  $("link-contents").href = LINKS.contents;
  $("details").innerHTML = MODULES.map((m) => renderModule(m, false)).join("");
  showModule(null);
  buildChips($("filter-category"), "category", [ALL, ...new Set(MODULES.map(catOf))].map((c) => [c, c]));
  $("search").addEventListener("input", (e) => {
    state.query = e.target.value.trim().toLowerCase();
    update();
  });
  $("cards").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-go]");
    if (btn) goTo(btn.dataset.go);
  });
  $("details").addEventListener("click", (e) => {
    if (e.target.closest("[data-back-toc]")) {
      backToToc();
      return;
    }
    const btn = e.target.closest("[data-toggle]");
    if (!btn) return;
    btn.closest(".module").querySelectorAll("details.item").forEach((d) => {
      d.open = btn.dataset.toggle === "open";
    });
  });
  // 还没填网址的连结（#）先不动作，避免跳回页首
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href="#"]');
    if (a) e.preventDefault();
  });
  window.addEventListener("hashchange", openFromHash);
  update();
  openFromHash();
  resolveRelated();
})();
