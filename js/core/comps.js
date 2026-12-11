// comps.js — 补偿器的统一读法。
//
// 补偿器有两个来源：「补偿器」表（comp 模块）和公差宏卡片里手写的 CMP 行（tolerance 模块的 cmp 参数）。
// 公差宏、降敏公共设置、三阶公差项、材料公差项都从这里读，保证它们和 TOR 用的是同一套补偿器。
//
//   compList(ctx)      → { list: [条目], bad: [看不懂的行] }
//   条目 = { type, a, b, img, surf, text, src }
//     type  三个字母的 CODE V 补偿器类型：DLT DSZ DLZ DSX DSY BTX BTY ……（别的类型原样写进公差宏，但降敏项不解释）
//     a, b  面号（数字）；b 省略时 = a；面写成 SI / S^si（像面）时 a = b = null、img = true
//     surf  写进命令的面限定符，如 "S3..4"、"S13"、"S^si"
//     text  写进公差宏的整行，如 "CMP DLZ S3..4"（手写行里的数值、注释原样带上）
//   axialComps(list)   → 轴向补偿器，按出现顺序去重：
//        { kind: 'DLT', a }        面 a 之后的厚度（CMP DLT Sa：后面所有的面跟着走）
//        { kind: 'DSZ', a, b }     面 a..b 这一组沿光轴移动，别的面不动（= a 之前的厚度加、b 之后的厚度减同一个量）
//        { kind: 'IMG' }           像面离焦（CMP DLZ SI、CMP DLT SI）
//      CODE V 的含义（Tolerancing Reference Manual）：
//        DSZ Sa..b = 整组一起移动，一个补偿器；
//        DLZ Sa..b = 范围里的每个面各自单独移动，b - a + 1 个互相独立的补偿器（DLZ Sk = S(k-1) 的厚度加、Sk 的厚度减）。
//      所以 DLZ Sa..b 在这里展开成逐面的 { kind: 'DSZ', a: k, b: k }。
//   elementRanges(list) → 元件补偿器，按面范围合并：{ a, b, ds, bt }（ds = 有 DSX / DSY，bt = 有 BTX / BTY）

const isNum = (v) => /^\d+$/.test(String(v ?? '').trim());

function entry(type, a, b, img, tail, src) {
  const T = String(type).toUpperCase();
  let surf;
  if (img) surf = 'S^si';
  else surf = b !== null && b !== a ? `S${a}..${b}` : `S${a}`;
  const t = String(tail || '').trim();
  return { type: T, a: img ? null : a, b: img ? null : (b ?? a), img: !!img, surf, text: `CMP ${T} ${surf}${t ? ' ' + t : ''}`, src };
}

/** 解析一行手写补偿器：可以不写 CMP；"DLZ S3..4"、"cmp dlt s13 0.5 ! 备注" 都行。空行 / 注释返回 null，看不懂的返回 { bad } */
export function parseCmpLine(line) {
  const raw = String(line ?? '').trim();
  if (!raw || raw.startsWith('!')) return null;
  const m = raw.match(/^(?:CMP\s+)?([A-Za-z]{3})\s+S\s*(I|\^\w+|\d+)(?:\s*\.\.\s*(I|\^\w+|\d+))?(?=\s|!|$)(.*)$/i);
  if (!m || /^CMP$/i.test(m[1])) return { bad: raw };
  const [, type, s1, s2, tail] = m;
  const isImg = (v) => /^(I|\^si)$/i.test(v);
  // 面号写成别的宏变量（S^a..^b）：原样写进公差宏，降敏项不解释
  if ((!isNum(s1) && !isImg(s1)) || (s2 !== undefined && !isNum(s2) && !isImg(s2))) {
    const T = type.toUpperCase();
    const surf = `S${s1}${s2 !== undefined ? '..' + s2 : ''}`;
    const t = String(tail || '').trim();
    return { type: T, a: null, b: null, img: false, opaque: true, surf, text: `CMP ${T} ${surf}${t ? ' ' + t : ''}`, src: 'manual' };
  }
  const img = isImg(s1);
  if (!img && s2 !== undefined && isImg(s2)) return { bad: raw };
  const a = img ? null : Number(s1);
  const b = img ? null : (s2 !== undefined ? Number(s2) : a);
  if (!img && (a < 1 || b < a)) return { bad: raw };
  return entry(type, a, b, img, tail, 'manual');
}

