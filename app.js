/**
 * =========================================================
 * 多作品閱讀器
 *
 * 資料結構（建議）：
 *   books/catalog.json              → 書庫清單（選書首頁）
 *   books/<book-id>/book.json       → 該書簡介 + 章節目錄
 *   books/<book-id>/cover.jpg       → 可選封面（book.json / catalog 的 cover 欄位）
 *   books/<book-id>/ch01.json       → 章節內文（intro/content/outro）
 *
 * 分部與卷標（可選）：book.json 的 "dividers" 清單。
 *   { "before": "ch13", "kind": "part" }   從 ch13 起為新的一部（名稱依位置自動編號：第一部、第二部…）
 *   { "before": "ch10", "kind": "label", "title": "二年級" }   卷標：插在 ch10 前面的目錄列
 *   有兩部以上時：作品首頁出現可左右滑動的分部卡片，各部的章節目錄分開；
 *   只有一部時照舊（不顯示部名、單一目錄）。章節檔一律放在書資料夾根目錄。
 *
 * 書與章要不要「編號」？
 *   - 書：用英文／拼音 slug 當資料夾名（如 zhou-ming），不要只用 book1、book2
 *     網址較穩定，之後改書名也不必改路徑。
 *   - 章：檔名可用 ch01、ch02 方便排序；真正順序以 book.json 的 order 為準。
 *     每本書各自從第 1 章起算，不必跨書連續編號。
 *
 * 網址：
 *   #/                              書庫
 *   #/book/zhou-ming                作品首頁
 *   #/book/zhou-ming/toc            章節目錄（有兩部以上時，預設為目前／上次讀到的那一部）
 *   #/book/zhou-ming/toc/2          第二部的章節目錄（有兩部以上時）
 *   #/book/zhou-ming/read/ch01      閱讀
 *
 * 【發布日期】未到日的章節靜默隱藏。僅前端判斷。
 * 本地測試：npx serve .
 * =========================================================
 */

