const app = document.getElementById("app");
const THEMES = ["dark", "ocean", "light"];
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("ep_" + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("ep_" + k, JSON.stringify(v)); } catch {} }
};
let custom = null;   // предмет, загруженный из файла пользователя
let session = null;  // текущий тест

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Формат файла: "? вопрос", "+ верный ответ", "- неверный ответ".
// Строки с отступом в 4 пробела продолжают предыдущий вопрос или ответ (код и т. п.).
function parse(text) {
  const out = []; let q = null, last = null;
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(/^([?+-]) (.*)$/);
    if (m && m[1] === "?") { q = last = { text: m[2], answers: [] }; out.push(q); }
    else if (m && q) { last = { text: m[2], ok: m[1] === "+" }; q.answers.push(last); }
    else if (last && line.startsWith("    ")) last.text += "\n" + line.slice(4);
  }
  return out.filter(q => q.answers.length > 1 && q.answers.filter(a => a.ok).length === 1)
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

function home() {
  const features = [["📚", "Разные предметы", "Тесты по семестрам"], ["⚡", "Быстрая проверка", "Ответ виден сразу"], ["🎯", "Режим экзамена", "Результат только в конце"], ["📊", "Прогресс", "История попыток и ошибки"], ["⭐", "Избранное", "Сложные вопросы под рукой"]];
  app.innerHTML = `
    <section class="panel center"><h1>${esc(CONFIG.title)}</h1>
      <p class="muted">${esc(CONFIG.subtitle)}${CONFIG.university ? "<br><b>" + esc(CONFIG.university) + "</b>" : ""}</p>
      <div class="row"><a class="btn primary" href="#/subjects">Начать тестирование</a></div></section>
    <div class="grid">${features.map(f => `<div class="card center"><div style="font-size:30px">${f[0]}</div><b>${f[1]}</b><p class="muted">${f[2]}</p></div>`).join("")}</div>
    <h2>Как это работает?</h2>
    <p class="muted">1. Выберите предмет → 2. Настройте тест → 3. Отвечайте → 4. Посмотрите результат и повторите ошибки</p>`;
}

function subjectList() {
  const sem = {};
  subjects().forEach(s => (sem[s.semester] ||= []).push(s));
  app.innerHTML = `<h2>Выберите предмет</h2>` + Object.entries(sem).map(([name, list]) => `
    <h2 class="muted">${esc(name)}</h2><div class="grid">${list.map(s => `
      <a class="card center" href="#/subject/${encodeURIComponent(s.id)}"><b>${esc(s.name)}</b>
      <p class="muted">${s.teacher ? "Преподаватель: " + esc(s.teacher) : "&nbsp;"}</p>${s.groups.map(g => `<span class="badge">${esc(g)}</span>`).join(" ")}</a>`).join("")}</div>`).join("") + `
    <div class="panel center" style="margin-top:24px">Проверить свой файл с вопросами (.txt)<br><br><input type="file" id="file" accept=".txt"></div>`;
  document.getElementById("file").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const questions = parse(await f.text());
    if (!questions.length) return alert("Вопросы не найдены. Формат: ? вопрос, + верный, - неверный");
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
      // перемешивание: случайная выборка; без него — по порядку
      pool = (o.keep ? pool : shuffle(pool)).slice(0, o.count);
      session = { s, exam: o.exam, done: false, items: pool.map(q => ({ q, answers: shuffle(q.answers), pick: null })) };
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

// pick: null — без ответа, -1 — пропущен, иначе номер ответа
function test() {
  if (!session) return location.hash = "#/subjects";
  const { s, items, exam } = session;
  app.innerHTML = `<div class="bar"><b>${esc(s.name)}</b><span id="prog"></span><button class="primary" id="finish"></button></div>
    <div class="grid">${items.map((_, i) => `<div class="card" id="q${i}"></div>`).join("")}</div><dialog id="res"></dialog>`;
  const favKey = "fav_" + s.id;

  const card = i => {
    const it = items[i], el = document.getElementById("q" + i);
    const reveal = session.done || (!exam && it.pick !== null);
    const starred = store.get(favKey, []).includes(it.q.key);
    el.innerHTML = `<div class="qhead"><span class="qtext"><span class="muted">${i + 1} · №${it.q.id}</span> ${esc(it.q.text)}</span>
      <button class="star" title="В избранное">${starred ? "★" : "☆"}</button></div>` +
      it.answers.map((a, j) => {
        let cls = "";
        if (reveal) cls = a.ok ? "ok" : it.pick === j ? "bad" : "";
        else if (it.pick === j) cls = "picked";
        return `<button class="ans ${cls}" data-j="${j}" ${reveal ? "disabled" : ""}>${esc(a.text)}</button>`;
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
    document.getElementById("prog").textContent = `Отвечено ${items.filter(x => x.pick !== null).length} из ${items.length}`;
    document.getElementById("finish").textContent = session.done ? "Результат" : "Завершить";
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
    d.innerHTML = `<h2>Результаты теста</h2><p>✅ Правильных: <b>${r.right}</b></p><p>❌ Неправильных: <b>${r.wrong}</b></p>
      <p>⏭ Пропущено: <b>${r.skip}</b></p><p>Баллы: <b>${r.points}</b> из ${r.max}</p>
      <form method="dialog"><button class="primary">Закрыть</button></form>`;
    d.showModal();
  };
  const finish = () => {
    if (!session.done) {
      session.done = true;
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

document.documentElement.dataset.theme = store.get("theme", "dark");
document.getElementById("paletteBtn").onclick = () => {
  const next = THEMES[(THEMES.indexOf(document.documentElement.dataset.theme) + 1) % THEMES.length];
  document.documentElement.dataset.theme = next; store.set("theme", next);
};
document.getElementById("logo").textContent = document.title = CONFIG.title;
window.onhashchange = route;
route();
