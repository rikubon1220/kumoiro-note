// 公式カードリストを読み取り、cards.json と last-check.json を更新する
// GitHub Actions から毎日 0時(日本時間)に実行される
import fs from "node:fs";

const BASE = "https://dcd.aikatsu.com/encore/cardlist/";
const HEADERS = { "User-Agent": "Mozilla/5.0 (personal card checker; daily list sync)" };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS });
      if (r.ok) return await r.text();
      console.log(`HTTP ${r.status}: ${url}`);
    } catch (e) { console.log(`エラー: ${url} ${e.message}`); }
    await sleep(3000);
  }
  throw new Error("取得できませんでした: " + url);
}

// 「2弾」→"2"、「プロモーションカード」→"P"
function seriesCode(label) {
  const m = label.match(/^(\d+)弾$/);
  if (m) return m[1];
  if (/プロモ/.test(label)) return "P";
  return label.replace(/\|/g, "").trim();
}

const top = await get(BASE);
const block = (top.split('name="series"')[1] || "").split("</ul>")[0];
const series = [...block.matchAll(/data-value="(\d+)">([^<]+)</g)].map(m => ({ value: m[1], code: seriesCode(m[2].trim()) }));
if (!series.length) throw new Error("弾の一覧が見つかりませんでした（公式サイトの作りが変わったかもしれません）");

const ids = new Map();
for (const s of series) {
  for (const display of [1, 2]) {            // 1=通常カード, 2=パラレルカード
    const html = await get(`${BASE}?search=true&series=${s.value}&display=${display}`);
    for (const m of html.matchAll(/data-src="#cardModal-([^"]+)"/g)) if (!ids.has(m[1])) ids.set(m[1], s.code);
    await sleep(800);
  }
}

const next = [...ids].map(([id, code]) => `${id}|${code}`);
const prev = JSON.parse(fs.readFileSync("cards.json", "utf8"));
const now = new Date().toISOString();

if (next.length < prev.length * 0.9) {
  console.log(`取得した枚数が少なすぎるので更新しません（前回 ${prev.length} / 今回 ${next.length}）`);
} else {
  const added = next.filter(x => !prev.includes(x));
  if (added.length || next.length !== prev.length) {
    fs.writeFileSync("cards.json", JSON.stringify(next) + "\n");
    console.log(`カードリストを更新しました：${prev.length} → ${next.length} 枚（追加 ${added.length} 枚）`);
  } else {
    console.log(`変更なし（${next.length} 枚）`);
  }
}
fs.writeFileSync("last-check.json", JSON.stringify({ checked: now, count: next.length }) + "\n");
