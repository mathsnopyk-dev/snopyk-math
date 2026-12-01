/* Interactive fraction demos for the "Звичайні дроби" article: pizza, addition, multiplication, division */
(function () {
  const C = {
    bg: "#e8f0fe", ink: "#0b1b33", blue: "#004aad", blueFill: "#85b0ea", empty: "#ffffff",
    green: "#bdeeb4", greenLine: "#3f9a35", pink: "#f6b3c3", pinkLine: "#c2185b", taken: "#d9dfea",
  };
  const F = 'font-family="Montserrat, sans-serif"';
  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
  const lcm = (a, b) => (a * b) / gcd(a, b);
  const fr = (n, d) => `<span class="fr"><span>${n}</span><span>${d}</span></span>`;

  // n/d → simplified, with mixed number if > 1
  function nice(n, d) {
    if (n === 0) return "0";
    const g = gcd(n, d); n /= g; d /= g;
    if (d === 1) return String(n);
    if (n > d) return `${Math.floor(n / d)}${fr(n % d, d)}`;
    return fr(n, d);
  }
  function niceChain(n, d) {
    const g = gcd(n, d);
    let s = fr(n, d);
    if (g > 1 || n > d) s += " = " + nice(n, d);
    return s;
  }

  // pie: n equal slices, slices [from, to) filled with fill
  function pie(cx, cy, r, n, ranges, line) {
    let s = "";
    for (let i = 0; i < n; i++) {
      let fill = C.empty;
      for (const [from, to, f] of ranges) if (i >= from && i < to) fill = f;
      if (n === 1) { s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`; continue; }
      const a0 = -Math.PI / 2 + (2 * Math.PI * i) / n, a1 = -Math.PI / 2 + (2 * Math.PI * (i + 1)) / n;
      const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      const big = a1 - a0 > Math.PI ? 1 : 0;
      s += `<path d="M${cx},${cy} L${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${big} 1 ${x1.toFixed(1)},${y1.toFixed(1)} Z" fill="${fill}" stroke="${line}" stroke-width="2.5" stroke-linejoin="round"/>`;
    }
    return s + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.ink}" stroke-width="4"/>`;
  }

  // square grid: cols × rows, fill(c, r) → color
  function grid(x, y, size, cols, rows, fill, colLine, rowLine, opacity) {
    const cw = size / cols, ch = size / rows;
    let s = `<g opacity="${opacity == null ? 1 : opacity}">`;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++)
      s += `<rect x="${(x + c * cw).toFixed(1)}" y="${(y + r * ch).toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" fill="${fill(c, r) || C.empty}"/>`;
    if (colLine) for (let c = 1; c < cols; c++) s += `<line x1="${(x + c * cw).toFixed(1)}" y1="${y}" x2="${(x + c * cw).toFixed(1)}" y2="${y + size}" stroke="${colLine}" stroke-width="3"/>`;
    if (rowLine) for (let r = 1; r < rows; r++) s += `<line x1="${x}" y1="${(y + r * ch).toFixed(1)}" x2="${x + size}" y2="${(y + r * ch).toFixed(1)}" stroke="${rowLine}" stroke-width="3"/>`;
    return s + `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="none" stroke="${C.ink}" stroke-width="4"/></g>`;
  }
  const text = (x, y, t, size, color, anchor) =>
    `<text x="${x}" y="${y}" font-size="${size}" font-weight="800" fill="${color}" text-anchor="${anchor || "middle"}" ${F}>${t}</text>`;
  const svgFrac = (x, y, n, d, color) =>
    text(x, y, n, 26, color) + `<line x1="${x - 18}" y1="${y + 9}" x2="${x + 18}" y2="${y + 9}" stroke="${color}" stroke-width="3"/>` + text(x, y + 38, d, 26, color);

  // sliders: keep numerator ≤ max allowed and update its label
  function bind(box, draw) {
    const inputs = box.querySelectorAll("input");
    const sync = () => {
      box.querySelectorAll("[data-max-from]").forEach((inp) => {
        const src = box.querySelector(`[data-k="${inp.dataset.maxFrom}"]`);
        const mul = Number(inp.dataset.maxMul || 1);
        inp.max = Number(src.value) * mul;
        if (Number(inp.value) > Number(inp.max)) inp.value = inp.max;
      });
      box.querySelectorAll("input[type=range]").forEach((inp) => {
        const out = box.querySelector(`[data-out="${inp.dataset.k}"]`);
        if (out) out.textContent = inp.value;
      });
      const v = {};
      inputs.forEach((inp) => (v[inp.dataset.k] = inp.type === "checkbox" ? inp.checked : Number(inp.value)));
      draw(v);
    };
    inputs.forEach((inp) => inp.addEventListener("input", sync));
    sync();
  }

  /* 1. Що таке дріб: піца */
  const pizza = document.getElementById("drib-pizza");
  if (pizza) bind(pizza, (v) => {
    const n = v.n, d = v.d, pies = Math.max(1, Math.ceil(n / d));
    const r = pies > 1 ? 85 : 105, gap = 2 * r + 40, x0 = 310 - ((pies - 1) * gap) / 2;
    let s = "";
    for (let p = 0; p < pies; p++) {
      const k = Math.min(d, n - p * d);
      s += pie(x0 + p * gap, 125, r, d, [[0, k, C.blueFill]], C.blue);
    }
    pizza.querySelector("svg").innerHTML = `<rect width="620" height="250" rx="20" fill="${C.bg}"/>` + s;
    const sl = n === 1 ? "шматок" : n % 10 >= 2 && n % 10 <= 4 && (n < 10 || n > 20) ? "шматки" : "шматків";
    pizza.querySelector(".drib-out").innerHTML =
      `${fr(n, d)} — кожну піцу розрізали на <b>${d}</b> рівних частин і взяли <b>${n}</b> ${sl}` +
      (n > d ? `. Шматків більше, ніж в одній піці, тому ${fr(n, d)} = ${nice(n, d)}.` : n === d ? ". Це вся піца: дріб дорівнює 1." : ".");
  });

  /* 2. Додавання і віднімання */
  document.querySelectorAll("#drib-add, #drib-sub").forEach((add) => bind(add, (v) => {
    const { a, b, c, d } = v, minus = add.id === "drib-sub", common = v.common;
    const L = lcm(b, d), A = (a * L) / b, Cc = (c * L) / d;
    const n1 = common ? L : b, n2 = common ? L : d;
    let s = `<rect width="700" height="260" rx="20" fill="${C.bg}"/>`;
    s += pie(100, 130, 80, n1, [[0, common ? A : a, C.blueFill]], C.blue);
    s += text(205, 145, minus ? "−" : "+", 44, C.ink);
    s += pie(310, 130, 80, n2, [[0, common ? Cc : c, C.pink]], C.pinkLine);
    s += text(415, 145, "=", 44, C.ink);
    const out = add.querySelector(".drib-out");
    if (!common) {
      s += text(560, 160, "?", 80, C.blue);
      out.innerHTML = b === d
        ? `Шматки однакові, тому просто ${minus ? "віднімаємо" : "додаємо"} їх кількість. Увімкни «Розрізати на однакові шматки», щоб побачити відповідь.`
        : `Шматки різного розміру: <b>1/${b}</b> і <b>1/${d}</b> піци. ${minus ? "Відняти" : "Скласти"} їх «як є» не можна — спершу розріжемо обидві піци на однакові шматки.`;
    } else if (minus && Cc > A) {
      s += text(560, 160, "?", 80, C.blue);
      out.innerHTML = `Другий дріб більший за перший, тож відняти не вийде: шматків у нас ${A}, а забрати треба ${Cc}. Зменш другий дріб.`;
    } else {
      const R = minus ? A - Cc : A + Cc;
      if (R <= L) {
        s += pie(560, 130, 80, L, minus ? [[0, R, C.blueFill], [R, A, C.taken]] : [[0, A, C.blueFill], [A, R, C.pink]], C.blue);
      } else {
        s += pie(505, 130, 58, L, [[0, A, C.blueFill], [A, L, C.pink]], C.blue);
        s += pie(630, 130, 58, L, [[0, R - L, C.pink]], C.blue);
      }
      out.innerHTML = `${fr(a, b)} ${minus ? "−" : "+"} ${fr(c, d)} = ${fr(A, L)} ${minus ? "−" : "+"} ${fr(Cc, L)} = ${niceChain(R, L)}` +
        `<small>Обидві піци розрізали на ${L} шматків: ${fr(a, b)} — це ${A} шматків, ${fr(c, d)} — це ${Cc}.` +
        (minus ? ` З ${A} шматків забрали ${Cc} (сірі), лишилось ${R}.` : ` Разом ${R}.`) + `</small>`;
    }
    add.querySelector("svg").innerHTML = s;
  }));

  /* 3. Множення: квадрат на квадрат */
  const mul = document.getElementById("drib-mul");
  if (mul) bind(mul, (v) => {
    const { a, b, c, d } = v, t = v.t / 100, S = 220, X = 50, Y = 82;
    let s = `<rect width="620" height="330" rx="20" fill="${C.bg}"/>`;
    const inGreen = (col) => col < a, inPink = (row) => row >= d - c;
    if (t < 1) {
      s += grid(X, Y, S, b, 1, (col) => (inGreen(col) ? C.green : null), C.greenLine, null);
      const px = X + (350 - X) * (1 - t);
      s += grid(px, Y, S, 1, d, (col, row) => (inPink(row) ? C.pink : null), null, C.pinkLine, t > 0 ? 0.78 : 1);
      s += svgFrac(X + S / 2, 28, a, b, C.greenLine) + svgFrac(px + S / 2, 28, c, d, C.pinkLine);
    } else {
      s += grid(X, Y, S, b, d, (col, row) => (inGreen(col) && inPink(row) ? C.blue : inGreen(col) ? C.green : inPink(row) ? C.pink : null), C.greenLine, C.pinkLine);
      s += text(X + S / 2, 55, `${a}/${b} × ${c}/${d}`, 26, C.ink);
      s += text(450, 150, `${a * c}`, 54, C.blue) + `<line x1="400" y1="168" x2="500" y2="168" stroke="${C.ink}" stroke-width="4"/>` + text(450, 220, `${b * d}`, 54, C.ink);
      s += text(450, 260, "сині / усі клітинки", 15, C.ink);
    }
    mul.querySelector("svg").innerHTML = s;
    mul.querySelector(".drib-out").innerHTML = t < 1
      ? `Пересунь повзунок «Накласти» до кінця, щоб рожевий квадрат ліг на зелений.`
      : `${fr(a, b)} × ${fr(c, d)} = ${fr(a + "·" + c, b + "·" + d)} = ${niceChain(a * c, b * d)}` +
        `<small>Синіх клітинок ${a}·${c} = ${a * c} — це чисельник. Усього клітинок ${b}·${d} = ${b * d} — це знаменник.</small>`;
  });

  /* 4. Ділення: шоколадка і порції — скільки порцій по 1/d вийде з a/b шоколадки */
  const div = document.getElementById("drib-div");
  if (div) bind(div, (v) => {
    const { a, b, d } = v, L = lcm(b, d), A = (a * L) / b, P = L / d;
    const bars = Math.max(1, Math.ceil(A / L)), X = 30, W = 560, cw = W / L, H = 64;
    const full = Math.floor(A / P), rest = A - full * P;
    const CH = "#8b5a2b", CHL = "#a8743f", CHD = "#4a2c12";
    let s = "";
    for (let bar = 0; bar < bars; bar++) {
      const y = 46 + bar * 120;
      for (let i = 0; i < L; i++) {
        const k = bar * L + i, x = X + i * cw;
        if (k < A) {
          s += `<rect x="${x.toFixed(1)}" y="${y}" width="${cw.toFixed(1)}" height="${H}" fill="${CH}" stroke="${CHD}" stroke-width="2"/>`;
          if (cw > 14) s += `<rect x="${(x + 5).toFixed(1)}" y="${y + 6}" width="${(cw - 10).toFixed(1)}" height="${H - 12}" rx="3" fill="${CHL}"/>`;
        } else {
          s += `<rect x="${x.toFixed(1)}" y="${y}" width="${cw.toFixed(1)}" height="${H}" fill="none" stroke="#9aa6b8" stroke-width="1.5" stroke-dasharray="5 4"/>`;
        }
      }
      for (let g = 0; g < d; g++) {
        const k = bar * d + g, x = X + g * P * cw, w = P * cw;
        if (k < full) {
          s += `<rect x="${(x + 2).toFixed(1)}" y="${y - 6}" width="${(w - 4).toFixed(1)}" height="${H + 12}" rx="6" fill="none" stroke="${C.blue}" stroke-width="4"/>`;
          s += text((x + w / 2).toFixed(1), y + H + 30, w > 90 ? `${k + 1} порція` : k + 1, w > 90 ? 17 : 16, C.blue);
        } else if (k === full && rest) {
          s += `<rect x="${(x + 2).toFixed(1)}" y="${y - 6}" width="${(w - 4).toFixed(1)}" height="${H + 12}" rx="6" fill="none" stroke="${C.pinkLine}" stroke-width="3.5" stroke-dasharray="8 6"/>`;
          s += text((x + w / 2).toFixed(1), y + H + 30, w > 90 ? `${rest}/${P} порції` : "част.", w > 90 ? 17 : 14, C.pinkLine);
        }
      }
    }
    const h = 46 + bars * 120;
    div.querySelector("svg").setAttribute("viewBox", `0 0 620 ${h}`);
    div.querySelector("svg").innerHTML = `<rect width="620" height="${h}" rx="20" fill="${C.bg}"/>` + s;
    const res = nice(A, P), have = b === 1 ? (a === 1 ? "1 шоколадка" : `${a} шоколадки`) : `${a}/${b} шоколадки`;
    const pw = (n) => (n % 10 === 1 && n % 100 !== 11 ? "порція" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 > 20) ? "порції" : "порцій");
    const vy = (n) => (pw(n) === "порція" ? "Вийшла" : "Вийшло");
    div.querySelector(".drib-out").innerHTML =
      `${b === 1 ? a : fr(a, b)} : ${fr(1, d)} = ${res}` +
      `<small>Є ${have}, порція — 1/${d}. ` +
      (rest === 0 ? `${vy(full)} рівно ${full} ${pw(full)}.`
        : full === 0 ? `На повну порцію не вистачає: вийшло лише ${nice(rest, P)} порції.`
        
        : `${vy(full)} ${full} ${pw(full)} і ще ${nice(rest, P)} порції. Разом ${res}.`) +
      ` Те саме за правилом: ${b === 1 ? a : fr(a, b)} × ${d} = ${b === 1 ? a * d : niceChain(a * d, b)}.</small>`;
  });
})();
