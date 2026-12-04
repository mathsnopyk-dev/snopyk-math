/* snopyk.math — особистий кабінет учня */
(function () {
  "use strict";

  // URL веб-застосунку Apps Script (Deploy → Web app). Вставити після розгортання.
  var API_URL = "https://script.google.com/macros/s/AKfycbxpaoWG5F4mz8_ThcG6w6NgQbeplPDwMBfjm6PmcNQ8s9Ss4iZjE4ZIolwNyx4M-V4Tig/exec";

  // Для локальної перевірки: на localhost можна підставити тестовий бекенд через ?api=...
  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var qApi = new URLSearchParams(location.search).get("api");
  if (isLocal && qApi) API_URL = qApi;

  var KEY = "snopyk-kurs:code";
  var $ = function (id) { return document.getElementById(id); };
  var state = { code: "", student: null, tasks: [], filter: "todo", stop: null };

  // Перегляд з адмінки: /kurs/?pv=1#a=Б-<код>:<частина> — відкриває завдання з кодом адмінки, нічого не записує.
  var PV = new URLSearchParams(location.search).get("pv") === "1" ? (function () {
    try { return localStorage.getItem("snopyk-kurs:admin") || ""; } catch (e) { return ""; }
  })() : "";

  function store(v) {
    try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) {}
  }
  function stored() { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } }

  function show(view) {
    ["login", "dash", "work", "loading"].forEach(function (v) { $("view-" + v).hidden = v !== view; });
    $("logout").hidden = !!PV || view === "login" || view === "loading";
    window.scrollTo(0, 0);
  }

  function api(body) {
    if (!API_URL) return Promise.resolve({ ok: false, error: "no_api" });
    if (PV) { body.admin = PV; body.preview = 1; }
    else if (state.code && !body.code) body.code = state.code;
    return fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // без preflight для Apps Script
      body: JSON.stringify(body),
      redirect: "follow",
    }).then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: "network" }; });
  }

  var ERR = {
    bad_code: "Такого коду немає. Перевір, чи правильно введено всі символи.",
    inactive: "Доступ до кабінету призупинено. Напиши викладачці.",
    too_many: "Забагато спроб входу. Спробуй ще раз за 10 хвилин.",
    network: "Немає зв’язку. Перевір інтернет і спробуй ще раз.",
    no_api: "Кабінет ще налаштовується. Спробуй трохи пізніше.",
    no_task: "Це завдання більше не призначене. Онови сторінку.",
    server: "Щось пішло не так. Спробуй ще раз.",
  };

  /* ---------- Вхід ---------- */
  function login(code, silent) {
    var btn = $("login-btn"), err = $("login-err"), inp = $("code");
    if (!silent) { btn.disabled = true; btn.textContent = "Перевіряю…"; }
    return api({ action: "login", code: code }).then(function (res) {
      btn.disabled = false; btn.textContent = "Увійти";
      if (res.ok) {
        state.code = code; store(code);
        state.student = res.student;
        renderDash(res.student, res.tasks || []);
        loadBank();
        route();
        return;
      }
      // Збережений код забуваємо лише тоді, коли він справді недійсний (не через збій мережі).
      if (res.error === "bad_code" || res.error === "inactive") store("");
      show("login");
      err.textContent = ERR[res.error] || ERR.server; err.hidden = false;
      inp.setAttribute("aria-invalid", res.error === "bad_code" ? "true" : "false");
      if (silent) inp.value = code;
      inp.focus();
    });
  }

  $("login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var inp = $("code"), err = $("login-err");
    var code = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 8) {
      err.textContent = "Код має містити 8 символів (дефіс можна не вводити)."; err.hidden = false;
      inp.setAttribute("aria-invalid", "true"); inp.focus(); return;
    }
    login(code, false);
  });
  $("code").addEventListener("input", function () {
    $("login-err").hidden = true; this.removeAttribute("aria-invalid");
  });

  $("logout").addEventListener("click", function () {
    if (state.stop) state.stop();
    store(""); state.code = ""; state.tasks = [];
    $("code").value = ""; $("login-err").hidden = true;
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    show("login"); $("code").focus();
  });

  /* ---------- Кабінет ---------- */
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }
  function fmt(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? m[3] + "." + m[2] + "." + m[1] : iso;
  }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function linkify(s) {
    return esc(s).replace(/https:\/\/[^\s<]+[^\s<.,;:!?)»]/g, function (u) {
      return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + (u.length > 48 ? u.slice(0, 45) + "…" : u) + "</a>";
    });
  }
  function plural(n, one, few, many) {
    var a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
  }

  function statusOf(t) {
    if (t.done) return { cls: "is-done", pill: '<span class="pill pill-done">Виконано' + (t.doneAt ? " " + fmt(t.doneAt) : "") + "</span>" };
    if (!t.deadline) return { cls: "", pill: '<span class="pill">Без дедлайну</span>' };
    var d = daysBetween(today(), t.deadline);
    if (d < 0) return { cls: "is-late", late: true, pill: '<span class="pill pill-late">Прострочено · до ' + fmt(t.deadline) + "</span>" };
    if (d === 0) return { cls: "is-soon", pill: '<span class="pill pill-soon">Сьогодні</span>' };
    if (d <= 2) return { cls: "is-soon", pill: '<span class="pill pill-soon">До ' + fmt(t.deadline) + " · ще " + d + " " + plural(d, "день", "дні", "днів") + "</span>" };
    return { cls: "", pill: '<span class="pill">До ' + fmt(t.deadline) + "</span>" };
  }

  function progressOf(t) {
    if (t.kind === "sim") {
      return t.score != null ? '<span class="pill pill-score">Найкращий результат ' + t.score + "%" + (t.attempts > 1 ? " · спроб " + t.attempts : "") + "</span>" : "";
    }
    if (t.kind === "subs" || t.kind === "nmt") {
      var pct = t.total ? Math.round(100 * t.solved / t.total) : 0;
      return '<div class="mini"><span class="mini-bar"><i style="width:' + pct + '%"></i></span><span>Розв’язано ' + t.solved + " з " + t.total + "</span></div>";
    }
    return "";
  }

  function btnOf(t) {
    if (t.kind === "text") return '<button type="button" class="task-btn" data-act="done" data-id="' + esc(t.id) + '" data-done="' + (t.done ? 1 : 0) + '">' +
      (t.done ? "Повернути в роботу" : "Позначити виконаним") + "</button>";
    var label = t.kind === "sim" ? (t.done ? "Пройти ще раз" : "Почати симуляцію") : t.done ? "Переглянути" : t.tried ? "Продовжити" : "Почати";
    return '<a class="task-btn task-go" href="#a=' + encodeURIComponent(t.id) + '">' + label + "</a>";
  }

  function renderDash(student, tasks) {
    $("dash-name").textContent = student.name;
    $("dash-program").textContent = student.program || "Учень";
    state.tasks = tasks;
    renderTasks();
  }

  function renderTasks() {
    var ts = state.tasks, all = ts.length;
    var done = ts.filter(function (t) { return t.done; }).length;
    var late = ts.filter(function (t) { return statusOf(t).late; }).length;
    var pct = all ? Math.round(100 * done / all) : 0;
    $("st-all").textContent = all; $("st-done").textContent = done; $("st-late").textContent = late;
    $("f-todo").textContent = all - done; $("f-done").textContent = done;
    $("ring-pct").textContent = pct + "%";
    $("ring").setAttribute("aria-label", "Виконано " + pct + "% завдань");
    requestAnimationFrame(function () { $("ring-fg").style.strokeDashoffset = String(314.16 * (1 - pct / 100)); });
    $("dash-lead").textContent = !all ? "Поки що завдань немає. Щойно викладачка щось призначить, воно з’явиться тут."
      : all === done ? "Усі завдання виконано. Так тримати!"
      : "До виконання: " + (all - done) + " " + plural(all - done, "завдання", "завдання", "завдань") + (late ? ", з них прострочено: " + late : "") + ".";

    document.querySelectorAll(".chip").forEach(function (c) { c.setAttribute("aria-selected", String(c.dataset.f === state.filter)); });
    var list = ts.filter(function (t) { return state.filter === "all" || (state.filter === "done" ? t.done : !t.done); });
    $("tasks").innerHTML = list.map(function (t) {
      var s = statusOf(t);
      var kind = { subs: "Тренажер", nmt: "Завдання НМТ і ЗНО", sim: "Симуляція НМТ" }[t.kind];
      return '<li class="task ' + s.cls + '">' +
        "<div>" + (kind ? '<div class="task-kind">' + kind + "</div>" : "") + '<div class="task-title">' + esc(t.title) + "</div>" +
        (t.desc ? '<div class="task-desc">' + linkify(t.desc) + "</div>" : "") +
        progressOf(t) + '<div class="task-meta">' + s.pill + "</div></div>" + btnOf(t) + "</li>";
    }).join("");
    $("empty").hidden = list.length > 0;
    $("empty-txt").textContent = !all ? "Тут з’являться завдання від викладачки."
      : state.filter === "done" ? "Ще немає виконаних завдань." : "Усе виконано! Нових завдань поки немає.";
  }

  document.querySelectorAll(".chip").forEach(function (c) {
    c.addEventListener("click", function () { state.filter = c.dataset.f; renderTasks(); });
  });

  $("tasks").addEventListener("click", function (e) {
    var b = e.target.closest('.task-btn[data-act="done"]'); if (!b) return;
    var id = b.dataset.id, makeDone = b.dataset.done !== "1";
    b.disabled = true; b.textContent = "Зберігаю…";
    api({ action: "done", id: id, done: makeDone }).then(function (res) {
      if (res.ok) { state.tasks = res.tasks; renderTasks(); return; }
      b.disabled = false; b.textContent = makeDone ? "Позначити виконаним" : "Повернути в роботу";
      b.insertAdjacentHTML("afterend", '<span class="task-err" role="alert">' + esc(ERR[res.error] || ERR.server) + "</span>");
    });
  });

  /* ---------- Банк завдань (вільна практика) ---------- */
  function loadBank() {
    return api({ action: "bank" }).then(function (r) {
      if (!r.ok) { $("bank").innerHTML = '<p class="work-err">' + esc(ERR[r.error] || ERR.server) + "</p>"; return; }
      state.bank = r.topics || [];
      state.pages = r.pages || [];
      renderBank();
    });
  }

  var BANK_UNIT = { tema: ["тема", "теми", "тем"], urok: ["урок", "уроки", "уроків"], nmt: ["тест", "тести", "тестів"], sim: ["симуляція", "симуляції", "симуляцій"] };
  function bankInfo(t) {
    if (t.k === "urok") return t.parts.filter(function (p) { return /^Підтема/.test(p.l); }).length + " " + plural(t.parts.filter(function (p) { return /^Підтема/.test(p.l); }).length, "підтема", "підтеми", "підтем");
    if (t.k === "nmt" || t.k === "sim") return t.parts[0].n + " " + plural(t.parts[0].n, "завдання", "завдання", "завдань") + " · " + (t.m || 60) + " хв";
    return t.n + " " + plural(t.n, "завдання", "завдання", "завдань");
  }
  function renderBank() {
    // У банку лише сторінка «НМТ і ЗНО за темами» (картка вгорі) і повні тести НМТ минулих років.
    // Теми, уроки й симуляції С можна й далі призначати через таблицю — вони відкриються в «Моїх завданнях».
    var ts = (state.bank || []).filter(function (t) { return t.k === "nmt"; }), open = state.bankOpen || {};
    if (!ts.length && !(state.pages || []).length) { $("bank-h").hidden = true; $("bank").previousElementSibling.hidden = true; $("bank").innerHTML = ""; return; }
    var groups = [];
    ts.forEach(function (t) {
      var g = groups.filter(function (x) { return x.name === t.g; })[0];
      if (!g) groups.push(g = { name: t.g || "Інше", k: t.k || "tema", items: [] });
      g.items.push(t);
    });
    var pages = (state.pages || []).map(function (p) {
      return '<a class="bank-page" href="#p=' + encodeURIComponent(p.k) + '"><span class="bank-page-t">' + esc(p.t) + '</span>' +
        '<span class="bank-page-d">' + esc(p.d || "Уся сторінка з фільтрами за роками, НМТ/ЗНО і темами") + '</span><span class="bank-page-go" aria-hidden="true">→</span></a>';
    }).join("");
    $("bank").innerHTML = pages + groups.map(function (g, gi) {
      var u = BANK_UNIT[g.k] || BANK_UNIT.tema, done = 0;
      g.items.forEach(function (t) { t.parts.forEach(function (p) { done += p.sim ? (p.tried ? 1 : 0) : p.ok; }); });
      return '<details class="bank-group" data-g="' + gi + '"' + (open[gi] ? " open" : "") + ">" +
        "<summary><span>" + esc(g.name) + '</span><span class="bank-count">' + (done ? "✓ " + done + " · " : "") + g.items.length + " " + plural(g.items.length, u[0], u[1], u[2]) + "</span></summary>" +
        '<ul class="bank-topics" role="list">' + g.items.map(function (t) {
          return '<li class="bank-topic"><div class="bank-name">' + esc(t.t) + '<span class="bank-n">' + bankInfo(t) + "</span></div>" +
            '<div class="bank-parts">' + t.parts.map(function (p) {
              var cls, tip, badge = "";
              if (p.sim) {
                cls = p.tried ? " is-full" : "";
                tip = (p.tip ? p.tip + ". " : "") + (p.tried ? "Найкращий результат: " + p.best + "%" : "Ще не проходилась");
                if (p.tried) badge = "<i>" + p.best + "%</i>";
              } else {
                cls = p.ok && p.ok === p.n ? " is-full" : p.tried ? " is-started" : "";
                tip = (p.tip ? p.tip + ". " : "") + (p.tried ? "Розв’язано правильно " + p.ok + " з " + p.n : "Ще не розв’язувалось");
                if (p.tried) badge = "<i>" + p.ok + "</i>";
              }
              return '<a class="bank-part' + cls + (p.sim ? " is-sim" : "") + '" href="#a=' + encodeURIComponent("Б-" + t.c + ":" + p.p) + '" title="' + esc(tip) + '">' +
                esc(p.l) + badge + "</a>";
            }).join("") + "</div></li>";
        }).join("") + "</ul></details>";
    }).join("");
  }

  $("bank").addEventListener("toggle", function (e) {
    var d = e.target; if (!d.dataset || d.dataset.g == null) return;
    state.bankOpen = state.bankOpen || {};
    state.bankOpen[d.dataset.g] = d.open;
  }, true);

  /* ---------- Розв'язування ---------- */
  function openWork(id) {
    if (state.stop) { state.stop(); state.stop = null; }
    var t = state.tasks.filter(function (x) { return x.id === id; })[0];
    $("work-title").textContent = t ? t.title : "Завдання";
    $("work-sub").textContent = PV ? "Перегляд з адмінки · відповіді не зберігаються" : t && t.deadline ? "Дедлайн: " + fmt(t.deadline) : /^Б-/.test(id) ? "Банк завдань · вільна практика" : "";
    $("work-body").innerHTML = '<div class="kurs-loading"><span class="spinner" aria-hidden="true"></span><span>Завантажую завдання…</span></div>';
    show("work");
    api({ action: "open", id: id }).then(function (r) {
      if (!r.ok) { $("work-body").innerHTML = '<p class="work-err">' + esc(ERR[r.error] || ERR.server) + "</p>"; return; }
      $("work-title").textContent = r.a.title;
      $("work-src").textContent = r.srcTitle || "";
      state.stop = window.KursTrainer.render($("work-body"), r, {
        api: api, code: PV ? "admin-preview" : state.code,
        onProgress: function () { state.dirty = true; },
      });
    });
  }

  /* Готова HTML-сторінка банку: приходить зі скрипта тільки після входу, показуємо у вікні на всю ширину. */
  function openPage(k) {
    if (state.stop) { state.stop(); state.stop = null; }
    var p = (state.pages || []).filter(function (x) { return x.k === k; })[0];
    $("view-work").classList.add("is-page");
    $("work-src").textContent = "";
    $("work-title").textContent = p ? p.t : "Банк завдань";
    $("work-sub").textContent = "Банк завдань · вільна практика";
    $("work-body").innerHTML = '<div class="kurs-loading"><span class="spinner" aria-hidden="true"></span><span>Завантажую сторінку… Вона велика, це може зайняти кілька секунд.</span></div>';
    show("work");
    api({ action: "page", k: k }).then(function (r) {
      if (!r.ok) { $("work-body").innerHTML = '<p class="work-err">' + esc(ERR[r.error] || ERR.server) + "</p>"; return; }
      var f = document.createElement("iframe");
      f.className = "page-frame";
      f.title = r.t || "Банк завдань";
      // Шапку й підвал самої сторінки ховаємо: у кабінеті вже є свої, тож сторінка виглядає як частина кабінету.
      var fix = "<style>.top-bar,.site-foot{display:none!important}.wrap{padding-block:4px 40px!important}</style>";
      f.srcdoc = r.html.indexOf("</head>") > 0 ? r.html.replace("</head>", fix + "</head>") : fix + r.html;
      $("work-body").innerHTML = "";
      $("work-body").appendChild(f);
    });
  }

  function route() {
    var m = /^#a=(.+)$/.exec(location.hash), pm = /^#p=(.+)$/.exec(location.hash);
    $("view-work").classList.remove("is-page");
    if (pm && state.code) { openPage(decodeURIComponent(pm[1])); return; }
    if (m && state.code) { openWork(decodeURIComponent(m[1])); return; }
    if (state.stop) { state.stop(); state.stop = null; }
    show("dash");
    if (state.dirty && state.code) {
      state.dirty = false;
      api({ action: "login" }).then(function (r) { if (r.ok) { state.tasks = r.tasks; renderTasks(); } });
      loadBank();
    }
  }
  window.addEventListener("hashchange", route);
  $("work-back").addEventListener("click", function (e) {
    if (PV) { e.preventDefault(); location.href = "/kurs/admin/#t"; return; }
    location.hash = "";
  });

  $("year").textContent = new Date().getFullYear();

  if (PV) {
    $("work-back").textContent = "← До всіх тестів";
    state.code = "admin-preview"; // лише позначка «увійшли»; у запити йде код адмінки (див. api)
    if (/^#a=/.test(location.hash)) route(); else location.href = "/kurs/admin/#t";
    return;
  }
  var saved = stored();
  if (saved) { show("loading"); login(saved, true); }
  else show("login");
})();
