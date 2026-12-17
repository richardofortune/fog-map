#!/usr/bin/env node
// Plays the game in headless Chrome and checks it can be finished. No dependencies.
//   node tests/play.mjs [index.html] [map.json] [--screenshot out.png] [--shots dir] [--json]
// CHROME_ARGS adds Chrome flags, such as --force-device-scale-factor=2 or --window-size=420,900.
// --shots saves start.png, mid.png (Day 45), checkin.png, finale.png, finale-wrong.png, landmark.png, lookout.png, wrong.png, find.png, small.png, small-peek.png,
// bet.png, answer.png, unclear.png, notebook.png, aha.png, blocked.png, hill.png, stale.png, stale-test.png and changed.png into dir.
// To add a test: write an async function that returns { ok, numbers, fails } (see result()) and add it to TESTS.
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const argv = process.argv.slice(2), pos = [], opt = { json: false, screenshot: null, shots: null };
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--json") opt.json = true;
  else if (argv[i] === "--screenshot") opt.screenshot = resolve(argv[++i] || "screenshot.png");
  else if (argv[i] === "--shots") opt.shots = resolve(argv[++i] || "shots");
  else pos.push(argv[i]);
}
const HTML = resolve(pos[0] || fileURLToPath(new URL("../index.html", import.meta.url)));
const MAP = pos[1] ? JSON.parse(readFileSync(resolve(pos[1]), "utf8")) : null;
const URL_ = pathToFileURL(HTML).href;
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const say = s => (opt.json ? console.error : console.log)(s); // --json keeps stdout for the JSON alone

// ---------- Chrome ----------
let chrome, profile, ws, nextId = 0;
const waiting = new Map(), errors = [];

function cleanup() {
  try { if (chrome && chrome.exitCode === null) chrome.kill("SIGKILL"); } catch {}
  try { if (profile) rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch {}
  profile = null;
}
process.on("exit", cleanup);
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => process.exit(130));

function send(method, params = {}) {
  return new Promise((res, rej) => {
    const id = ++nextId;
    // a page stuck in a loop never answers, so give up and let the run fail
    const timer = setTimeout(() => { waiting.delete(id); rej(new Error(`${method} got no answer from the page in 60s (is it stuck in a loop?)`)); }, 60000);
    waiting.set(id, { res: v => { clearTimeout(timer); res(v); }, rej: e => { clearTimeout(timer); rej(e); }, method });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function launch() {
  if (!existsSync(CHROME)) throw new Error(`Chrome not found at ${CHROME}. Set CHROME_PATH.`);
  profile = mkdtempSync(join(tmpdir(), "fog-map-test-"));
  chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--mute-audio", "--window-size=1440,900", ...(process.env.CHROME_ARGS || "").split(" ").filter(Boolean), "about:blank"], { stdio: "ignore" });
  const portFile = join(profile, "DevToolsActivePort");
  let port;
  for (let i = 0; i < 200 && !port; i++) { await sleep(50); if (existsSync(portFile)) port = +readFileSync(portFile, "utf8").split("\n")[0]; }
  if (!port) throw new Error("Chrome did not open a DevTools port.");
  let page;
  for (let i = 0; i < 100 && !page; i++) {
    page = (await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json()).catch(() => [])).find(t => t.type === "page");
    if (!page) await sleep(50);
  }
  if (!page) throw new Error("No page target in Chrome.");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("Could not connect to Chrome.")); });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); return m.error ? w.rej(new Error(`${w.method}: ${m.error.message}`)) : w.res(m.result); }
    if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; errors.push("Uncaught: " + ((d.exception && d.exception.description) || d.text)); }
    if (m.method === "Runtime.consoleAPICalled" && (m.params.type === "error" || m.params.type === "assert"))
      errors.push("console.error: " + m.params.args.map(a => a.value ?? a.description ?? a.type).join(" "));
  };
  await send("Page.enable"); await send("Runtime.enable");
}

// ---------- page helpers ----------
// ev("S.day") evaluates code in the page and returns the value. Top-level let/const in the game (S, W, talk) are visible.
async function ev(expression) {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error("In page: " + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text).split("\n")[0]);
  return r.result.value;
}
// inPage(fn, ...args) runs a function written here inside the page. It can't see anything from this file except its arguments.
const inPage = (fn, ...args) => ev(`(${fn})(${args.map(a => JSON.stringify(a)).join(",")})`);

async function until(expression, ms = 10000, what = expression) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) { try { if (await ev(expression)) return; } catch {} }
  throw new Error(`Timed out after ${ms}ms waiting for: ${what}`);
}

// Fresh page, on the intro screen, with the map from the command line if one was given.
async function load() {
  await ev("window.__stale = 1").catch(() => {});
  await send("Page.navigate", { url: URL_ });
  await until("!window.__stale && typeof W === 'object' && !!W && !!S", 15000, "the game to load");
  if (MAP) await ev(`start(${JSON.stringify(MAP)})`);
  const err = await ev("document.getElementById('err').textContent");
  if (err) throw new Error(err);
}

const numbers = () => inPage(() => ({
  day: S.day, heard: heardLines(), lines: totalLines(), met: S.met.size, people: W.regions.length,
  links: S.linked.size, allLinks: W.links.length, mapPct: areaPct(), hireRight: S.hireRight,
  outro: !document.getElementById("outro").hidden
}));

