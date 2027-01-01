const app = document.getElementById("app");
const THEMES = ["night", "board", "graphite"];
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("ep_" + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("ep_" + k, JSON.stringify(v)); } catch {} }
};
let custom = null;   // предмет, загруженный из файла пользователя
let session = null;  // текущий тест
let timer;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Обычный формат из Word: "1. Вопрос", затем "А) ...", "Б) ..."; правильный всегда первый (А).
function parseLettered(text) {
  const letters = ["AА", "BБВ", "CСВ", "DГ", "EЕД"];
  const num = /^\s*(?:\*\*)?\d{1,4}\s*[.):](?!\d)\s*/, head = /^\s*(тема([\s:.]|$)|[tт]\s?-?\s?\d)/i;
  const out = []; let q = null;
  for (const line of text.replace(/^\uFEFF/, "").replace(/\u00A0/g, " ").split(/\r?\n/)) {
    const m = line.match(/^\s*(?:-\s*)?([A-Ea-eАБВГДЕС])\s?[).]\s*(.*)$/);
    const n = q ? q.answers.length : 0;
    if (num.test(line)) { q = { text: line.replace(num, "").replace(/\s*\*\*\s*$/, ""), answers: [] }; out.push(q); }
    else if (head.test(line) || /^\s*_{5,}/.test(line)) q = null;
    else if (q && m && n < 5 && letters[n].includes(m[1].toUpperCase())) q.answers.push({ text: m[2], ok: n === 0 });
    else if (q && line.trim()) { if (n) q.answers[n - 1].text += "\n" + line; else q.text += "\n" + line; }
  }
  out.forEach(q => { q.text = q.text.trim(); q.answers.forEach(x => x.text = x.text.trim()); });
  return out;
}

// Формат файла: "? вопрос", "+ верный ответ", "- неверный ответ".
// Строки с отступом в 4 пробела продолжают предыдущий вопрос или ответ (код и т. п.).
function parse(text) {
  let out = []; let q = null, last = null;
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(/^([?+-]) (.*)$/);
    if (m && m[1] === "?") { q = last = { text: m[2], answers: [] }; out.push(q); }
    else if (m && q) { last = { text: m[2], ok: m[1] === "+" }; q.answers.push(last); }
    else if (last && line.startsWith("    ")) last.text += "\n" + line.slice(4);
  }
  if (!out.length) out = parseLettered(text);
  return out.filter(q => q.text && q.answers.every(a => a.text) && q.answers.length > 1 && q.answers.filter(a => a.ok).length === 1)
    .map((q, i) => ({ ...q, id: i + 1, key: q.text + "|" + q.answers.find(a => a.ok).text }));
}

const indent = s => s.replace(/\n/g, "\n    ");
const subjects = () => custom ? [...CONFIG.subjects, custom] : CONFIG.subjects;
async function load(s) {
  if (s.questions) return s.questions;
  const r = await fetch(s.file, { cache: "no-cache" });
  if (!r.ok) throw new Error("Не найден файл " + s.file);
  return s.questions = parse(await r.text());
}

// обложки предметов: сколько вопросов из базы уже попадалось
const books = list => `<div class="grid">${list.map(s => `
  <a class="book" href="#/subject/${encodeURIComponent(s.id)}" data-id="${esc(s.id)}"><b>${esc(s.name)}</b>
  <div class="muted">${s.teacher ? "Преподаватель: " + esc(s.teacher) : "&nbsp;"}</div>${s.groups.map(g => `<span class="badge">${esc(g)}</span>`).join(" ") || "&nbsp;"}
  <div class="meter"><i style="width:0"></i></div><small class="muted">Загрузка…</small></a>`).join("")}</div>`;
const fillBooks = () => subjects().forEach(async s => {
  try {
    const qs = await load(s), seen = new Set(store.get("seen_" + s.id, []));
    const n = qs.filter(q => seen.has(q.key)).length;
    const el = app.querySelector(`.book[data-id="${CSS.escape(s.id)}"]`); if (!el) return;
    el.querySelector(".meter i").style.width = (qs.length ? n / qs.length * 100 : 0) + "%";
    el.querySelector("small").textContent = `Пройдено ${n} из ${qs.length} вопросов`;
  } catch {}
});