/** 补偿器表的一行 → 若干条目 */
function rowEntries(r) {
  if (!r || r.on === false) return [];
  const s1 = String(r.s1 ?? '').trim();
  const s2 = String(r.s2 ?? '').trim();
  const note = r.note ? `! ${r.note}` : '';
  if (r.kind === 'DLZ' || r.kind === 'DSZ') {
    if (!s1 || /^S?I$/i.test(s1)) return r.kind === 'DLZ' ? [entry('DLZ', null, null, true, note, 'table')] : [];
    if (!isNum(s1)) return [];
    return [entry(r.kind, Number(s1), isNum(s2) ? Math.max(Number(s2), Number(s1)) : Number(s1), false, note, 'table')];
  }
  if (!isNum(s1)) return [];
  const a = Number(s1);
  if (r.kind === 'DLT') return [entry('DLT', a, a, false, note, 'table')];
  const b = isNum(s2) ? Math.max(Number(s2), a) : a;
  const out = [];
  if (r.kind === 'DS+BT' || r.kind === 'DS') out.push(entry('DSY', a, b, false, '', 'table'), entry('DSX', a, b, false, '', 'table'));
  if (r.kind === 'DS+BT' || r.kind === 'BT') out.push(entry('BTY', a, b, false, '', 'table'), entry('BTX', a, b, false, '', 'table'));
  if (out.length && note) out[out.length - 1] = entry(out[out.length - 1].type, a, b, false, note, 'table');
  return out;
}

/** 表 + 手写行，按"类型 + 面"去重（先出现的留下） */
export function compList(ctx) {
  const list = [];
  const bad = [];
  const seen = new Set();
  const push = (e) => {
    const k = `${e.type} ${e.surf}`;
    if (seen.has(k)) return;
    seen.add(k);
    list.push(e);
  };
  for (const r of ctx.p('comp').rows || []) rowEntries(r).forEach(push);
  for (const line of String(ctx.p('tolerance').cmp ?? '').split(/\r?\n/)) {
    const e = parseCmpLine(line);
    if (!e) continue;
    if (e.bad) bad.push(e.bad);
    else push(e);
  }
  return { list, bad };
}

export function axialComps(list) {
  const out = [];
  const seen = new Set();
  for (const e of list || []) {
    let c = null;
    if (e.opaque) continue;
    const cs = [];
    if (e.type === 'DLT') {
      // DLT Sa..b = 范围里每个厚度各一个补偿器
      if (e.img) cs.push({ kind: 'IMG' });
      else for (let k = e.a; k <= e.b; k++) cs.push({ kind: 'DLT', a: k, ex: e.b > e.a });
    } else if (e.type === 'DSZ') {
      cs.push(e.img ? { kind: 'IMG' } : { kind: 'DSZ', a: e.a, b: e.b });
    } else if (e.type === 'DLZ') {
      if (e.img) cs.push({ kind: 'IMG' });
      else for (let k = e.a; k <= e.b; k++) cs.push({ kind: 'DSZ', a: k, b: k, ex: e.b > e.a });
    }
    for (const c of cs) {
      const k = `${c.kind} ${c.a ?? ''} ${c.b ?? ''}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(c);
    }
  }
  // 降敏函数最多用两个：由范围展开出来的逐面补偿器排在后面，先保住明确写出的（像面、单个厚度、整组移动）
  return [...out.filter((c) => !c.ex), ...out.filter((c) => c.ex)];
}

/** 手写行里看不懂的：公差宏模块开着时由它报错；关着时由用到补偿器的降敏模块报 */
export function reportBadComps(ctx, bad, who) {
  if (ctx.on('tolerance')) return;
  for (const b of bad) ctx.error(`${who}：手写补偿器这一行看不懂："${b}"。写成 CMP DSZ S3..4、CMP DLT S13 这样（类型 3 个字母 + 面）。`);
}

export function elementRanges(list) {
  const out = [];
  for (const e of list || []) {
    if (e.img || !['DSX', 'DSY', 'BTX', 'BTY'].includes(e.type)) continue;
    let r = out.find((x) => x.a === e.a && x.b === e.b);
    if (!r) out.push((r = { a: e.a, b: e.b, ds: false, bt: false }));
    if (e.type[0] === 'D') r.ds = true;
    else r.bt = true;
  }
  return out;
}

/** 轴向补偿器的一句话说明（写进宏的注释里） */
export function axialNote(c) {
  if (!c) return '没有';
  if (c.kind === 'IMG') return '像面离焦';
  if (c.kind === 'DLT') return `S${c.a} 的厚度`;
  return c.a === c.b ? `S${c.a} 这一个面沿轴移动` : `S${c.a}..${c.b} 这一组沿轴移动`;
}