(function () {
  "use strict";

  const BOOKS_DIR = "books";
  const CATALOG_URL = `${BOOKS_DIR}/catalog.json`;
  /** 封面網址的查詢參數：每次載入頁面一個值，換了封面重新整理就會拿到新圖（不靠檔名） */
  const COVER_VERSION = String(Date.now());

  const STORAGE = {
    theme: "inkscroll:theme",
    font: "inkscroll:fontSize",
    lastBook: "inkscroll:lastBookId",
    chapterFor: (bookId) => `inkscroll:${bookId}:lastChapterId`,
  };

  const els = {
    bootStatus: document.getElementById("boot-status"),
    siteTitle: document.getElementById("site-title"),
    footerText: document.getElementById("footer-text"),
    btnLibrary: document.getElementById("btn-library"),
    btnNavBook: document.getElementById("btn-nav-book"),
    btnNavToc: document.getElementById("btn-nav-toc"),
    btnSettings: document.getElementById("btn-settings"),
    settingsPanel: document.getElementById("settings-panel"),
    viewLibrary: document.getElementById("view-library"),
    viewHome: document.getElementById("view-home"),
    viewToc: document.getElementById("view-toc"),
    viewReader: document.getElementById("view-reader"),
    libraryTitle: document.getElementById("library-title"),
    librarySubtitle: document.getElementById("library-subtitle"),
    bookGrid: document.getElementById("book-grid"),
    homeCoverWrap: document.getElementById("home-cover-wrap"),
    homeCover: document.getElementById("home-cover"),
    homeTitle: document.getElementById("home-title"),
    homeSubtitle: document.getElementById("home-subtitle"),
    homeAuthor: document.getElementById("home-author"),
    homeTags: document.getElementById("home-tags"),
    homeSynopsis: document.getElementById("home-synopsis"),
    homeStats: document.getElementById("home-stats"),
    btnStartRead: document.getElementById("btn-start-read"),
    btnGoToc: document.getElementById("btn-go-toc"),
    homeParts: document.getElementById("home-parts"),
    partsTrack: document.getElementById("parts-track"),
    partsDots: document.getElementById("parts-dots"),
    btnPartsPrev: document.getElementById("parts-prev"),
    btnPartsNext: document.getElementById("parts-next"),
    btnBackLibrary: document.getElementById("btn-back-library"),
    tocPageKicker: document.getElementById("toc-page-kicker"),
    tocPageTitle: document.getElementById("toc-page-title"),
    tocMeta: document.getElementById("toc-meta"),
    tocList: document.getElementById("toc-list"),
    btnTocBackHome: document.getElementById("btn-toc-back-home"),
    btnReaderToc: document.getElementById("btn-reader-toc"),
    chapterLabel: document.getElementById("chapter-label"),
    chapterTitle: document.getElementById("chapter-title"),
    chapterDate: document.getElementById("chapter-date"),
    pic: document.getElementById("chapter-pic"),
    picImg: document.getElementById("chapter-pic-img"),
    intro: document.getElementById("chapter-intro"),
    introBody: document.getElementById("chapter-intro-body"),
    content: document.getElementById("chapter-content"),
    outro: document.getElementById("chapter-outro"),
    outroBody: document.getElementById("chapter-outro-body"),
    btnPrev: document.getElementById("btn-prev"),
    btnNext: document.getElementById("btn-next"),
    prevTitle: document.getElementById("prev-title"),
    nextTitle: document.getElementById("next-title"),
  };

  /** @type {{ siteTitle?: string, siteSubtitle?: string, footer?: string, books: Array }} */
  let CATALOG = { books: [] };
  /** @type {object|null} */
  let currentBook = null;
  let currentBookId = null;
  let currentChapterId = null;
  let currentView = "library";
  let loadingChapter = false;

  /** bookId → book.json 快取 */
  const bookCache = new Map();
  /** `${bookId}/${chapterId}` → 內文快取 */
  const chapterCache = new Map();

  /* ---------- 工具 ---------- */

  function todayISO() {
    const d = new Date();
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  }

  function isPublished(chapter, today) {
    if (!chapter.publishDate) return true;
    return chapter.publishDate <= today;
  }

  function hasText(value) {
    return typeof value === "string" && value.trim().length > 0;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function textToParagraphs(text) {
    const normalized = String(text || "").replace(/\r\n/g, "\n").trim();
    if (!normalized) return "";
    return normalized
      .split(/\n{2,}/)
      .map((block) => `<p>${escapeHtml(block.trim()).replace(/\n/g, "<br>")}</p>`)
      .join("");
  }

  function formatDateLabel(iso) {
    if (!iso) return "";
    const [y, m, d] = iso.split("-");
    return `發布於 ${y} 年 ${Number(m)} 月 ${Number(d)} 日`;
  }

  function catalogEntry(bookId) {
    return (CATALOG.books || []).find((b) => b.id === bookId) || null;
  }

  function bookFolder(bookId) {
    const entry = catalogEntry(bookId);
    return entry && entry.folder ? entry.folder : bookId;
  }

  /** 封面圖路徑：放在該書資料夾內，欄位 cover 例如 "cover.jpg" */
  function coverUrl(bookId, coverFile) {
    if (!hasText(coverFile)) return "";
    return `${BOOKS_DIR}/${bookFolder(bookId)}/${coverFile}?v=${COVER_VERSION}`;
  }

  function applyCoverImage(imgEl, wrapEl, bookId, coverFile, title) {
    const url = coverUrl(bookId, coverFile);
    if (!url) {
      if (wrapEl) wrapEl.hidden = true;
      if (imgEl) {
        imgEl.removeAttribute("src");
        imgEl.alt = "";
      }
      return;
    }
    if (wrapEl) wrapEl.hidden = false;
    if (imgEl) {
      imgEl.src = url;
      imgEl.alt = title ? `${title} 封面` : "封面";
    }
  }

  function sortedChapters() {
    if (!currentBook || !Array.isArray(currentBook.chapters)) return [];
    return [...currentBook.chapters].sort(
      (a, b) => a.order - b.order || String(a.id).localeCompare(String(b.id))
    );
  }

  function visibleChapters() {
    const today = todayISO();
    return sortedChapters().filter((ch) => isPublished(ch, today));
  }

  /* ---------- 分部與卷標（book.json 的 dividers） ----------
   * dividers: [
   *   { "before": "ch13", "kind": "part", "title": "暗潮", "cover": "partcover-ch13.jpg" },
   *       // 從 ch13 起為新的一部：部號依位置自動編號，title＝可選部名（顯示「第二部 暗潮」），cover 可選
   *   { "before": "ch10", "kind": "label", "title": "二年級" }    // 卷標：插在 ch10 前面
   * ]
   * 分部：第一個分部標記之前的章節屬於「第一部」（隱含）；部內章節序號從 1 重新算。
   * 只有兩部以上才顯示部名。卷標不影響編號。
   * 封面：只有一部時，圖照舊在書名上方（書籍封面）；兩部以上時書名上方不放圖，
   * 改放在各分部卡片頂端——第一部用書籍封面（或自己的 cover），之後各部用標記的 cover。
   */

  const CN_DIGITS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

  /** 1–99 轉中文數字：1→一、10→十、12→十二、20→二十 */
  function cnNum(n) {
    if (n < 10) return CN_DIGITS[n];
    if (n < 100) {
      const tens = Math.floor(n / 10);
      const ones = n % 10;
      return (tens > 1 ? CN_DIGITS[tens] : "") + "十" + (ones ? CN_DIGITS[ones] : "");
    }
    return String(n);
  }

  function partTitle(n) {
    return `第${cnNum(n)}部`;
  }

  /** 書籍封面檔名（book.json 優先，其次 catalog） */
  function bookCoverFile() {
    return (currentBook && currentBook.cover) || (catalogEntry(currentBookId) || {}).cover || "";
  }

  function dividersOf() {
    return currentBook && Array.isArray(currentBook.dividers) ? currentBook.dividers : [];
  }

  /** 是否設定了分部（只要有任一 kind:"part" 標記，就算只有第一部也顯示分部名稱） */
  function hasExplicitParts() {
    return dividersOf().some((d) => d && d.kind === "part");
  }

  /** 全書的分部（依全部章節順序，不看發布日）→ { parts: [{ short, name, title, cover }], partOf: { chapterId: index } } */
  function partLayout() {
    // 部號依位置自動編號（第一部、第二部…）只在沒填部名時當備案；標記的 title 是可選的「部名」，有填就只顯示部名
    const starts = new Set();
    dividersOf().forEach((d) => {
      if (d && d.kind === "part" && d.before) starts.add(d.before);
    });
    // 分部封面：標記的 cover 欄位；第一部沒有自己的封面時沿用書籍封面
    const coverAt = {};
    const nameAt = {};
    dividersOf().forEach((d) => {
      if (!d || d.kind !== "part" || !d.before) return;
      if (hasText(d.cover)) coverAt[d.before] = d.cover;
      if (hasText(d.title)) nameAt[d.before] = String(d.title).trim();
    });
    const parts = [];
    const partOf = {};
    sortedChapters().forEach((ch) => {
      if (starts.has(ch.id) || parts.length === 0) {
        const short = partTitle(parts.length + 1);
        let name = nameAt[ch.id] || "";
        // 相容：部名已經以「第N部」開頭（含舊資料只存了「第二部」）就不重複
        if (name.startsWith(short)) name = name.slice(short.length).replace(/^[\s·:：、-]+/, "");
        parts.push({
          short,
          name,
          title: name || short,
          cover: coverAt[ch.id] || (parts.length === 0 ? bookCoverFile() : ""),
        });
      }
      partOf[ch.id] = parts.length - 1;
    });
    return { parts, partOf };
  }

  /**
   * 目錄項目（只含可見章節）：{type:"part"|"label"|"chapter", ...}。
   * 只有「可見的部」兩個以上時才會有 part 項目（未到發布日的部不洩漏存在）。
   */
  function buildToc(list) {
    const { parts, partOf } = partLayout();
    const showParts = hasExplicitParts() || new Set(list.map((ch) => partOf[ch.id])).size >= 2;
    const labelsBefore = {};
    dividersOf().forEach((d) => {
      if (d && d.kind === "label" && d.before && d.title) {
        (labelsBefore[d.before] = labelsBefore[d.before] || []).push(d);
      }
    });
    const items = [];
    let lastPart = null;
    let n = 0;
    list.forEach((ch) => {
      const p = partOf[ch.id];
      if (p !== lastPart) {
        lastPart = p;
        n = 0;
        if (showParts) items.push({ type: "part", title: parts[p].title, part: p });
      }
      (labelsBefore[ch.id] || []).forEach((d) =>
        items.push({ type: "label", title: d.title, part: p })
      );
      const customLabel = hasText(ch.label) ? ch.label.trim() : "";
      if (!customLabel) n += 1;
      items.push({ type: "chapter", ch, n, label: customLabel || `第 ${n} 章`, part: p });
    });
    return items;
  }

  /** 有可見章節的部（作品首頁的卡片來源）：[{ index, title, chapters }] */
  function visibleParts() {
    const { parts, partOf } = partLayout();
    const visible = visibleChapters();
    return parts
      .map((p, index) => ({
        index,
        title: p.title,
        short: p.short,
        name: p.name,
        cover: p.cover,
        chapters: visible.filter((ch) => partOf[ch.id] === index),
      }))
      .filter((p) => p.chapters.length > 0);
  }

  /** 目錄頁要顯示哪一部：網址指定 > 目前／上次讀到的章節所在部 > 第一個有可見章節的部 */
  function pickPart(cards, requested) {
    const want = Number(requested);
    if (Number.isInteger(want) && want >= 1) {
      const hit = cards.find((c) => c.index === want - 1);
      if (hit) return hit;
    }
    const { partOf } = partLayout();
    const lastId =
      currentChapterId || localStorage.getItem(STORAGE.chapterFor(currentBookId));
    const idx = lastId ? partOf[lastId] : undefined;
    return cards.find((c) => c.index === idx) || cards[0];
  }

  /** 閱讀頁標題列：「部名 · 第 1 章」或「第 1 章」（沒有分部標記時不顯示部名） */
  function chapterLabelText(id) {
    const items = buildToc(visibleChapters());
    const item = items.find((it) => it.type === "chapter" && it.ch.id === id);
    if (!item) return "";
    return items.some((it) => it.type === "part")
      ? `${partLayout().parts[item.part].title} · ${item.label}`
      : item.label;
  }

  function findChapter(id) {
    return sortedChapters().find((ch) => ch.id === id) || null;
  }

  function firstVisibleId() {
    const list = visibleChapters();
    return list[0] ? list[0].id : null;
  }

  async function fetchJson(url) {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) throw new Error(`無法載入 ${url}（${res.status}）`);
    return res.json();
  }

  async function loadBook(bookId) {
    if (bookCache.has(bookId)) return bookCache.get(bookId);
    const folder = bookFolder(bookId);
    const data = await fetchJson(`${BOOKS_DIR}/${folder}/book.json`);
    bookCache.set(bookId, data);
    return data;
  }

  async function loadChapterBody(bookId, meta) {
    const key = `${bookId}/${meta.id}`;
    if (chapterCache.has(key)) return chapterCache.get(key);
    const folder = bookFolder(bookId);
    const data = await fetchJson(`${BOOKS_DIR}/${folder}/${meta.file}`);
    const body = {
      intro: data.intro || "",
      content: data.content || "",
      outro: data.outro || "",
      pic: data.pic || "",
    };
    chapterCache.set(key, body);
    return body;
  }

  /* ---------- 路由 ---------- */

  function parseHash() {
    const raw = (window.location.hash || "#/").replace(/^#/, "");
    const parts = raw.split("/").filter(Boolean);
    // #/book/:id[/toc|/read/:ch]
    if (parts[0] === "book" && parts[1]) {
      const bookId = parts[1];
      if (parts[2] === "toc") {
        const part = Number(parts[3]);
        return {
          view: "toc",
          bookId,
          chapterId: null,
          part: Number.isInteger(part) && part >= 1 ? part : null,
        };
      }
      if (parts[2] === "read") return { view: "read", bookId, chapterId: parts[3] || null };
      return { view: "home", bookId, chapterId: null };
    }
    return { view: "library", bookId: null, chapterId: null };
  }

  function setHash(view, bookId, chapterId, part) {
    let next = "#/";
    if (view === "home" && bookId) next = `#/book/${bookId}`;
    if (view === "toc" && bookId) next = `#/book/${bookId}/toc${part ? `/${part}` : ""}`;
    if (view === "read" && bookId) {
      next = chapterId ? `#/book/${bookId}/read/${chapterId}` : `#/book/${bookId}/read`;
    }
    if (window.location.hash !== next) {
      window.location.hash = next;
    } else {
      applyRoute();
    }
  }

  function showView(view) {
    currentView = view;
    document.body.dataset.view = view;
    els.viewLibrary.hidden = view !== "library";
    els.viewHome.hidden = view !== "home";
    els.viewToc.hidden = view !== "toc";
    els.viewReader.hidden = view !== "read";

    const inBook = view !== "library" && Boolean(currentBookId);
    els.btnNavBook.hidden = !inBook;
    els.btnNavToc.hidden = !inBook;

    closeSettings();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function ensureBook(bookId) {
    if (!bookId) throw new Error("缺少作品 id");
    if (!catalogEntry(bookId)) throw new Error(`書庫中找不到作品：${bookId}`);
    currentBook = await loadBook(bookId);
    currentBookId = bookId;
    localStorage.setItem(STORAGE.lastBook, bookId);
    renderBookHome();
  }

  function trackPageview() {
    const send = () => {
      try {
        if (!window.goatcounter || typeof window.goatcounter.count !== "function") {
          return false;
        }
        window.goatcounter.count({
          path: location.pathname + location.search + location.hash,
          title: document.title,
        });
        return true;
      } catch (_) {
        return true; /* 失敗也不重試 */
      }
    };
    if (send()) return;
    // count.js 仍在載入時稍後再試一次
    window.setTimeout(send, 1200);
  }

  async function applyRoute() {
    const route = parseHash();

    try {
      if (route.view === "library") {
        currentBookId = null;
        currentBook = null;
        currentChapterId = null;
        renderLibrary();
        showView("library");
        trackPageview();
        return;
      }

      await ensureBook(route.bookId);

      if (route.view === "toc") {
        renderToc(route.part);
        showView("toc");
        trackPageview();
        return;
      }

      if (route.view === "read") {
        showView("read");
        await openChapter(route.chapterId || firstVisibleId());
        trackPageview();
        return;
      }

      showView("home");
      updatePartsCarousel(); // 卡片要在畫面顯示後才量得到寬度
      trackPageview();
    } catch (err) {
      console.error(err);
      els.bootStatus.hidden = false;
      els.bootStatus.classList.add("is-error");
      els.bootStatus.textContent = err.message;
      showView("library");
      renderLibrary();
    }
  }

  /* ---------- 設定 ---------- */

  function applyTheme(theme) {
    const allowed = ["parchment", "ink", "mist"];
    const value = allowed.includes(theme) ? theme : "parchment";
    document.body.dataset.theme = value;
    localStorage.setItem(STORAGE.theme, value);
    document.querySelectorAll("[data-theme]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.theme === value));
    });
  }

  function applyFontSize(size) {
    const allowed = ["sm", "md", "lg"];
    const value = allowed.includes(size) ? size : "md";
    document.body.dataset.fontSize = value;
    localStorage.setItem(STORAGE.font, value);
    document.querySelectorAll("[data-font]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.font === value));
    });
  }

  function toggleSettings() {
    const open = els.settingsPanel.hidden;
    els.settingsPanel.hidden = !open;
    els.btnSettings.setAttribute("aria-expanded", String(open));
  }

  function closeSettings() {
    els.settingsPanel.hidden = true;
    els.btnSettings.setAttribute("aria-expanded", "false");
  }

  /* ---------- 書庫 ---------- */

  function renderLibrary() {
    const siteTitle = CATALOG.siteTitle || "墨卷";
    els.libraryTitle.textContent = siteTitle;
    els.siteTitle.textContent = siteTitle;
    document.title = siteTitle;

    if (hasText(CATALOG.siteSubtitle)) {
      els.librarySubtitle.hidden = false;
      els.librarySubtitle.textContent = CATALOG.siteSubtitle;
    } else {
      els.librarySubtitle.hidden = true;
      els.librarySubtitle.textContent = "";
    }

    if (CATALOG.footer) els.footerText.textContent = CATALOG.footer;

    els.bookGrid.innerHTML = "";
    const books = CATALOG.books || [];

    if (!books.length) {
      const empty = document.createElement("p");
      empty.className = "toc-meta";
      empty.textContent = "書庫尚無作品。請在 books/catalog.json 新增。";
      els.bookGrid.appendChild(empty);
      return;
    }

    books.forEach((book) => {
      // 版面與作品首頁相同；差異僅在 hero 下方：作品頁是三顆按鈕，書庫是一行提示
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "book-card";
      btn.setAttribute("aria-label", `進入作品：${book.title || book.id}`);
      btn.innerHTML =
        '<section class="home-hero">' +
        '<div class="book-cover-wrap" hidden>' +
        '<img class="book-cover" alt="" />' +
        "</div>" +
        '<h2 class="home-title"></h2>' +
        '<p class="home-subtitle"></p>' +
        '<p class="home-author"></p>' +
        '<ul class="home-tags"></ul>' +
        '<p class="book-card-hint"></p>' +
        "</section>";

      const title = book.title || book.id;
      btn.querySelector(".home-title").textContent = title;
      applyCoverImage(
        btn.querySelector(".book-cover"),
        btn.querySelector(".book-cover-wrap"),
        book.id,
        book.cover,
        title
      );

      const sub = btn.querySelector(".home-subtitle");
      if (hasText(book.subtitle)) {
        sub.textContent = book.subtitle;
      } else {
        sub.hidden = true;
      }

      const author = btn.querySelector(".home-author");
      if (hasText(book.author)) {
        author.textContent = `作者 · ${book.author}`;
      } else {
        author.hidden = true;
      }

      const tags = btn.querySelector(".home-tags");
      if (Array.isArray(book.tags) && book.tags.length) {
        book.tags.forEach((tag) => {
          const li = document.createElement("li");
          li.textContent = tag;
          tags.appendChild(li);
        });
      } else {
        tags.hidden = true;
      }

      const hint = btn.querySelector(".book-card-hint");
      hint.textContent = hasText(book.blurb) ? book.blurb : "點此進入作品";

      btn.addEventListener("click", () => setHash("home", book.id));
      els.bookGrid.appendChild(btn);
    });
  }

  /* ---------- 作品首頁 ---------- */

  function renderBookHome() {
    if (!currentBook) return;

    const title = currentBook.title || currentBookId;
    els.homeTitle.textContent = title;
    els.tocPageTitle.textContent = title;
    document.title = `${title} · ${CATALOG.siteTitle || "墨卷"}`;

    // 有分部時（含只有第一部但有設分部標記）：封面改放到各分部卡片上，書名上方不再放圖
    const showPartCards = visibleParts().length >= 2 || (hasExplicitParts() && visibleParts().length >= 1);
    applyCoverImage(
      els.homeCover,
      els.homeCoverWrap,
      currentBookId,
      showPartCards ? "" : bookCoverFile(),
      title
    );

    if (hasText(currentBook.subtitle)) {
      els.homeSubtitle.hidden = false;
      els.homeSubtitle.textContent = currentBook.subtitle;
    } else {
      els.homeSubtitle.hidden = true;
      els.homeSubtitle.textContent = "";
    }

    if (hasText(currentBook.author)) {
      els.homeAuthor.hidden = false;
      els.homeAuthor.textContent = `作者 · ${currentBook.author}`;
    } else {
      els.homeAuthor.hidden = true;
      els.homeAuthor.textContent = "";
    }

    els.homeTags.innerHTML = "";
    if (Array.isArray(currentBook.tags) && currentBook.tags.length) {
      els.homeTags.hidden = false;
      currentBook.tags.forEach((tag) => {
        const li = document.createElement("li");
        li.textContent = tag;
        els.homeTags.appendChild(li);
      });
    } else {
      els.homeTags.hidden = true;
    }

    els.homeSynopsis.innerHTML = hasText(currentBook.synopsis)
      ? textToParagraphs(currentBook.synopsis)
      : '<p class="no-indent">（尚無作品簡介）</p>';

    const visible = visibleChapters();
    els.homeStats.textContent = `共 ${visible.length} 章`;
    els.btnStartRead.disabled = !visible.length;

    renderPartCards();
  }

  /* ---------- 分部卡片（作品首頁，可左右滑動） ---------- */

  function renderPartCards() {
    const cards = visibleParts();
    const show = cards.length >= 2 || (hasExplicitParts() && cards.length >= 1);
    els.homeParts.hidden = !show;
    els.btnGoToc.hidden = show; // 有分部卡片時：從分部卡片進入各自的目錄
    els.partsTrack.innerHTML = "";
    els.partsDots.innerHTML = "";
    els.partsDots.hidden = cards.length < 2;
    els.partsTrack.scrollLeft = 0;
    if (!show) return;

    cards.forEach((part, k) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "part-card";
      card.innerHTML =
        '<span class="part-card-cover" hidden><img alt="" loading="lazy" /></span>' +
        '<span class="part-card-title"></span>' +
        '<span class="part-card-count"></span>' +
        '<span class="part-card-first"></span>' +
        '<span class="part-card-go">進入目錄 →</span>';
      applyCoverImage(
        card.querySelector(".part-card-cover img"),
        card.querySelector(".part-card-cover"),
        currentBookId,
        part.cover,
        `${currentBook.title || currentBookId} ${part.title}`
      );
      const titleEl = card.querySelector(".part-card-title");
      titleEl.textContent = part.title;
      card.querySelector(".part-card-count").textContent = `共 ${part.chapters.length} 章`;
      card.querySelector(".part-card-first").textContent =
        `第 1 章 · ${part.chapters[0].title}`;
      card.addEventListener("click", () =>
        setHash("toc", currentBookId, null, part.index + 1)
      );
      els.partsTrack.appendChild(card);

      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "parts-dot";
      dot.setAttribute("aria-label", part.title);
      dot.addEventListener("click", () => scrollToPartCard(k));
      els.partsDots.appendChild(dot);
    });
    updatePartsCarousel();
  }

  function scrollToPartCard(k) {
    const card = els.partsTrack.children[k];
    if (card) card.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  }

  /** 依捲動位置更新圓點與左右箭頭 */
  function updatePartsCarousel() {
    const track = els.partsTrack;
    const cardEls = Array.from(track.children);
    if (!cardEls.length) return;
    const atStart = track.scrollLeft <= 8;
    const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8;
    let active = 0;
    let best = Infinity;
    cardEls.forEach((c, i) => {
      const d = Math.abs(c.offsetLeft - cardEls[0].offsetLeft - track.scrollLeft);
      if (d < best) {
        best = d;
        active = i;
      }
    });
    if (atEnd && !atStart) active = cardEls.length - 1;
    Array.from(els.partsDots.children).forEach((dot, i) => {
      dot.classList.toggle("is-active", i === active);
      if (i === active) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });
    els.btnPartsPrev.disabled = atStart;
    els.btnPartsNext.disabled = atEnd;
  }

  function stepPartsCarousel(dir) {
    const track = els.partsTrack;
    const cardEls = Array.from(track.children);
    const step =
      cardEls.length > 1 ? cardEls[1].offsetLeft - cardEls[0].offsetLeft : track.clientWidth;
    track.scrollBy({ left: dir * step, behavior: "smooth" });
  }

  /* ---------- 目錄 ---------- */

  function renderToc(requestedPart) {
    const visible = visibleChapters();
    const cards = visibleParts();
    // 有分部時（含只有第一部但有設分部標記）：目錄標題顯示該部名稱
    const pick =
      cards.length >= 2 || (hasExplicitParts() && cards.length >= 1)
        ? pickPart(cards, requestedPart)
        : null;

    els.tocPageKicker.textContent = pick ? `${pick.title} · 章節目錄` : "章節目錄";
    els.tocMeta.textContent = `共 ${pick ? pick.chapters.length : visible.length} 章`;
    els.tocList.innerHTML = "";

    if (!visible.length) {
      const empty = document.createElement("p");
      empty.className = "toc-meta";
      empty.textContent = "目前沒有可閱讀的章節。";
      els.tocList.appendChild(empty);
      return;
    }

    let items = buildToc(visible);
    if (pick) items = items.filter((it) => it.type !== "part" && it.part === pick.index);

    let currentGroupBody = null;
    items.forEach((it) => {
      if (it.type === "part") {
        currentGroupBody = null;
        const head = document.createElement("h2");
        head.className = "toc-part";
        head.textContent = it.title;
        els.tocList.appendChild(head);
      } else if (it.type === "label") {
        const group = document.createElement("details");
        group.className = "toc-group";
        group.open = true;
        const summary = document.createElement("summary");
        summary.className = "toc-label";
        summary.textContent = it.title;
        const body = document.createElement("div");
        body.className = "toc-group-body";
        group.appendChild(summary);
        group.appendChild(body);
        els.tocList.appendChild(group);
        currentGroupBody = body;
      } else {
        const ch = it.ch;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className =
          "toc-item" + (ch.id === currentChapterId ? " is-active" : "");
        btn.innerHTML =
          `<span class="toc-item-index">${escapeHtml(it.label)}</span>` +
          '<span class="toc-item-title"></span>';
        btn.querySelector(".toc-item-title").textContent = ch.title;
        btn.addEventListener("click", () => setHash("read", currentBookId, ch.id));
        (currentGroupBody || els.tocList).appendChild(btn);
      }
    });
  }

  /* ---------- 閱讀 ---------- */

  async function openChapter(id) {
    if (loadingChapter || !currentBookId) return;

    const list = visibleChapters();
    let meta = id ? findChapter(id) : null;
    if (meta && !isPublished(meta, todayISO())) meta = null;
    if (!meta) meta = list[0] || null;

    if (!meta) {
      els.chapterLabel.textContent = "";
      els.chapterTitle.textContent = "尚無章節";
      els.chapterDate.textContent = "";
      els.intro.hidden = true;
      els.outro.hidden = true;
      els.content.innerHTML = '<p class="no-indent">目前沒有可顯示的章節。</p>';
      els.pic.hidden = true;
      currentChapterId = null;
      updateNav();
      return;
    }

    loadingChapter = true;
    els.content.innerHTML = '<p class="no-indent">載入章節中…</p>';
    els.pic.hidden = true;
    els.intro.hidden = true;
    els.outro.hidden = true;

    try {
      const body = await loadChapterBody(currentBookId, meta);
      currentChapterId = meta.id;
      localStorage.setItem(STORAGE.chapterFor(currentBookId), currentChapterId);

      const desired = `#/book/${currentBookId}/read/${currentChapterId}`;
      if (window.location.hash !== desired) {
        history.replaceState(null, "", desired);
      }

      els.chapterLabel.textContent = chapterLabelText(currentChapterId);
      els.chapterTitle.textContent = meta.title;
      els.chapterDate.textContent = formatDateLabel(meta.publishDate);

      if (hasText(body.pic)) {
        els.picImg.src =
          `${BOOKS_DIR}/${bookFolder(currentBookId)}/${encodeURIComponent(body.pic)}`;
        els.picImg.alt = `${meta.title} 插圖`;
        els.pic.hidden = false;
      } else {
        els.pic.hidden = true;
        els.picImg.removeAttribute("src");
      }

      if (hasText(body.intro)) {
        els.intro.hidden = false;
        els.introBody.innerHTML = textToParagraphs(body.intro);
      } else {
        els.intro.hidden = true;
        els.introBody.innerHTML = "";
      }

      els.content.innerHTML =
        textToParagraphs(body.content) ||
        '<p class="no-indent">（本章尚無正文）</p>';

      if (hasText(body.outro)) {
        els.outro.hidden = false;
        els.outroBody.innerHTML = textToParagraphs(body.outro);
      } else {
        els.outro.hidden = true;
        els.outroBody.innerHTML = "";
      }

      updateNav();
    } catch (err) {
      console.error(err);
      els.chapterTitle.textContent = meta.title;
      els.content.innerHTML = `<p class="no-indent">章節載入失敗：${escapeHtml(err.message)}</p>`;
    } finally {
      loadingChapter = false;
    }
  }

  function updateNav() {
    const list = visibleChapters();
    const index = list.findIndex((ch) => ch.id === currentChapterId);
    const prev = index > 0 ? list[index - 1] : null;
    const next = index >= 0 && index < list.length - 1 ? list[index + 1] : null;

    els.btnPrev.disabled = !prev;
    els.btnNext.disabled = !next;
    els.prevTitle.textContent = prev ? prev.title : "已是第一章";
    els.nextTitle.textContent = next ? next.title : "已是最後一章";

    els.btnPrev.onclick = prev
      ? () => setHash("read", currentBookId, prev.id)
      : null;
    els.btnNext.onclick = next
      ? () => setHash("read", currentBookId, next.id)
      : null;
  }

  /* ---------- 初始化 ---------- */

  function initPrefs() {
    applyTheme(localStorage.getItem(STORAGE.theme) || "parchment");
    applyFontSize(localStorage.getItem(STORAGE.font) || "md");
  }

  function bindEvents() {
    els.btnLibrary.addEventListener("click", () => setHash("library"));
    els.btnBackLibrary.addEventListener("click", () => setHash("library"));
    els.btnNavBook.addEventListener("click", () => {
      if (currentBookId) setHash("home", currentBookId);
    });
    els.btnNavToc.addEventListener("click", () => {
      if (currentBookId) setHash("toc", currentBookId);
    });
    els.btnGoToc.addEventListener("click", () => {
      if (currentBookId) setHash("toc", currentBookId);
    });
    els.btnTocBackHome.addEventListener("click", () => {
      if (currentBookId) setHash("home", currentBookId);
    });
    els.btnReaderToc.addEventListener("click", () => {
      if (currentBookId) setHash("toc", currentBookId);
    });

    els.btnStartRead.addEventListener("click", () => {
      const id = firstVisibleId();
      if (id && currentBookId) setHash("read", currentBookId, id);
    });

    els.btnPartsPrev.addEventListener("click", () => stepPartsCarousel(-1));
    els.btnPartsNext.addEventListener("click", () => stepPartsCarousel(1));
    let partsRaf = 0;
    els.partsTrack.addEventListener("scroll", () => {
      if (partsRaf) return;
      partsRaf = window.requestAnimationFrame(() => {
        partsRaf = 0;
        updatePartsCarousel();
      });
    });
    window.addEventListener("resize", updatePartsCarousel);

    els.btnSettings.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleSettings();
    });

    document.addEventListener("click", (e) => {
      if (
        !els.settingsPanel.hidden &&
        !els.settingsPanel.contains(e.target) &&
        e.target !== els.btnSettings &&
        !els.btnSettings.contains(e.target)
      ) {
        closeSettings();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeSettings();
      if (currentView !== "read") return;
      if (e.key === "ArrowLeft" && !els.btnPrev.disabled) els.btnPrev.click();
      if (e.key === "ArrowRight" && !els.btnNext.disabled) els.btnNext.click();
    });

    document.querySelectorAll("[data-theme]").forEach((btn) => {
      btn.addEventListener("click", () => applyTheme(btn.dataset.theme));
    });
    document.querySelectorAll("[data-font]").forEach((btn) => {
      btn.addEventListener("click", () => applyFontSize(btn.dataset.font));
    });

    window.addEventListener("hashchange", () => {
      applyRoute();
    });

    // 插圖檔不存在時整塊隱藏，不留破圖
    els.picImg.addEventListener("error", () => {
      els.pic.hidden = true;
    });
  }

  async function boot() {
    initPrefs();
    bindEvents();

    try {
      CATALOG = await fetchJson(CATALOG_URL);
      if (!CATALOG.books) CATALOG.books = [];

      els.bootStatus.hidden = true;
      els.siteTitle.textContent = CATALOG.siteTitle || "墨卷";
      if (CATALOG.footer) els.footerText.textContent = CATALOG.footer;

      if (!window.location.hash || window.location.hash === "#") {
        history.replaceState(null, "", "#/");
      }
      await applyRoute();
    } catch (err) {
      console.error(err);
      els.bootStatus.hidden = false;
      els.bootStatus.classList.add("is-error");
      els.bootStatus.innerHTML =
        `載入失敗：${escapeHtml(err.message)}<br>` +
        "請用本機伺服器開啟（例如 <code>npx serve .</code>）。";
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
