// 町の燃え広がりの検査。問題の作り方（全種類×1500問：選び肢・答えは1つ・燃える家の数と2段目と風あてが、ここで別に書いた広がりの決まりどおり・出典がある）・
// 今日の5問と上級の組み方（3年分）・とことんの並び（何百回作って1回の中で重ならない）・通しで遊ぶ・まちがい・ヒント・続きから・
// 上級・練習・とことん・まなび帳・実績・カレンダー・あとから・町をつくって燃やす・燃え方の図・文字の大きさ・言い方（遊びのための決まりであること）・スマホ幅・PWA・引き継ぎ・見やすさを確かめる。
// 使い方: node qa/run.mjs   失敗があれば終了コード 1。結果は qa-report/report.md。
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { checkTransfer } from "./transfer-check.mjs";
import { checkSwStall } from "./sw-check.mjs";
import { checkDepth } from "./depth-check.mjs";
import { checkCore } from "./core-check.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail: String(detail).slice(0, 400) });
const firstClose = async (q) => { if (await q.locator("#howto[open]").count()) await q.click("#howto-ok"); if (await q.evaluate(() => !!(window.Core && Core.coach && Core.coach.active()))) { await q.evaluate(() => { Core.coach.leave(); scrollTo(0, 0); }); await q.waitForTimeout(100); } }; // はじめての練習の吹き出しをやめてホームへ（sync-template の migrateFirstQa が足した）
const G = createRequire(import.meta.url)(path.join(root, "data.js"));

