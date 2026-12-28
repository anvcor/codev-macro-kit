// tests/run.mjs — 生成所有预设 + 若干变体，跑静态检查，把结果写到 tests/out/<case>/
//   node tests/run.mjs            全部用例
//   node tests/run.mjs e11        只跑名字里含 e11 的用例
// 退出码：有任何 error 就是 1。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, archiveNames } from '../js/core/generator.js';
import { presetConfig } from '../js/core/presets.js';
import { CASES } from './cases.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const libDir = path.join(root, 'lib');
const libs = Object.fromEntries(fs.readdirSync(libDir).map((f) => [f, fs.readFileSync(path.join(libDir, f), 'utf8')]));
const filter = process.argv[2] || '';

let bad = 0;
for (const c of CASES.filter((c) => c.id.includes(filter))) {
  const cfg = presetConfig(c.preset, c.project);
  for (const [id, o] of Object.entries(c.modules || {})) {
    if (o.on !== undefined) cfg.modules[id].on = o.on;
    Object.assign(cfg.modules[id].p, o.p || {});
  }
  const r = build(cfg, libs, { date: '2026-11-19' });
  const out = path.join(root, 'tests', 'out', c.id);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const f of r.files) fs.writeFileSync(path.join(out, f.name), f.text);
  const expectErr = !!c.expectErrors;
  const ok = expectErr ? r.errors.length > 0 : r.errors.length === 0;
  if (!ok) bad++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${c.id.padEnd(22)} ${r.files.length} 个文件  错误 ${r.errors.length}  提示 ${r.warnings.length}`);
  for (const e of r.errors) console.log('     错误：' + e);
  for (const w of r.warnings) console.log('     提示：' + w);
  for (const [needle, want] of c.expect || []) {
    const text = r.files.find((f) => f.name === r.macroFile).text;
    const has = text.includes(needle);
    if (has !== want) {
      bad++;
      console.log(`     FAIL 期望宏里${want ? '有' : '没有'}：${needle}`);
    }
  }
  // expectFiles: { 'set_tol.seq': [[文字, 应有/不应有], ...] } —— 检查宏以外的生成文件
  for (const [fname, list] of Object.entries(c.expectFiles || {})) {
    const f = r.files.find((x) => x.name === fname);
    if (!f) {
      bad++;
      console.log(`     FAIL 没有生成文件：${fname}`);
      continue;
    }
    for (const [needle, want] of list) {
      if (f.text.includes(needle) !== want) {
        bad++;
        console.log(`     FAIL 期望 ${fname} 里${want ? '有' : '没有'}：${needle}`);
      }
    }
  }
  // expectWarns: [[文字, 应有/不应有], ...] —— 检查生成过程中的提示/警告
  for (const [needle, want] of c.expectWarns || []) {
    const has = r.warnings.some((w) => w.includes(needle));
    if (has !== want) {
      bad++;
      console.log(`     FAIL 期望提示里${want ? '有' : '没有'}：${needle}`);
    }
  }
}
// 网页界面按 js/app.js 里写死的 LIB_FILES 清单去取 lib/ 的文件（GitHub Pages 没有目录列表）：
// lib/ 里有、清单里没有的文件，Node 这边能生成，浏览器里会报"函数库文件没找到"。
{
  const app = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8');
  const m = /const LIB_FILES = \[([\s\S]*?)\];/.exec(app);
  const listed = m ? [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) : [];
  const missing = Object.keys(libs).filter((f) => !listed.includes(f));
  const ok = !!m && missing.length === 0;
  if (!ok) bad++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} lib_files_listed       js/app.js 的 LIB_FILES ${ok ? '包含 lib/ 的全部文件' : '缺：' + missing.join(' ')}`);
}
// 校验默认固定文件名（{name}_opt）与 history/ 归档命名（不覆盖已有归档、兼容旧带版本号格式）
{
  const checks = [];
  const eq = (label, got, want) => checks.push([label, JSON.stringify(got) === JSON.stringify(want), `${JSON.stringify(got)} vs ${JSON.stringify(want)}`]);
  const a1 = archiveNames('P85_opt.seq', 1, new Set(), '20261226_235500');
  eq('fixed_first', a1, { seqName: 'P85_opt_v1.seq', jsonName: 'project_v1.json' });
  const a2 = archiveNames('P85_opt.seq', 1, new Set(['p85_opt_v1.seq', 'project_v1.json']), '20261226_235500');
  eq('fixed_second_ts', a2, { seqName: 'P85_opt_v1_20261226_235500.seq', jsonName: 'project_v1_20261226_235500.json' });
  const a3 = archiveNames(
    'P85_opt.seq',
    1,
    new Set(['p85_opt_v1.seq', 'p85_opt_v1_20261226_235500.seq']),
    '20261226_235500',
  );
  eq('fixed_same_sec_dedup', a3, { seqName: 'P85_opt_v1_20261226_235500_2.seq', jsonName: 'project_v1_20261226_235500_2.json' });
  const a4 = archiveNames('P85_opt_v2.seq', 2, new Set(), '20261226_235500');
  eq('legacy_no_double_ver', a4, { seqName: 'P85_opt_v2.seq', jsonName: 'project_v2.json' });
  const a5 = archiveNames('P85_opt.seq', null, new Set(), '20261226_235500');
  eq('unknown_ver_ts', a5, { seqName: 'P85_opt_20261226_235500.seq', jsonName: 'project_20261226_235500.json' });
  const fails = checks.filter(([, ok]) => !ok);
  if (fails.length) bad += fails.length;
  console.log(`${fails.length ? 'FAIL' : 'OK  '} archive_names          history/ 归档命名校验（${checks.length} 项）`);
  for (const [label, , detail] of fails) console.log(`     FAIL ${label}: ${detail}`);
}
console.log(bad ? `\n${bad} 项不通过` : '\n全部通过');
process.exit(bad ? 1 : 0);
