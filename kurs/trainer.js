/* snopyk.math — розв'язування завдань у кабінеті (картки як у тренажерах уроків).
   Відповідей на сторінці немає: перевіряє і повертає їх скрипт кабінету. */
(function () {
  "use strict";

  var LET = "АБВГД";
  var SESS = { "осн": "основна сесія", "дод": "додаткова сесія", "осн1": "основна сесія, 1 зміна", "осн2": "основна сесія, 2 зміна",
    "дод1": "додаткова сесія, 1 зміна", "дод2": "додаткова сесія, 2 зміна", "демо": "демоваріант", "зосн": "основна сесія",
    "здод": "додаткова сесія", "зпроб": "пробне ЗНО", "здемо": "демоваріант", "зосн1": "1 сесія", "зосн2": "2 сесія",
    "зпроб1": "пробне ЗНО, 1 варіант", "зпроб2": "пробне ЗНО, 2 варіант" };
  var LVL = { L: "Легкий рівень", M: "Середній рівень", H: "Складний рівень" };
  var ERR = { network: "Немає зв’язку. Перевір інтернет і спробуй ще раз.", empty: "Впиши або обери відповідь." };

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function rich(s) { return esc(s).replace(/\[\[img:(data:image\/[a-z]+;base64,[A-Za-z0-9+\/=]+)\]\]/g, '<img class="oimg" alt="" src="$1">'); }
  function math(el) { if (window.renderMathInElement) window.renderMathInElement(el, { delimiters: [{ left: "$", right: "$", display: false }], throwOnError: false }); }
  function whenMath(fn) { if (window.renderMathInElement) fn(); else window.addEventListener("load", fn, { once: true }); }
  function blockHTML(b) {
    if (b.p != null) return "<p>" + rich(b.p) + "</p>";
    if (b.fig) return '<img class="fig" alt="Рисунок до завдання" src="' + b.fig.src + '" style="width:' + b.fig.w + 'px">';
    if (b.tbl) return '<table class="tbl">' + b.tbl.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + rich(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>";
    return "";
  }
  function solHTML(sol) {
    return "<h3>Розв’язання</h3><ol>" + sol.map(function (x) {
      return x.p != null ? "<li>" + x.p + "</li>" : '<li><div class="chain">' + x.c.map(function (c, i) { return "<div>$" + (i ? "= " : "") + c + "$</div>"; }).join("") + "</div></li>";
    }).join("") + "</ol>";
  }
  var maxPts = function (t) { return t.kind === "match" ? t.m.l.length : t.kind === "choice" ? 1 : 2; };
  // Системні вікна (alert/confirm) вбудовані браузери Telegram, Instagram тощо часто блокують,
  // тому всі повідомлення й підтвердження показуємо прямо на сторінці.
  function notice(root, txt) {
    var n = root.querySelector(".tr-notice");
    if (!n) { n = document.createElement("p"); n.className = "tr-notice"; n.setAttribute("role", "alert"); root.prepend(n); }
    n.textContent = txt; n.hidden = !txt;
    if (txt) n.scrollIntoView({ block: "center" });
  }
  function plural(n, one, few, many) {
    var a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
  }

  function metaHTML(t, i, sim) {
    var num = '<span class="k">' + (sim ? i + 1 : t.no || i + 1) + ".</span>";
    var src = t.y ? '<span class="badge">' + (t.s[0] === "з" ? "ЗНО" : "НМТ") + " " + t.y + "</span><span>" + (SESS[t.s] || "") +
      (t.d ? " · " + t.d + "." + t.y : "") + (!t.u && !sim ? " · завдання № " + t.n : "") + "</span>" : "";
    var pts = sim ? '<span class="pts">' + maxPts(t) + " " + plural(maxPts(t), "бал", "бали", "балів") + "</span>" : "";
    return '<div class="meta">' + num + src + pts + "</div>";
  }

  function answerHTML(t) {
    if (t.kind === "choice") {
      var long = t.o.some(function (o) { return o.replace(/\$[^$]*\$/g, "xxxx").length > 18; });
      var bare = t.o.every(function (o) { return !o; }); // варіанти відповіді є на рисунку
      return '<div class="opts' + (long ? " long" : bare ? " bare" : "") + '" role="radiogroup">' + t.o.map(function (o, i) {
        return '<button type="button" class="o" role="radio" aria-checked="false" data-l="' + LET[i] + '"><b>' + LET[i] + "</b><span>" + rich(o) + "</span></button>";
      }).join("") + "</div>";
    }
    if (t.kind === "match") {
      var h = t.m.h || ["", ""];
      var onPic = t.m.l.every(function (x) { return !x; }); // таблиця відповідності є на рисунку
      if (onPic) return '<div class="pick">' + t.m.l.map(function (x, i) {
          return '<div class="prow" data-r="' + (i + 1) + '"><span class="pn">' + (i + 1) + '</span><div class="ch">' +
            LET.slice(0, t.m.r.length).split("").map(function (L) { return '<button type="button" class="c" aria-pressed="false" data-l="' + L + '">' + L + "</button>"; }).join("") +
            "</div></div>";
        }).join("") + "</div>";
      return '<div class="mt"><div class="mcol">' + (h[0] ? "<h4>" + esc(h[0]) + "</h4>" : "") +
        t.m.l.map(function (x, i) { return '<div class="mi"><b>' + (i + 1) + "</b><span>" + rich(x) + "</span></div>"; }).join("") +
        '</div><div class="mcol">' + (h[1] ? "<h4>" + esc(h[1]) + "</h4>" : "") +
        (t.m.r.every(function (x) { return !x; }) ? "" : t.m.r.map(function (x, i) { return '<div class="mi"><b>' + LET[i] + "</b><span>" + rich(x) + "</span></div>"; }).join("")) +
        '</div></div><div class="pick">' + t.m.l.map(function (x, i) {
          return '<div class="prow" data-r="' + (i + 1) + '"><span class="pn">' + (i + 1) + '</span><div class="ch">' +
            LET.slice(0, t.m.r.length).split("").map(function (L) { return '<button type="button" class="c" aria-pressed="false" data-l="' + L + '">' + L + "</button>"; }).join("") +
            "</div></div>";
        }).join("") + "</div>";
    }
    if (t.kind === "open2") return '<div class="open2">' + [1, 2].map(function (k) { return '<label class="open">' + k + '. <input class="inp" inputmode="decimal" autocomplete="off" placeholder="число"></label>'; }).join("") + "</div>";
    if (t.kind === "long") return '<p class="longnote">Завдання з розгорнутою відповіддю: розв’яжи в зошиті й покажи викладачці.</p>';
    return '<label class="open">Відповідь: <input class="inp" inputmode="decimal" autocomplete="off" placeholder="число"></label>';
  }

  function readAnswer(el, t) {
    if (t.kind === "choice") { var b = el.querySelector('.o[aria-checked="true"]'); return b ? b.dataset.l : ""; }
    if (t.kind === "match") {
      var m = {}, any = false;
      el.querySelectorAll(".prow").forEach(function (r) { var b = r.querySelector('.c[aria-pressed="true"]'); if (b) { m[r.dataset.r] = b.dataset.l; any = true; } });
      return any ? m : null;
    }
    var ins = [].slice.call(el.querySelectorAll(".inp")).map(function (i) { return i.value.trim(); });
    return t.kind === "open2" ? ins : ins[0];
  }
  function isComplete(el, t, a) {
    if (t.kind === "match") return a && Object.keys(a).length === t.m.l.length;
    if (t.kind === "open2") return a.every(String);
    return !!a;
  }
  function clearMarks(el) { el.querySelectorAll(".is-ok,.is-bad").forEach(function (x) { x.classList.remove("is-ok", "is-bad"); }); }
  function applyMarks(el, t, marks) {
    if (!marks) return;
    if (t.kind === "choice") { var b = el.querySelector('.o[aria-checked="true"]'); if (b) b.classList.add(marks[0] ? "is-ok" : "is-bad"); }
    else if (t.kind === "match") el.querySelectorAll(".prow").forEach(function (r, i) { var b = r.querySelector('.c[aria-pressed="true"]'); if (b && marks[i] != null) b.classList.add(marks[i] ? "is-ok" : "is-bad"); });
    else el.querySelectorAll(".inp").forEach(function (inp, k) { if (inp.value.trim()) inp.classList.add(marks[k] ? "is-ok" : "is-bad"); });
  }
  function showCorrect(el, t, ans) {
    if (t.kind === "choice") el.querySelectorAll(".o").forEach(function (b) { if (b.dataset.l === String(ans).trim()) b.classList.add("is-ok"); });
    if (t.kind === "match") {
      var m = {};
      String(ans || "").split(";").forEach(function (p) { var r = p.trim().match(/^(\d)\s*[–-]\s*([А-Д])/); if (r) m[r[1]] = r[2]; });
      el.querySelectorAll(".prow").forEach(function (r) { r.querySelectorAll(".c").forEach(function (b) { if (m[r.dataset.r] === b.dataset.l) b.classList.add("is-ok"); }); });
    }
  }
  function addSol(el, sol) {
    if (!sol || el.querySelector(".solbtn")) return;
    var act = el.querySelector(".act");
    var b = document.createElement("button"); b.type = "button"; b.className = "btn ghost sm solbtn"; b.textContent = "Розв’язання";
    var box = document.createElement("div"); box.className = "sol"; box.hidden = true; box.innerHTML = solHTML(sol);
    b.onclick = function () {
      box.hidden = !box.hidden; b.textContent = box.hidden ? "Розв’язання" : "Сховати розв’язання";
      if (!box.hidden && !box.dataset.m) { math(box); box.dataset.m = 1; }
    };
    act.insertBefore(b, act.querySelector(".fb")); act.after(box);
  }

  /** Одна картка. opts: { i, sim, onCheck(el,t,answer) , onShow(el,t) } */
  function card(t, opts) {
    var el = document.createElement("article"); el.className = "card" + (opts.sim ? " sim" : "");
    el.dataset.tid = t.id;
    el.innerHTML = metaHTML(t, opts.i, opts.sim) + '<div class="q">' + t.b.map(blockHTML).join("") + "</div>" + answerHTML(t) +
      (t.kind === "long" ? "" : '<div class="act">' + (opts.sim ? "" : '<button type="button" class="btn primary sm chk">Перевірити</button><button type="button" class="btn ghost sm show">Показати відповідь</button>') + '<span class="fb" hidden></span></div>');
    if (t.kind === "long") return el;
    var fb = el.querySelector(".fb");
    el.say = function (cls, txt) { fb.hidden = false; fb.className = "fb " + cls; fb.textContent = txt; };
    var reset = function () { clearMarks(el); fb.hidden = true; if (opts.onChange) opts.onChange(el, t); };
    el.querySelectorAll(".o").forEach(function (b) {
      b.onclick = function () { el.querySelectorAll(".o").forEach(function (x) { x.setAttribute("aria-checked", "false"); }); b.setAttribute("aria-checked", "true"); reset(); };
    });
    el.querySelectorAll(".prow").forEach(function (r) {
      r.querySelectorAll(".c").forEach(function (b) {
        b.onclick = function () { r.querySelectorAll(".c").forEach(function (x) { x.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", "true"); reset(); };
      });
    });
    el.querySelectorAll(".inp").forEach(function (i) {
      i.addEventListener("input", reset);
      i.addEventListener("keydown", function (e) { if (e.key === "Enter" && !opts.sim) el.querySelector(".chk").click(); });
    });
    if (!opts.sim) {
      if (t.st) el.classList.add(t.st);
      if (t.sol) addSol(el, t.sol);
      if (t.st === "ok" && t.ans) el.say("ok", "Розв’язано правильно · відповідь: " + t.ans);
      el.querySelector(".chk").onclick = function () {
        var a = readAnswer(el, t);
        if (!isComplete(el, t, a)) return el.say("info", t.kind === "choice" ? "Обери варіант відповіді" : t.kind === "match" ? "Обери відповідь для кожного рядка" : "Впиши відповідь");
        opts.onCheck(el, t, a);
      };
      el.querySelector(".show").onclick = function () { opts.onShow(el, t); };
    }
    return el;
  }

  function fitOpts(root) {
    (root || document).querySelectorAll(".opts:not(.long)").forEach(function (box) {
      var over = function () { return [].some.call(box.querySelectorAll(".o"), function (o) { var sp = o.querySelector("span"); return o.scrollWidth > o.clientWidth + 1 || (sp && sp.scrollWidth > sp.clientWidth + 1); }); };
      box.classList.remove("c3", "c2");
      if (!over()) return;
      var cs = ["c3", "c2", "long"];
      for (var i = 0; i < cs.length; i++) { box.classList.remove("c3", "c2"); box.classList.add(cs[i]); if (!over()) return; }
    });
  }

  /* ---------- Тренування (підтеми, НМТ/ЗНО, теми) ---------- */
  function renderPractice(root, data, ctx) {
    var tasks = data.tasks, aid = data.a.id;
    var seen = {}, lastAt = {};
    var head = '<div class="tr-progress"><span id="tr-count"></span><span class="bar"><i id="tr-bar"></i></span></div>';
    var theory = (data.theory || []).filter(function (s) { return s.th && s.th.length; }).map(function (s) {
      return '<details class="theory"' + (data.theory.length === 1 ? " open" : "") + "><summary>Коротко з уроку · " + esc(s.name) + "</summary><ul>" +
        s.th.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul></details>";
    }).join("");
    // Кілька підтем: зліва меню підтем, справа — лише вибрана підтема (її теорія й завдання).
    var subIds = (data.theory || []).map(function (s) { return s.subId; }).filter(Boolean);
    var split = subIds.length > 1;
    if (split) {
      root.classList.add("tr-has-split");
      root.innerHTML = head + '<div class="tr-split"><nav class="tr-nav" aria-label="Підтеми"><div class="tr-nav-h">Підтеми</div>' +
        data.theory.map(function (s, i) {
          return s.subId ? '<button type="button" class="tr-nav-i" data-sub="' + esc(s.subId) + '"><span class="tr-nav-n">' + esc(s.name) + '</span><span class="tr-nav-c"></span></button>' : "";
        }).join("") + '<button type="button" class="tr-nav-i tr-nav-all" data-sub="*"><span class="tr-nav-n">Усі підтеми підряд</span><span class="tr-nav-c"></span></button></nav>' +
        '<div class="tr-main" id="tr-cards"></div></div>';
    } else root.innerHTML = head + theory + '<div class="cards" id="tr-cards"></div>';
    var cards = root.querySelector("#tr-cards"), lastLvl = "", multi = (data.theory || []).length > 1, lastSub = "";
    var panes = {};
    if (split) data.theory.forEach(function (s) {
      if (!s.subId) return;
      var p = document.createElement("section"); p.className = "cards tr-pane"; p.dataset.sub = s.subId;
      p.innerHTML = '<h3 class="sub-h">' + esc(s.name) + "</h3>" + (s.th && s.th.length ? '<details class="theory" open><summary>Коротко з уроку</summary><ul>' +
        s.th.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul></details>" : "");
      cards.appendChild(p); panes[s.subId] = p;
    });
    var SKEY = "snopyk-kurs:sub:" + aid;
    function pick(id, scroll) {
      if (id !== "*" && !panes[id]) id = subIds[0];
      Object.keys(panes).forEach(function (k) { panes[k].hidden = id !== "*" && k !== id; });
      root.querySelectorAll(".tr-nav-i").forEach(function (b) { b.classList.toggle("is-on", b.dataset.sub === id); b.setAttribute("aria-current", b.dataset.sub === id ? "true" : "false"); });
      try { sessionStorage.setItem(SKEY, id); } catch (e) {}
      var on = root.querySelector(".tr-nav-i.is-on");
      var nav = root.querySelector(".tr-nav");
      if (on && nav && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2);
      if (scroll) { var top = root.getBoundingClientRect().top + window.pageYOffset - 70; if (window.pageYOffset > top) window.scrollTo(0, top); }
    }
    if (split) root.querySelector(".tr-nav").addEventListener("click", function (e) { var b = e.target.closest(".tr-nav-i"); if (b) pick(b.dataset.sub, true); });
    function upd() {
      var g = tasks.filter(function (t) { return t.kind !== "long"; });
      var ok = g.filter(function (t) { return t.st === "ok"; }).length;
      root.querySelector("#tr-count").textContent = "Розв’язано правильно " + ok + " з " + g.length;
      root.querySelector("#tr-bar").style.width = (g.length ? 100 * ok / g.length : 0) + "%";
      if (split) root.querySelectorAll(".tr-nav-i").forEach(function (b) {
        var gs = b.dataset.sub === "*" ? g : g.filter(function (t) { return t.sub === b.dataset.sub; });
        var o = gs.filter(function (t) { return t.st === "ok"; }).length;
        b.querySelector(".tr-nav-c").textContent = o ? o + " / " + gs.length : String(gs.length);
        b.classList.toggle("is-done", gs.length > 0 && o === gs.length);
      });
      ctx.onProgress(ok, g.length);
    }
    var io = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting && !seen[e.target.dataset.tid]) seen[e.target.dataset.tid] = Date.now(); });
    }, { threshold: 0.3 }) : null;
    function secs(t) { var s0 = lastAt[t.id] || seen[t.id]; return s0 ? Math.round((Date.now() - s0) / 1000) : ""; }
    tasks.forEach(function (t, i) {
      if (split) {
        if (t.sub !== lastSub) { lastSub = t.sub; lastLvl = ""; }
        var box = panes[t.sub] || panes[subIds[0]];
      } else if (multi && t.sub && t.sub !== lastSub) {
        lastSub = t.sub; lastLvl = "";
        var sname = (data.theory.filter(function (s) { return s.subId === t.sub; })[0] || {}).name;
        if (sname) { var hs = document.createElement("h3"); hs.className = "sub-h"; hs.textContent = sname; cards.appendChild(hs); }
      }
      var dest = split ? box : cards;
      if (t.lvl && t.lvl !== lastLvl) { lastLvl = t.lvl; var h = document.createElement("div"); h.className = "lvl"; h.textContent = LVL[t.lvl]; dest.appendChild(h); }
      var el = card(t, {
        i: i,
        onCheck: function (el, t, a) {
          var b = el.querySelector(".chk"); b.disabled = true; b.textContent = "Перевіряю…";
          ctx.api({ action: "check", id: aid, tid: t.id, answer: a, sec: secs(t) }).then(function (r) {
            b.disabled = false; b.textContent = "Перевірити"; lastAt[t.id] = Date.now();
            if (!r.ok) return el.say("info", ERR[r.error] || "Не вдалося перевірити, спробуй ще раз");
            clearMarks(el); applyMarks(el, t, r.marks);
            el.classList.remove("ok", "bad"); el.classList.add(r.res);
            if (t.st !== "ok") t.st = r.res;
            el.say(r.res === "ok" ? "ok" : "bad", r.res === "ok" ? "Правильно!" : r.max > 1 && r.good ? "Правильно " + r.good + " з " + r.max : "Неправильно, спробуй ще");
            addSol(el, r.sol); upd();
          });
        },
        onShow: function (el, t) {
          var b = el.querySelector(".show"); b.disabled = true;
          ctx.api({ action: "show", id: aid, tid: t.id, sec: secs(t) }).then(function (r) {
            b.disabled = false;
            if (!r.ok) return el.say("info", ERR[r.error] || "Не вдалося, спробуй ще раз");
            showCorrect(el, t, r.ans);
            el.say("info", "Відповідь: " + r.ans + (r.u ? " (розв’язок викладача, офіційного ключа немає)" : ""));
            addSol(el, r.sol);
          });
        },
      });
      dest.appendChild(el);
      if (io) io.observe(el);
    });
    if (split) { var saved = ""; try { saved = sessionStorage.getItem(SKEY) || ""; } catch (e) {} pick(saved || subIds[0], false); }
    whenMath(function () { math(root); fitOpts(root); });
    upd();
  }

  /* ---------- Симуляція ---------- */
  function renderSim(root, data, ctx) {
    var aid = data.a.id, tasks = data.tasks, min = data.simMin || 60;
    var KEY = "snopyk-kurs:sim:" + ctx.code + ":" + aid, timer = null, done = false;
    function draft(v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(KEY) || "null"); if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) { return null; } }
    var pts = tasks.reduce(function (s, t) { return s + (t.kind === "long" ? 0 : maxPts(t)); }, 0);

    function intro() {
      var prev = (data.sims || []).map(function (s, i) { return "<li>Спроба " + (i + 1) + " · " + s.date.split("-").reverse().join(".") + ": <b>" + s.pts + " балів · " + s.pct + "%</b></li>"; }).join("");
      root.innerHTML = '<div class="intro-sim"><ul>' +
        "<li>" + tasks.length + " " + plural(tasks.length, "завдання", "завдання", "завдань") + " у форматі НМТ, разом " + pts + " " + plural(pts, "бал", "бали", "балів") + ".</li>" +
        "<li>Час – " + min + " хвилин. Таймер не зупиняється, навіть якщо закрити сторінку.</li>" +
        "<li>Перевірити відповідь до кінця не можна, як і на справжньому тесті.</li>" +
        "<li>Відкриту відповідь записуй числом: десятковий дріб – через кому, знак «мінус» – перед числом.</li></ul>" +
        (prev ? '<div class="prev"><h3>Твої спроби</h3><ul>' + prev + "</ul></div>" : "") +
        '<button class="btn primary" id="sim-go" type="button">' + (prev ? "Пройти ще раз" : "Почати симуляцію") + "</button></div>";
      root.querySelector("#sim-go").onclick = function () {
        var b = this; b.disabled = true; b.textContent = "Готую…";
        ctx.api({ action: "simStart", id: aid }).then(function (r) {
          if (!r.ok) { b.disabled = false; b.textContent = "Почати симуляцію"; return notice(root, ERR[r.error] || "Не вдалося почати, спробуй ще раз"); }
          draft({ start: Date.now(), ans: {} }); start();
        });
      };
    }

    function start() {
      var d = draft() || { start: Date.now(), ans: {} };
      var end = d.start + min * 60000;
      done = false;
      root.innerHTML = '<div class="simbar"><span>Симуляція · ' + tasks.length + " " + plural(tasks.length, "завдання", "завдання", "завдань") +
        '</span><span class="timer" id="timer"></span><button class="btn primary sm" id="fin" type="button">Завершити й перевірити</button><span class="simbar-ask" aria-live="polite"></span></div><div id="sim-res"></div><div class="cards" id="tr-cards"></div>';
      var cards = root.querySelector("#tr-cards");
      tasks.forEach(function (t, i) {
        var el = card(t, { i: i, sim: true, onChange: function (el, t) { var x = draft() || d; x.ans[t.id] = readAnswer(el, t); draft(x); } });
        restore(el, t, d.ans[t.id]);
        cards.appendChild(el);
      });
      whenMath(function () { math(root); fitOpts(root); });
      function tick() {
        var left = Math.max(0, end - Date.now()), m = Math.floor(left / 60000), s = Math.floor(left % 60000 / 1000);
        var el = root.querySelector("#timer"); if (!el) { clearInterval(timer); return; }
        el.textContent = m + ":" + (s < 10 ? "0" : "") + s; el.classList.toggle("low", left < 120000);
        if (left <= 0) finish(true);
      }
      tick(); clearInterval(timer); timer = setInterval(tick, 1000);
      root.querySelector("#fin").onclick = function () {
        var left = end - Date.now();
        var fin = this;
        if (left > 60000 && !fin.dataset.arm) {      // перше натискання — просимо підтвердити
          fin.dataset.arm = "1"; fin.textContent = "Так, завершити й перевірити"; fin.classList.add("arm");
          var m = Math.ceil(left / 60000);
          root.querySelector(".simbar-ask").textContent = "Ще є " + m + " хв. Натисни кнопку ще раз, щоб завершити.";
          clearTimeout(fin._t);
          fin._t = setTimeout(function () { delete fin.dataset.arm; fin.textContent = "Завершити й перевірити"; fin.classList.remove("arm"); root.querySelector(".simbar-ask").textContent = ""; }, 6000);
          return;
        }
        clearTimeout(fin._t); root.querySelector(".simbar-ask").textContent = "";
        finish(false);
      };
    }

    function restore(el, t, a) {
      if (a == null) return;
      if (t.kind === "choice") { var b = el.querySelector('.o[data-l="' + a + '"]'); if (b) b.setAttribute("aria-checked", "true"); }
      else if (t.kind === "match") el.querySelectorAll(".prow").forEach(function (r) { var b = r.querySelector('.c[data-l="' + a[r.dataset.r] + '"]'); if (b) b.setAttribute("aria-pressed", "true"); });
      else { var ins = el.querySelectorAll(".inp"); [].concat(a).forEach(function (v, k) { if (ins[k]) ins[k].value = v || ""; }); }
    }

    function finish(auto) {
      if (done) return; done = true; clearInterval(timer);
      var fin = root.querySelector("#fin"); fin.disabled = true; fin.textContent = "Перевіряю…";
      var answers = {}, els = root.querySelectorAll("#tr-cards .card");
      els.forEach(function (el, i) { var t = tasks[i]; if (t.kind !== "long") answers[t.id] = readAnswer(el, t); });
      var send = function () {
        ctx.api({ action: "simSubmit", id: aid, answers: answers }).then(function (r) {
          if (!r.ok) { fin.disabled = false; fin.textContent = "Надіслати ще раз"; fin.onclick = send; return notice(root, ERR[r.error] || "Не вдалося надіслати. Відповіді збережено, натисни «Надіслати ще раз»."); }
          notice(root, "");
          draft(null);
          els.forEach(function (el, i) {
            var t = tasks[i], x = r.res[t.id]; if (!x) return;
            el.querySelectorAll("button.o,button.c,input").forEach(function (b) { b.disabled = true; });
            el.classList.add(x.pts === x.max ? "ok" : "bad");
            applyMarks(el, t, x.marks); if (t.kind === "choice") showCorrect(el, t, x.ans);
            el.say(x.pts === x.max ? "ok" : "info", x.pts + " з " + x.max + " · правильна відповідь: " + x.ans + (x.u ? " (розв’язок викладача)" : ""));
            addSol(el, x.sol);
          });
          var cls = r.pct >= 80 ? "" : r.pct >= 50 ? " mid" : " low";
          var msg = r.pct >= 80 ? "Чудово! Тема засвоєна." : r.pct >= 50 ? "Непогано, але переглянь завдання з помилками." : "Варто ще раз повторити теорію й потренуватися.";
          root.querySelector("#sim-res").innerHTML = '<div class="result' + cls + '"><span>' + (auto ? "Час вийшов. " : "") + "Результат симуляції</span><b class=\"big\">" +
            r.got + " з " + r.max + " балів · " + r.pct + "%</b><span>" + msg + "</span><span>Результат уже бачить викладачка.</span></div>";
          fin.textContent = "Перевірено";
          data.sims = (data.sims || []).concat([{ date: new Date().toISOString().slice(0, 10), pts: r.got + " з " + r.max, pct: r.pct }]);
          ctx.onProgress(r.pct, 100, true);
          root.querySelector("#sim-res").scrollIntoView({ behavior: "smooth", block: "start" });
        });
      };
      send();
    }

    if (draft() && draft().start + min * 60000 > Date.now() - 5 * 60000) start(); else { draft(null); intro(); }
    return function stop() { clearInterval(timer); };
  }

  window.KursTrainer = {
    render: function (root, data, ctx) {
      (data.theory || []).forEach(function (s, i) { s.subId = null; });
      // зв'язуємо теорію з підтемами для заголовків
      var subs = []; data.tasks.forEach(function (t) { if (t.sub && subs.indexOf(t.sub) < 0) subs.push(t.sub); });
      (data.theory || []).forEach(function (s, i) { s.subId = subs[i] || null; });
      return data.a.kind === "sim" ? renderSim(root, data, ctx) : (renderPractice(root, data, ctx), function () {});
    },
  };
})();