const PINS = "kwyear:1:1.3,c5calm:0:16:hrrhrhrrrrhrrrkkhhhhhkhhh:0,yokostop:0:3.2.0,kwbun:0:0.3.1,kwmeiji:0:0.1.3,c7mix:2:34:hhhhhkrhrrhhrhhhkkkrhhrhhhhrhkhhrhhhrhhrrrhrhkhrh:e2,itoi272:1:2.1.3,nokori:2:0.2.1;kazashimo:0:0.3,c5calm:2:17:hhhkkrkhrrhhkkhkhhhhhhhhh:0,c6strong:2:15:hhrhhrhkhrhhrhhhhhhrhrhhrhrhrhhhhhrk:n2,yokostop:1:0.1.3,itoi10:0:2.0.3,kwmeiji:2:0.1.2,c7strong:0:26:hkkhhhrrrrrrrrkrhrkrkkkkrhhrrhhhhrrhkhhhhrrhhhrhh:n2,hadaka:0:2.3.0;k5weak:0:15:rkhhrhkhhhhhhhhhhhhrrhhkk:n1,c5weak:0:15:rhhkrrhhrkhhkrhhrhkhhhhhk:s1,c6strong:1:13:rhhkrhhhhhhkhhrhhrrrhhhrrrrrrrhhhkhr:w2,yokostop:2:2.0.1,c7mix:2:43:rhhhrrkhhrhrhrkhkhrhhhkrrhrhrrrrrrrkhhhhrhhhhhhhk:s2,nokori:1:1.2.0,k7strong:2:29:rhrhhrhkhhkrrrhhhkrrhhhkrkrhhhrhhrhrkhhhrhrrrhhrk:w2,c7weak:0:22:hhkhhhhhhhkkkrkhrhhrhhhrkrhrhhhrhhhhhkhhkhrrhhhhh:s1";
// ---- 1. 問題の作り方（ブラウザを使わない）----
// 燃え広がりの決まり（ゲームとは別に書いた。data.js の答えがこれと合うかを見る）。遊びのための単純な決まりで、本物の延焼の速さではない。
// 風の名前は吹いてくる方角（北風＝北から南へ）。風なし：上下左右／弱い風：風下と横／強い風：風下と横と、風下2マス先へ飛び火。蔵（k）と道・空き地（r）は燃えない
const DOWN = { n: [0, 1], s: [0, -1], e: [-1, 0], w: [1, 0] };
function spread(g, n, f, dir, st) {
  const at = (x, y) => (x >= 0 && y >= 0 && x < n && y < n ? y * n + x : -1);
  const fire = new Map([[f, 0]]); let edge = [f], k = 0; // マス → 燃えた手
  const nb = (c) => { const x = c % n, y = Math.floor(c / n); if (!st) return [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)]; const [a, b] = DOWN[dir]; const out = [at(x + a, y + b), at(x + b, y + a), at(x - b, y - a)]; if (st === 2) out.push(at(x + 2 * a, y + 2 * b)); return out; };
  while (edge.length) { k++; const nx = []; for (const c of edge) for (const d of nb(c)) if (d >= 0 && g[d] === "h" && !fire.has(d)) { fire.set(d, k); nx.push(d); } edge = nx; }
  return fire;
}
const kn = (x) => `${x}けん`;
const WN = { n: "北風", s: "南風", e: "東風", w: "西風" }, SN = { 1: "弱い風", 2: "強い風" };
const wname = (dir, st) => (st ? `${WN[dir]}・${SN[st]}` : "風なし");
// 決まりの問題の答え（川越市・消防庁・内閣府のページ。共有フォルダ games/machi-enshou-research.md）
const FACT = { kwyear: "1893年（明治26年）", kurawhy: "となりからの火が移るのを防ぐ", kazashimo: "風下（風が吹いていく先）", itoiwind: "強い南風", kwko: "1,302戸", kwbun: "3分の1以上", tobihi: "火の粉が風で飛んだ（飛び火）", itoi147: "147棟", yokostop: "道路や空き地・燃えにくい建物", kwmeiji: "明治40年代ごろ", nokori: "店蔵が大火でも焼け残った", itoi10: "10か所", itoi272: "27.2m", hadaka: "燃えやすい木造が密集" };
const SRCOK = /^https:\/\/(www\.city\.kawagoe\.saitama\.jp\/|www\.fdma\.go\.jp\/|www\.bousai\.go\.jp\/)/;
{
  { // 決まりの検算：手で数えた町（5×5）
    const g = "hhrhhhhhkhhrhhhkhhhhrhhkh";
    check("広がりの検算：手で数えた町で、風なし・北風（弱い）・南風（弱い）・北風（強い）の燃える家の数が合う", spread(g, 5, 1, "", 0).size === G.countOf(G.burn(g, 5, 1, { dir: "", s: 0 })) && spread(g, 5, 1, "n", 1).size === 16 && G.countOf(G.burn(g, 5, 1, { dir: "n", s: 1 })) === 16 && spread(g, 5, 12, "s", 1).size === G.countOf(G.burn(g, 5, 12, { dir: "s", s: 1 })) && G.countOf(G.burn("hrh" + "rrr" + "hrh", 3, 0, { dir: "w", s: 2 })) === 2 && G.countOf(G.burn("hrh" + "rrr" + "hrh", 3, 0, { dir: "w", s: 1 })) === 1 && G.countOf(G.burn("hkh", 3, 0, { dir: "", s: 0 })) === 1);
    check("風の名前は吹いてくる方角：北風の火は南（下）へ、風上の北へは移らない", G.countOf(G.burn("rhrrhrrhr", 3, 4, { dir: "n", s: 1 })) === 2 && G.burn("rhrrhrrhr", 3, 4, { dir: "n", s: 1 })[1] === -1 && G.burn("rhrrhrrhr", 3, 4, { dir: "n", s: 1 })[7] === 1 && G.countOf(G.burn("rhrrhrrhr", 3, 4, { dir: "", s: 0 })) === 3);
  }
  const bad = {}, seen = {}, N = 1500;
  for (const k of G.KINDS) {
    seen[k.id] = new Set();
    for (let s = 0; s < N; s++) {
      const P = G.make(`${k.id}|qa${s}`), why = [];
      const n = k.lv === 0 ? 3 : 4;
      if (P.opts.length !== n || new Set(P.opts).size !== n || !P.opts.includes(P.ans)) why.push(`選び肢が${n}つちがう・答えを含まない`);
      if ([P.q, P.media, P.why, ...P.opts].some((x) => typeof x !== "string" || !x || /undefined|NaN|null|\$\{|＠/.test(x))) why.push("中身が空");
      if (k.grid) {
        const st = P.wd.s, fire = spread(P.g, P.n, P.f, P.wd.dir, st);
        if (P.g.length !== P.n * P.n || P.g[P.f] !== "h" || P.n !== k.n) why.push("町の形がちがう");
        if (G.countOf(P.burnT) !== fire.size || P.burnT.some((x, i) => (fire.has(i) ? fire.get(i) : -1) !== x)) why.push("燃え方（燃えたマスと燃えた手）が決まりとちがう");
        if (/^c/.test(k.id) && P.ans !== kn(fire.size)) why.push("燃える家の数がちがう");
        if (/^k/.test(k.id)) { if (P.ans !== wname(P.wd.dir, st)) why.push("風あての答えがちがう"); const sig = (d, t) => [...spread(P.g, P.n, P.f, d, t).keys()].sort((a, b) => a - b).join(); const me = sig(P.wd.dir, st); for (const o of P.opts) { if (o === P.ans) continue; const m = o.match(/^(.)風・(弱い|強い)風$/), d = m ? { 北: "n", 南: "s", 東: "e", 西: "w" }[m[1]] : "", t = m ? (m[2] === "強い" ? 2 : 1) : 0; if (sig(d, t) === me) why.push("ほかの風でも同じ燃え方"); } }
        if (!P.q.includes(wname(P.wd.dir, st)) && /^c/.test(k.id)) why.push("問いに風が無い");
        // 2段目：ア〜エの家を蔵にしたときの燃える家の数（別に数える）。いちばん少ないのが1つだけ・答えがそれ・2けん以上守れる
        const cn = P.cands.map((c) => spread(P.g.slice(0, c) + "k" + P.g.slice(c + 1), P.n, P.f, P.wd.dir, st).size), best = Math.min(...cn);
        if (P.cands.length !== 4 || new Set(P.cands).size !== 4 || P.cands.some((c) => !fire.has(c) || c === P.f)) why.push("候補が燃える家の4つでない");
        if (cn.filter((x) => x === best).length !== 1 || P.grp !== G.GK[cn.indexOf(best)] || fire.size - 1 - best < 2) why.push("2段目の答えがちがう");
        if (!P.gwhy.includes(`${fire.size}けん→${best}けん`)) why.push("2段目の説明の数がちがう");
        if (!/^<svg[^>]+role="img" aria-label="[^"]+"/.test(P.svg)) why.push("図に読み上げの名前が無い");
        if (/^k/.test(k.id) && (/marker-end/.test(P.svg) || /[北南東西]風/.test(P.svg))) why.push("風あての図に風の矢印・名前が出ている（答えが見える）");
        if (/^c/.test(k.id) && P.wd.s && !/marker-end/.test(P.svg)) why.push("図に風の矢印が無い");
      } else {
        if (FACT[k.id] === undefined) why.push("表に無い種類");
        else if (P.ans !== FACT[k.id]) why.push("答えが資料とちがう");
        if (P.grp) why.push("決まりの問題に2段目がある");
      }
      if (!P.src.length || P.src.some((x) => !Array.isArray(x) || !SRCOK.test(x[1]))) why.push("出典が無い");
      if (s < 300 && JSON.stringify(G.make(`${k.id}|qa${s}`)) !== JSON.stringify(P)) why.push("同じ種で同じ問題にならない");
      seen[k.id].add(G.keyOf(P));
      if (why.length && !bad[k.id]) bad[k.id] = why.join("・") + "：" + P.q + " " + P.opts.join(" / ");
    }
  }
  check(`問題：${G.KINDS.length}種類×${N}問で、選び肢・答えは1つ・燃える家の数と2段目と風あてが決まりどおり・出典がある`, Object.keys(bad).length === 0, JSON.stringify(bad));
  const total = Object.values(seen).reduce((a, s) => a + s.size, 0), few = G.KINDS.filter((k) => seen[k.id].size < 12).map((k) => `${k.id}:${seen[k.id].size}`);
  check("問題の数：全部で300通り以上・どの種類も12通り以上（好きなだけ遊んでも同じ問題が続かない。game-dev.md F6）", total >= 300 && few.length === 0, `${total}通り ${few.join(",")}`);
  { // 数の選び肢で、正解が大きさの真ん中ばかりにならない（「真ん中を選べば当たる」を作らない。shared-workflows scripts/game-fun.mjs と同じ測り方）
    const numOf = (o) => { const ms = String(o).replace(/(\d),(?=\d{3})/g, "$1").match(/-?\d+(?:\.\d+)?万?/g); return ms && ms.length === 1 ? parseFloat(ms[0]) * (ms[0].endsWith("万") ? 1e4 : 1) : NaN; };
    let n = 0, mid = 0, exp = 0; const worst = [];
    for (const k of G.KINDS.map((x) => (x && typeof x === "object" ? x.id : x))) {
      let kn = 0, km = 0, ke = 0;
      for (let s = 0; s < 400; s++) {
        let P; try { P = G.make(`${k}|mid${s}`); } catch { continue; }
        if (!P || !P.opts || P.opts.length < 3) continue;
        const v = P.opts.map(numOf), a = numOf(P.ans); if (v.some(isNaN) || isNaN(a) || new Set(v).size !== v.length || !v.includes(a)) continue;
        const r = [...v].sort((x, y) => x - y).indexOf(a); kn++; ke += (v.length - 2) / v.length; if (r > 0 && r < v.length - 1) km++;
      }
      n += kn; mid += km; exp += ke; if (kn >= 100 && km / kn - ke / kn > 0.25) worst.push(`${k} ${km}/${kn}`);
    }
    check("数の選び肢：正解が大きさの真ん中にある割合が、でたらめ＋25ポイント以内（種類ごと）・＋15ポイント以内（全体）", n >= 500 && (mid - exp) / n <= 0.15 && worst.length === 0, `全体 ${mid}/${n}（でたらめなら ${Math.round(exp)}）／偏った種類 ${worst.join(",")}`);
  }
  check("問題：種類は25（やさしい7・ふつう9・むずかしい9）", G.KINDS.length === 25 && [0, 1, 2].map((l) => G.kindsOf(l).length).join() === "7,9,9", [0, 1, 2].map((l) => G.kindsOf(l).length).join());
  { const ws = new Set(), gs = new Set(); for (const k of G.KINDS.filter((x) => x.grid)) for (let i = 0; i < 200; i++) { const P = G.make(`${k.id}|w${i}`); ws.add(`${P.wd.dir}${P.wd.s}`); gs.add(P.grp); }
    check("町の問題：風なし・4つの向き×弱い/強いが全部出る・2段目のア〜エが全部答えになる・決まりの問題は全部表にある", ws.size === 9 && gs.size === 4 && Object.keys(FACT).every((id) => G.BY[id]), [...ws].join(",")); }
  check("核の一言：川越大火（1893年・明治26年）と蔵造りの問題が、やさしいで出る・蔵は燃えず火を止める", G.BY.kwyear.lv === 0 && G.BY.kurawhy.lv === 0 && G.countOf(G.burn("hkh", 3, 0, { dir: "w", s: 1 })) === 1);
  const longWhy = [], longLook = [], longOpt = [];
  for (const k of G.KINDS) { if ([...k.why].length > 100) longWhy.push(k.id); if ([...k.look].length > 45 || [...k.key].length > 60) longLook.push(k.id); for (let s = 0; s < 200; s++) { const P = G.make(`${k.id}|len${s}`); if ([...P.why].length > 120) longWhy.push(k.id); for (const o of [...P.opts, P.q]) if ([...o].length > 60) longOpt.push(`${k.id}:${o}`); } }
  check("説明は100字（町の説明は120字）以内・ヒントは45字・60字以内・1行は60字以内（やさしい日本語。一文を短く）", !longWhy.length && !longLook.length && !longOpt.length, [...new Set(longWhy)].concat(longLook, longOpt.slice(0, 3)).join(","));
  check("出典は川越市・消防庁・内閣府のページだけ", Object.values(G.SRC).every(([, u]) => SRCOK.test(u)));
  check("2段目は4つ（ア・イ・ウ・エ）", Object.keys(G.GROUPS).join() === "a,b,c,d" && Object.values(G.GROUPS).map((x) => x.name).join() === "ア,イ,ウ,エ");
}
{
  // 今日の5問・上級の組み方（3年分）
  const bad = [], cover = new Set(); let sameAsPrev = 0, prev = "", prevHk = [];
  const d0 = Date.parse("2026-11-27");
  for (let i = 0; i < 365 * 3; i++) {
    const d = new Date(d0 + i * 864e5).toISOString().slice(0, 10), dl = G.dailyTags(d), hl = G.hardTags(d);
    const dk = dl.map((t) => t.split("|")[0]), hk = hl.map((t) => t.split("|")[0]);
    if (dl.length !== 5 || new Set(dk).size !== 5 || dk.map((k) => G.BY[k].lv).join() !== "0,0,1,1,2") bad.push(d + " 今日");
    if (hl.length !== 3 || new Set(hk).size !== 3 || hk.some((k) => G.BY[k].lv !== 2) || hk.includes(dk[4]) || (d > "2026-12-24" && prevHk.some((k) => hk.includes(k)))) bad.push(d + " 上級");
    prevHk = hk;
    if (JSON.stringify(dl) !== JSON.stringify(G.dailyTags(d))) bad.push(d + " 同じにならない");
    if (dk.join() === prev) sameAsPrev++; prev = dk.join();
    if (i < 60) [...dk, ...hk].forEach((k) => cover.add(k));
  }
  check("今日の5問（やさしい2・ふつう2・むずかしい1、種類は重ねない）と上級（むずかしい3・今日のむずかしいと別）を3年分作れる", bad.length === 0, bad.slice(0, 5).join(","));
  check("2か月のうちに25種類が全部出る・前の日と同じ組の日が少ない", cover.size === 25 && sameAsPrev < 20, `${cover.size}種類・前の日と同じ ${sameAsPrev}日`);
  // 過去の日の問題が変わらない（data.js を直したときの見張り。値は 2026-11-27 に作ったもの）
  const snap = ["2026-11-27", "2026-11-28", "2026-12-23"].map((d) => [...G.dailyTags(d), ...G.hardTags(d)].map((t) => { const P = G.make(t); return `${P.kind}:${P.v}`; }).join(",")).join(";");
  // 言葉で当たらない：2027-01-02 の日から、「でも」を含む選び肢は、正解だけにならない（まちがいにも入る）。過去の日の問題は変えない
  {
    let all = 0, wrongWith = 0, old = 0;
    for (let i = 0; i < 40; i++) { const P = G.make(`nokori|2027-01-05:x${i}`); all++; if (P.opts.some((o) => o.includes("でも") && o !== P.ans)) wrongWith++; }
    for (let i = 0; i < 10; i++) { const P = G.make(`nokori|2026-12-23:x${i}`); if (P.opts.some((o) => o.includes("でも") && o !== P.ans)) old++; }
    check("言葉で当たらない：2027-01-02 の日から、「大火でも焼け残った店蔵」の問いのまちがいの選び肢にも「でも」が入る（過去の日は変えない）", wrongWith >= all * 0.6 && old === 0, `${wrongWith}/${all}・過去の日 ${old}`);
  }
  check("過去の日（2026-11-27・11-28・12-23）の5問と上級3問が作ったときのまま（種類・言い方を足す・並べ替える・消すと変わる）", snap === PINS, snap);
}

// ---- 2. ファイルの中身 ----
const html = readFileSync(path.join(root, "index.html"), "utf8"), gen = readFileSync(path.join(root, "data.js"), "utf8"), readme = readFileSync(path.join(root, "README.md"), "utf8");
// ひな形の写し（<!-- 名前:begin〜end -->）はゲームの言葉ではないので外し、Core.kofi・Core.KOFI は写す前の形にもどして見る（shared-workflows の sync-template が足した）
const gameOwn = (t) => t.replace(/<!-- ([a-z0-9-]+):begin[\s\S]*?<!-- \1:end -->/g, "").split("${Core.KOFI}").join("https://ko-fi.com/satouaaaaa").replace(/Core\.kofi\(("(?:[^"\\]|\\.)*"), ("(?:[^"\\]|\\.)*")\)/g, (m, a, b) => "`<p class=\"note kofi\">" + JSON.parse(a) + "、<a href=\"https://ko-fi.com/satouaaaaa\" target=\"_blank\" rel=\"noopener\">Ko-fi でコーヒー1杯の応援</a>をもらえると、" + JSON.parse(b) + "の励みになります（任意・遊ぶのはずっと無料）。</p>`");
const ext = [...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map((m) => m[1]).filter((u) => !/^https:\/\/fonts\.googleapis\.com(\/|$)|^https:\/\/ko-fi\.com\/satouaaaaa$/.test(u));
check("外から読むのは文字（Google Fonts）だけ。スクリプト・広告・解析を入れない（出典のリンクは押したときに開くだけ）", ext.length === 0 && ![...html.matchAll(/<script[^>]+src="([^"]+)"/g)].some((m) => /^https?:/.test(m[1])), ext.join(","));
check("CSP で通信先を自分だけにしている", /connect-src 'self'/.test(html) && !/connect-src[^;"]*https/.test(html));
check("Math.random は練習・とことんの種だけ（今日の5問・上級は日付の乱数。data.js には無い）", (html.match(/Math\.random/g) || []).length === 2 && !/Math\.random/.test(gen));
check("乱数は sort の比較の中で引かない（ブラウザで引く回数が変わる）", !/\.sort\(\s*\([^)]*\)\s*=>[^\n;]*\b(R|rng|rand|Math\.random)\s*\(/.test(html + gen));
{ const inl = html.split("<script>").slice(1).map((x) => x.split("</" + "script>")[0]).join("\n"); // index.html の中の script も見る（nemuri-kotsu#1 で行の途中に // を入れて画面が動かなくなった）
  check("一行の式の途中にコメント // を足さない（行の残りが消える。rosen-hitofude 2026-11-04・nemuri-kotsu#1）", !/;\s*\/\/[^\n]*;\s*\w/.test((gen + "\n" + inl).split("\n").filter((l) => !l.trim().startsWith("//")).join("\n"))); }
check("言い方：「絶対」と言い切らない", !/絶対に安全|絶対に来ない|必ず上陸/.test(gameOwn(html) + gen + readme));
{ const howto = (html.match(/<dialog id="howto"[\s\S]*?<\/dialog>/) || [""])[0], ab = (html.match(/function about\(\)[\s\S]*?\n}/) || [""])[0], dis = (t) => /遊びのための単純な決まり/.test(t) && /本物の(火事|延焼)/.test(t) && /練習のための例/.test(t);
  check("言い方：遊び方・「このゲームについて」・README のどれにも、マス目の広がり方は遊びのための単純な決まりで本物の延焼の速さではないこと・問題の町は練習の例であることがある", dis(howto) && dis(ab) && dis(readme), `遊び方 ${dis(howto)}・について ${dis(ab)}・README ${dis(readme)}`); }
check("写し元（津波の速さくらべ）の言葉が残っていない（game-dev.md A 手順5）", !/津波|水深|tnhy|TSH|tsunami|ジェット|新幹線|ピューマ|短距離走|9\.8|物差し|深さを変えて|seaSvg|ruler\(/.test(gameOwn(html).replace(/<!-- a11y:begin[\s\S]*?a11y:end -->/, "").replace(/<!-- store:begin[\s\S]*?store:end -->/, "").replace(/<!-- core:begin[\s\S]*?core:end -->/, "") + gen + readme + readFileSync(path.join(root, "tools/make-og.cjs"), "utf8") + readFileSync(path.join(root, "tools/make-icons.cjs"), "utf8")));
{ const m = readFileSync(path.join(root, "tools/make-og.cjs"), "utf8"), ex = m.match(/const EX = \{ g: "([hkr]+)", n: (\d+), f: (\d+), wd: \{ dir: "(\w)", s: (\d) \} \}/);
  check("共有画像の正解は、このゲームの決まりで数えた燃える家の数（incidents/2026-11-17-og-scene-left-from-copy.md）", !!ex && /x === ANS/.test(m) && G.countOf(G.burn(ex[1], +ex[2], +ex[3], { dir: ex[4], s: +ex[5] })) === spread(ex[1], +ex[2], +ex[3], ex[4], +ex[5]).size && /燃える家は何けん/.test(m)); }
{ const desc = (html.match(/<meta name="description" content="([^"]+)"/) || [])[1] || "";
  check("手で書く所がこのゲームの言葉：description・遊び方・2段目の問い・ホームの1行目・2段目のまちがいの案内", /燃え広が/.test(desc) && /蔵/.test(desc) && /蔵に建てかえる/.test(html) && /どこまで燃える？ どこに蔵を置けば止まる？/.test(html) && /火の通り道（風下の向き）/.test(html)); }
check("画面にお笑いの言葉を入れない（本物っぽく）", !/お笑い|ギャグ|ツッコミ|なんでやねん|（うそ）/.test(html + gen));
check("引き継ぎ：transfer.js をゲームの script より前に、このゲームの記録のキー（記録・文字・復習）だけで読む・depth.js も前に読む", /<script src="transfer\.js" data-game="machi-enshou" data-keys="mce-v1,mce-fs,mce-depth"><\/script>\s*<script src="depth\.js" data-game="machi-enshou" data-key="mce-depth"><\/script>\s*<\/head>/.test(html) && html.indexOf('src="transfer.js"') < html.indexOf('src="data.js"') && /data-hk/.test(html) && existsSync(path.join(root, "transfer.js")));
check("好きなだけ遊べる：チケット・回数の上限・🔒で開くモードを入れない（game-dev.md F1・F2）", !/🎫|チケット|すると開く|🔒/.test(gameOwn(html)) && !/\blife\b|ELIFE/.test(gameOwn(html)));
{ const og = (k) => (html.match(new RegExp(`<meta (?:property|name)="${k}" content="([^"]+)"`)) || [])[1] || "";
  const png = readFileSync(path.join(root, "og.png"));
  check("SNS で貼ると絵と題が出る（OGP・1200×630・絶対URL）", og("og:title") && og("og:description") && og("og:image") === "https://satou-aaaaa.github.io/machi-enshou/og.png" && og("twitter:card") === "summary_large_image" && png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630); }
{ const fy = readFileSync(path.join(root, ".github/ISSUE_TEMPLATE/feedback.yml"), "utf8");
  check("感想フォームの name が3字以上（2字だとフォームが出ない。shared-workflows incidents/2026-11-05-feedback-form-not-shown.md）", [...((fy.match(/^name:\s*(.+)$/m) || [])[1] || "").trim()].length >= 3);
  check("感想フォームは名前・メールを聞かない", /id: fun/.test(fy) && !/id: (name|email|mail)/.test(fy) && /labels: \["感想"\]/.test(fy)); }
check("README の URL のすぐ後ろに全角の字を続けない（Link check が URL の一部と読む）", !/https?:\/\/[\x21-\x7e]*[^\x00-\x7f]/.test(readme.replace(/\]\(https?:\/\/[^)\s]+\)/g, "").replace(/<https?:\/\/[^>\s]+>/g, "")));
{ const sw = readFileSync(path.join(root, "sw.js"), "utf8"), mf = JSON.parse(readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
  const shell = JSON.parse(sw.match(/SHELL = (\[[^\]]+\])/)[1]);
  check("PWA：sw.js は画面のファイルを全部保存し（引き継ぎの transfer.js・深さの depth.js も）、取り直して保存し、外へ何も送らない", ["./index.html", "./data.js", "./transfer.js", "./depth.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"].every((f) => shell.includes(f)) && /cache: "reload"/.test(sw) && !/https?:\/\//.test(sw.replace(/^\/\/.*$/gm, "")));
  { const st = await checkSwStall(sw); check("PWA：通信が止まっても4秒ほどで保存した画面に切り替わり、少しずつ届く受信は待ち、何も無ければ60秒で返す（shared-workflows template/qa/sw-check.mjs）", st.ok, JSON.stringify(st)); }
  check("PWA：manifest にアイコン2つと名前がある", mf.name === "町の燃え広がり" && /蔵/.test(mf.description) && !/津波/.test(mf.description) && mf.icons.length >= 2 && mf.start_url === "./"); }

// ---- 3. ブラウザで遊ぶ ----
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname), f = path.join(root, p === "/" ? "index.html" : p);
  if ((f !== root && !f.startsWith(root + path.sep)) || !existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(readFileSync(f));
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const errors = [];
const TODAY = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
// 0時をまたぐ実行でも、検査の「今日」とページの「今日」がずれないよう、どの context も始めに決めた今日の昼で時計を止める（shared-workflows incidents/2026-12-01-qa-midnight-crossing.md）
const unpinnedBrowser = Object.create(browser);
{ const nc = browser.newContext.bind(browser); unpinnedBrowser.newContext = nc; browser.newContext = async (o) => { const c = await nc(o); await c.clock.setFixedTime(new Date(TODAY + "T03:00:00Z")); return c; }; }
const dayBefore = (n) => new Date(Date.parse(TODAY) - n * 864e5).toISOString().slice(0, 10);
async function newPage(w = 390, ctx) {
  const c = ctx || await browser.newContext({ viewport: { width: w, height: 800 } });
  await c.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/ERR_FAILED|net::/.test(m.text())) errors.push(m.text()); });
  await p.goto(url); await p.waitForTimeout(200);
  return p;
}
const closeHow = async (p) => { await firstClose(p); };
const ansIdx = (p) => p.evaluate(() => { const c = __nm.cur(); return c.P.opts.indexOf(c.P.ans); });
const wrongIdx = (p) => p.evaluate(() => { const c = __nm.cur(); return c.P.opts.findIndex((o) => o !== c.P.ans && !c.wrong.includes(o)); });
const mem = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("mce-v1") || "{}"));
// 2段目「当てはまる、いちばん上の目安は？」が出たら、正しい目安を押す
const why = async (p) => { await p.waitForSelector(".verdict, .why button"); if (await p.locator(".verdict").count()) return; await p.click(`.why button[data-g="${await p.evaluate(() => __nm.cur().P.grp)}"]`); };
async function solve(p, { wrong = 0 } = {}) {
  for (let i = 0; i < wrong; i++) await p.click(`.ch[data-j="${await wrongIdx(p)}"]`);
  await p.click(`.ch[data-j="${await ansIdx(p)}"]`);
  await why(p);
  await p.waitForSelector(".verdict");
}

