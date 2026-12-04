/* snopyk.math — адмінка кабінету учнів (тільки для викладачки) */
(function () {
  "use strict";

  var API_URL = "https://script.google.com/macros/s/AKfycbxpaoWG5F4mz8_ThcG6w6NgQbeplPDwMBfjm6PmcNQ8s9Ss4iZjE4ZIolwNyx4M-V4Tig/exec";
  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var qApi = new URLSearchParams(location.search).get("api");
  if (isLocal && qApi) API_URL = qApi;

  var KEY = "snopyk-kurs:admin";
  var $ = function (id) { return document.getElementById(id); };
  var S = { code: "", students: [], ref: [], sec: {}, free: {}, cur: null };

  function store(v) { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) {} }
  function stored() { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function fmt(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})(.*)$/.exec(iso || ""); return m ? m[3] + "." + m[2] + "." + m[1] + m[4] : (iso || ""); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function low(s) { return String(s || "").trim().toLowerCase().replace(/\s+/g, " "); }

  var ERR = {
    bad_code: "Неправильний код адмінки.", too_many: "Забагато спроб. Спробуйте за 10 хвилин.",
    network: "Немає зв’язку. Перевірте інтернет.", server: "Щось пішло не так. Спробуйте ще раз.",
    empty: "Заповніть обов’язкові поля.", no_source: "Такого джерела немає в довіднику.",
    exists: "Учень з таким ім’ям уже є.", no_student: "Учня не знайдено.", no_task: "Призначення не знайдено.",
  };

  function api(body) {
    body.admin = S.code;
    return fetch(API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), redirect: "follow" })
      .then(function (r) { return r.json(); }).catch(function () { return { ok: false, error: "network" }; });
  }
  function show(v) {
    ["login", "list", "tests", "student", "review", "loading"].forEach(function (x) { $("view-" + x).hidden = x !== v; });
    $("logout").hidden = v === "login" || v === "loading";
  }

  /* ---------- Вхід ---------- */
  function login(code, silent) {
    S.code = code;
    if (!silent) { $("login-btn").disabled = true; $("login-btn").textContent = "Перевіряю…"; }
    return api({ action: "overview" }).then(function (r) {
      $("login-btn").disabled = false; $("login-btn").textContent = "Увійти";
      if (!r.ok) {
        S.code = ""; store("");
        show("login");
        if (!silent || r.error !== "bad_code") { $("login-err").textContent = ERR[r.error] || ERR.server; $("login-err").hidden = false; }
        return;
      }
      store(code);
      setOverview(r);
      route();
    });
  }
  $("login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var c = $("code").value.trim();
    if (c) login(c);
  });
  $("logout").addEventListener("click", function () { store(""); S.code = ""; location.hash = ""; show("login"); });

  function setOverview(r) {
    S.students = r.students || []; S.ref = r.ref || []; S.sec = r.sections || {};
    S.free = {}; (r.free || []).forEach(function (x) { S.free[x.c] = x.p; });
    renderStudents();
    fillLists();
    renderTests();
  }
  function reloadOverview() { return api({ action: "overview" }).then(function (r) { if (r.ok) setOverview(r); }); }

  /* ---------- Список учнів ---------- */
  function renderStudents() {
    var q = low($("q").value);
    var rows = S.students.filter(function (s) { return !q || low(s.name + " " + s.program).indexOf(q) >= 0; });
    rows.sort(function (a, b) { return (b.active - a.active) || (a.name < b.name ? -1 : 1); });
    $("students").innerHTML = "<thead><tr><th>Учень</th><th>Програма</th><th>Код</th><th class='num'>Призначено</th><th class='num'>Виконано</th><th class='num'>Прострочено</th><th>Остання активність</th></tr></thead><tbody>" +
      (rows.length ? rows.map(function (s) {
        return "<tr class='" + (s.active ? "" : "is-off") + "' data-name='" + esc(s.name) + "'>" +
          "<td><a href='#s=" + encodeURIComponent(s.name) + "'>" + esc(s.name) + "</a>" + (s.active ? "" : " <span class='adm-tag'>доступ закрито</span>") + "</td>" +
          "<td>" + esc(s.program) + "</td><td><code>" + esc(s.code) + "</code></td>" +
          "<td class='num'>" + s.assigned + "</td><td class='num'>" + s.done + "</td><td class='num" + (s.late ? " is-late" : "") + "'>" + s.late + "</td>" +
          "<td>" + (s.last ? fmt(s.last) : "<span class='muted'>ще не заходив</span>") + "</td></tr>";
      }).join("") : "<tr><td colspan='7' class='muted'>Нікого не знайдено</td></tr>") + "</tbody>";
  }
  $("q").addEventListener("input", renderStudents);
  $("students").addEventListener("click", function (e) {
    var tr = e.target.closest("tr[data-name]");
    if (tr && e.target.tagName !== "A") location.hash = "#s=" + encodeURIComponent(tr.dataset.name);
  });

  /* ---------- Один учень ---------- */
  function openStudent(name) {
    $("st-name").textContent = name; $("st-sub").textContent = "";
    $("st-body").innerHTML = "<div class='kurs-loading'><span class='spinner' aria-hidden='true'></span><span>Завантажую…</span></div>";
    show("student");
    api({ action: "student", name: name }).then(function (r) {
      if (!r.ok) { $("st-body").innerHTML = "<p class='work-err'>" + esc(ERR[r.error] || ERR.server) + "</p>"; return; }
      S.cur = r.student;
      $("st-sub").innerHTML = esc(r.student.program || "без програми") + " · код <code>" + esc(r.student.code) + "</code>" + (r.student.active ? "" : " · <b>доступ закрито</b>");
      $("st-body").innerHTML = tasksHtml(r.tasks) + freeHtml(r.free) + logHtml(r.log);
    });
  }
  function statusOf(x) {
    if (x.kind === "error") return ["помилка в джерелі", "is-late"];
    if (x.done) return ["виконано" + (x.doneAt ? " " + fmt(x.doneAt) : ""), "is-ok"];
    if (x.deadline && x.deadline < today()) return ["прострочено", "is-late"];
    if (x.tried || x.attempts) return ["в роботі", "is-work"];
    return ["не почато", ""];
  }
  function resultOf(x) {
    if (x.kind === "sim") return x.score != null ? "<b>" + x.score + "%</b> · спроб " + x.attempts : "—";
    if (x.kind === "text") return "";
    if (x.total == null) return "";
    return x.solved + " з " + x.total + (x.tried ? " · з 1-ї спроби " + x.first + " з " + x.tried : "");
  }
  function tasksHtml(ts) {
    return "<h2 class='adm-h2'>Призначення <span class='muted'>" + ts.length + "</span></h2>" +
      (ts.length ? "<div class='adm-table-wrap'><table class='adm-table'><thead><tr><th>Завдання</th><th>Кому</th><th>Дедлайн</th><th>Статус</th><th>Результат</th><th></th></tr></thead><tbody>" +
        ts.map(function (x) {
          var st = statusOf(x);
          var view = x.kind !== "text" && x.kind !== "error" && (x.tried || x.attempts);
          return "<tr><td>" + (view ? "<a href='" + vlink(x.id) + "'>" + esc(x.title) + "</a>" : "<b>" + esc(x.title) + "</b>") + "<div class='muted small'>" + esc(x.id) + (x.src ? " · " + esc(x.src) : "") + (x.created ? " · створено " + fmt(x.created) : "") + "</div></td>" +
            "<td>" + esc(x.to) + "</td><td>" + (x.deadline ? fmt(x.deadline) : "—") + "</td>" +
            "<td><span class='adm-st " + st[1] + "'>" + st[0] + "</span></td><td>" + resultOf(x) + "</td>" +
            "<td><button type='button' class='adm-x' data-del='" + esc(x.id) + "' title='Видалити призначення'>✕</button></td></tr>";
        }).join("") + "</tbody></table></div>"
        : "<p class='muted'>Ще нічого не призначено.</p>");
  }
  function vlink(id) { return "#v=" + encodeURIComponent(S.cur.name) + "|" + encodeURIComponent(id); }
  function freeName(id) {
    var m = /^Б-(.+):(\d+)$/.exec(id); if (!m) return id;
    var r = S.ref.filter(function (x) { return x[0] === m[1]; })[0];
    return (r ? r[1] : m[1]) + " · частина " + m[2];
  }
  function freeHtml(fr) {
    if (!fr || !fr.length) return "";
    return "<h2 class='adm-h2'>Вільна практика з банку <span class='muted'>" + fr.length + "</span></h2><div class='adm-table-wrap'><table class='adm-table'><thead><tr><th>Що</th><th>Результат</th><th>Остання дія</th></tr></thead><tbody>" +
      fr.map(function (x) {
        return "<tr><td><a href='" + vlink(x.id) + "'>" + esc(freeName(x.id)) + "</a></td><td>" + (x.attempts ? "<b>" + x.best + "%</b> · спроб " + x.attempts : x.tried ? "правильно " + x.ok + " з " + x.tried + " спробуваних" : "відкрив, ще не завершив") + "</td><td>" + fmt(x.last) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }
  function logHtml(log) {
    return "<h2 class='adm-h2'>Усі дії <span class='muted'>" + log.length + (log.length >= 400 ? " останніх" : "") + "</span></h2>" +
      (log.length ? "<div class='adm-table-wrap adm-log'><table class='adm-table'><thead><tr><th>Дата</th><th>Призначення</th><th>№</th><th>Дія</th><th>Відповідь</th><th>Результат</th><th>Бали</th><th class='num'>Час, с</th></tr></thead><tbody>" +
        log.map(function (x) {
          var cls = x[6] === "правильно" ? "is-ok" : x[6] === "неправильно" ? "is-late" : x[6] === "частково" ? "is-work" : "";
          return "<tr><td>" + fmt(x[0]) + "</td><td>" + (x[1] && !/^Сторінка/.test(x[1]) ? "<a href='" + vlink(x[1]) + "'>" + esc(/^Б-/.test(x[1]) ? freeName(x[1]) : x[1]) + "</a>" : esc(x[1])) + "</td><td>" + esc(x[3]) + "</td><td>" + esc(x[4]) + "</td><td>" + esc(x[5]) + "</td>" +
            "<td><span class='adm-st " + cls + "'>" + esc(x[6]) + "</span></td><td>" + esc(x[7]) + "</td><td class='num'>" + esc(x[8]) + "</td></tr>";
        }).join("") + "</tbody></table></div>"
        : "<p class='muted'>Учень ще нічого не розв’язував.</p>");
  }
  $("st-body").addEventListener("click", function (e) {
    var b = e.target.closest("[data-del]"); if (!b) return;
    if (!window.confirm("Видалити призначення " + b.dataset.del + "? Учень більше не бачитиме його. Уже записані відповіді залишаться в «Результатах».")) return;
    b.disabled = true;
    api({ action: "unassign", id: b.dataset.del }).then(function (r) {
      if (!r.ok) { b.disabled = false; window.alert(ERR[r.error] || ERR.server); return; }
      openStudent(S.cur.name); reloadOverview();
    });
  });


  /* ---------- Перегляд виконаного: де саме помилка ---------- */
  var LET = "АБВГД";
  var SESS = { "осн": "основна сесія", "дод": "додаткова сесія", "осн1": "основна сесія, 1 зміна", "осн2": "основна сесія, 2 зміна",
    "дод1": "додаткова сесія, 1 зміна", "дод2": "додаткова сесія, 2 зміна", "демо": "демоваріант", "зосн": "основна сесія",
    "здод": "додаткова сесія", "зпроб": "пробне ЗНО", "здемо": "демоваріант" };
  function rich(s) { return esc(s).replace(/\[\[img:(data:image\/[a-z]+;base64,[A-Za-z0-9+\/=]+)\]\]/g, '<img class="oimg" alt="" src="$1">'); }
  function blockHTML(b) {
    if (b.p != null) return "<p>" + rich(b.p) + "</p>";
    if (b.fig) return '<img class="fig" alt="Рисунок до завдання" src="' + b.fig.src + '" style="width:' + b.fig.w + 'px">';
    if (b.tbl) return '<table class="tbl">' + b.tbl.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + rich(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>";
    return "";
  }
  function solHTML(sol) {
    return "<details class='rv-sol'><summary>Розв’язання</summary><div class='sol'><ol>" + sol.map(function (x) {
      return x.p != null ? "<li>" + x.p + "</li>" : '<li><div class="chain">' + x.c.map(function (c, i) { return "<div>$" + (i ? "= " : "") + c + "$</div>"; }).join("") + "</div></li>";
    }).join("") + "</ol></div></details>";
  }
  function matchMap(a) { var m = {}; String(a || "").split(";").forEach(function (p) { var r = p.trim().match(/^(\d)\s*[–-]\s*([А-Д?])/); if (r) m[r[1]] = r[2]; }); return m; }
  function fmtAns(t, a) { return t.kind === "match" ? String(a).split(";").map(function (x) { return x.trim(); }).join(", ") : String(a); }
  function graded(x) { return x.act !== "показав відповідь"; }
  function stateOf(t) {
    var g = t.tries.filter(graded);
    if (!t.tries.length) return "none";
    if (!g.length) return "shown";
    var last = g[g.length - 1];
    if (last.res === "без відповіді") return "none";
    if (last.res === "правильно") return g.length > 1 || t.tries.length > g.length ? "fixed" : "ok";
    return "bad";
  }
  var ST_TXT = { ok: ["правильно з першої спроби", "is-ok"], fixed: ["правильно, але не з першої спроби", "is-work"], bad: ["помилка", "is-late"],
    shown: ["подивився відповідь, не розв’язував", "is-work"], none: ["без відповіді", ""] };
  function answersHTML(t, given) {
    if (t.kind === "choice") {
      var bare = t.o.every(function (o) { return !o; }), long = t.o.some(function (o) { return o.replace(/\$[^$]*\$/g, "xxxx").length > 18; });
      return '<div class="opts' + (long ? " long" : bare ? " bare" : "") + '">' + t.o.map(function (o, i) {
        var L = LET[i], cls = L === String(t.a).trim() ? " is-ok" : given.indexOf(L) >= 0 ? " is-bad" : "";
        return '<div class="o' + cls + '"><b>' + L + "</b><span>" + rich(o) + "</span>" + (given.indexOf(L) >= 0 ? '<i class="rv-me">учень</i>' : "") + "</div>";
      }).join("") + "</div>";
    }
    if (t.kind === "match") {
      var ok = matchMap(t.a), me = given.length ? matchMap(given[given.length - 1]) : {}, h = t.m.h || ["", ""];
      var cols = t.m.l.every(function (x) { return !x; }) ? "" : '<div class="mt"><div class="mcol">' + (h[0] ? "<h4>" + esc(h[0]) + "</h4>" : "") +
        t.m.l.map(function (x, i) { return '<div class="mi"><b>' + (i + 1) + "</b><span>" + rich(x) + "</span></div>"; }).join("") +
        '</div><div class="mcol">' + (h[1] ? "<h4>" + esc(h[1]) + "</h4>" : "") +
        (t.m.r.every(function (x) { return !x; }) ? "" : t.m.r.map(function (x, i) { return '<div class="mi"><b>' + LET[i] + "</b><span>" + rich(x) + "</span></div>"; }).join("")) + "</div></div>";
      return cols + '<div class="pick">' + t.m.l.map(function (x, i) {
        var n = String(i + 1);
        return '<div class="prow"><span class="pn">' + n + '</span><div class="ch">' + LET.slice(0, t.m.r.length).split("").map(function (L) {
          var cls = ok[n] === L ? " is-ok" : me[n] === L ? " is-bad" : "";
          return '<span class="c' + cls + '">' + L + "</span>";
        }).join("") + "</div></div>";
      }).join("") + "</div>";
    }
    if (t.kind === "long") return "";
    return "";
  }
  function triesHTML(t) {
    if (!t.tries.length) return "<p class='rv-none'>Учень не відповідав на це завдання.</p>";
    return "<table class='rv-tries'><tbody>" + t.tries.map(function (x, i) {
      var cls = x.res === "правильно" ? "is-ok" : x.res === "неправильно" ? "is-late" : x.res === "частково" ? "is-work" : "";
      return "<tr><td class='muted'>" + (i + 1) + ".</td><td>" + fmt(x.d) + "</td><td>" + (x.act === "показав відповідь" ? "<i>показав відповідь</i>" : "<b>" + esc(fmtAns(t, x.ans) || "—") + "</b>") + "</td>" +
        "<td>" + (x.res ? "<span class='adm-st " + cls + "'>" + esc(x.res) + "</span>" : "") + "</td><td class='muted'>" + esc(x.act === "симуляція" ? x.pts + " б." : x.pts) + "</td><td class='muted num'>" + (x.sec ? esc(x.sec) + " с" : "") + "</td></tr>";
    }).join("") + "</tbody></table>";
  }
  function reviewCard(t, i, sim) {
    var st = stateOf(t), given = t.tries.filter(function (x) { return graded(x) && x.ans; }).map(function (x) { return x.ans.trim(); });
    var src = t.y ? '<span class="badge">' + (t.s[0] === "з" ? "ЗНО" : "НМТ") + " " + t.y + "</span><span>" + (SESS[t.s] || "") + (t.d ? " · " + t.d + "." + t.y : "") + (!t.u ? " · завдання № " + t.n : "") + "</span>" : "";
    var cls = st === "ok" ? " ok" : st === "bad" ? " bad" : "";
    return '<article class="card rv-card' + cls + '" data-st="' + st + '"><div class="meta"><span class="k">' + (sim ? i + 1 : t.no || i + 1) + ".</span>" + src +
      '<span class="adm-st ' + ST_TXT[st][1] + '">' + ST_TXT[st][0] + "</span></div>" +
      '<div class="q">' + (t.b || []).map(blockHTML).join("") + "</div>" + answersHTML(t, given) +
      (t.kind === "long" ? "<p class='longnote'>Розгорнута відповідь: учень розв’язує в зошиті.</p>" : "<div class='rv-ans'>Правильна відповідь: <b>" + esc(fmtAns(t, t.a)) + "</b></div>") +
      "<div class='rv-h'>Спроби учня</div>" + triesHTML(t) + (t.sol ? solHTML(t.sol) : "") + "</article>";
  }
  function openReview(name, id) {
    $("rv-back").href = "#s=" + encodeURIComponent(name);
    $("rv-title").textContent = /^Б-/.test(id) ? freeName(id) : id; $("rv-sub").textContent = name;
    $("rv-body").innerHTML = "<div class='kurs-loading'><span class='spinner' aria-hidden='true'></span><span>Завантажую завдання і відповіді…</span></div>";
    show("review");
    api({ action: "view", name: name, id: id }).then(function (r) {
      if (!r.ok) { $("rv-body").innerHTML = "<p class='work-err'>" + esc(ERR[r.error] || ERR.server) + "</p>"; return; }
      S.cur = S.cur || { name: name };
      $("rv-title").textContent = r.title;
      $("rv-sub").textContent = r.student + " · " + (/^Б-/.test(r.id) ? "вільна практика з банку" : "призначення " + r.id) + (r.srcTitle && r.srcTitle !== r.title ? " · " + r.srcTitle : "");
      if (!r.tasks.length) { $("rv-body").innerHTML = "<p class='muted'>У цьому призначенні немає завдань з перевіркою.</p>"; return; }
      var sim = r.kind === "sim", cnt = { ok: 0, fixed: 0, bad: 0, shown: 0, none: 0 };
      r.tasks.forEach(function (t) { cnt[stateOf(t)]++; });
      var head = "<div class='rv-sum'>" +
        "<span class='adm-st is-ok'>з 1-ї спроби: " + cnt.ok + "</span>" + (sim ? "" : "<span class='adm-st is-work'>виправив: " + cnt.fixed + "</span>") +
        "<span class='adm-st is-late'>помилки: " + cnt.bad + "</span>" + (cnt.shown ? "<span class='adm-st is-work'>подивився відповідь: " + cnt.shown + "</span>" : "") +
        "<span class='adm-st'>без відповіді: " + cnt.none + "</span></div>" +
        (r.sims.length ? "<p class='rv-sims'>Симуляція: " + r.sims.map(function (x) { return fmt(x.d) + " — <b>" + esc(x.pct) + "</b> (" + esc(x.pts) + (x.sec ? ", " + Math.round(x.sec / 60) + " хв" : "") + ")"; }).join("; ") +
          (r.sims.length > 1 ? "<br><span class='muted small'>Кілька спроб: у кожному завданні видно відповіді з усіх спроб, позначено остання.</span>" : "") + "</p>" : "") +
        "<div class='rv-filter' role='group'><button type='button' class='is-on' data-f='all'>Усі " + r.tasks.length + "</button><button type='button' data-f='bad'>Лише помилки " + (cnt.bad + cnt.fixed + cnt.shown) + "</button><button type='button' data-f='none'>Без відповіді " + cnt.none + "</button></div>";
      $("rv-body").innerHTML = head + "<div class='tr'><div class='cards'>" + r.tasks.map(function (t, i) { return reviewCard(t, i, sim); }).join("") + "</div></div>";
      var run = function () { if (window.renderMathInElement) window.renderMathInElement($("rv-body"), { delimiters: [{ left: "$", right: "$", display: false }], throwOnError: false }); };
      if (window.renderMathInElement) run(); else window.addEventListener("load", run, { once: true });
    });
  }
  $("rv-body").addEventListener("click", function (e) {
    var b = e.target.closest("[data-f]"); if (!b) return;
    $("rv-body").querySelectorAll("[data-f]").forEach(function (x) { x.classList.toggle("is-on", x === b); });
    var f = b.dataset.f;
    $("rv-body").querySelectorAll(".rv-card").forEach(function (c) {
      var st = c.dataset.st;
      c.hidden = f === "bad" ? ["bad", "fixed", "shown"].indexOf(st) < 0 : f === "none" ? st !== "none" : false;
    });
  });

  /* ---------- Призначення ---------- */
  function fillLists() {
    var progs = {}, to = [];
    S.students.forEach(function (s) { if (s.active) to.push(s.name); if (s.program) progs[s.program] = 1; });
    Object.keys(progs).forEach(function (p) { to.push(p); });
    to.push("всі");
    $("to-list").innerHTML = to.map(function (x) { return "<option value='" + esc(x) + "'>"; }).join("");
    $("prog-list").innerHTML = Object.keys(progs).map(function (x) { return "<option value='" + esc(x) + "'>"; }).join("");
    var seen = {}, src = [];
    S.ref.forEach(function (r) { if (!seen[r[0]]) { seen[r[0]] = 1; src.push(r[0] + " — " + r[1]); } });
    $("src-list").innerHTML = src.map(function (x) { return "<option value='" + esc(x) + "'>"; }).join("");
  }
  function srcCode() { return $("a-src").value.split(" — ")[0].trim(); }
  function refFor(code) { return S.ref.filter(function (r) { return low(r[0]) === low(code); }); }
  function onSrc() {
    var rows = refFor(srcCode()), secs = [];
    rows.forEach(function (r) { if (secs.indexOf(r[2]) < 0) secs.push(r[2]); });
    secs.push(S.sec.other || "Інше (без тренажера)");
    $("a-sec").innerHTML = secs.map(function (x) { return "<option>" + esc(x) + "</option>"; }).join("");
    onSec();
  }
  function onSec() {
    var sec = $("a-sec").value, rows = refFor(srcCode()).filter(function (r) { return r[2] === sec; });
    var parts = rows.filter(function (r) { return r[3] !== ""; });
    var opts = sec === S.sec.sim ? [] : ["<option value=''>" + (parts.length ? "усі підтеми" : "—") + "</option>"];
    parts.forEach(function (r) { opts.push("<option value='" + esc(r[3]) + "'>" + esc(r[3] + ". " + r[4]) + "</option>"); });
    if (!opts.length) opts.push("<option value=''>—</option>");
    $("a-part").innerHTML = opts.join("");
    onPart();
  }
  function onPart() {
    var sec = $("a-sec").value, p = $("a-part").value;
    var rows = refFor(srcCode()).filter(function (r) { return r[2] === sec && (p === "" || String(r[3]) === p); });
    var n = rows.reduce(function (s, r) { return s + r[5]; }, 0);
    var many = sec !== S.sec.sim && !(sec === S.sec.subs && p === "");
    $("a-nums").disabled = !many;
    if (!many) $("a-nums").value = "";
    $("a-count").textContent = n ? "(усього " + n + ")" : "";
  }
  $("a-src").addEventListener("change", onSrc);
  $("a-src").addEventListener("input", function () { if (refFor(srcCode()).length) onSrc(); });
  $("a-sec").addEventListener("change", onSec);
  $("a-part").addEventListener("change", onPart);

  function openAssign(to) {
    $("assign-form").reset(); $("a-err").hidden = true;
    $("a-to").value = to || "";
    var d = new Date(); d.setDate(d.getDate() + 7);
    $("a-deadline").value = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
    $("a-sec").innerHTML = ""; $("a-part").innerHTML = ""; $("a-count").textContent = "";
    $("dlg-assign").showModal();
  }
  $("assign-btn").addEventListener("click", function () { openAssign(""); });
  $("st-assign").addEventListener("click", function () { openAssign(S.cur ? S.cur.name : ""); });
  $("a-cancel").addEventListener("click", function () { $("dlg-assign").close(); });
  $("assign-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var a = { to: $("a-to").value.trim(), src: srcCode(), section: $("a-sec").value, part: $("a-part").value, nums: $("a-nums").value.trim(),
      deadline: $("a-deadline").value, title: $("a-title").value.trim(), desc: $("a-desc").value.trim() };
    if (a.section === (S.sec.other || "")) { if (!a.title) a.title = $("a-src").value.trim(); if (!refFor(a.src).length) a.src = ""; }
    else if (!refFor(a.src).length) { $("a-err").textContent = "Виберіть джерело зі списку."; $("a-err").hidden = false; return; }
    if (!a.to) { $("a-err").textContent = ERR.empty; $("a-err").hidden = false; return; }
    $("a-ok").disabled = true; $("a-ok").textContent = "Зберігаю…";
    api({ action: "assign", a: a }).then(function (r) {
      $("a-ok").disabled = false; $("a-ok").textContent = "Призначити";
      if (!r.ok) { $("a-err").textContent = ERR[r.error] || ERR.server; $("a-err").hidden = false; return; }
      $("dlg-assign").close();
      reloadOverview();
      if (S.cur && !$("view-student").hidden) openStudent(S.cur.name);
    });
  });

  /* ---------- Усі тести (каталог довідника) ---------- */
  var GROUPS = [
    { k: "У", name: "Уроки річного курсу", hint: "тренажери: підтеми, завдання НМТ і ЗНО, симуляції" },
    { k: "Т", name: "Теми НМТ і ЗНО", hint: "усі завдання минулих років за темою" },
    { k: "Н", name: "Повні тести НМТ минулих років", hint: "22 завдання · 60 хв" },
    { k: "С", name: "Тренувальні симуляції НМТ", hint: "22 завдання · 60 хв" },
  ];
  function sources() {
    var map = {}, list = [];
    S.ref.forEach(function (r) {
      var x = map[r[0]];
      if (!x) { x = map[r[0]] = { code: r[0], title: r[1], tags: r[6] || "", mine: r[7] || "", rows: [] }; list.push(x); }
      x.rows.push(r);
    });
    return list;
  }
  function inside(x) {
    var subs = x.rows.filter(function (r) { return r[2] === S.sec.subs; });
    var nmt = x.rows.filter(function (r) { return r[2] === S.sec.nmt; });
    var sim = x.rows.filter(function (r) { return r[2] === S.sec.sim; });
    var sum = function (a) { return a.reduce(function (s, r) { return s + Number(r[5] || 0); }, 0); };
    var out = [];
    if (subs.length) out.push(subs.length + " підтем · " + sum(subs) + " завд.");
    if (nmt.length) out.push((x.code[0] === "Т" ? "" : "НМТ і ЗНО: ") + sum(nmt) + " завд.");
    if (sim.length) out.push(sim.length > 1 ? sim.length + " симуляції по " + sim[0][5] : sim[0][5] + " завд. · 60 хв");
    return out.join(" · ");
  }
  // Посилання на перегляд: сторінка учня в режимі адмінки, відповіді не записуються.
  function pvLink(code, i) { return "/kurs/?pv=1#a=" + encodeURIComponent("Б-" + code + ":" + i); }
  function opens(x) {
    var ps = S.free[x.code] || [];
    if (!ps.length) return "<span class='muted small'>немає в банку</span>";
    if (ps.length === 1) return "<a class='btn btn-ghost adm-btn t-btn' target='_blank' rel='noopener' href='" + pvLink(x.code, 1) + "'>Відкрити</a>";
    return "<details class='t-open'><summary class='btn btn-ghost adm-btn t-btn'>Відкрити ▾</summary><ul>" + ps.map(function (p, i) {
      return "<li><a target='_blank' rel='noopener' href='" + pvLink(x.code, i + 1) + "'>" + esc(/^Підтема|^Симуляція|^Почати/.test(p.l) && p.tip ? p.tip : /^\d/.test(p.l) ? "Завдання № " + p.l : p.l) + "</a> <span class='muted'>· " + p.n + (p.sim ? " завд. · симуляція" : " завд.") + "</span></li>";
    }).join("") + "</ul></details>";
  }
  function renderTests() {
    var q = low($("tq").value), all = sources(), shown = 0;
    $("t-sub").textContent = "Відкрити — подивитися тест так, як його бачить учень (відповіді не зберігаються). Нові тести з’являються після «Кабінет → Оновити довідник» у таблиці.";
    var groups = GROUPS.map(function (g) {
      var items = all.filter(function (x) { return x.code[0] === g.k; });
      var hit = items.filter(function (x) { return !q || low(x.code + " " + x.title + " " + x.tags + " " + x.mine + " " + x.rows.map(function (r) { return r[4]; }).join(" ")).indexOf(q) >= 0; });
      if (!hit.length) return "";
      shown += hit.length;
      return "<details class='t-group'" + (q ? " open" : "") + "><summary><span class='t-gname'>" + esc(g.name) + "</span> <span class='adm-st'>" + (q ? hit.length + " з " : "") + items.length + "</span> <span class='muted small'>" + esc(g.hint) + "</span></summary>" +
        "<div class='adm-table-wrap'><table class='adm-table'><thead><tr><th>Код</th><th>Назва</th><th>Що всередині</th><th></th></tr></thead><tbody>" +
        hit.map(function (x) {
          return "<tr><td><code>" + esc(x.code) + "</code></td><td><b>" + esc(x.title) + "</b>" + (x.mine ? "<div class='muted small'>" + esc(x.mine) + "</div>" : "") + "</td><td>" + esc(inside(x)) + "</td>" +
            "<td class='t-acts'>" + opens(x) + "<button type='button' class='btn btn-ghost adm-btn t-btn t-as' data-code='" + esc(x.code) + "'>Призначити</button></td></tr>";
        }).join("") + "</tbody></table></div></details>";
    }).join("");
    $("t-body").innerHTML = groups ? "<details class='t-folder' open><summary><span class='t-ficon' aria-hidden='true'></span><span class='t-fname'>Річний курс НМТ</span> <span class='adm-st'>" + (q ? shown + " з " : "") + all.length + "</span></summary><div class='t-fbody'>" + groups + "</div></details>"
      : "<p class='muted'>Нічого не знайдено.</p>";
  }
  $("tq").addEventListener("input", renderTests);
  $("t-assign").addEventListener("click", function () { openAssign(""); });
  $("t-body").addEventListener("click", function (e) {
    var b = e.target.closest(".t-as"); if (!b) return;
    var x = refFor(b.getAttribute("data-code"))[0]; if (!x) return;
    openAssign("");
    $("a-src").value = x[0] + " — " + x[1];
    onSrc();
    $("a-to").focus();
  });

  /* ---------- Новий учень ---------- */
  $("add-student-btn").addEventListener("click", function () {
    $("student-form").reset(); $("s-err").hidden = true; $("s-ok").hidden = true; $("s-btn").hidden = false;
    $("dlg-student").showModal();
  });
  $("s-cancel").addEventListener("click", function () { $("dlg-student").close(); });
  $("student-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("s-name").value.trim(); if (!name) return;
    $("s-btn").disabled = true;
    api({ action: "addStudent", name: name, program: $("s-prog").value.trim() }).then(function (r) {
      $("s-btn").disabled = false;
      if (!r.ok) { $("s-err").textContent = ERR[r.error] || ERR.server; $("s-err").hidden = false; return; }
      $("s-err").hidden = true; $("s-btn").hidden = true;
      $("s-ok").innerHTML = "Додано. Код для учня: <code>" + esc(r.code) + "</code><br>Надішліть його учневі разом з посиланням snopykmath.com/kurs";
      $("s-ok").hidden = false;
      reloadOverview();
    });
  });

  /* ---------- Навігація ---------- */
  function route() {
    if (!S.code) return;
    var v = /^#v=([^|]+)\|(.+)$/.exec(location.hash);
    if (v) return openReview(decodeURIComponent(v[1]), decodeURIComponent(v[2]));
    var m = /^#s=(.+)$/.exec(location.hash);
    if (m) return openStudent(decodeURIComponent(m[1]));
    S.cur = null;
    show(location.hash === "#t" ? "tests" : "list");
    [].forEach.call(document.querySelectorAll(".adm-tabs a"), function (a) { a.classList.toggle("is-on", a.getAttribute("data-tab") === (location.hash === "#t" ? "tests" : "list")); });
  }
  window.addEventListener("hashchange", route);

  var saved = stored();
  if (saved) { show("loading"); login(saved, true); } else show("login");
})();