function home() {
  app.innerHTML = `
    <section class="hero"><h1>Сдай сессию<br><em>без шпаргалок</em></h1>
      <p class="muted">${esc(CONFIG.subtitle)}${CONFIG.university ? " · " + esc(CONFIG.university) : ""}</p></section>
    <h2>Твоя зачётка</h2>${books(subjects())}
    <h2>Как считаются баллы</h2>
    <p>Верно: <b>+${CONFIG.score.right}</b> · Неверно: <b>${CONFIG.score.wrong}</b> · Пропуск: <b>${CONFIG.score.skip}</b> · Максимум за экзамен: <b>${25 * CONFIG.score.right}</b></p>`;
  fillBooks();
}

function subjectList() {
  const sem = {};
  subjects().forEach(s => (sem[s.semester] ||= []).push(s));
  app.innerHTML = Object.entries(sem).map(([name, list]) => `<h2>${esc(name)}</h2>${books(list)}`).join("") + `
    <div class="panel center" style="margin-top:30px">Проверить свой файл с вопросами (.txt)<br><br><input type="file" id="file" accept=".txt"></div>`;
  fillBooks();
  document.getElementById("file").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const questions = parse(await f.text());
    if (!questions.length) return alert("Вопросы не найдены. Формат: 1. Вопрос, затем А) верный ответ, Б) ...");
    custom = { id: "custom", name: f.name, semester: "Мой файл", teacher: "", groups: [], questions };
    location.hash = "#/subject/custom";
  };
}

async function setup(id) {
  const s = subjects().find(x => x.id === id);
  if (!s) return location.hash = "#/subjects";
  app.innerHTML = `<p class="muted">Загрузка…</p>`;
  const qs = await load(s), n = qs.length;
  const fav = store.get("fav_" + id, []), miss = store.get("miss_" + id, []);
  const o = { preset: "exam", count: Math.min(25, n), from: 1, to: n, exam: false, keep: false };
  const presets = [["quick", "Быстрый тест (5)"], ["exam", "Экзамен (25)"], ["all", `Все вопросы (${n})`], ["miss", `Мои ошибки (${miss.length})`], ["fav", `Избранное (${fav.length})`]];

  const draw = () => {
    app.innerHTML = `<section class="panel"><h2>${esc(s.name)}</h2><p class="muted">Вопросов в базе: ${n}</p>
      <div class="tabs">${presets.map(p => `<button data-p="${p[0]}" class="${o.preset === p[0] ? "on" : ""}">${p[1]}</button>`).join("")}</div>
      <div class="row"><button data-m="0" class="${o.exam ? "" : "on"}">Основной режим</button>
        <button data-m="1" class="${o.exam ? "on" : ""}">Экзаменационный режим</button>
        <label><input type="checkbox" id="keep" ${o.keep ? "checked" : ""}> Без перемешивания вопросов</label></div>
      <label class="field">Количество вопросов: <b id="cv">${o.count}</b><input type="range" id="count" min="1" max="${n}" value="${o.count}"></label>
      <label class="field">С вопроса № <b id="fv">${o.from}</b><input type="range" id="from" min="1" max="${n}" value="${o.from}"></label>
      <label class="field">По вопрос № <b id="tv">${o.to}</b><input type="range" id="to" min="1" max="${n}" value="${o.to}"></label>
      <div class="row"><button class="primary" id="go">▶ Запустить</button><button id="dl">⬇ Скачать вопросы</button></div></section>`;
    app.querySelectorAll("[data-p]").forEach(b => b.onclick = () => {
      o.preset = b.dataset.p; o.from = 1; o.to = n;
      o.count = { quick: Math.min(5, n), exam: Math.min(25, n), all: n, miss: miss.length || 1, fav: fav.length || 1 }[o.preset];
      draw();
    });
    app.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { o.exam = b.dataset.m === "1"; draw(); });
    app.querySelector("#keep").onchange = e => o.keep = e.target.checked;
    [["count", "cv"], ["from", "fv"], ["to", "tv"]].forEach(([k, v]) => app.querySelector("#" + k).oninput = e => {
      o[k] = +e.target.value; app.querySelector("#" + v).textContent = o[k];
    });
    app.querySelector("#go").onclick = () => {
      const [a, b] = [Math.min(o.from, o.to), Math.max(o.from, o.to)];
      let pool = qs.filter(q => q.id >= a && q.id <= b);
      if (o.preset === "miss") pool = pool.filter(q => miss.includes(q.key));
      if (o.preset === "fav") pool = pool.filter(q => store.get("fav_" + id, []).includes(q.key));
      if (!pool.length) return alert("В этой подборке пока нет вопросов.");
      newTest(s, o, pool);
      location.hash = "#/test";
    };
    app.querySelector("#dl").onclick = () => {
      const text = qs.map(q => `? ${indent(q.text)}\n` + q.answers.map(a => `${a.ok ? "+" : "-"} ${indent(a.text)}`).join("\n")).join("\n\n");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
      link.download = s.id + ".txt"; link.click(); URL.revokeObjectURL(link.href);
    };
  };
  draw();
}