try {
  // はじめて：遊び方が出る・文字の大きさ
  const p = await newPage();
  check("はじめて開くと遊び方が出る", await p.locator("#core-coach").waitFor({ timeout: 3000 }).then(() => true, () => false));
  { const c = await browser.newContext(); const r = await c.newPage(); await r.goto(url); await r.waitForTimeout(200); let again = 0;
    for (let i = 0; i < 10; i++) { await r.evaluate(() => localStorage.clear()); await r.reload(); await r.waitForTimeout(200); await r.keyboard.press("Escape"); await r.waitForTimeout(50); const shown = async () => (await r.locator("#howto[open]").count()) + (await r.evaluate(() => !!(window.Core && Core.coach && Core.coach.active()) || [...document.querySelectorAll("#core-coach")].some((e) => e.getClientRects().length > 0))); again += await shown(); await r.reload(); await r.waitForTimeout(200); again += await shown(); }
    check("はじめての案内（吹き出し・遊び方）は Esc で消え、すぐ読み直しても出ない（10回。PR #1 の CodeRabbit）", again === 0);
  { const c = await browser.newContext(); const r = await c.newPage(); const big = []; // 題が h1{flex:1} で縦に伸び（伸びない形と比べて4pxより高ければ失敗）、iPad の縦で大きなすき間が出た（shared-workflows incidents/2026-11-07-title-stretched.md）
    for (const [w, h] of [[820, 1180], [390, 844], [1280, 800]]) { await r.setViewportSize({ width: w, height: h }); await r.goto(url); await r.waitForTimeout(200); await r.keyboard.press("Escape"); await r.waitForTimeout(100);
      const v = await r.evaluate(() => { const e = [...document.querySelectorAll(".title")].find((x) => x.offsetParent); if (!e) return null; const h = e.getBoundingClientRect().height; const f = e.style.flex; e.style.flex = "none"; const n = e.getBoundingClientRect().height; e.style.flex = f; return h - n; });
      if (v === null || v > 4) big.push(`${w}x${h}:${v === null ? "題なし" : "+" + Math.round(v) + "px"}`); }
    check("ホームの題は縦長の画面でも縦に伸びない（820×1180・390×844・1280×800）", big.length === 0, big.join(" ")); await c.close(); }
    await r.evaluate(() => localStorage.clear()); await r.reload(); await r.waitForTimeout(200);
    check("はじめての練習が始まったその場で「見た」が残る", await r.evaluate(() => { return Object.keys(localStorage).some((k) => { try { return JSON.parse(localStorage.getItem(k)).tut === true; } catch { return false; } }); })); await firstClose(r);
    await r.reload(); await r.waitForTimeout(200); check("遊び方を「わかった」で閉じてすぐ読み直しても出ない（その場で残す）", await r.locator("#howto[open]").count() === 0); await c.close(); }
  await firstClose(p);
  check("文字の大きさ：はじめは「大きい」（19px）", await p.evaluate(() => getComputedStyle(document.documentElement).fontSize) === "19px");
  await p.evaluate(() => fsSet(3));
  await p.reload(); await p.waitForTimeout(150);
  check("文字の大きさ：「とても大きい」にすると開き直しても残る", await p.evaluate(() => getComputedStyle(document.documentElement).fontSize) === "23px");
  await p.evaluate(() => fsSet(2));
  check("ホームに今日のきほんが出る", (await p.textContent("#tip")).includes("今日のきほん"));

  // 今日の5問：1問目はまちがえる、2問目はヒント2回、ほかはそのまま
  await p.click("#go-d");
  const tags = await p.evaluate(() => __nm.load().runs.d.list);
  check("今日の5問は日付から決まる（data.js の dailyTags と同じ）", JSON.stringify(tags) === JSON.stringify(G.dailyTags(TODAY)));
  check("問題の画面：場面の問いと、押せる行3つか4つ（高さ56px以上）", await p.locator("#card").count() === 1 && (await p.$$eval(".ch", (b) => b.map((x) => x.getBoundingClientRect().height))).every((h) => h >= 56) && await p.locator(".ch").count() === await p.evaluate(() => __nm.cur().P.opts.length) && await p.locator(".ch").count() >= 3 && (await p.textContent("#card .sit")).length > 5);
  check("押せる行には読み上げ用の名前がある", (await p.$$eval(".ch", (t) => t.filter((x) => !x.getAttribute("aria-label")).length)) === 0);
  await p.click(`.ch[data-j="${await wrongIdx(p)}"]`);
  check("まちがえると ✕ の印と「ちがう」の文字（色だけで分けない）・知らせは role=status", await p.locator(".ch.ng").count() === 1 && (await p.evaluate(() => getComputedStyle(document.querySelector(".ch.ng"), "::after").content)).includes("ちがう") && /✕/.test(await p.textContent("#msg")) && await p.getAttribute("#msg", "role") === "status");
  // 開き直しても、まちがえた選び肢は残る
  await p.reload(); await p.waitForTimeout(150); await p.click("#go-d");
  check("途中で閉じても続きから（同じ問題・まちがえた印のまま）", await p.locator(".ch.ng").count() === 1 && await p.evaluate(() => __nm.cur().i) === 0);
  await solve(p);
  check("正解すると「正解」の判・なぜの説明・出典のリンク・★2（まちがい1回）", await p.locator(".ch.ok").count() === 1 && /正解/.test(await p.evaluate(() => getComputedStyle(document.querySelector(".ch.ok"), "::after").content)) && (await p.textContent(".verdict .why")).length > 20 && await p.locator(".verdict .src a").count() >= 1 && (await p.getAttribute(".verdict .stars", "aria-label")) === "星2つ");
  check("答えのあとに、燃え方の図（数字は燃えた手）と、蔵にした町の図が出る・1手ずつもどせる", await p.evaluate(() => { const P = __nm.cur().P, m = document.querySelector(".verdict #maps"); if (!P.n) return !m; return !!m && m.querySelectorAll("svg").length === (P.grp ? 2 : 1) && /けんが燃えた/.test(m.textContent); }) && (await p.evaluate(() => !__nm.cur().P.n) || (await p.click("#st-m"), /手目まで/.test(await p.textContent("#st-v")) && await p.locator("#st-p:not(:disabled)").count() === 1)));
  await p.click("#next");
  await p.click("#hint");
  check("ヒント1は見るところを言う（答えは言わない）", (await p.textContent("#hintbox")).includes("💡") && await p.locator(".ch.ng").count() === 0);
  await p.click("#hint");
  check("ヒント2はまちがいを消して2つにしぼり、表の言葉も見せる・ヒントは2回まで", await p.locator(".ch:not(.ng)").count() === 2 && (await p.textContent("#hintbox")).includes(await p.evaluate(() => __nm.cur().P.key)) && await p.locator("#hint:disabled").count() === 1);
  await solve(p);
  check("ヒント2回は★1", (await p.getAttribute(".verdict .stars", "aria-label")) === "星1つ");
  await p.click("#next");
  check("次の問題へ進むと、フォーカスが問題（#card）に移る", await p.evaluate(() => document.activeElement && document.activeElement.id) === "card");
  for (let i = 2; i < 5; i++) { await solve(p); await p.click("#next"); }
  await p.waitForTimeout(150);
  const s1 = await mem(p);
  check("5問で結果：今日の記録に1問ごとのまちがい（1・2・0・0・0）", JSON.stringify(s1.days[TODAY]?.m) === "[1,2,0,0,0]");
  const share = await p.textContent(".share");
  check("シェアの文に答え・問題を出さない（印だけ）", /第\d+回/.test(share) && /🟢/.test(share) && !G.KINDS.some((k) => share.includes(k.name)) && !/m\/s|km/.test(share), share);
  check("まちがいのある日は Ko-fi の一言を出さない", await p.locator(".kofi").count() === 0);
  check("結果に「あと少しの実績」と、続けて遊ぶ・上級のボタン", await p.locator("#achnext").count() === 1 && await p.locator("#go-e").count() === 1 && await p.locator("#go-h").count() === 1);
  check("まなび帳に解いた種類が載る", Object.keys(s1.dex).length === 5);
  await p.click("#back");
  check("今日を終えたら、ホームは「今日の結果を見る」と上級", (await p.textContent("#go-d")).includes("結果") && await p.locator("#go-h").count() === 1);
  // 上級：ヒントなし・3問
  await p.click("#go-h");
  check("上級はヒントのボタンが無い・3問", await p.locator("#hint").count() === 0 && (await p.evaluate(() => __nm.load().runs.h.list.length)) === 3);
  for (let i = 0; i < 3; i++) { await solve(p); await p.click("#next"); }
  await p.waitForTimeout(150);
  check("上級の記録は hdays に入る", (await mem(p)).hdays[TODAY]?.m.length === 3);
  // 練習：記録を増やさない
  await p.click("#back"); await p.click("#go-p"); await p.click('.lv button[data-t="2"]');
  const before = await mem(p);
  for (let i = 0; i < 5; i++) { await solve(p); await p.click("#next"); }
  await p.waitForTimeout(150);
  const after = await mem(p);
  check("練習は今日の記録を増やさない（まなび帳の数はふえる）", JSON.stringify(after.days) === JSON.stringify(before.days) && Object.values(after.dex).reduce((a, b) => a + b) === Object.values(before.dex).reduce((a, b) => a + b) + 5);
  // まなび帳からその手口だけで練習
  await p.click("#back"); await p.click("#go-dex");
  const firstKind = await p.getAttribute(".book button", "data-k");
  await p.click(".book button");
  check("まなび帳の手口を押すと、その手口だけで練習", (await p.evaluate(() => __nm.load().runs.p.list)).every((t) => t.startsWith(firstKind + "|")));
  // とことん：まちがえてもヒントを使っても続き、「ここで降りる」で終わる（game-dev.md F1）
  await p.click("#back"); await p.click("#go-e");
  check("とことんは60問の並びから・ライフ（🌸・🎫）が無い", (await p.evaluate(() => __nm.load().runs.e.list.length)) === 60 && !("life" in await p.evaluate(() => __nm.load().runs.e)) && await p.locator("#quit").count() === 1);
  await solve(p); await p.click("#next"); await solve(p); await p.click("#next");
  await solve(p, { wrong: 1 }); await p.click("#next");
  await p.click("#hint"); await p.click("#hint"); await solve(p); await p.click("#next");
  check("とことんはまちがい・ヒント2回でも終わらない", await p.locator(".ch").count() >= 3 && await p.evaluate(() => __nm.load().runs.e.res.length) === 4);
  await p.click("#hint"); await p.click("#hint");
  await p.evaluate(() => { const c = __nm.cur(); [...document.querySelectorAll(".ch:not(.ng)")].find((b) => c.P.opts[+b.dataset.j] !== c.P.ans).click(); });
  await p.waitForTimeout(50);
  check("ヒント2のあとにまちがいを選ぶと、正解だけが押せる（saibanin-shikumi #1）", await p.locator(".ch.ng").count() === await p.evaluate(() => __nm.cur().P.opts.length) - 1 && await p.locator(".ch:not(.ng)").count() === 1 && await p.evaluate(() => { const c = __nm.cur(); const b = document.querySelector(".ch:not(.ng)"); return !!b && !b.disabled && c.P.opts[+b.dataset.j] === c.P.ans; }));
  await p.reload(); await p.waitForTimeout(200);
  check("とことんは閉じても続きから", (await p.textContent("#go-e")).includes("続きから"));
  await p.click("#go-e");
  {
    // 別のタブでこの回を終えて新しい回を始めていたら、古い画面の「ここで降りる」は新しい回を終えない（funka-level #1 の CodeRabbit）
    const keep0 = await p.evaluate(() => __nm.load().runs.e);
    await p.evaluate(() => __nm.save((s) => { s.runs.e = Object.assign({}, s.runs.e, { id: "other-tab-run", res: [] }); }));
    await p.click("#quit"); await p.waitForTimeout(150);
    check("古い画面の「ここで降りる」は、別のタブで始めた新しい回を終えない", (await p.evaluate(() => __nm.load().runs.e && __nm.load().runs.e.id)) === "other-tab-run");
    await p.evaluate((r) => __nm.save((s) => { s.runs.e = r; }), keep0);
    await p.evaluate(() => __nm.play("e"));
  }
  await p.click("#quit"); await p.waitForTimeout(150);
  check("「ここで降りる」で終わり、一度で正解した数（2問）が自己ベストに残る", (await mem(p)).ebest === 2 && (await p.textContent("#eres")).includes("4問") && !("e" in (await mem(p)).runs && (await mem(p)).runs.e));
  {
    // とことんの並びを何百回作って、1回の中で同じ問題が無い・続けて同じ種類が無い・足しても重ならない
    const r = await p.evaluate(() => { const K = __nm.G, bad = []; for (let n = 0; n < 300; n++) { const l = __nm.endlessList(), more = l.concat(__nm.moreList(l)); const ks = more.map((t) => K.keyOf(K.make(t))); if (new Set(ks).size !== ks.length) bad.push("重なり"); if (more.some((t, i) => i && t.split("|")[0] === more[i - 1].split("|")[0])) bad.push("同じ種類が続く"); if (l.length !== 60 || more.length !== 100) bad.push("数" + l.length + "/" + more.length); } return bad; });
    check("とことんの並び300回：60問＋足した40問で同じ問題も同じ種類の連続も無い（game-dev.md F6）", r.length === 0, r.slice(0, 3).join(","));
  }
  {
    // 引き継ぎコードなどで数の所に文字が入っても、画面に HTML として出さない（2026-11-05 CodeRabbit）
    const q = await newPage(); await closeHow(q);
    await q.evaluate(() => { const s = JSON.parse(localStorage.getItem("mce-v1")) || { v: 1 }; s.ebest = '<img id="xss" src=x>'; s.dex = { e: '"><b id="xss2">' }; s.runs = { e: { mode: "e", id: '"><i id="xss3">', date: "2026-11-07", list: ["c6weak|1"], res: [] }, h: { list: "bad", res: [] }, p: { mode: "p", id: "y", date: "2026-11-07", list: ["constructor|1"], res: [] }, d: { mode: "d", id: "z", date: "x", list: ["c6weak|1"], res: [] }, "a:2026-11-06": { mode: "a", id: "a1", date: "2026-11-06", list: ["c6weak|1"], res: [null] }, "a:2026-11-05": { mode: "a", id: "a2", date: "2026-11-05", list: "bad", res: [] }, "a:2026-11-04": { mode: "a", id: "a3", date: "2026-11-04", list: ["c6weak|1", "c6weak|2"], res: [{ m: 0 }], cur: { i: 1, tag: "c6weak|2", wrong: "x", hints: 0 } } }; s.days = { "2026-11-07": { m: "x" }, bad: { m: [0] }, "2026-02-30": { m: [0] } }; localStorage.setItem("mce-v1", JSON.stringify(s)); });
    await q.reload(); await q.waitForTimeout(250);
    const st = await q.evaluate(() => __nm.load());
    check("記録の形を直す：数の所の文字は0に・形のちがう途中経過と日ごとの記録は捨てる", st.ebest === 0 && st.dex.e === 0 && st.runs.e && !("h" in st.runs) && !("p" in st.runs) && !("d" in st.runs) && !("a:2026-11-06" in st.runs) && !("a:2026-11-05" in st.runs) && st.runs["a:2026-11-04"] && st.runs["a:2026-11-04"].cur === null && Object.keys(st.days).length === 0);
    await q.click("#go-e").catch(() => {}); await q.waitForTimeout(150);
    {
      // 知らない mode や、置き場とちがう mode の途中経過は捨てる（ホームが出なくなるのを防ぐ。2026-11-07 CodeRabbit）
      const z = await newPage(); await closeHow(z);
      await z.evaluate(() => { const s = JSON.parse(localStorage.getItem("mce-v1")) || { v: 1 }; s.v = 1; s.runs = { d: { mode: "x", date: "2026-11-07", list: [], res: [] }, h: { mode: "d", date: "2026-11-07", list: [], res: [] } }; localStorage.setItem("mce-v1", JSON.stringify(s)); });
      await z.reload(); await z.waitForTimeout(200);
      const r = await z.evaluate(() => __nm.load().runs);
      check("知らない mode の途中経過は捨て、ホームが出る", !("d" in r) && !("h" in r) && await z.locator("#go-d").count() === 1);
      // 別のタブで終えたまま記録していない上級の回は、次の回を始める前に記録する
      await z.evaluate(() => { const s = __nm.load(), y = "2026-11-06", G = __nm.G; s.runs.h = { mode: "h", date: y, list: G.hardTags(y), res: [{ m: 0 }, { m: 0 }, { m: 0 }], cur: null, id: "old" }; localStorage.setItem("mce-v1", JSON.stringify(s)); });
      await z.reload(); await z.waitForTimeout(200); await z.evaluate(() => __nm.start("h"));
      check("終えたまま残った前の日の回は、上書きする前に記録する", !!(await mem(z)).hdays["2026-11-06"]);
      // とことんで足せる問題が無くても、くり返し呼んで固まらない
      const ok = await z.evaluate(() => { const s = __nm.load(); s.runs.e = { mode: "e", date: __nm.todayKey(), list: ["c6weak|1", "c6strong|1"], res: [{ m: 0 }, { m: 0 }], cur: null, id: "e1" }; localStorage.setItem("mce-v1", JSON.stringify(s)); const ml = __nm.setMore(() => []); try { __nm.play("e"); return true; } catch (e) { return String(e); } finally { __nm.setMore(ml); } });
      check("とことんで足せる問題が無くても固まらずに終える", ok === true && await z.locator("#eres").count() === 1, String(ok));
      await z.context().close();
    }
    check("記録の文字を HTML として出さない", await q.locator("#xss, #xss2, #xss3").count() === 0);
    await q.context().close();
  }
  // 実績・このゲームについて
  await p.click("#back"); await p.click("#go-ach");
  check("実績は13個で、腕前・集める・続けるの3つの組", await p.locator(".ach").count() === 13 && await p.locator(".agrp").count() === 3 && await p.locator(".ach.got").count() >= 3);
  check("達成した実績は ✓ の文字も付く（色だけで分けない）", (await p.textContent(".ach.got b")).startsWith("✓"));
  await p.click("#back"); await p.click("#f-about");
  check("このゲームについて：遊びのための決まりであること・核の一言（川越大火・蔵造り）・マス目の決まり・出典", (await p.textContent("#about")).includes("遊びのための単純な決まり") && (await p.textContent("#about")).includes("1,302戸") && (await p.textContent("#about")).includes("蔵造り") && (await p.textContent("#about")).includes("風下の2マス先へ飛び火") && await p.locator("#about a").count() >= 5);
  // 町をつくって燃やす：マスを押して置く・風を選ぶ・1手ずつ広がる（記録は増やさない）
  await p.click("#back");
  { const before = JSON.stringify(await mem(p)); await p.click("#go-lab");
    check("町をつくって燃やす：6×6のマスと、置くもの・風の向き・強さのボタン（押す所は44px以上）", await p.locator("#labgrid .cell").count() === 36 && (await p.$$eval("#labgrid .cell, #tools button, #winds button, #power button, #fire, #step1", (b) => b.every((x) => Math.round(x.getBoundingClientRect().height) >= 44))) && (await p.textContent("#labv")).includes("？"));
    await p.click("#step1"); await p.click("#step1"); await p.click("#step1"); // 1回目は火元だけ（0手目）
    const t2 = await p.evaluate(() => [...document.querySelectorAll("#labgrid .cell.on")].map((b) => b.textContent));
    const G0 = "hhhhrhhhkhhhhhhhkhrrhrrrhkhhhhhhhhhh", f0 = 1, S0 = spread(G0, 6, f0, "n", 1), T0 = Array.from({ length: 36 }, (_, i) => (S0.has(i) ? S0.get(i) : -1)); // 期待は別に書いた決まり spread から
    const t2c = await p.evaluate(() => [...document.querySelectorAll("#labgrid .cell.on")].map((b) => +b.dataset.i));
    check("町をつくって燃やす：「1手すすめる」で、北風・弱い風の決まりどおり2手目まで燃え、どのマスも決まりどおりの手の数字", t2.length === T0.filter((x) => x >= 0 && x <= 2).length && t2c.every((i, j) => (i === f0 ? t2[j] === "🔥" : +t2[j] === T0[i])) && (await p.textContent("#labv")).includes("2手目"), JSON.stringify(t2));
    await p.click('#tools button[data-tool="k"]'); await p.click('#labgrid .cell[data-i="20"]');
    check("町をつくって燃やす：マスを押すと蔵に変わり、火は消えて町にもどる", (await p.getAttribute('#labgrid .cell[data-i="20"]', "aria-label")).includes("蔵") && await p.locator("#labgrid .cell.on").count() === 0);
    await p.click('#winds button[data-dir="s"]'); await p.click('#power button[data-s="2"]');
    await p.evaluate(() => A11y.set("calm", true)); await p.click("#fire");
    const G1 = G0.slice(0, 20) + "k" + G0.slice(21), n1 = spread(G1, 6, f0, "s", 2).size;
    check("町をつくって燃やす：南風・強い風で「火をつける」（動きを減らすなら、すぐ最後まで）と、決まりどおりの数が燃える", (await p.textContent("#labv")).includes(`燃えた家：${n1}けん`) && (await p.textContent("#labw")).includes("南風・強い風"), await p.textContent("#labv"));
    await p.evaluate(() => A11y.set("calm", false));
    check("町をつくって燃やす：記録を増やさない", JSON.stringify(await mem(p)) === before);
    await p.click("#back"); }
  { // 風あての問いは、帯にも図にも風を出さない（答えが見える）。答えたあとの2段目では出してよい
    await p.evaluate(() => __nm.save((s) => { s.runs.p = { mode: "p", date: __nm.todayKey(), list: ["k6weak|bar1"], res: [], cur: null, id: "bar" }; })); await p.evaluate(() => __nm.play("p")); await p.waitForTimeout(100);
    const ans = await p.evaluate(() => __nm.cur().P.ans);
    check("風あての問い：帯と図に吹いている風（答え）を出さない", !(await p.textContent("#card .bar")).includes(ans.split("・")[0]) && (await p.textContent("#card .bar")).includes("風は？") && await p.locator("#sky line[marker-end]").count() === 0, await p.textContent("#card .bar"));
    const gt = await p.evaluate(() => document.querySelector("#gtxt").textContent);
    check("図を文字で読む：行ごとの家・蔵・道と燃えた手が読め、風あてでは風（答え）を書かない", /1行目：/.test(gt) && /燃\d/.test(gt) && !gt.includes(ans) && !/[北南東西]風/.test(gt), gt.slice(0, 120));
    await p.click(`.ch[data-j="${await ansIdx(p)}"]`); await p.waitForTimeout(150);
    check("図を文字で読む：2段目ではア〜エの位置も読める", (await p.evaluate(() => ["ア", "イ", "ウ", "エ"].every((x) => document.querySelector("#gtxt").textContent.includes(`（${x}）`)))));
    await p.evaluate(() => __nm.save((s) => { delete s.runs.p; })); await p.evaluate(() => __nm.home()); }
  await p.context().close();

  // まちがいなしの日は Ko-fi を1回だけ
  {
    const q = await newPage(); await closeHow(q); await q.click("#go-d");
    for (let i = 0; i < 5; i++) { await solve(q); await q.click("#next"); }
    await q.waitForTimeout(150);
    check("全部まちがいなしで初めて終えたときだけ Ko-fi の一言", await q.locator(".kofi").count() === 1 && (await q.textContent(".big")).includes("まちがいなし"));
    await q.click("#back"); await q.click("#go-d");
    check("結果をもう一度見ても Ko-fi は出さない", await q.locator(".kofi").count() === 0);
    await q.context().close();
  }

  // カレンダー・あとから：過去の日の記録を置いて見る。第1回から日がたっていなくても見られるよう、時計を10日進める
  {
    const SHIFT = 10 * 864e5, TODAY = new Date(Date.now() + 9 * 3600e3 + SHIFT).toISOString().slice(0, 10), dayBefore = (n) => new Date(Date.parse(TODAY) - n * 864e5).toISOString().slice(0, 10);
    const cx = await browser.newContext({ viewport: { width: 390, height: 800 } });
    await cx.clock.setFixedTime(new Date(TODAY + "T03:00:00Z")); // 時計をずらした今日の昼に止める（0時をまたいでも検査の今日とずれない）
    const q = await newPage(390, cx);
    await q.evaluate(([d2, d3]) => { localStorage.setItem("mce-v1", JSON.stringify({ v: 1, tut: true, days: { [d2]: { m: [0, 0, 0, 0, 0], k: [] }, [d3]: { m: [1, 0, 0, 2, 0], k: [] } }, hdays: {}, adays: {}, dex: {}, runs: {}, kofi: {}, ach: {}, ebest: 0 })); }, [dayBefore(2), dayBefore(3)]);
    await q.reload(); await q.waitForTimeout(150);
    check("ホームの「続けて」は、きのうを休んだら — （休んだ日を責めない）", (await q.textContent(".stats")).includes("—"));
    await q.click("#go-cal");
    const lateList = await q.evaluate(() => __nm.lateDays(__nm.load()));
    const exp = [1, 4, 5, 6, 7].map(dayBefore).filter((d) => d >= "2026-11-07");
    check("カレンダー：取りこぼした過去7日（第1回より後）を押せる", JSON.stringify(lateList) === JSON.stringify(exp), lateList.join(","));
    check("カレンダー：遊んだ日は★の数の文字も付く", (await q.locator(".cal .c.p3").count()) + (await q.locator(".cal .c.p2").count()) + (await q.locator(".cal .c.p1").count()) >= (dayBefore(3).slice(0, 7) === TODAY.slice(0, 7) ? 2 : 0));
    if (lateList.length) {
      const d = lateList[0];
      await q.evaluate((d) => { const b = document.querySelector(`.cal .miss[data-k="${d}"]`); if (b) b.click(); else { const m = document.querySelector(".calnav #prev"); m && m.click(); } }, d);
      if (!(await q.locator(".ch").count())) await q.click(`.cal .miss[data-k="${d}"]`);
      check("あとから：その日の今日の5問と同じ問題", JSON.stringify(await q.evaluate((d) => __nm.load().runs["a:" + d].list, d)) === JSON.stringify(G.dailyTags(d)));
      for (let i = 0; i < 5; i++) { await solve(q); await q.click("#next"); }
      await q.waitForTimeout(150);
      const s = await mem(q);
      check("あとからは adays に入り、今日の記録・続けた日には数えない", s.adays[d] && !s.days[d] && (await q.locator(".share").count()) === 0 && (await q.locator(".kofi").count()) === 0);
    } else check("あとから：遊べる日がある", false, "第1回の日から日がたっていない");
    await q.context().close();
  }

  // 終えた回（gone）がある側の保存に失敗し、別のタブが古い回を新しく保存しても、終えた回を戻さない（shindo-yomi PR #1 の CodeRabbit。GameStore の after で落とす）
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const g = await newPage(390, ctx);
    const left = await g.evaluate(() => {
      const r = { mode: "e", date: __nm.todayKey(), list: ["c6weak|1", "c6strong|1"], res: [{ m: 0 }], cur: null, id: "gone1" };
      const base = __nm.load();
      const a = JSON.parse(JSON.stringify(base)); a.runs.e = null; a.gone = { gone1: 1 }; a.t = 100;
      const b = JSON.parse(JSON.stringify(base)); b.runs.e = r; b.t = 200;
      localStorage.setItem("mce-v1", JSON.stringify(b)); __nm.setMem(JSON.stringify(a));
      try { return __nm.load().runs.e; } finally { __nm.setMem(null); }
    });
    check("終えた回は、別のタブが新しく保存した古い写しから戻さない", !left, JSON.stringify(left));
    await ctx.close();
  }
  // 同じ問題の途中で、保存に失敗した側と保存できた側のまちがいを合わせる（CodeRabbit shindo-yomi#1）
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const g = await newPage(390, ctx);
    const got = await g.evaluate(() => {
      const base = __nm.load(), mk = (w, w2) => ({ mode: "p", date: __nm.todayKey(), list: ["c6weak|m1", "c6strong|m1"], res: [], cur: { i: 0, tag: "c6weak|m1", wrong: w, hints: 0, step: 2, w2 }, id: "mg1" });
      const a = JSON.parse(JSON.stringify(base)); a.runs.p = mk(["99けん"], ["a"]); a.t = 100;
      const b = JSON.parse(JSON.stringify(base)); b.runs.p = mk(["98けん"], ["b"]); b.t = 200;
      localStorage.setItem("mce-v1", JSON.stringify(b)); __nm.setMem(JSON.stringify(a));
      try { return __nm.load().runs.p.cur; } finally { __nm.setMem(null); }
    });
    check("同じ問題の途中なら、保存に失敗した側のまちがい（1段目・2段目）も消さずに合わせる", got && got.wrong.includes("99けん") && got.wrong.includes("98けん") && got.w2.includes("a") && got.w2.includes("b"), JSON.stringify(got));
    const n = await g.evaluate(() => { __nm.save((s) => { s.runs.p = { mode: "p", date: __nm.todayKey(), list: ["c6weak|s1", "c6strong|s1"], res: [], cur: null, id: "sc1" }; }); __nm.play("p"); __nm.sureCount(true); __nm.sureCount(true); return __nm.load().runs.p.ds; });
    check("「自信あり」の数は1問につき1回だけ（2つのタブで同じ問題を当てても2回足さない）", n && n.n === 1 && n.ok === 1, JSON.stringify(n));
    await ctx.close();
  }

  // 古いタブ：同じ問題を2つのタブで開き、片方で答えたら、もう片方は二重に入れない
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const a = await newPage(390, ctx); await closeHow(a); await a.click("#go-d");
    const b = await ctx.newPage(); b.on("pageerror", (e) => errors.push(e.message)); await b.goto(url); await b.waitForTimeout(150); await b.click("#go-d");
    await solve(a);
    await b.click(`.ch[data-j="${await ansIdx(b)}"]`);
    await b.waitForTimeout(200);
    const s = await mem(a);
    check("古いタブで同じ問題に答えても二重に数えない", s.runs.d.res.length === 1 && Object.values(s.dex).reduce((x, y) => x + y) === 1);
    // ヒントの数は、別のタブで使った分も減らさない
    await a.click("#next"); await b.goto(url); await b.waitForTimeout(150); await b.click("#go-d");
    await a.click("#hint"); await a.click("#hint");
    await b.click("#hint");
    check("別のタブで使ったヒントの数を減らさない", (await mem(a)).runs.d.cur.hints === 2);
    // 正解した時も、別のタブで使ったヒントを合わせて★を数える（2026-11-07 CodeRabbit）
    await b.click(`.ch[data-j="${await ansIdx(b)}"]`); await why(b); await b.waitForTimeout(150);
    check("正解の時も別のタブのヒントを合わせて数える（★1）", (await mem(b)).runs.d.res[1].m === 2);
    await ctx.close();
  }

  // 1問を深くする（shared-workflows routines/game-dev.md「1問を深くする」）：自信をかける・2段目「当てはまる、いちばん上の目安は？」・復習
  {
    const q = await newPage(); await closeHow(q);
    await q.evaluate((tags) => __nm.save((s) => { s.runs.p = { mode: "p", date: __nm.todayKey(), list: tags, res: [], cur: null, id: "dp" }; }), ["c6weak|dp1", "c6strong|dp2", "c6mix|dp3"]);
    await q.evaluate(() => { Depth.runStart(); __nm.play("p"); });
    const sb = await q.$eval("#dp-sure", (b) => [b.getBoundingClientRect().height, b.getAttribute("aria-pressed"), b.textContent]);
    check("自信のボタン：高さ44px以上・はじめは押していない", sb[0] >= 44 && sb[1] === "false", sb.join(","));
    await q.click("#dp-sure");
    check("自信のボタンを押すと ✓ が出る（色だけで分けない）", (await q.getAttribute("#dp-sure", "aria-pressed")) === "true" && (await q.textContent("#dp-sure")).includes("✓"));
    await q.click(`.ch[data-j="${await wrongIdx(q)}"]`);
    check("自信ありでまちがえると、知らせに「思いこみ」と出て、自信は変えられない", (await q.textContent("#msg")).includes("思いこみ") && await q.locator("#dp-sure:disabled").count() === 1);
    check("まちがえたその時に復習へ入る（解き終えずにやめても残る。2026-11-11 CodeRabbit）", await q.evaluate(() => { const d = JSON.parse(localStorage.getItem("mce-depth") || "{}"); return !!(d.rv && d.rv[__nm.cur().tag]); }));
    await q.click(`.ch[data-j="${await ansIdx(q)}"]`);
    check("正解すると、2段目「どの家を蔵に建てかえると、燃える家がいちばん少ない？」が4つ（ア〜エ）出て、図にア〜エの印が出る（押せる所は44px以上）", await q.locator(".why button").count() === 4 && await q.locator(".verdict").count() === 0 && (await q.textContent("#sky svg")).includes("エ") && (await q.$$eval(".why button", (b) => b.every((x) => Math.round(x.getBoundingClientRect().height) >= 44))));
    check("2段目の読み上げは、2段目の問いと4つの目安だけ（1段目の選び肢を読まない。funka-level #1 の CodeRabbit）", await q.evaluate(() => { const e = [...document.querySelectorAll("[data-a11y-say]")]; return e.length === 5 && e[0].textContent.includes("蔵に建てかえる") && e.slice(1).every((x) => x.matches(".why button")); }));
    check("2段目の間は、1段目の選び肢は押せない", await q.evaluate(() => [...document.querySelectorAll(".ch")].every((b) => b.disabled)));
    await q.reload(); await q.waitForTimeout(150); await q.evaluate(() => __nm.play("p"));
    check("2段目の途中で閉じても、2段目から続く", await q.locator(".why button").count() === 4);
    const wg = await q.evaluate(() => Object.keys(__nm.G.GROUPS).find((x) => x !== __nm.cur().P.grp));
    await q.click(`.why button[data-g="${wg}"]`);
    check("2段目でまちがえると ✕ ちがう（破線）・もう一度選べる", await q.locator(".why button.ng").count() === 1 && (await q.textContent("#msg")).includes("✕"));
    check("2段目でまちがえると、見る所（風下の向き）を言う", (await q.textContent("#msg")).includes("風下"));
    await q.click("#hint");
    const ng1 = await q.locator(".why button:disabled").count();
    check("2段目のヒントは、まちがえた家とは別のちがう家を消す（★を使って何も消えないことが無い。2026-11-11 CodeRabbit）", ng1 === 2 && await q.locator(".why button:not(:disabled)").count() === 2, ng1);
    await q.reload(); await q.waitForTimeout(150); await q.evaluate(() => __nm.play("p"));
    check("2段目のヒントで消した家は、閉じて開き直しても消えたまま（ヒントも押せないまま）", await q.locator(".why button:disabled").count() === ng1 && ng1 >= 1 && await q.locator("#hint:disabled").count() === 1 && (await q.textContent("#hintbox")).includes("消しました"));
    await why(q); await q.waitForSelector(".verdict");
    const m0 = await q.evaluate(() => __nm.load().runs.p.res[0].m);
    check("★は1段目と2段目のまちがい・ヒントを合わせて数える（1＋1＋1＝3）", m0 === 3, m0);
    check("正解した画面に、蔵にする家と、自信ありでまちがえたことが出る", (await q.textContent(".verdict")).includes(G.GROUPS[G.make("c6weak|dp1").grp].name) && (await q.textContent(".verdict")).includes("自信ありでまちがえた"));
    await q.click("#next");
    await q.click(`.ch[data-j="${await ansIdx(q)}"]`); await why(q); await q.click("#next");
    await q.click(`.ch[data-j="${await ansIdx(q)}"]`);
    check("町の問題は2段目「どの家を蔵に建てかえる？」が出る", await q.locator(".why button").count() === 4);
    await why(q); await q.waitForSelector(".verdict");
    await q.click("#next"); await q.waitForTimeout(150);
    check("終えた直後の結果に「自信ありの当たり」が出る", (await q.textContent("#surestat")).includes("0/1"));
    const dp = await q.evaluate(() => JSON.parse(localStorage.getItem("mce-depth") || "{}"));
    check("まちがえた・ヒントを使った問題だけ復習に入る", Object.keys(dp.rv || {}).join() === "c6weak|dp1", Object.keys(dp.rv || {}).join(","));
    await q.evaluate(() => { const d = JSON.parse(localStorage.getItem("mce-depth")); for (const k in d.rv) d.rv[k].due = "2026-01-01"; localStorage.setItem("mce-depth", JSON.stringify(d)); });
    await q.goto(url); await q.waitForTimeout(150);
    check("日の来た復習があると、ホームに「復習 1問」", (await q.textContent("#go-r")).includes("復習 1問"));
    const before = await mem(q);
    await q.click("#go-r");
    check("復習の画面は「復習」と出る・同じ問題", (await q.textContent("header")).includes("復習") && await q.evaluate(() => __nm.cur().tag) === "c6weak|dp1");
    await solve(q); await q.click("#next"); await q.waitForTimeout(150);
    const after = await mem(q), dp2 = await q.evaluate(() => JSON.parse(localStorage.getItem("mce-depth")));
    check("復習を終えると結果は「復習」・今日の記録は増えない・シェアは出ない", (await q.textContent("h1")).includes("復習") && JSON.stringify(after.days) === JSON.stringify(before.days) && await q.locator("#share").count() === 0);
    { const r1 = dp2.rv && dp2.rv["c6weak|dp1"], d3 = new Date(Date.parse(TODAY + "T00:00:00Z") + 3 * 864e5).toISOString().slice(0, 10);
      check("復習で一度で正解すると、次は3日後へ進む（同じ問題が残り、段は1・期限はちょうど3日後。toukyu-yomi #1 の CodeRabbit）", !!r1 && r1.s === 1 && r1.due === d3, JSON.stringify(r1)); }
    await q.goto(url); await q.waitForTimeout(150);
    check("復習を終えたら、ホームの「復習」は消える", await q.locator("#go-r").count() === 0);
    await q.evaluate(() => { const d = JSON.parse(localStorage.getItem("mce-depth")); d.rv["nai|1"] = { s: 0, due: "2026-01-01", t: 1 }; d.rv["constructor|x"] = { s: 0, due: "2026-01-01", t: 2 }; localStorage.setItem("mce-depth", JSON.stringify(d)); });
    await q.goto(url); await q.waitForTimeout(150);
    check("作り直せない鍵（無い種類・constructor）は復習に数えず、ホームも出る", await q.locator("#go-d").count() === 1 && await q.locator("#go-r").count() === 0);
    // 別のタブで2段目へ進んでいたら、この画面も2段目になる・別のタブで先に進んだ古い画面は復習の段を戻さない（2026-11-11 CodeRabbit）
    { const tq = "c6weak|dq1";
      await q.goto(url); await q.waitForTimeout(150);
      await q.evaluate((t) => { __nm.save((s) => { s.runs.p = { mode: "p", date: __nm.todayKey(), list: [t], res: [], cur: null, id: "dq" }; }); __nm.play("p"); }, tq);
      await q.evaluate((t) => __nm.save((s) => { s.runs.p.cur = { i: 0, tag: t, wrong: [], hints: 0, step: 2, w2: [] }; }), tq);
      await q.click("#hint"); await q.waitForTimeout(100);
      check("別のタブで2段目へ進んでいたら、この画面も2段目になる", await q.locator(".why button").count() === 4 && await q.evaluate(() => __nm.cur().step) === 2);
      await q.evaluate((t) => { __nm.save((s) => { s.runs.p.res.push({ m: 0 }); s.runs.p.cur = null; }); const d = JSON.parse(localStorage.getItem("mce-depth")); d.rv[t] = { s: 2, due: "2099-01-01", t: 9 }; localStorage.setItem("mce-depth", JSON.stringify(d)); }, tq);
      await q.click("#hint"); await q.waitForTimeout(50);
      check("別のタブで先に進んだ古い画面でヒントを押しても、復習の段は戻らない", await q.evaluate((t) => JSON.parse(localStorage.getItem("mce-depth")).rv[t].s, tq) === 2);
    }
    // 復習の途中でヒント・まちがいがあって日の来た問題が0になっても、ホームの「復習の続きから」で戻れる（2026-11-11 CodeRabbit）
    { const rk = Object.keys(dp2.rv)[0];
      await q.evaluate((k) => { const d = JSON.parse(localStorage.getItem("mce-depth")); d.rv = { [k]: { s: 0, due: "2026-01-01", t: 3 } }; localStorage.setItem("mce-depth", JSON.stringify(d)); }, rk);
      await q.goto(url); await q.waitForTimeout(150); await q.click("#go-r"); await q.click("#hint");
      await q.evaluate(() => __nm.save((s) => { s.runs.r.date = "2026-01-02"; }));
      await q.goto(url); await q.waitForTimeout(150);
      check("復習の途中でヒントを使って日の来た問題が0になっても・日が替わっても、ホームの「復習の続きから」で戻れる", ((await q.locator("#go-r").count()) ? await q.textContent("#go-r") : "").includes("続きから"));
      if (await q.locator("#go-r").count()) { await q.click("#go-r"); check("復習の続きは同じ問題・使ったヒントはそのまま", await q.evaluate(() => __nm.cur().tag) === rk && await q.evaluate(() => __nm.cur().hints) === 1); }
    }
    await q.context().close();
  }
  // スマホ幅・とても大きい文字でもはみ出さない・押す所は44px以上
  {
    const bad = [], small = [];
    for (const [w, fs] of [[320, 3], [390, 2], [320, 1]]) {
      const q = await newPage(w); await closeHow(q);
      await q.evaluate((fs) => (localStorage.setItem("mce-fs", String(fs)), localStorage.setItem("a11y-v1", JSON.stringify({ ...JSON.parse(localStorage.getItem("a11y-v1") || "{}"), fs: undefined }))), fs); await q.reload(); await q.waitForTimeout(150);
      for (const go of [null, "#go-d", "solve", "#go-cal", "#go-dex", "#go-ach", "#go-e"]) {
        if (go === "solve") { await solve(q); }
        else if (go) { await q.goto(url); await q.waitForTimeout(100); await q.click(go); }
        await q.waitForTimeout(100);
        const ov = await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (ov > 0) bad.push(`${w}px 文字${fs} ${go || "ホーム"} ${ov}px`);
        small.push(...(await q.$$eval("button:not([disabled]), a[href]", (bs) => bs.filter((b) => b.checkVisibility() && !b.closest(".cal")).filter((b) => Math.round(b.getBoundingClientRect().height) < 44).map((b) => (b.id || b.className || b.textContent).slice(0, 20)))).map((x) => `${w}/${fs}/${go}:${x}`));
      }
      await q.context().close();
    }
    check("幅320px・とても大きい文字でも横にはみ出さない", bad.length === 0, bad.join(" / "));
    check("押せる所は高さ44px以上", small.length === 0, [...new Set(small)].slice(0, 8).join(","));
  }

  // 見やすさの設定を全部入れても、ページの一番下まで動ける（読み上げの class が html に当たって固まった。2026-11-05）
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 700 } });
    await ctx.addInitScript(() => localStorage.setItem("a11y-v1", JSON.stringify({ read: true, cvd: true, calm: true, say: true, ruby: true })));
    const q = await newPage(390, ctx); await closeHow(q);
    const r = await q.evaluate(() => { window.scrollTo(0, 1e5); const f = document.querySelector("footer").getBoundingClientRect(); return [scrollY, Math.round(f.bottom), innerHeight, getComputedStyle(document.documentElement).position]; });
    check("見やすさの設定を全部入れても、いちばん下まで動ける（html が固定されない）", r[0] > 0 && r[1] <= r[2] && r[3] === "static", r.join(","));
    await ctx.close();
  }
  // キーボードだけで遊べる（Tab と Enter）
  {
    const q = await newPage(); await closeHow(q);
    // 2段目が必ず出る町の問題で、Tab で選び肢・2段目のボタンまで進んでから Enter（focus() で直に飛ばない。PR #1 の CodeRabbit）
    await q.evaluate(() => __nm.save((s) => { s.runs.p = { mode: "p", date: __nm.todayKey(), list: ["c5weak|kb1"], res: [], cur: null, id: "kb" }; })); await q.evaluate(() => __nm.play("p")); await q.waitForTimeout(100);
    const tabTo = async (sel) => { for (let n = 0; n < 40; n++) { await q.keyboard.press("Tab"); if (await q.evaluate((x) => !!document.activeElement && document.activeElement.matches(x), sel)) return true; } return false; };
    const r1 = await tabTo(`.ch[data-j="${await ansIdx(q)}"]`); await q.keyboard.press("Enter"); await q.waitForTimeout(150);
    const r2 = await q.locator(".why button").count() === 4 && await tabTo(`.why button[data-g="${await q.evaluate(() => __nm.cur().P.grp)}"]`); await q.keyboard.press("Enter"); await q.waitForTimeout(150);
    check("キーボードだけで（Tab と Enter）選んで答えられる（2段目もキーボードで）", r1 && r2 && await q.locator(".verdict").count() === 1, `${r1} ${r2}`);
    await q.context().close();
  }
} catch (e) { check("ブラウザでの検査が最後まで動く", false, e.stack.split("\n").slice(0, 3).join(" ")); }