async function key(k, type = "press") {
  const code = k === " " ? "Space" : /^\d$/.test(k) ? "Digit" + k : k;
  const vk = { " ": 32, Enter: 13, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[k] || k.toUpperCase().charCodeAt(0);
  const p = { key: k, code, windowsVirtualKeyCode: vk };
  if (type !== "up") await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...p });
  if (type !== "down") await send("Input.dispatchKeyEvent", { type: "keyUp", ...p });
}
async function click(x, y) {
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
}
const centreOf = id => inPage(id => { const b = document.getElementById(id).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, id);
// Where a map tile is on screen. If the game grows a camera it can expose tileToClient(tx, ty) and this keeps working.
const tileToClient = (tx, ty) => inPage((tx, ty) => {
  if (typeof tileToClient === "function") return tileToClient(tx, ty);
  const b = cv.getBoundingClientRect(), k = b.width / cv.width;
  return [b.left + (tx + 0.5) * T * k, b.top + (ty + 0.5) * T * k];
}, tx, ty);

async function shot(name) {
  if (!opt.shots) return;
  mkdirSync(opt.shots, { recursive: true });
  await sleep(400);
  writeFileSync(join(opt.shots, name + ".png"), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
}
// The share of the world the main view shows, and whether the camera has settled.
const view = () => inPage(() => ({ share: Math.min(vw / cam.ts, W.width) * Math.min(vh / cam.ts, W.height) / (W.width * W.height), out: cam.out, ts: cam.ts,
  seen: S.seen.reduce((a, v) => a + v, 0) / S.seen.length, mini: getComputedStyle(document.getElementById("mini")).visibility }));

function result() {
  const fails = [];
  return { fails, check: (ok, msg) => { if (!ok) fails.push(msg); }, done(n) { return { ok: !fails.length, numbers: n, fails }; } };
}

// ---------- the scripted player (runs inside the page, in one go, so the game's own frame loop can't interleave) ----------
// Follows S.objective to Day 90. opts.sloppy: wait in whole weeks, work a week in place of every third objective,
// and get the new starter's question wrong. opts.sure: 0, 1 or 2, how sure to say it is before every answer.
// opts.wrong: answer everything wrongly, and leave alone anyone whose question it has failed.
function play(opts) {
  const log = { checkins: [], steps: 0, objectives: 0, skipped: 0, stuck: false, allHeard: null, climbs: 0, ahas: [], failed: [], idle: 0, idleFrom: 1, changes: {}, trail: [] };
  const idle = f => { const d = S.day; f(); log.idle += S.day - d; }; // days spent with nothing to do
  begin();
  for (; ; log.steps++) {
    if (log.steps >= 5000) { log.stuck = `Gave up after 5000 steps on Day ${S.day}. Goal: ${S.objective && S.objective.text}`; break; }
    if (talk) {
      finishTyping();
      const p = talk.pages[talk.i];
      if (p && p.choose !== undefined && !p.answered) { // two stories: the careful player picks the true one, the wrong one the false one, the sloppy one neither
        const right = W.disputes[p.choose].right;
        answer(opts.side !== undefined ? opts.side : opts.wrong ? 1 - right : opts.sloppy ? 2 : right);
      } else if (p && p.quiz && !p.answered) {
        if (opts.sure !== undefined) bet(opts.sure);
        if (opts.wrong && talk.r) log.failed.push(talk.r.id);
        answer(opts.wrong || (opts.sloppy && p.tally === "hire") ? (p.quiz.answer + 1) % p.quiz.options.length : p.quiz.answer);
      } else nextPage();
      continue;
    }
    if (S.aha.length && log.ahas.length + 1 === opts.stopAha) break;
    if (S.aha.length) { log.ahas.push(`${S.aha[0].k} Day ${S.day}`); nextAha(); continue; } // something just made sense
    if (!log.allHeard && heardLines() === totalLines()) log.allHeard = S.day;
    if (S.ended || S.day >= opts.stopDay) break;
    const due = () => CHECKINS.find(d => S.day >= d && !S.checks[d]);
    if (due()) { log.checkins.push(S.day); runCheckin(due()); continue; }
    if (S.day >= DAYS) { runFinal(); continue; }
    if (stories()) continue;
    renderPanel(); // refreshes S.objective
    let t = S.objective && S.objective.target;
    if (t && log.failed.length) { // the nearest person it hasn't given up on
      const open = W.regions.filter(r => known(r) && talkState(r) === "new" && !log.failed.includes(r.id)).map(r => [pathTo(r.cx, r.cy), r]).filter(a => a[0].reached).sort((a, b) => a[0].path.length - b[0].path.length)[0];
      const fail = W.regions.find(r => r.cx === t[0] && r.cy === t[1] && log.failed.includes(r.id));
      if (fail) t = open ? [open[1].cx, open[1].cy] : null;
      if (fail && !t) { idle(() => advanceDays(WORK_DAYS)); continue; }
    }
    if (!t) {
      // Nothing to do yet. The careful player paces about (walking uses up days) and stops the day something comes up, because
      // on the sample map always working a full week overshoots short waits and leaves one line unheard by Day 90.
      const d = opts.sloppy ? null : [[1, 0], [-1, 0], [0, 1], [0, -1]].find(d => canStep(S.x, S.y, d[0], d[1]));
      if (!d) { idle(() => advanceDays(WORK_DAYS)); continue; }
      const home = [S.x, S.y], end = S.day + WORK_DAYS;
      idle(() => { for (let k = 0; k < WALK_TILES_PER_DAY * WORK_DAYS && S.day < Math.min(end, DAYS) && !S.objective.target && !due() && !S.aha.length; k++) k % 2 ? go(home[0], home[1]) : go(home[0] + d[0], home[1] + d[1]); });
      log.paced = (log.paced || 0) + 1;
      continue;
    }
    if (opts.sloppy && ++log.objectives % 3 === 0) { log.skipped++; advanceDays(WORK_DAYS); continue; }
    const r = [...W.regions, ...W.lookouts].find(r => r.cx === t[0] && r.cy === t[1]); // a person, or a lookout to climb
    for (const i of pathTo(t[0], t[1]).path) {
      if ((r && near(r)) || due() || S.day >= DAYS || S.aha.length) break; // the game stops you for the same things
      go(i % W.width, (i / W.width) | 0);
    }
    if (r && near(r) && !due() && S.day < DAYS && !S.aha.length) { log.trail.push(`${S.day} ${r.id}`); r.layers ? openTalk(r) : (log.climbs++, climb(r)); log.idleFrom = S.day; }
  }
  log.changes = { ...S.changed }; log.stale = W.regions.filter(r => S.day - S.lastSeen[r.id] >= STALE).length;
  return log;
}

async function playThrough(opts) {
  await load();
  const log = await inPage(play, opts);
  if (!log.stuck && !opts.stopDay) await until("!document.getElementById('outro').hidden", 20000, "the Day 90 summary to show").catch(() => {});
  return { log, n: { ...(await numbers()), checkins: log.checkins, allHeard: log.allHeard, walked: await ev("S.walked"), climbs: log.climbs, trail: log.trail.join(" > "),
    idle: `${log.idle} idle days, nobody to talk to after Day ${log.idleFrom} · changes heard ${Object.entries(log.changes).map(([k, d]) => `${k} Day ${d}`).join(", ") || "none"}` } };
}

// The Day 90 card's chart and sentence, and the answers behind them.
const endCard = () => inPage(() => ({ bets: S.bets, unclear: S.unclear.size, arc: document.getElementById("outroArc").textContent,
  dots: document.querySelectorAll("#outroChart svg g > title").length, text: document.querySelector("#outroChart svg") ? document.querySelector("#outroChart svg").textContent : "",
  fits: (c => !!c && c.getBoundingClientRect().width > 150 && c.getBoundingClientRect().width <= document.querySelector("#outro .card").clientWidth)(document.querySelector("#outroChart svg")) }));
function checkBets(t, c, want) {
  t.check(c.bets.length > 0 && c.bets.every(b => b.day >= 1 && b.day <= 90 && [0, 1, 2].includes(b.sure) && typeof b.right === "boolean" && b.month === (b.day <= 30 ? 1 : b.day <= 60 ? 2 : 3)), `the answers were not recorded with day, sureness and right or wrong: ${JSON.stringify(c.bets.slice(0, 3))}`);
  t.check(c.bets.every(b => b.sure === want.sure && b.right === want.right), `not every answer was recorded as ${want.sure}/${want.right}`);
  t.check(c.fits && c.dots === c.bets.length, `the end card chart shows ${c.dots} answers for ${c.bets.length} given, or does not fit the card`);
  t.check(["Month 1", "Month 2", "Month 3", "Guessing", "Fairly sure", "Certain", "right", "wrong"].every(w => c.text.includes(w)), "the end card chart is missing a label");
  t.check(want.arc.test(c.arc), `the end card says "${c.arc}"`);
  return `${c.bets.length} answers (${[1, 2, 3].map(m => c.bets.filter(b => b.month === m).length).join("/")} by month) · "${c.arc}"`;
}

// ---------- tests ----------
async function testCareful() {
  const t = result(), { log, n } = await playThrough({ sure: 2 });
  t.check(!log.stuck, log.stuck);
  t.check(n.day === 90, `ended on Day ${n.day}, not 90`);
  t.check(n.outro, "the Day 90 summary never showed");
  t.check(n.met === n.people, `met ${n.met} of ${n.people} people`);
  t.check(n.heard === n.lines, `heard ${n.heard} of ${n.lines} lines`);
  t.check(n.links === n.allLinks, `found ${n.links} of ${n.allLinks} links`);
  t.check(n.checkins.join() === "30,60", `check-ins ran on days [${n.checkins}], not [30,60]`);
  // Balance, tuned on the sample map: a player who follows the goal hears the last line just before Day 90.
  t.check(MAP || (n.allHeard >= 65 && n.allHeard <= 85), `heard the last line on Day ${n.allHeard}, not between Day 65 and 85 (lines cost 3 days, so there should be slack to explore)`);
  t.check(!MAP || !MAP.newHire || n.hireRight === true, "the new starter's question was not marked right");
  const v = await view();
  t.check(v.out && v.share > 0.99, `the ending shows ${Math.round(v.share * 100)}% of the world, not all of it`);
  t.check(await inPage(() => { const c = document.querySelector("#outro .card").getBoundingClientRect(), m = cv.getBoundingClientRect(); return c.left >= m.right || c.top >= m.bottom; }), "the Day 90 card covers the map");
  const c = await endCard();
  n.view = checkBets(t, c, { sure: 2, right: true, arc: /certain, and right/ }) + ` · ${log.ahas.length} things made sense later`;
  t.check(c.unclear === 0, `${c.unclear} lines were still unclear at the end`);
  t.check(MAP || log.ahas.length >= 5, `only ${log.ahas.length} lines were said before they made sense: ${log.ahas}`);
  t.check(MAP || c.bets.filter(b => b.month === 1).length >= 3, "month 1 has fewer than 3 answers to chart");
  t.check(MAP || (Object.keys(log.changes).length === 2 && log.idle <= 14), `the careful player heard news from [${Object.keys(log.changes)}] and had ${log.idle} days with nothing to do`);
  if (opt.screenshot) writeFileSync(opt.screenshot, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
  await shot("finale");
  return t.done(n);
}

// Always certain, always wrong: the game still ends, and the end card says so.
async function testCertainWrong() {
  const t = result(), { log, n } = await playThrough({ sure: 2, wrong: true });
  t.check(!log.stuck, log.stuck);
  t.check(n.day === 90 && n.outro, `ended on Day ${n.day}, summary ${n.outro ? "shown" : "not shown"}`);
  t.check(n.hireRight !== true, "a wrong answer to the new starter was marked right");
  n.view = checkBets(t, await endCard(), { sure: 2, right: false, arc: /certain, and wrong/ });
  // the chart and its sentence cope with no answers, one month of answers, and a player who never commits
  const odd = await inPage(() => { const b = (month, sure, right) => ({ day: month * 30, month, sure, right, kind: "gate" });
    return { none: arc([]), noneChart: betChart([]), one: arc([b(2, 1, true)]), oneChart: betChart([b(2, 1, true)]), never: arc([b(1, 0, true), b(3, 0, false)]),
      grow: arc([b(1, 0, false), b(1, 0, false), b(3, 2, true)]), many: betChart(Array.from({ length: 14 }, () => b(1, 2, true))) }; });
  t.check(/nothing to chart/.test(odd.none) && (odd.noneChart.match(/no answers/g) || []).length === 3, `no answers: "${odd.none}"`);
  t.check(/only answered questions in month 2/.test(odd.one) && (odd.oneChart.match(/no answers/g) || []).length === 2, `one month: "${odd.one}"`);
  t.check(/never once said you were sure/.test(odd.never), `never sure: "${odd.never}"`);
  t.check(odd.grow === "In month 1 you were guessing, and wrong. By month 3 you were certain, and right.", `growing: "${odd.grow}"`);
  t.check(/\+5</.test(odd.many), "a crowded cell does not say how many more answers it holds");
  await shot("finale-wrong");
  return t.done(n);
}

async function testSloppy() {
  const t = result(), { log, n } = await playThrough({ sloppy: true });
  t.check(!log.stuck, log.stuck);
  t.check(n.day === 90, `ended on Day ${n.day}, not 90`);
  t.check(n.outro, "the Day 90 summary never showed");
  t.check(n.checkins.join() === "30,60", `check-ins ran on days [${n.checkins}], not [30,60]`);
  t.check(n.hireRight !== true, "a wrong answer to the new starter was marked right");
  t.check(MAP || !n.allHeard || n.allHeard > 85, `wasting weeks cost the sloppy player nothing: last line Day ${n.allHeard}`);
  n.skipped = log.skipped;
  return t.done(n);
}

// Day 1: nearly all of the world is dark and the view shows a small part of it. Check-ins pull back to the whole world, on the day.
async function testView() {
  const t = result();
  await load();
  await until("!!cam && vw > 0", 5000, "the first frame");
  let v = await view();
  t.check(v.seen < 0.15, `${Math.round(v.seen * 100)}% of the world is seen at the start, not under 15%`);
  t.check(v.share < 0.25, `the view covers ${Math.round(v.share * 100)}% of the world, not under a quarter`);
  t.check(v.mini === "visible" && await ev("mini.width > 0 && !!mini.getAttribute('aria-label')"), "the minimap is missing or has no label");
  const start = v;
  await ev("begin()");
  await shot("start");
  // the minimap walks you to explored ground, and not into the dark
  const at = await ev("[S.x, S.y]"), mm = (tx, ty) => inPage((tx, ty) => { const b = mini.getBoundingClientRect(); return [b.left + (tx + 0.5) / W.width * b.width, b.top + (ty + 0.5) / W.height * b.height]; }, tx, ty);
  await click(...await mm(await ev("W.width - 3"), 3));
  await sleep(300);
  t.check((await ev("[S.x, S.y]")).join() === at.join() && !(await ev("S.path.length")), "a minimap click in the dark moved the player");
  await until("!toastBusy", 6000).catch(() => {});
  await click(...await mm(at[0] - 2, at[1] + 2));
  // a tile can be about one pixel on the minimap, so near enough counts
  await until(`(S.x !== ${at[0]} || S.y !== ${at[1]}) && !S.path.length && Math.max(Math.abs(S.x - ${at[0] - 2}), Math.abs(S.y - ${at[1] + 2})) <= 2`, 3000, "a minimap click to walk the player there").catch(e => t.fails.push(e.message));
  if (opt.shots) { await inPage(play, { stopDay: 45 }); await until("!talk && !cam.out", 5000).catch(() => {}); await sleep(1200); await shot("mid"); await load(); await ev("begin()"); }
  await ev("for (let i = 0; i < 6; i++) advanceDays(WORK_DAYS)");
  await until("!!talk && S.compare", 3000, "the Day 30 check-in to start by itself").catch(e => t.fails.push(e.message));
  t.check((await ev("S.day")) === 30, `the first check-in fired on Day ${await ev("S.day")}, not 30`);
  await until("cam.out && cam.ts * W.width <= vw + 1 && cam.ts * W.height <= vh + 1", 5000, "the check-in to show the whole world").catch(e => t.fails.push(e.message));
  await shot("checkin");
  for (let i = 0; i < 40 && await ev("!!talk"); i++) await ev("finishTyping(), (p => p && p.quiz && !p.answered ? answer(p.quiz.answer) : nextPage())(talk.pages[talk.i])");
  await until("!cam.out && cam.ts === window.__ts || (window.__ts = cam.ts, false)", 5000, "the view to come back to the player").catch(e => t.fails.push(e.message));
  v = await view();
  t.check(v.share < 0.25, `after the check-in the view covers ${Math.round(v.share * 100)}% of the world`);
  return t.done({ ...(await numbers()), view: `${Math.round(start.share * 100)}% of world in view, ${(start.seen * 100).toFixed(1)}% seen, ${start.ts}px tiles` });
}

// Real mouse and key events: click Start, walk with an arrow key, click a person, talk with Space and number keys.
async function testRealInput() {
  const t = result();
  await load();
  await send("Page.bringToFront");
  await click(...await centreOf("startBtn"));
  await until("S.started", 3000, "the start button to start the game");
  const from = await ev("[S.x, S.y]");
  await key("ArrowLeft", "down");
  await until(`S.x !== ${from[0]}`, 3000, "the arrow key to move the player").catch(e => t.fails.push(e.message));
  await key("ArrowLeft", "up");
  const at = await ev("[S.x, S.y]");
  t.check(at[0] < from[0], `ArrowLeft did not move the player (was ${from}, now ${at})`);

  // a click lands on the tile under the pointer, whatever the zoom and pixel ratio. The tile stays beside the first place, which the next click needs on screen.
  const spotless = await inPage(() => { for (let d = 2; d < 5; d++) for (const [dx, dy] of [[1, d], [1, -d], [0, d], [0, -d]]) { const x = S.x + dx, y = S.y + dy; if (passable(x, y) && pathTo(x, y).reached && !spot(x, y, 1)) return [x, y]; } });
  await click(...await tileToClient(...spotless));
  t.check((await ev("S.goal || [S.x, S.y]")).join() === spotless.join(), `a click on tile ${spotless} set the goal to ${await ev("S.goal")}`);
  await until("!S.path.length", 5000, "the click walk to finish").catch(e => t.fails.push(e.message));
  t.check((await ev("[S.x, S.y]")).join() === spotless.join(), `a click on tile ${spotless} walked to ${await ev("[S.x, S.y]")}`);

  await ev("document.getElementById('menu').open = true"); await click(...await centreOf("work")); // then Space, which is the talk key, must not press the button again
  const week = await ev("S.day");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await sleep(200);
  t.check(week === 8 && (await ev("S.day")) === week, `after a click on "Get on with the job" it was Day ${week}, and Space made it Day ${await ev("S.day")}`);
  await ev("start(JSON.parse(raw)), begin()");
  await sleep(300); // the camera snaps back to the start on the next frame
  const who = await ev("[W.regions[0].cx, W.regions[0].cy]");
  await click(...await tileToClient(...who));
  await until("!!talk", 15000, "a click on the first person to walk there and start a conversation").catch(e => t.fails.push(e.message));
  t.check((await ev("Math.max(Math.abs(S.x - W.regions[0].cx), Math.abs(S.y - W.regions[0].cy))")) <= 1, "the click did not walk the player to the first person");
  let presses = 0, betShot = 0, unclearShot = 0, doubled = false;
  for (; presses < 300 && await ev("!!talk"); presses++) {
    if (!doubled && await ev("(p => !!p && !!p.quiz && p.sure === undefined && !talk.typing)(talk.pages[talk.i])")) { // a double press on the bet is not an answer
      doubled = true;
      if (opt.shots) await shot("bet"), betShot = 1;
      await Promise.all([key("3"), key("3")]);
      await sleep(60);
      const p = await ev("(p => ({ sure: p.sure, answered: !!p.answered, opts: document.querySelectorAll('#opts [data-j]').length }))(talk.pages[talk.i])");
      t.check(p.sure === 2 && !p.answered && p.opts >= 2, `pressing 3 twice quickly on "How sure are you?" gave ${JSON.stringify(p)}, not a bet and no answer`);
      await sleep(400);
      continue;
    }
    // a quiz waits for a number key: find which number the right answer was shuffled to
    const n = await ev("(p => p && p.quiz && !p.answered && !talk.typing ? (p.sure === undefined ? 3 : p.order.indexOf(p.quiz.answer) + 1) : 0)(talk.pages[talk.i])");
    if (n && betShot < 2 && opt.shots) await shot(betShot++ ? "answer" : "bet");
    if (!n && opt.shots && !unclearShot && await ev("!talk.typing && !document.getElementById('tag').hidden")) { unclearShot = 1; await shot("unclear"); }
    await key(n ? String(n) : " ");
    await sleep(30);
  }
  t.check(!(await ev("!!talk")), "the conversation never closed");
  await shot("notebook");
  const n = await numbers();
  t.check(n.heard >= 1, "no line was heard");
  const bets = await ev("S.bets");
  t.check(doubled, "no question came up to bet on");
  t.check(MAP || (bets.length >= 1 && bets.every(b => b.sure === 2 && b.right && b.day >= 1)), `number keys did not record a Certain, right answer: ${JSON.stringify(bets)}`);
  return t.done({ ...n, moved: `${from}>${at}`, keyPresses: presses });
}

// Lookouts, landmarks and finds. Runs on whatever map is loaded; the counts are checked on the sample only.
async function testDark() {
  const t = result();
  await load();
  await until("!!cam && vw > 0", 5000, "the first frame");
  const w = await inPage(() => ({ lookouts: W.lookouts.map(l => ({ id: l.id, wrong: l.wrong || null, district: l.district })), finds: W.finds.length,
    marks: W.regions.every(r => LANDMARKS.includes(r.landmark) && ART[r.landmark]), sighted: S.sighted.size }));
  t.check(MAP || w.lookouts.length === 2, `the sample has ${w.lookouts.length} lookouts, not 2`);
  t.check(MAP || w.finds === 7, `the sample placed ${w.finds} finds, not 7`);
  t.check(w.marks, "a region has no landmark");
  await ev("begin()");
  // Walks in one go, so no check-in or conversation can cut in. Stops next to the target.
  const walk = (x, y, onto) => inPage((x, y, onto) => { for (const i of pathTo(x, y).path) { if (!onto && Math.max(Math.abs(S.x - x), Math.abs(S.y - y)) <= 1) break; go(i % W.width, (i / W.width) | 0); } return [S.x, S.y, S.day]; }, x, y, onto);
  const flush = () => ev("(() => { for (let i = 0; i < 40 && talk; i++) { finishTyping(); const p = talk.pages[talk.i]; p && p.quiz && !p.answered ? answer(p.quiz.answer) : nextPage(); } })()");
  const climbed = [];
  for (const [i, l] of w.lookouts.entries()) {
    const before = await inPage(id => { const l = W.lookouts.find(l => l.id === id); return { x: l.cx, y: l.cy, reach: pathTo(l.cx, l.cy).reached,
      dark: W.regions.filter(r => r.district === l.district && !known(r)).map(r => r.id), all: W.regions.filter(r => r.district === l.district).map(r => r.id) }; }, l.id);
    t.check(before.reach, `lookout "${l.id}" can't be walked to with no kit`);
    await ev("S.checks[30] = S.checks[60] = true"); // this test is not about check-ins
    const at = await walk(before.x, before.y);
    if (i === 0 && opt.shots) { await ev(`S.path = []`); await sleep(900); await shot("landmark"); }
    if (i === 0) { await send("Page.bringToFront"); await key(" "); await until("!!talk", 3000, "Space to climb the lookout").catch(e => t.fails.push(e.message)); } // a real key press
    else await inPage(id => climb(W.lookouts.find(l => l.id === id)), l.id);
    const after = await inPage((id, dark) => { const l = W.lookouts.find(l => l.id === id); return { day: S.day, speaker: talk && talk.sp.name, name: l.name, up: S.up, climbed: S.climbed.has(id),
      hinted: dark.filter(r => S.hinted.has(r)), fog: dark.filter(r => !S.seen[byId[r].cy * W.width + byId[r].cx]), ghost: [...S.ghost.keys()],
      off: l.ghost ? Math.hypot(l.ghost.cx - byId[l.wrong].cx, l.ghost.cy - byId[l.wrong].cy) : null }; }, l.id, before.dark);
    t.check(after.climbed && after.speaker === after.name, `climbing "${l.id}" did not open its text`);
    t.check(after.day === at[2] + 1, `climbing "${l.id}" took ${after.day - at[2]} days, not 1`);
    const want = before.dark.filter(r => r !== l.wrong);
    t.check(after.hinted.join() === want.join(), `climbing "${l.id}" hinted [${after.hinted}], not [${want}]`);
    t.check(after.fog.length === before.dark.length, `climbing "${l.id}" lifted the fog over ${before.dark.length - after.fog.length} places`);
    if (l.wrong && before.dark.includes(l.wrong)) {
      t.check(after.ghost.includes(l.wrong), `"${l.wrong}" has no wrong outline after climbing "${l.id}"`);
      t.check(after.off >= 8, `the wrong outline for "${l.wrong}" is only ${Math.round(after.off)} tiles from the real place`);
    }
    if (opt.shots) { await until("cam.out && Math.abs(cam.ts * W.width - vw) < 2 || cam.ts * W.height <= vh + 1", 4000).catch(() => {}); await shot("lookout" + (i ? i + 1 : "")); }
    await flush();
    t.check(!(await ev("S.up")), "the view stayed zoomed out after the lookout");
    const again = await inPage(id => { const d = S.day; climb(W.lookouts.find(l => l.id === id)); return S.day - d; }, l.id);
    t.check(again === 0, "a second climb cost days");
    await flush();
    // a place the lookout only outlined still lights up when someone tells you about it
    const lit = await inPage(dark => { const id = dark.find(id => S.hinted.has(id) && !regionSeen(byId[id])); if (!id) return null; reveal(id); return regionSeen(byId[id]) ? null : id; }, before.dark);
    t.check(!lit, `"${lit}" stayed in the dark when someone revealed it after the lookout had outlined it`);
    climbed.push(l.id);
    // the document was out of date: go and find the real place
    if (l.wrong && after.ghost.includes(l.wrong)) {
      if (opt.shots) { const g = await inPage(id => { const a = W.lookouts.find(l => l.id === id).ghost; return [a.cx, a.cy]; }, l.id); await walk(g[0], g[1] + 3, true); await until("!cam.out", 3000).catch(() => {}); await sleep(900); await shot("wrong"); }
      const real = await inPage(id => [byId[id].cx, byId[id].cy], l.wrong);
      await walk(...real);
      const fixed = await inPage(id => ({ ghost: S.ghost.has(id), seen: regionSeen(byId[id]), note: toastQ.map(t => t.title).join("|") + "|" + document.getElementById("toast").textContent }), l.wrong);
      t.check(fixed.seen && !fixed.ghost, `the wrong outline for "${l.wrong}" stayed after the real place was seen`);
      t.check(/out of date/.test(fixed.note), `no note that "${l.id}" was out of date (toasts: ${fixed.note})`);
    }
  }
  // finds: every one can be walked to with no kit; picking one up costs nothing and puts it in the Notebook
  const finds = await inPage(() => W.finds.map((f, i) => ({ x: f.x, y: f.y, name: f.name, trap: f.trap, reach: pathTo(f.x, f.y).reached, found: S.found.has(i) })));
  t.check(finds.every(f => f.reach), "a find can't be walked to with no kit");
  const f = finds.find(f => !f.found && !f.trap); // some may have been picked up on the way round
  if (f) {
    await walk(f.x + 2, f.y, true);
    if (opt.shots) { await until("!cam.out", 3000).catch(() => {}); await sleep(900); await shot("find"); }
    const got = await inPage((x, y) => { const d = S.day, w = S.walked, n = S.found.size; S.walked = 1; go(x, y); S.walked = w + 1;
      return { had: n, has: S.found.size, days: S.day - d, book: document.getElementById("journal").textContent }; }, f.x, f.y);
    t.check(got.has === got.had + 1, `walking onto a find picked up ${got.has - got.had} finds, not 1`);
    t.check(got.days === 0, "picking up a find cost days");
    t.check(got.book.includes("Found along the way") && got.book.includes(f.name), "the find is not in the Notebook");
  }
  return t.done({ ...(await numbers()), view: `climbed ${climbed.join(", ") || "none"} · ${finds.length} finds · ${await ev("S.sighted.size")} tall things sighted` });
}

// A map written before districts, landmarks, lookouts and finds existed still loads and can be finished.
// The Notebook is its own screen: it stops the clock, shows everyone you know about and the links you've made, and closes with Esc.
async function testNotebook() {
  const t = result();
  await load(); await ev("begin()");
  await inPage(play, { stopDay: 50 });
  await until("!talk && !S.aha.length", 5000).catch(() => {});
  t.check(await ev("!document.getElementById('bookNew').hidden && /^\\+\\d+$/.test(document.getElementById('bookNew').textContent)"), "the Notebook button does not count what's new");
  await key("n");
  await until("!document.getElementById('book').hidden", 2000, "N to open the Notebook").catch(e => t.fails.push(e.message));
  const s = await inPage(() => ({ nodes: webNodes.length, known: W.regions.filter(r => S.met.has(r.id) || S.hinted.has(r.id)).length, links: S.linked.size, note: document.getElementById("webNote").textContent,
    badge: document.getElementById("bookNew").hidden, ink: (c => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 140) n++; return n; })(document.getElementById("web")) }));
  t.check(s.nodes === s.known && s.nodes >= 4, `the Notebook shows ${s.nodes} people of the ${s.known} you know about`);
  t.check(s.links >= 1 && s.ink > 40, `${s.links} links made, ${s.ink} link-coloured pixels drawn`);
  t.check(s.badge, "the count on the Notebook button stays after opening it");
  const day = await ev("S.day"), at = await ev("[S.x, S.y].join()");
  await key("ArrowLeft", "down"); await sleep(400); await key("ArrowLeft", "up");
  await ev("advanceDays(0)");
  t.check(await ev("S.day") === day && await ev("[S.x, S.y].join()") === at, "the player moved while the Notebook was open");
  // click the first person with a link: their links are named in words
  const who = await ev("[...S.linked.keys()][0].split('|')[0]");
  await click(...await inPage(id => { const n = webNodes.find(n => n.id === id), b = document.getElementById("web").getBoundingClientRect(); return [b.left + n.x, b.top + n.y]; }, who));
  await sleep(200);
  const picked = await inPage(() => ({ sel: webSel, note: document.getElementById("webNote").textContent, row: !!document.querySelector("#journal .region.sel") }));
  t.check(picked.sel === who && / and /.test(picked.note) && picked.row, `clicking ${who} selected ${picked.sel}: "${picked.note.slice(0, 80)}"`);
  await shot("notebook-screen");
  await key("Escape");
  t.check(await ev("document.getElementById('book').hidden"), "Esc did not close the Notebook");
  await sleep(600); await shot("hud");
  return t.done(await numbers());
}

// Traps and the reorg: a meeting costs days once, a doc is wrong until its person puts you right, and the reorg puts fog back.
async function testTraps() {
  const t = result();
  await load(); await ev("begin(), S.checks = { 30: true, 60: true }");
  const book = () => ev("renderPanel(), document.getElementById('journal').textContent");
  const step = i => inPage(i => { const f = W.finds[i], d = S.day; S.walked = 1; go(f.x, f.y); return { days: S.day - d, found: S.found.has(i), fixed: S.fixed[i] || 0 }; }, i);
  const mi = await ev("W.finds.findIndex(f => f.trap === 'meeting')"), di = await ev("W.finds.findIndex(f => f.trap === 'doc')");
  t.check(mi >= 0 && di >= 0 && await ev("!!W.reorg"), "the sample has no meeting, no out-of-date doc or no reorg");
  const cost = await ev(`W.finds[${mi}].days`);
  let r = await step(mi);
  t.check(r.found && r.days === cost, `the meeting cost ${r.days} days, not ${cost}`);
  t.check(/cost you/.test(await book()), "the Notebook does not say what the meeting cost");
  await ev("go(S.x + 3, S.y)"); r = await step(mi);
  t.check(r.days === 0, "the meeting cost days a second time");
  // the doc: believed at first, then corrected by a conversation with the person who knows
  r = await step(di);
  let b = await book();
  t.check(r.found && !r.fixed && r.days === 0 && !/out of date/.test(b), "the doc was marked out of date the moment it was found");
  const who = await ev(`W.finds[${di}].correctedBy`);
  await ev(`openTalk(byId[${JSON.stringify(who)}])`);
  for (let i = 0; i < 40 && await ev("!!talk"); i++) await ev("finishTyping(), (p => p && p.quiz && !p.answered ? answer(p.quiz.answer) : nextPage())(talk.pages[talk.i])");
  await ev("while (S.aha.length) nextAha()");
  b = await book();
  t.check(await ev(`S.fixed[${di}] > 0`) && /out of date/.test(b) && /put you right/.test(b), "talking to the person who knows did not correct the doc");
  t.check(await ev(`checkQuestions(99).some(q => q.quiz === W.finds[${di}].quiz)`), "the doc's question is not asked at a check-in");
  // found after you've met them, it doesn't fool you at all
  await load(); await ev("begin(), S.checks = { 30: true, 60: true }");
  await ev(`S.met.add(${JSON.stringify(who)})`);
  r = await step(di);
  t.check(r.fixed > 0, "a doc found after meeting the person who knows still fooled you");
  // the reorg: nothing before its day, fog back over open ground as it crosses, places untouched, gone afterwards
  await load(); await ev("begin(), S.checks = { 30: true, 60: true }");
  const g = await ev("W.reorg"), count = () => ev("S.seen.reduce((a, v) => a + v, 0)");
  await ev(`S.seen.fill(1), advanceDays(${g.day - 1} - S.day)`);
  const all = await count();
  t.check(all === await ev("S.seen.length") && await ev("stormAt(S.day) === null"), "the reorg started early");
  await ev(`advanceDays(${Math.round(g.days / 2)})`);
  const mid = await count();
  t.check(mid < all && await ev("!!stormAt(S.day)"), `halfway through the reorg ${all - mid} tiles had gone dark`);
  t.check(await ev("W.regions.every(r => regionSeen(r, S.seen)) && [...W.siteAt].every((v, i) => v < 0 || S.seen[i])"), "the reorg hid a place");
  await sleep(1500); await shot("reorg");
  await ev(`advanceDays(${g.days})`);
  const lost = (all - await count()) / all;
  t.check(await ev("stormAt(S.day) === null") && lost > 0.05 && lost < 0.6, `the reorg put fog back over ${Math.round(lost * 100)}% of the map`);
  return t.done(await numbers());
}

// Two people disagree. You hear both, choose, and the truth comes out ten days later. The ending depends on it.
async function testStories() {
  const t = result();
  const run = async side => {
    await load(); await ev("begin(), S.checks = { 30: true, 60: true }");
    return inPage(side => {
      const d = W.disputes[0], out = { asked: 0 }, talkAll = () => { for (let k = 0; k < 60 && talk; k++) { finishTyping(); const p = talk.pages[talk.i];
        if (p.choose !== undefined && !p.answered) { out.opts = document.querySelectorAll("#opts button").length; out.blocked = (nextPage(), talk.pages[talk.i] === p); answer(side === "right" ? d.right : side === "wrong" ? 1 - d.right : 2); }
        else if (p.quiz && !p.answered) answer(p.quiz.answer); else nextPage(); } while (S.aha.length) nextAha(); };
      d.sides.forEach((s, k) => { // hear exactly as many lines as it takes for each side to speak
        const r = byId[s.region]; S.items = new Set(W.items.map(i => i.id)); S.day = 61;
        while ((S.heard[r.id] || 0) < s.after) { openTalk(r); talkAll(); }
        if (!k) out.early = stories();
      });
      out.heard = S.claims.size; S.day = 62;
      out.opened = stories(); out.who = talk && talk.sp.name; talkAll();
      out.sided = S.sided[0] && S.sided[0].side; out.again = stories();
      const day = S.day; advanceDays(9); out.tooSoon = stories();
      advanceDays(1); const before = S.day; out.settled = stories(); out.cost = S.day - before; out.want = d.cost;
      out.teller = talk && talk.sp.name; out.rightName = byId[d.sides[d.right].region].character.name; out.said = talk ? talk.pages.map(p => p.text).join(" ") : ""; out.truth = d.truth;
      renderPanel(); out.book = document.getElementById("journal").textContent; out.how = sideOf(0);
      return out;
    }, side);
  };
  t.check(await ev("W.disputes.length >= 2"), "the sample has fewer than two disputes");
  let r = await run("right");
  t.check(!r.early && r.heard === 2 && r.opened && r.who === "Two stories", `hearing both sides did not open the choice (heard ${r.heard}, opened ${r.opened}, early ${r.early})`);
  t.check(r.opts === 3 && r.blocked, "the choice does not offer both sides and holding off, or can be skipped");
  t.check(r.how === "right" && !r.again && !r.tooSoon && r.settled && r.cost === 0, `choosing right: again ${r.again}, too soon ${r.tooSoon}, settled ${r.settled}, cost ${r.cost}`);
  t.check(/Two stories/.test(r.book) && /it held/.test(r.book) && /came out Day/.test(r.book), "the Notebook does not show the two stories and how it came out");
  t.check(r.teller === r.rightName && r.said.includes(r.truth) && /Nothing needs redoing/.test(r.said), `the person who was right (${r.rightName}) did not come and tell you: ${r.teller} said "${r.said}"`);
  await ev("finishTyping(), nextPage(), finishTyping()"); await sleep(400); await shot("stories-truth");
  r = await run("wrong");
  t.check(/days\* of redoing/.test(r.said), `choosing wrong, they said "${r.said}"`);
  t.check(r.how === "wrong" && r.cost === r.want && /it was wrong/.test(r.book) && /cost you/.test(r.book), `choosing wrong cost ${r.cost} days, not ${r.want}`);
  r = await run("neither");
  t.check(r.how === "neither" && r.cost === 1 && /held off/.test(r.book), `holding off cost ${r.cost} days, not 1`);
  // the choice, as the player sees it
  await load(); await ev("begin(), S.checks = { 30: true, 60: true }, S.claims.add('0:0'), S.claims.add('0:1'), stories(), finishTyping(), nextPage(), finishTyping()");
  await sleep(500); await shot("stories-choice");
  // endings: each one can be reached, and the card names it
  const end = setup => inPage(setup => { begin(); S.checks = { 30: true, 60: true }; eval(setup); return ending()[0]; }, setup);
  const all = "W.regions.forEach(r => { S.met.add(r.id); S.heard[r.id] = r.layers.length; });";
  const got = [];
  for (const [setup, want] of [["S.worked = 5", /head down/], ["", /still dark/], [all + "S.bets = [1,2,3].map(() => ({ sure: 2, right: false }))", /Sure of yourself/],
    [all + "S.sided[0] = { side: 1 - W.disputes[0].right, cost: 3 }", /wrong story/], [all + "S.sided[0] = { side: 2 }", /options open/],
    [all + "S.sided[0] = { side: W.disputes[0].right }", /asking you/], [all + "S.seen.fill(1)", /looked for yourself/], [all, /shape of it/]]) {
    await load(); const h = await end(setup); got.push(h);
    t.check(want.test(h), `expected the ending ${want}, got "${h}"`);
  }
  t.check(new Set(got).size === await ev("ENDINGS"), `${new Set(got).size} different endings reached, the card says ${await ev("ENDINGS")}`);
  return t.done({ ...(await numbers()), view: `${got.length} endings reached` });
}

async function testOldMap() {
  const t = result();
  await load();
  const old = JSON.parse(readFileSync(fileURLToPath(new URL("./old-map.json", import.meta.url)), "utf8"));
  await ev(`start(${JSON.stringify(old)})`);
  const err = await ev("document.getElementById('err').textContent");
  t.check(!err, err);
  const w = await inPage(() => ({ lookouts: W.lookouts.length, finds: W.finds.length, marks: W.regions.map(r => r.landmark), n: W.regions.length }));
  t.check(w.n === old.regions.length, "the old map did not load");
  t.check(w.lookouts === 0 && w.finds === 0, `the old map has ${w.lookouts} lookouts and ${w.finds} finds, not none`);
  t.check(w.marks.every(Boolean) && new Set(w.marks).size === w.marks.length, `the old map's default landmarks are [${w.marks}]`);
  const log = await inPage(play, {});
  if (!log.stuck) await until("!document.getElementById('outro').hidden", 20000, "the Day 90 summary to show").catch(e => t.fails.push(e.message));
  const n = await numbers();
  t.check(!log.stuck, log.stuck);
  t.check(n.day === 90 && n.met === n.people && n.heard === n.lines, `the old map ended on Day ${n.day} with ${n.heard}/${n.lines} lines`);
  return t.done({ ...n, checkins: log.checkins });
}

// When the goal is a lookout still in the dark, a click on its minimap marker walks there and climbs it, through the real frame loop.
async function testLookoutGoal() {
  const t = result();
  await load();
  if (!MAP) await ev(`start(${JSON.stringify(FIX)})`); // on the sample, people point you to every place before there is a quiet moment
  const g = await inPage(() => {
    begin();
    for (let steps = 0; steps < 3000 && S.day < DAYS; steps++) {
      if (talk) { finishTyping(); const p = talk.pages[talk.i]; p && p.quiz && !p.answered ? answer(p.quiz.answer) : nextPage(); continue; }
      S.checks[30] = S.checks[60] = true; // this test is not about check-ins
      renderPanel();
      const o = S.objective.target, l = o && W.lookouts.find(l => l.cx === o[0] && l.cy === o[1]);
      if (l) return { id: l.id, day: S.day, far: Math.hypot(l.cx - S.x, l.cy - S.y) };
      if (!o) { advanceDays(1); continue; }
      const r = W.regions.find(r => r.cx === o[0] && r.cy === o[1]);
      for (const i of pathTo(o[0], o[1]).path) { if (near(r)) break; go(i % W.width, (i / W.width) | 0); }
      openTalk(r);
    }
    return null;
  });
  t.check(MAP || g, "the goal never asked for a lookout to be climbed on the test map");
  if (!g) return t.done(await numbers());
  await send("Page.bringToFront");
  await until("!cam.out && mini.style.visibility !== 'hidden'", 5000).catch(() => {});
  await click(...await inPage(() => { const b = mini.getBoundingClientRect(), o = S.objective.target; return [b.left + (o[0] + 0.5) / W.width * b.width, b.top + (o[1] + 0.5) / W.height * b.height]; }));
  await sleep(100);
  t.check((await ev("S.talkTo")) === g.id || await ev(`S.climbed.has(${JSON.stringify(g.id)})`), `a minimap click on the goal lookout "${g.id}" did not head for it (${await ev("document.getElementById('toast').textContent")})`);
  await until(`S.climbed.has(${JSON.stringify(g.id)}) && !!talk`, 15000, "the walk to end in a climb").catch(e => t.fails.push(e.message));
  t.check((await ev("S.day")) > g.day && (await ev("S.day")) <= g.day + 1 + Math.ceil(g.far * 1.5 / (await ev("WALK_TILES_PER_DAY"))), `the walk and climb took from Day ${g.day} to Day ${await ev("S.day")}`);
  return t.done({ ...(await numbers()), view: `goal lookout ${g.id}, ${Math.round(g.far)} tiles off, climbed by a minimap click` });
}

// A phone-sized window: nothing overlaps the minimap, Peek keeps the game running, and clicks still land on the right tile.
async function testSmall() {
  const t = result();
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 2, mobile: false });
  try {
    await load();
    await send("Page.bringToFront");
    const card = await inPage(() => { const c = document.querySelector("#intro .card").getBoundingClientRect(), b = document.getElementById("startBtn").getBoundingClientRect(); return { top: Math.round(c.top), bottom: Math.round(b.bottom), h: innerHeight }; });
    t.check(card.top >= 0 && card.bottom <= card.h, `the intro card runs from ${card.top} to ${card.bottom} in a ${card.h}px window, so Start is off screen`);
    // a phone with an app's bar on top: the card scrolls inside the window, and Start is on screen without scrolling
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 520, deviceScaleFactor: 2, mobile: false });
    await sleep(200);
    const short = await inPage(() => { const c = document.querySelector("#intro .card").getBoundingClientRect(), b = document.getElementById("startBtn").getBoundingClientRect(); return { top: Math.round(c.top), bottom: Math.round(c.bottom), btop: Math.round(b.top), bbottom: Math.round(b.bottom), h: innerHeight }; });
    t.check(short.top >= 0 && short.bottom <= short.h && short.btop >= 0 && short.bbottom <= short.h, `on a 520px-tall screen the card runs ${short.top} to ${short.bottom} and Start ${short.btop} to ${short.bbottom}`);
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 2, mobile: false });
    await sleep(200);
    await ev("begin()");
    await until("!!cam && vw > 0", 5000, "the first frame");
    const running = async () => { const a = await ev("last"); await sleep(300); return (await ev("last")) !== a; };
    const apart = (a, b) => inPage((a, b) => { const p = document.getElementById(a).getBoundingClientRect(), q = document.getElementById(b).getBoundingClientRect(); return p.right <= q.left || q.right <= p.left || p.bottom <= q.top || q.bottom <= p.top; }, a, b);
    t.check(await ev("mini.getBoundingClientRect().width >= 100 && cv.getBoundingClientRect().right <= innerWidth"), "the map or minimap does not fit a 390px window");
    t.check(await apart("mini", "daychip"), "the minimap overlaps the day chip");
    const home = await ev("ts"), at = await ev("[S.x, S.y]");
    await click(...await tileToClient(at[0] - 2, at[1] + 1));
    t.check((await ev("S.goal || [S.x, S.y]")).join() === [at[0] - 2, at[1] + 1].join(), `a click on tile ${[at[0] - 2, at[1] + 1]} set the goal to ${await ev("S.goal")}`);
    await until("!S.path.length", 5000).catch(() => {});
    await ev("document.getElementById('menu').open = true"); await click(...await centreOf("work"));
    await until("document.getElementById('toast').classList.contains('show')", 3000, "the week-of-work toast").catch(e => t.fails.push(e.message));
    await sleep(400);
    t.check(await apart("mini", "toast"), "a toast overlaps the minimap");
    await shot("small");
    await ev("openTalk(W.regions[0])");
    t.check(await apart("mini", "talk"), "the conversation box overlaps the minimap");
    t.check(await inPage(() => { const p = document.getElementById("talk").getBoundingClientRect(), q = document.querySelector(".board").getBoundingClientRect(); return p.left >= q.left && p.right <= q.right && p.bottom <= q.bottom; }), "the conversation box runs off the board");
    for (let i = 0; i < 40 && await ev("!!talk"); i++) await ev("finishTyping(), (p => p && p.quiz && !p.answered ? answer(p.quiz.answer) : nextPage())(talk.pages[talk.i])");
    // Peek pulls back to the whole world, where a tile is only a few pixels. The game must keep drawing.
    await ev("document.getElementById('menu').open = true"); // the tools sit below the fold on a phone
    await click(...await centreOf("peek"));
    await until("cam.out && Math.abs(cam.ts - Math.min(vw / W.width, vh / W.height)) < 0.01", 5000, "Peek to show the whole world").catch(e => t.fails.push(e.message));
    await sleep(1500); // long enough for anything that pulses to go through its whole cycle
    t.check(await running(), "the game stopped drawing with Peek on");
    if (opt.shots) { await ev("scrollTo(0, 0)"); await shot("small-peek"); await ev("document.getElementById('menu').open = true"); }
    const tiny = await ev("cam.ts");
    await click(...await centreOf("peek"));
    await until(`!cam.out && cam.ts === ${home}`, 5000, "Peek to switch off").catch(e => t.fails.push(e.message));
    t.check(await running(), "the game stopped drawing after Peek");
    return t.done({ ...(await numbers()), view: `390x800 at 2x · ${home}px tiles · ${tiny.toFixed(1)}px when zoomed out` });
  } finally { await send("Emulation.clearDeviceMetricsOverride"); }
}