// Новый тест: сначала вопросы, которые ещё не попадались; когда они кончаются, круг начинается заново.
function newTest(s, o, pool) {
  const key = "seen_" + s.id;
  let seen = new Set(store.get(key, []));
  const mix = list => o.keep ? list : shuffle(list);
  const fresh = pool.filter(q => !seen.has(q.key)), old = pool.filter(q => seen.has(q.key));
  // повторы по тексту не отсеиваются: на экзамене могут быть разные версии одного вопроса
  const picked = [];
  const take = list => list.forEach(q => {
    if (picked.length < o.count && !picked.includes(q)) picked.push(q);
  });
  take(mix(fresh));
  if (picked.length < o.count) {
    pool.forEach(q => seen.delete(q.key));
    take(mix(old));
  }
  picked.forEach(q => seen.add(q.key));
  store.set(key, [...seen]);
  session = { s, start: Date.now(), o: { ...o }, pool, exam: o.exam, done: false, items: picked.map(q => ({ q, answers: shuffle(q.answers), pick: null })) };
}

// pick: null — без ответа, -1 — пропущен, иначе номер ответа
function test() {
  if (!session) return location.hash = "#/subjects";
  const { s, items, exam } = session;
  app.innerHTML = `<div class="bar"><div class="barrow"><span class="big" id="prog"></span><b>${esc(s.name)}</b><span id="time"></span><button class="primary" id="finish"></button></div>
    <div class="map">${items.map((_, i) => `<button data-i="${i}">${i + 1}</button>`).join("")}</div></div>
    <div class="quiz">${items.map((_, i) => `<div class="q" id="q${i}"></div>`).join("")}</div><dialog id="res"></dialog>`;
  app.querySelectorAll(".map button").forEach(b => b.onclick = () => document.getElementById("q" + b.dataset.i).scrollIntoView());
  const clock = () => {
    const t = Math.floor(((session.end || Date.now()) - session.start) / 1000);
    document.getElementById("time").textContent = `⏱ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  };
  clearInterval(timer); clock(); timer = setInterval(clock, 1000);
  const favKey = "fav_" + s.id;

  const card = i => {
    const it = items[i], el = document.getElementById("q" + i);
    const reveal = session.done || (!exam && it.pick !== null);
    const starred = store.get(favKey, []).includes(it.q.key);
    el.innerHTML = `<span class="num">${i + 1}<small>№${it.q.id} в базе</small></span><div class="qhead"><span class="qtext">${esc(it.q.text)}</span>
      <button class="star" title="В избранное">${starred ? "★" : "☆"}</button></div>` +
      it.answers.map((a, j) => {
        let cls = "";
        if (reveal) cls = a.ok ? "ok" : it.pick === j ? "bad" : "";
        else if (it.pick === j) cls = "picked";
        return `<button class="ans ${cls}" data-j="${j}" ${reveal ? "disabled" : ""}><i>${"ABCDEFGH"[j] || j + 1}</i><span>${esc(a.text)}</span></button>`;
      }).join("") +
      `<button class="ans skip ${it.pick === -1 ? "skipped" : ""}" data-j="-1" ${reveal ? "disabled" : ""}>Пропустить вопрос</button>`;
    el.querySelector(".star").onclick = () => {
      const f = store.get(favKey, []);
      store.set(favKey, f.includes(it.q.key) ? f.filter(t => t !== it.q.key) : [...f, it.q.key]);
      card(i);
    };
    el.querySelectorAll(".ans").forEach(b => b.onclick = () => {
      it.pick = +b.dataset.j; card(i); progress();
      if (!exam && items.every(x => x.pick !== null)) finish();
    });
  };
  const progress = () => {
    document.getElementById("prog").innerHTML = `${items.filter(x => x.pick !== null).length}<small> / ${items.length}</small>`;
    document.getElementById("finish").textContent = session.done ? "Результат" : "Завершить";
    app.querySelectorAll(".map button").forEach((b, i) => {
      const it = items[i], answered = it.pick !== null && it.pick !== -1;
      b.className = it.pick === -1 || (session.done && !answered) ? "skipped" : !answered ? "" :
        session.done || !exam ? (it.answers[it.pick].ok ? "ok" : "bad") : "done";
    });
  };
  const result = () => {
    const r = { right: 0, wrong: 0, skip: 0 };
    items.forEach(it => r[it.pick === null || it.pick === -1 ? "skip" : it.answers[it.pick].ok ? "right" : "wrong"]++);
    r.points = r.right * CONFIG.score.right + r.wrong * CONFIG.score.wrong + r.skip * CONFIG.score.skip;
    r.max = items.length * CONFIG.score.right;
    return r;
  };
  const show = () => {
    const r = result(), d = document.getElementById("res");
    const pct = Math.max(0, Math.round(r.points / r.max * 100));
    const [word, color] = pct >= 85 ? ["Отлично", "var(--ok)"] : pct >= 60 ? ["Хорошо", "var(--accent)"] : ["Ещё разок", "var(--accent2)"];
    d.innerHTML = `<h2>Результаты теста</h2><div class="stamp" style="--c:${color}">${word}<small>${r.points} из ${r.max} баллов</small></div>
      <p>✅ Правильных: <b>${r.right}</b><br>❌ Неправильных: <b>${r.wrong}</b><br>⏭ Пропущено: <b>${r.skip}</b></p>
      <form method="dialog" class="row"><button type="button" class="primary" id="again">🔁 Попробовать ещё раз</button><button>Закрыть</button></form>`;
    d.querySelector("#again").onclick = () => {
      newTest(s, session.o, session.pool);
      d.close(); window.scrollTo(0, 0); test();
    };
    d.showModal();
  };
  const finish = () => {
    if (!session.done) {
      session.done = true; session.end = Date.now(); clock();
      let miss = store.get("miss_" + s.id, []);
      items.forEach(it => {
        if (it.pick === null || it.pick === -1) return;
        miss = miss.filter(t => t !== it.q.key);
        if (!it.answers[it.pick].ok) miss.push(it.q.key);
      });
      store.set("miss_" + s.id, miss);
      store.set("history", [{ date: new Date().toLocaleString("ru"), name: s.name, ...result() }, ...store.get("history", [])].slice(0, 100));
      items.forEach((_, i) => card(i)); progress();
    }
    show();
  };
  items.forEach((_, i) => card(i)); progress();
  document.getElementById("finish").onclick = () => {
    const left = items.filter(x => x.pick === null).length;
    if (!session.done && left && !confirm(`Без ответа: ${left}. Завершить?`)) return;
    finish();
  };
}

function stats() {
  const h = store.get("history", []);
  app.innerHTML = `<section class="panel"><h2>Прогресс</h2>${h.length ? `<div style="overflow-x:auto"><table><tr><th>Дата</th><th>Предмет</th><th>Верно</th><th>Неверно</th><th>Баллы</th></tr>
    ${h.map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.name)}</td><td>${r.right}</td><td>${r.wrong}</td><td>${r.points} / ${r.max}</td></tr>`).join("")}</table></div>`
    : `<p class="muted">Пока нет пройденных тестов.</p>`}</section>`;
}

async function route() {
  clearInterval(timer);
  const [, page, arg] = location.hash.split("/");
  window.scrollTo(0, 0);
  try {
    if (page === "subjects") subjectList();
    else if (page === "subject") await setup(decodeURIComponent(arg));
    else if (page === "test") test();
    else if (page === "stats") stats();
    else home();
  } catch (e) { app.innerHTML = `<p class="muted">Ошибка: ${esc(e.message)}</p>`; }
}

document.documentElement.dataset.theme = store.get("dark", "night");
document.getElementById("paletteBtn").onclick = () => {
  const next = THEMES[(THEMES.indexOf(document.documentElement.dataset.theme) + 1) % THEMES.length];
  document.documentElement.dataset.theme = next; store.set("dark", next);
};
document.getElementById("logo").textContent = document.title = CONFIG.title;
window.onhashchange = route;
route();