// 深さの部品（shared-workflows template/qa/depth-check.mjs）
{ const e = await checkDepth(readFileSync(path.join(root, "depth.js"), "utf8")); check("depth.js（自信をかける・復習）の動き", e.length === 0, e.join(" / ")); }
// 2段目の目安：どの種類にもある（5つのどれか）
{ const q = await newPage(); await closeHow(q);
  check("保存に失敗したら、保存できるまで帯（#savewarn）で知らせ続け、保存できたら消す", await q.evaluate(async () => { const orig = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new Error("full"); }; __nm.save(() => {}); __nm.save(() => {}); const one = document.querySelectorAll("#savewarn").length === 1 && document.getElementById("savewarn").textContent.includes("保存できませんでした"); await new Promise((r) => setTimeout(r, 1500)); const stay = !!document.getElementById("savewarn"); Storage.prototype.setItem = orig; __nm.save(() => {}); return one && stay && !document.getElementById("savewarn"); }));
  await q.evaluate(() => __nm.start("e")); await q.waitForTimeout(100);
  await q.click(`.ch[data-j="${await ansIdx(q)}"]`); await why(q); await q.waitForSelector(".verdict");
  await q.click("#quit"); await q.waitForTimeout(150);
  check("とことんで正解した直後でも「ここで降りる」が効き、その問題も数える", (await q.textContent("#eres")).includes("1問"), await q.textContent("body"));
  // 保存に失敗したまま「ここで降りる」を押しても、保存してあった途中の回を戻さない（CodeRabbit kumo-namae#1）
  await q.evaluate(() => __nm.start("e")); await q.waitForTimeout(100);
  await q.click(`.ch[data-j="${await ansIdx(q)}"]`); await why(q); await q.waitForSelector(".verdict");
  { const eid = await q.evaluate(() => __nm.load().runs.e.id);
    await q.evaluate(() => { window.__origSet = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new Error("full"); }; });
    await q.click("#quit"); await q.waitForTimeout(150);
    const back = await q.evaluate(() => { const r = __nm.load().runs.e; return r ? r.id : null; });
    await q.evaluate(() => { Storage.prototype.setItem = window.__origSet; __nm.save(() => {}); });
    check("保存に失敗したまま「ここで降りる」を押しても、終えた回が「とことんの続き」に戻らない", back === null && (await q.evaluate(() => __nm.load().runs.e)) === null, `${eid} → ${back}`); }
  await q.close(); }
{ const q = await newPage(); await closeHow(q);
  await q.evaluate(() => { localStorage.setItem("mce-v1", JSON.stringify({ v: 1, tut: true, days: {}, hdays: {}, adays: {}, dex: { constructor: 1, toString: 2, c6weak: 1 }, runs: {}, kofi: {}, ach: {}, ebest: 0 })); }); await q.reload(); await q.waitForTimeout(150);
  check("記録に constructor などの鍵が入っても、まなび帳と実績の種類に数えない（CodeRabbit funka-level#1）", (await q.textContent("#go-dex")).includes("1/25") && await q.evaluate(() => __nm.tally(__nm.load()).kinds) === 1, await q.textContent("#go-dex"));
  await q.evaluate(() => { localStorage.setItem("mce-v1", JSON.stringify({ v: 1, tut: true, days: {}, hdays: {}, adays: {}, dex: {}, runs: {}, kofi: {}, ach: {}, ebest: { toString: null } })); }); await q.reload(); await q.waitForTimeout(150);
  check("記録の数の所に数でも文字でもない物（{toString:null}）が入っても、ホームが出る（toppu-yomi #1 の CodeRabbit）", await q.locator("#go-dex").count() === 1);
  await q.evaluate((d) => { localStorage.setItem("mce-v1", JSON.stringify({ v: 1, tut: true, days: {}, hdays: {}, adays: {}, dex: {}, runs: { p: { mode: "p", date: d, list: ["c6weak|w2x"], res: [], cur: { wrong: [], hints: 0, step: 2, w2: [{ toString: null }, "b8"] }, id: "w2x" } }, kofi: {}, ach: {}, ebest: 0 })); }, TODAY); await q.reload(); await q.waitForTimeout(150);
  check("途中の2段目のまちがい w2 に文字でない物（{toString:null}）が入っても、ホームが出る（toukyu-yomi #1 の CodeRabbit）", await q.locator("#go-dex").count() === 1);
  await q.close(); }
{ const used = new Set(), bad = G.KINDS.filter((k) => { for (let i = 0; i < 200; i++) { const P = G.make(`${k.id}|g${i}`); if (P.grp) used.add(P.grp); if (k.grid ? !G.GROUPS[P.grp] : P.grp) return true; } return false; }).map((k) => k.id);
  check("2段目「どの家を蔵に建てかえる？」：町の問題はどれもア〜エのどれかで、4つとも使う。決まりの問題には2段目が無い", bad.length === 0 && Object.keys(G.GROUPS).join() === "a,b,c,d" && used.size === 4, bad.join(",")); }