// Restart always gives a clean game: after a map that failed to load, and while the ending is still playing.
async function testRestart() {
  const t = result();
  await load();
  await ev("begin()");
  const title = await ev("W.title");
  await ev(`loadFile(new File(['{"regions":[{"id":"a","name":"A","requires":"zz","layers":["x"]}]}'], "bad.json"))`);
  t.check(/Couldn't load/.test(await ev("document.getElementById('err').textContent")), "a broken map showed no error");
  t.check((await ev("W.title")) === title && await ev("S.started"), "a broken map disturbed the running game");
  await ev("document.getElementById('reset').click()"); // an uncaught error here fails the test
  t.check(await ev("!document.getElementById('intro').hidden && !S.started && S.day === 1"), "Restart after a broken map did not restart the game");
  await ev("begin(), openTalk(W.regions[0])");
  await sleep(200); // part-way through a line being typed
  await ev("document.getElementById('reset').click()");
  await sleep(300);
  t.check(await ev("!talk && document.getElementById('talk').hidden && S.day === 1 && !S.heard[W.regions[0].id] && !S.started"), "Restart during a conversation left it open or kept its progress");
  // a line that has just made sense has its banner up
  await ev("begin(), S.heard[W.regions[0].id] = 1, S.met.add(W.regions[0].id), S.unclear.add(W.regions[0].id + ':0'), clearUp()");
  t.check(await ev("S.aha.length === 1 && !document.getElementById('aha').hidden"), "could not raise a banner to restart under");
  await sleep(200);
  await ev("document.getElementById('reset').click()");
  await sleep(300);
  t.check(await ev("document.getElementById('aha').hidden && !S.aha.length && !S.cleared.size && !S.linked.size && S.day === 1"), "Restart under a banner left the banner up");
  await ev("begin()");
  t.check(await ev("!document.getElementById('work').disabled"), "after Restart under a banner the game is still paused");
  await inPage(play, {});
  t.check(await ev("!!S.finale && document.getElementById('outro').hidden"), "the ending did not start");
  await ev("document.getElementById('reset').click()");
  await sleep(4300);
  t.check(await ev("document.getElementById('outro').hidden && S.day === 1 && !S.finale"), "the Day 90 summary showed over a restarted game");
  return t.done(await numbers());
}

// A small map for the rules about lines that don't land yet. Ann's second line leans on Bo, Bo's second waits for month 2, and nobody mentions Cy.
const FIX = { title: "Test map", regions: [
  { id: "a", name: "The desk", character: { name: "Ann", later: "It will come." }, layers: [
    { text: "This is *the desk*.", reveals: ["b"], quiz: { q: "What is this?", options: ["The desk", "The door"], answer: 0 } },
    { text: "Bo keeps *the spare keys* for it.", after: ["b"], quiz: { q: "Who keeps the keys?", options: ["Bo", "Ann"], answer: 0 } },
    { text: "And *that is all*." }] },
  { id: "b", name: "The stores", character: { name: "Bo" }, layers: [
    { text: "These are *the stores*.", quiz: { q: "What are these?", options: ["The stores", "The desk"], answer: 0 } },
    { month: 2, text: "Stock is counted *every quarter*." }] },
  { id: "c", name: "The far end", district: 2, character: { name: "Cy" }, layers: ["Nobody comes *out here*."] }],
  lookouts: [{ id: "plan", name: "The floor plan", district: 2, text: "A plan of the floor." }] };

// Lines said before they can land: garbled and not counted, then cleared by meeting someone or by the month, with a banner and a link.
async function testUnclear() {
  const t = result();
  await load();
  await ev(`start(${JSON.stringify(FIX)})`);
  await ev("begin(), S.checks[60] = true");
  // walks to someone and talks until they stop, saying how sure it is and answering right
  const chat = (id, sure) => inPage((id, sure) => {
    const r = byId[id], out = [], el = i => document.getElementById(i);
    for (const i of pathTo(r.cx, r.cy).path) { if (near(r)) break; go(i % W.width, (i / W.width) | 0); }
    const d = S.day; openTalk(r);
    for (let n = 0; n < 40 && talk; n++) {
      finishTyping();
      const p = talk.pages[talk.i];
      if (p.quiz && !p.answered) { const q = { quiz: p.quiz.q, betFirst: !!el("opts").querySelector(".bet") && !el("opts").querySelector("[data-j]") }; bet(sure); q.options = el("opts").querySelectorAll("[data-j]").length; answer(p.quiz.answer); out.push(q); continue; }
      if (!p.quiz) out.push({ layer: p.layer, mum: !!p.mum, line: el("line").textContent, tag: !el("tag").hidden });
      nextPage();
    }
    return { pages: out, days: S.day - d };
  }, id, sure);
  const state = () => inPage(() => ({ said: { ...S.heard }, heard: heardLines(), unclear: [...S.unclear], links: [...S.linked.keys()], day: S.day, a: talkState(byId.a), b: talkState(byId.b),
    book: document.getElementById("journal").textContent, stats: document.getElementById("stats").textContent, aha: S.aha.map(a => a.k), banner: document.getElementById("aha").hidden ? "" : document.getElementById("aha").textContent,
    fresh: !!document.querySelector("#journal p.fresh"), bets: S.bets }));

  let c = await chat("a", 0), s = await state();
  const said = c.pages.filter(p => p.layer !== undefined), early = said[1] || {};
  t.check(said.length === 2 && !said[0].mum && early.mum, `Ann's first talk said ${JSON.stringify(said.map(p => [p.layer, p.mum]))}, not a clear line then an unclear one`);
  t.check(early.tag && !/spare|keys/.test(early.line) && /\bBo\b/.test(early.line), `the unclear line showed as "${early.line}"${early.tag ? "" : " with no tag"}`);
  t.check(c.pages.some(p => p.line === "It will come."), "the character's \"later\" aside was not said after the unclear line");
  t.check(s.said.a === 2 && s.heard === 1 && s.unclear.join() === "a:1", `after Ann: said ${s.said.a}, counted ${s.heard}, unclear [${s.unclear}]`);
  t.check(c.days === 2 * await ev("LINE_DAYS"), `two lines cost ${c.days} days`);
  t.check(!s.links.length && s.a === "later", `before meeting Bo: links [${s.links}], Ann is "${s.a}"`);
  t.check(/didn't quite follow/.test(s.book) && !/spare keys/.test(s.book) && /1 not followed yet/.test(s.stats), "the Notebook or the stats do not show the unclear line as unclear");
  t.check(await ev("(q => (S.asked.clear(), q.length === 1 && q[0].quiz.q === 'What is this?'))(checkQuestions(5))"), "a check-in could ask about a line that has not landed");
  c = await chat("a", 0); s = await state();
  t.check(s.said.a === 2 && !c.pages.some(p => p.layer !== undefined), "Ann said her last line before her earlier one had landed");
  const checkin = await ev("runCheckin(30), talk.pages.map(p => p.text || '').join(' ')");
  t.check(/one thing that doesn't make sense yet/.test(checkin), `the check-in does not mention the unclear line: "${checkin}"`);
  await ev("(() => { for (let i = 0; i < 40 && talk; i++) { finishTyping(); const p = talk.pages[talk.i]; p.quiz && !p.answered ? answer(p.quiz.answer) : nextPage(); } })()");

  c = await chat("b", 2); s = await state();
  const quiz = c.pages.find(p => p.quiz) || {};
  t.check(quiz.betFirst && quiz.options === 2, `Bo's question did not ask how sure first: ${JSON.stringify(quiz)}`);
  t.check(c.pages.some(p => p.layer === 1 && p.mum && p.tag), "Bo's month 2 line was not said as unclear in month 1");
  t.check(s.aha.join() === "a:1" && /So that's what Ann meant\./.test(s.banner) && /spare keys/.test(s.banner), `meeting Bo did not bring up the banner for Ann's line (queue [${s.aha}], banner "${s.banner}")`);
  t.check(s.links.join() === "a|b", `the link made when Ann's line landed: [${s.links}]`);
  t.check(s.heard === 3 && s.unclear.join() === "b:1", `after Bo: counted ${s.heard}, unclear [${s.unclear}]`);
  t.check(/spare keys/.test(s.book) && /made sense Day/.test(s.book) && s.fresh, "the Notebook did not un-garble and highlight the line");
  await send("Page.bringToFront");
  await ev("toast(ICON.day, 'Waits its turn', 'x')");
  const held = await ev("[S.x, S.y, S.day].join()");
  await ev("(p => { S.path = p.path; S.goal = [W.regions[0].cx, W.regions[0].cy]; })(pathTo(W.regions[0].cx, W.regions[0].cy))"); // a walk already under way stops too
  await key("ArrowLeft", "down"); await sleep(500); await key("ArrowLeft", "up");
  await ev("S.path = [], S.goal = null");
  t.check((await ev("[S.x, S.y, S.day].join()")) === held && await ev("document.getElementById('work').disabled"), "the game went on under the banner");
  t.check(!(await ev("document.getElementById('toast').classList.contains('show')")), "a toast showed over the banner");
  await key(" "); // a real key press puts the banner away
  await until("document.getElementById('aha').hidden && !S.aha.length", 3000, "Space to dismiss the banner").catch(e => t.fails.push(e.message));
  await until("document.getElementById('toast').classList.contains('show') && /Waits its turn/.test(document.getElementById('toast').textContent)", 3000, "the toast that waited for the banner").catch(e => t.fails.push(e.message));

  s = await state();
  t.check(s.a === "new" && s.b === "later", `once her line landed Ann is "${s.a}" and Bo is "${s.b}"`);
  c = await chat("a", 0); s = await state();
  t.check(s.said.a === 3 && c.pages.some(p => p.quiz) && c.pages.some(p => p.layer === 2 && !p.mum), "Ann's last line was not said, after a question, once the rest had landed");
  t.check(c.pages.some(p => /guess/.test(p.line || "")), "a right guess got no comment");
  t.check(s.day <= 30 && s.unclear.join() === "b:1", `Bo's month 2 line landed on Day ${s.day}`);
  await ev("advanceDays(31 - S.day)"); s = await state();
  t.check(s.day === 31 && s.aha.join() === "b:1" && /So that's what Bo meant\./.test(s.banner), `month 2 did not land Bo's line (Day ${s.day}, queue [${s.aha}])`);
  t.check(s.heard === 5 && !s.unclear.length && /made sense Day 31/.test(s.book), `after month 2 began: counted ${s.heard}, unclear [${s.unclear}]`);
  await ev("nextAha()");
  t.check(s.bets.length >= 3 && s.bets.every(b => b.day >= 1 && [0, 1, 2].includes(b.sure) && typeof b.right === "boolean") && s.bets.some(b => b.sure === 2) && s.bets.some(b => b.sure === 0), `bets recorded: ${JSON.stringify(s.bets)}`);
  const sure = await inPage(() => { S.checks[60] = false; S.asked.clear(); runCheckin(60);
    for (let i = 0; i < 20 && talk; i++) { finishTyping(); const p = talk.pages[talk.i]; if (p.quiz) { bet(2); answer(1 - p.quiz.answer); nextPage(); finishTyping(); return document.getElementById("line").textContent; } nextPage(); } });
  t.check(/certain/.test(sure || ""), `certain and wrong got "${sure}" from the manager`);
  // the map check plays by the same rule: a last line that hands over the only way to someone an earlier line leans on can never be said
  const dead = await inPage(fix => { const w = JSON.parse(fix), go = w => { try { normalise(JSON.parse(JSON.stringify(w))); return ""; } catch (e) { return e.message; } };
    w.items = [{ id: "key", name: "A key", kind: "tool", crosses: "thicket" }]; w.regions[1].requires = "key"; w.lookouts = [];
    w.regions[0].layers[0].grants = ["key"]; const fine = go(w);
    delete w.regions[0].layers[0].grants; w.regions[0].layers[2].grants = ["key"];
    return { fine, stuck: go(w) }; }, JSON.stringify(FIX));
  t.check(!dead.fine && /keeps its last line/.test(dead.stuck), `the map check let through a map that can't be finished, or refused one that can: ${JSON.stringify(dead)}`);
  const n = await numbers();
  if (opt.shots && !MAP) { // on the sample: the second line to land is the first that joins two places
    await load();
    await inPage(play, { sure: 2, stopAha: 2 });
    await sleep(1800);
    await shot("aha");
  }
  return t.done({ ...n, view: `bets ${s.bets.map(b => "GFC"[b.sure] + (b.right ? "+" : "-")).join(" ")}` });
}

// Mountains and thicket hide what is behind them, water does not, and a hill lets you see further and over thicket.
async function testSight() {
  const t = result();
  await load();
  await ev("begin()");
  await until("!!cam && vw > 0", 5000, "the first frame");
  // stands just left of the first tile of that terrain with open flat ground beside it, and looks
  const from = (kind, hill) => inPage((kind, hill) => {
    const Wd = W.width, id = BARRIER[kind].id;
    for (let i = Wd; i < ter.length - Wd; i++) {
      const x = i % Wd;
      if (ter[i] !== id || W.siteAt[i] >= 0 || x < 2 || x > Wd - 3 || ter[i - 1] >= 4 || W.hillAt[i - 1] || W.siteAt[i + 1] >= 0) continue;
      S.x = S.px = x - 1; S.y = S.py = (i / Wd) | 0; S.seen.fill(0);
      W.hillAt[i - 1] = hill ? 1 : 0; look(); const r = sight(); W.hillAt[i - 1] = 0;
      return { at: [S.x, S.y], block: S.seen[i], behind: S.seen[i + 1], vis: S.vis[i + 1], r };
    }
    return null;
  }, kind, hill);
  const m = await from("mountains"), w = await from("water"), th = await from("thicket"), thHill = await from("thicket", true), mHill = await from("mountains", true);
  t.check(MAP || (m && w && th), "the sample has no mountains, water or thicket on open ground to test with");
  if (m) t.check(m.block === 1 && m.behind === 0 && m.vis === 0, `from ${m.at} the mountain is ${m.block ? "seen" : "not seen"} and the tile behind it is ${m.behind ? "seen" : "not seen"}`);
  if (m && opt.shots) { await from("mountains"); await sleep(900); await shot("blocked"); }
  if (th) t.check(th.block === 1 && th.behind === 0, `from ${th.at} thicket did not hide the tile behind it`);
  if (w) t.check(w.block === 1 && w.behind === 1, `from ${w.at} water hid the tile behind it`);
  if (thHill) t.check(thHill.behind === 1, "from a hill, thicket still hid the tile behind it");
  if (mHill) t.check(mHill.behind === 0, "from a hill, a mountain did not hide the tile behind it");
  if (th && thHill) t.check(Math.abs(thHill.r - th.r - await ev("HILL_SIGHT")) < 1e-9 && await ev("HILL_SIGHT") >= 2, `a hill takes sight from ${th.r} to ${thHill.r} tiles`);
  // a real hill on this map: it can be walked to with no kit, and you see more ground from it than from the same tile made flat
  const h = await inPage(() => {
    const Wd = W.width, hills = W.hillAt.reduce((a, v) => a + v, 0), count = () => { S.seen.fill(0); look(); return S.seen.reduce((a, v) => a + v, 0); };
    S.x = S.px = W.regions[0].x - 2; S.y = S.py = W.regions[0].cy;
    let best = -1, far = Infinity;
    W.hillAt.forEach((v, i) => { const d = Math.hypot(i % Wd - S.x, ((i / Wd) | 0) - S.y); if (v && d < far && W.hillAt[i + 1] && W.hillAt[i + Wd] && pathTo(i % Wd, (i / Wd) | 0).reached) { far = d; best = i; } });
    if (best < 0) return { hills };
    S.x = S.px = best % Wd; S.y = S.py = (best / Wd) | 0;
    const up = count(), r = sight(); W.hillAt[best] = 0; const flat = count(), r0 = sight(); W.hillAt[best] = 1; look();
    return { hills, share: hills / ter.length, at: [S.x, S.y], far, up, flat, r, r0, onBarrier: ter[best] >= 4, inPlace: regionAt[best] >= 0 };
  });
  t.check(MAP || h.at, "no hill on the sample can be walked to");
  if (h.at) {
    t.check(h.up > h.flat && h.r > h.r0, `from the hill at ${h.at} you see ${h.up} tiles, and ${h.flat} with the hill taken away`);
    t.check(!h.onBarrier && !h.inPlace, "a hill was put on a barrier or inside a place");
    t.check(MAP || (h.share > 0.02 && h.share < 0.12), `hills cover ${(h.share * 100).toFixed(1)}% of the sample, not 2 to 12%`);
    if (opt.shots) { await sleep(900); await shot("hill"); }
  }
  const ms = await inPage(() => { const time = (f, n) => { const t0 = performance.now(); for (let i = 0; i < n; i++) f(); return (performance.now() - t0) / n; };
    S.day = 90; const l = time(look, 300), d = time(() => draw(performance.now(), 0.016), 100); S.day = 1; look(); return { look: l, draw: d }; });
  t.check(ms.look < 1 && ms.draw < 8, `one look takes ${ms.look.toFixed(3)}ms and one frame ${ms.draw.toFixed(2)}ms`);
  t.check(/Hills let you see further/.test(await ev("document.getElementById('intro').textContent")), "the intro does not explain hills and blocked views");
  // a walled-off place can still be noticed from outside its moat, and a place someone tells you about still lights up
  const moat = await inPage(() => {
    const r = W.regions.find(r => r.requires && ["mountains", "thicket"].includes(itemById[r.requires].crosses));
    if (!r) return null;
    S.hinted.clear(); S.seen.fill(0);
    const p = pathTo(r.cx, r.cy); // as near as you can get without the kit
    const i = p.path[p.path.length - 1]; S.x = S.px = i % W.width; S.y = S.py = (i / W.width) | 0; look();
    const out = { id: r.id, reached: p.reached, seen: regionSeen(r), inside: S.seen.some((v, i) => v && W.regions[regionAt[i]] === r), last: S.lastSeen[r.id] === S.day };
    S.seen.fill(0); S.x = S.px = W.regions[0].x - 2; S.y = S.py = W.regions[0].cy; look(); reveal(r.id);
    return { ...out, hinted: S.hinted.has(r.id) && regionSeen(r) };
  });
  if (moat) t.check(!moat.reached && moat.seen && moat.inside && moat.last && moat.hinted, `"${moat.id}" behind its moat: ${JSON.stringify(moat)}`);
  return t.done({ ...(await numbers()), view: h.at ? `${h.hills} hill tiles (${(h.share * 100).toFixed(1)}%), nearest ${Math.round(h.far)} tiles from the start · from it ${h.up} tiles seen, ${h.flat} if flat · sight ${h.r0.toFixed(1)} to ${h.r.toFixed(1)}` + ` · look ${ms.look.toFixed(3)}ms, frame ${ms.draw.toFixed(2)}ms on a hill on Day 90` : "no hills" });
}

// What you know of a place goes stale after 30 days unseen, and its person tells you once what has changed.
const NEWS = "The desk moved to *the third floor* while you were away.";
const FIX2 = { ...FIX, regions: FIX.regions.map((r, i) => i ? r : { ...r, changed: { text: NEWS, quiz: { q: "Where is the desk now?", options: ["The third floor", "The basement"], answer: 0 } } }) };
async function testStale() {
  const t = result();
  await load();
  await ev(`start(${JSON.stringify(FIX2)})`);
  await ev("begin(), S.checks[30] = S.checks[60] = true");
  await until("!!cam && vw > 0", 5000, "the first frame");
  const chat = id => inPage(id => {
    const r = byId[id], out = [];
    for (const i of pathTo(r.cx, r.cy).path) { if (near(r)) break; go(i % W.width, (i / W.width) | 0); }
    const d = S.day; openTalk(r);
    for (let n = 0; n < 40 && talk; n++) {
      finishTyping();
      const p = talk.pages[talk.i];
      if (p.quiz && !p.answered) { answer(p.quiz.answer); continue; }
      out.push({ change: !!p.change, layer: p.layer, hint: document.getElementById("hint").textContent, line: document.getElementById("line").textContent, tag: document.getElementById("tag").hidden ? "" : document.getElementById("tag").textContent });
      nextPage();
    }
    while (S.aha.length) nextAha();
    return { pages: out, days: S.day - d, day: S.day };
  }, id);
  // every string drawn on the map and the minimap over a few frames
  const drawn = async whole => {
    await ev(`S.compare = ${!!whole}`);
    await until(whole ? "cam.out" : "!cam.out && mini.style.visibility !== 'hidden'", 5000).catch(() => {});
    await ev("window.__txt = { map: [], mini: [] }, [[cx, 'map'], [mx, 'mini']].forEach(([c, k]) => { c.fillText = function (s, ...a) { __txt[k].push(String(s)); return CanvasRenderingContext2D.prototype.fillText.call(this, s, ...a); }; })");
    await sleep(300);
    await ev("delete cx.fillText, delete mx.fillText, S.compare = false");
    return ev("__txt");
  };
  await chat("a"); await chat("b");
  let c = await chat("a");
  t.check(await ev("S.heard.a === 3") && !c.pages.some(p => p.change), "Ann did not finish her lines, or told her news on the same visit");
  const left = c.day;
  // off to the far end, out of sight of the desk
  await chat("c");
  const seenA = await ev("S.lastSeen.a");
  t.check(seenA >= left && seenA < await ev("S.day") + 1 && !(await ev("regionSeen(byId.a, S.vis)")), `the desk was last seen on Day ${seenA}, and the player left it on Day ${left}`);
  await ev(`advanceDays(${left} + STALE - 1 - S.day)`);
  t.check(!(await ev("changeDue(byId.a)")) && await ev("talkState(byId.a)") === "done", "Ann has news before a month has gone by");
  await ev(`advanceDays(${seenA} + STALE - 1 - S.day)`);
  let txt = await drawn(true);
  t.check((await ev("staleDay(byId.a)")) === 0 && !txt.map.some(s => /desk · as of Day/.test(s)), `the desk is marked old after ${await ev("S.day")} - ${seenA} days`);
  await ev("advanceDays(1)");
  const want = `The desk · as of Day ${seenA}`;
  txt = await drawn(true);
  t.check((await ev("staleDay(byId.a)")) === seenA && txt.map.includes(want), `after 30 days away the map label is not "${want}" (drew: ${txt.map.filter(s => /desk/.test(s))})`);
  txt = await drawn(false);
  t.check(txt.mini.includes(`as of Day ${seenA}`), `the minimap does not say "as of Day ${seenA}" (drew: ${txt.mini})`);
  t.check((await ev("document.getElementById('journal').textContent")).includes(`as of Day ${seenA}`), "the Notebook does not say how old the desk is");
  await shot("stale-test");
  const s = await inPage(() => { W.lookouts.forEach(l => S.climbed.add(l.id)); S.checks[60] = false; runCheckin(60); const text = talk.pages.map(p => p.text || "").join(" ");
    for (let i = 0; i < 40 && talk; i++) { finishTyping(); const p = talk.pages[talk.i]; p.quiz && !p.answered ? answer(p.quiz.answer) : nextPage(); }
    renderPanel(); return { text, state: talkState(byId.a), goal: S.objective.text, due: changeDue(byId.a) }; });
  t.check(/haven't seen The desk.* for a month or more/.test(s.text), `the check-in does not mention the stale place: "${s.text}"`);
  t.check(s.due && s.state === "new" && /Go back to The desk/.test(s.goal), `with news waiting Ann is "${s.state}" and the goal is "${s.goal}"`);
  // back to the desk: the news comes first, once
  c = await chat("a");
  const first = c.pages[0] || {};
  t.check(first.change && first.line === NEWS.replace(/\*/g, "") && /changed while you were away/.test(first.tag) && /finish/.test(first.hint) && c.pages.length === 1, `back at the desk Ann said ${JSON.stringify(c.pages)}`);
  t.check(c.days === await ev("LINE_DAYS"), `the news cost ${c.days} days`);
  t.check((await ev("staleDay(byId.a)")) === 0 && !(await drawn(true)).map.some(s => /as of Day/.test(s)), "the desk is still marked old after going back");
  const book = await ev("document.getElementById('journal').textContent");
  t.check(book.includes("third floor") && /changed · told Day \d+/.test(book), "the news is not in the Notebook, marked as a change");
  t.check(await ev("(q => (S.asked.clear(), q.some(p => p.quiz.q === 'Where is the desk now?')))(checkQuestions(9))"), "the question about the news did not join the check-in questions");
  c = await chat("a");
  t.check(!c.pages.some(p => p.change), "Ann told her news twice");
  await ev("advanceDays(STALE + 1)");
  t.check(!(await ev("changeDue(byId.a)")) && await ev("talkState(byId.a)") === "done", "Ann's news came up again a month later");
  const n = await numbers(), told = await ev("S.changed.a");
  if (opt.shots && !MAP) { // on the sample: old labels late in month 3, then Dev's news
    await load();
    await inPage(play, { sure: 2, stopDay: 84 });
    await until("!cam.out", 3000).catch(() => {}); await sleep(1200); await shot("stale");
    await inPage(() => { const r = W.regions.find(changeDue); if (!r) return; for (const i of pathTo(r.cx, r.cy).path) { if (near(r)) break; go(i % W.width, (i / W.width) | 0); } openTalk(r); finishTyping(); });
    await sleep(1200); await shot("changed");
  }
  return t.done({ ...n, view: `the desk last seen Day ${seenA}, marked old from Day ${seenA + 30}, news told once on Day ${told}` });
}

// Collecting, the sidekick and the end card: a counter that counts, a sidekick that's certain and sometimes wrong, and a result to copy.
const FIX3 = { ...FIX, collect: { label: "Names of the desk" }, sidekick: { name: "your AI", wrongEvery: 3 },
  regions: FIX.regions.map((r, i) => i ? r : { ...r, layers: r.layers.map((l, j) => j ? l : { ...l, collect: "The Bench" }) }),
  finds: [{ name: "A label", text: "It says *Workstation*.", collect: "Workstation" }] };
async function testExtras() {
  const t = result();
  await load();
  if (!MAP) t.check(await ev("document.getElementById('got').hidden && document.getElementById('aiBtn').hidden"), "the sample map shows a counter or a sidekick it doesn't have");
  await ev(`start(${JSON.stringify(FIX3)})`);
  await ev("begin(), S.checks[30] = S.checks[60] = true");
  const got = () => ev("renderPanel(), document.getElementById('got').hidden ? 'hidden' : document.getElementById('got').textContent");
  t.check(await got() === "Names of the desk: 0 / 2", `the counter reads "${await got()}" at the start`);
  t.check(await ev("!document.getElementById('aiBtn').hidden && /Ask your AI/.test(document.getElementById('aiBtn').textContent)"), "no Ask your AI button");
  // the sidekick: three asks, the third points somewhere else
  const said = await inPage(() => { const out = []; for (let i = 0; i < 3; i++) { toastQ = []; toastBusy = false; askAI(); out.push(toastNow ? toastNow.text : ""); } return { out, asks: S.asks, wrong: S.aiWrong }; });
  t.check(said.asks === 3 && said.wrong === 1, `asked ${said.asks} times and it was wrong ${said.wrong} times, not 3 and 1`);
  t.check(said.out.every(x => /east|west|north|south|right here/i.test(x)), `the sidekick didn't give a direction: ${said.out.join(" | ")}`);
  // a line and a find each hand over one thing to collect, once
  await inPage(() => { const r = byId.a; for (const i of pathTo(r.cx, r.cy).path) { if (near(r)) break; go(i % W.width, (i / W.width) | 0); }
    openTalk(r); for (let n = 0; n < 6 && talk; n++) { finishTyping(); const p = talk.pages[talk.i]; if (p.quiz && !p.answered) { answer(p.quiz.answer); continue; } nextPage(); } });
  t.check(await got() === "Names of the desk: 1 / 2", `after Ann's first line the counter reads "${await got()}"`);
  await inPage(() => { const f = W.finds[0]; S.walked = 1; go(f.x, f.y); go(f.x, f.y); });
  t.check(await got() === "Names of the desk: 2 / 2", `after the find the counter reads "${await got()}"`);
  t.check(/Names of the desk · 2 of 2/.test(await ev("document.getElementById('journal').textContent")), "the Notebook doesn't list what you collected");
  // the end card counts what you found and how often the sidekick was wrong, and the result to copy leads with your ending
  await ev("while (talk) closeTalk(); finale()");
  await until("!document.getElementById('outro').hidden", 8000, "the end card").catch(e => t.fails.push(e.message));
  const end = await inPage(() => ({ head: document.getElementById("outroHead").textContent, stats: document.getElementById("outroStats").textContent, text: resultText() }));
  t.check(!!end.head, "the end card has no ending");
  t.check(/found 2 of 2 names of the desk/i.test(end.stats) && /confidently wrong 1 of them/.test(end.stats), `the end card doesn't count finds and wrong asks: ${end.stats}`);
  t.check(end.text.startsWith(`Test map: ${end.head} Found 2 of 2 names of the desk`) && /wrong 1 time\./.test(end.text), `the result to copy reads: ${end.text}`);
  return t.done({ ...(await numbers()), view: `${said.out[2]} · ${end.head}` });
}

const TESTS = [["sight lines and hills", testSight], ["stale places and news", testStale], ["unclear lines", testUnclear], ["careful player", testCareful], ["sloppy player", testSloppy], ["view and minimap", testView], ["real input", testRealInput], ["certain and wrong", testCertainWrong], ["lookouts and finds", testDark],
  ["lookout goal", testLookoutGoal], ["small screen", testSmall], ["restart", testRestart], ["notebook", testNotebook], ["traps and the reorg", testTraps], ["two stories and endings", testStories], ["collect, sidekick, copy", testExtras], ...(MAP ? [] : [["old map", testOldMap]])];

// ---------- run ----------
const out = { file: HTML, map: pos[1] || "sample", ok: true, tests: {} };
try {
  await launch();
  for (const [name, fn] of TESTS) {
    const before = errors.length;
    let r;
    try { r = await fn(); } catch (e) { r = { ok: false, numbers: {}, fails: [e.message] }; }
    r.fails.push(...errors.slice(before));
    r.ok = !r.fails.length;
    out.tests[name] = r; out.ok = out.ok && r.ok;
    const n = r.numbers, nums = n.day === undefined ? "" : `day ${n.day} · lines ${n.heard}/${n.lines} · people ${n.met}/${n.people} · links ${n.links}/${n.allLinks} · map ${n.mapPct}%` +
      (n.checkins ? ` · check-ins ${n.checkins.join(",") || "none"}` : "") + (n.skipped !== undefined ? ` · skipped ${n.skipped}` : "") + (n.moved ? ` · moved ${n.moved}` : "") +
      (n.allHeard ? ` · last line Day ${n.allHeard}` : "") + (n.walked ? ` · walked ${n.walked}` : "") + (n.climbs ? ` · climbed ${n.climbs}` : "") + (n.idle ? ` · ${n.idle}` : "") + (n.view ? ` · ${n.view}` : "");
    say(`${r.ok ? "PASS" : "FAIL"}  ${name}  ${nums}`);
    r.fails.forEach(f => say(`      - ${f}`));
  }
} catch (e) {
  out.ok = false; out.error = e.message;
  say(`FAIL  could not run: ${e.message}`);
} finally {
  if (ws && ws.readyState === 1) { send("Browser.close").catch(() => {}); await Promise.race([new Promise(r => chrome.once("exit", r)), sleep(3000)]); }
  cleanup();
}
if (opt.screenshot && existsSync(opt.screenshot)) say(`Screenshot: ${opt.screenshot}`);
if (opt.json) console.log(JSON.stringify(out, null, 2));
process.exit(out.ok ? 0 : 1);
