/* snopyk.math — адмінка кабінету учнів (тільки для викладачки) */
(function () {
  "use strict";

  var API_URL = "https://script.google.com/macros/s/AKfycbxpaoWG5F4mz8_ThcG6w6NgQbeplPDwMBfjm6PmcNQ8s9Ss4iZjE4ZIolwNyx4M-V4Tig/exec";
  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var qApi = new URLSearchParams(location.search).get("api");
  if (isLocal && qApi) API_URL = qApi;

  var KEY = "snopyk-kurs:admin";
  var $ = function (id) { return document.getElementById(id); };
  var S = { code: "", students: [], ref: [], sec: {}, cur: null };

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
    ["login", "list", "student", "loading"].forEach(function (x) { $("view-" + x).hidden = x !== v; });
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
    renderStudents();
    fillLists();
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
          return "<tr><td><b>" + esc(x.title) + "</b><div class='muted small'>" + esc(x.id) + (x.src ? " · " + esc(x.src) : "") + (x.created ? " · створено " + fmt(x.created) : "") + "</div></td>" +
            "<td>" + esc(x.to) + "</td><td>" + (x.deadline ? fmt(x.deadline) : "—") + "</td>" +
            "<td><span class='adm-st " + st[1] + "'>" + st[0] + "</span></td><td>" + resultOf(x) + "</td>" +
            "<td><button type='button' class='adm-x' data-del='" + esc(x.id) + "' title='Видалити призначення'>✕</button></td></tr>";
        }).join("") + "</tbody></table></div>"
        : "<p class='muted'>Ще нічого не призначено.</p>");
  }
  function freeName(id) {
    var m = /^Б-(.+):(\d+)$/.exec(id); if (!m) return id;
    var r = S.ref.filter(function (x) { return x[0] === m[1]; })[0];
    return (r ? r[1] : m[1]) + " · частина " + m[2];
  }
  function freeHtml(fr) {
    if (!fr || !fr.length) return "";
    return "<h2 class='adm-h2'>Вільна практика з банку <span class='muted'>" + fr.length + "</span></h2><div class='adm-table-wrap'><table class='adm-table'><thead><tr><th>Що</th><th>Результат</th><th>Остання дія</th></tr></thead><tbody>" +
      fr.map(function (x) {
        return "<tr><td>" + esc(freeName(x.id)) + "</td><td>" + (x.attempts ? "<b>" + x.best + "%</b> · спроб " + x.attempts : x.tried ? "правильно " + x.ok + " з " + x.tried + " спробуваних" : "відкрив, ще не завершив") + "</td><td>" + fmt(x.last) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }
  function logHtml(log) {
    return "<h2 class='adm-h2'>Усі дії <span class='muted'>" + log.length + (log.length >= 400 ? " останніх" : "") + "</span></h2>" +
      (log.length ? "<div class='adm-table-wrap adm-log'><table class='adm-table'><thead><tr><th>Дата</th><th>Призначення</th><th>№</th><th>Дія</th><th>Відповідь</th><th>Результат</th><th>Бали</th><th class='num'>Час, с</th></tr></thead><tbody>" +
        log.map(function (x) {
          var cls = x[6] === "правильно" ? "is-ok" : x[6] === "неправильно" ? "is-late" : x[6] === "частково" ? "is-work" : "";
          return "<tr><td>" + fmt(x[0]) + "</td><td>" + esc(/^Б-/.test(x[1]) ? freeName(x[1]) : x[1]) + "</td><td>" + esc(x[3]) + "</td><td>" + esc(x[4]) + "</td><td>" + esc(x[5]) + "</td>" +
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
    var m = /^#s=(.+)$/.exec(location.hash);
    if (m) openStudent(decodeURIComponent(m[1]));
    else { S.cur = null; show("list"); }
  }
  window.addEventListener("hashchange", route);

  var saved = stored();
  if (saved) { show("loading"); login(saved, true); } else show("login");
})();