// 共通部品 game-core（shared-workflows template/qa/core-check.mjs）：はじめての練習の吹き出し・？遊び方・感想・不具合の帯（PR #1 の CodeRabbit）
// first: false・solve なし：吹き出しの1つ目で「やってみる」を押すと、2つ目（答えたあとの「次へ」）を待つあいだ吹き出しの箱が hidden になるが、
// core-check の「やってみる」を押す輪は箱でなくボタンの hidden だけを見て、見えないボタンを押そうとして30秒で止まる（ひな形の検査の見分けの問題。shared-workflows へ報告した）。
// はじめての案内は、このファイルの「はじめて開くと遊び方が出る」「その場で『見た』が残る」で見る。直ったら first と solve を戻す
try { await checkCore({ browser: unpinnedBrowser, url, check, first: false }); } catch (e) { check("game-core の検査が最後まで動く", false, e.message.split("\n")[0]); }
// 引き継ぎコード（shared-workflows template/qa/transfer-check.mjs）
try {
  const sample = { "mce-v1": JSON.stringify({ v: 1, tut: true, days: { "2026-11-13": { m: [0, 1, 0, 0, 2], k: ["c6weak", "c6strong", "c7weak", "c5weak", "c6mix"] } }, hdays: {}, adays: {}, dex: { c6weak: 1, c5weak: 1, c7weak: 1, c7strong: 1, c5calm: 1 }, runs: {}, kofi: {}, ach: {}, ebest: 7, t: 1 }), "mce-fs": "3", "mce-depth": JSON.stringify({ v: 1, rv: { "c6weak|x1": { s: 1, due: "2026-11-20", t: 5 } } }) }; // 復習の記録も引き継ぐかを見る（CodeRabbit shindo-yomi#1）
  await checkTransfer({ browser: unpinnedBrowser, url, game: "machi-enshou", sample, check, open: async (pg) => { await firstClose(pg); } });
} catch (e) { check("引き継ぎの検査が最後まで動く", false, e.message.split("\n")[0]); }
await browser.close();
server.close();
check("画面のエラーが無い", errors.length === 0, errors.slice(0, 3).join(" | "));

{ // 見やすさ・読みやすさ・偏り（shared-workflows template/qa/a11y.mjs の写し）
  const { spawnSync } = await import("node:child_process");
  const a = spawnSync(process.execPath, [path.join(root, "qa", "a11y.mjs")], { encoding: "utf8", env: process.env });
  check("見やすさ・読みやすさの検査（qa/a11y.mjs。中身は qa-report/a11y.md）", a.status === 0, (a.stdout.match(/^- ❌.*$/gm) || []).join(" / ") || (a.status ? a.stderr.slice(-300) : ""));
}

const ng = results.filter((r) => !r.ok);
const md = `# 町の燃え広がり QA\n\n${results.map((r) => `- ${r.ok ? "✅" : "❌"} ${r.name}${r.detail ? `（${r.detail}）` : ""}`).join("\n")}\n\n${ng.length ? `❌ ${ng.length}件` : `✅ ${results.length}項目すべて通過`}\n`;
mkdirSync(path.join(root, "qa-report"), { recursive: true });
writeFileSync(path.join(root, "qa-report/report.md"), md);
console.log(md);
process.exit(ng.length ? 1 : 0);
