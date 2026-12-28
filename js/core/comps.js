// comps.js — 补偿器的统一读法。
//
// 补偿器有两个来源：「补偿器」表（comp 模块）和公差宏卡片里手写的 CMP 行（tolerance 模块的 cmp 参数）。
// 公差宏、降敏公共设置、三阶公差项、材料公差项都从这里读，保证它们和 TOR 用的是同一套补偿器。
//
//   compList(ctx)      → { list: [条目], bad: [看不懂的行], warns: [提醒] }
//   条目 = { type, a, b, img, surf, text, src, coupled, dropped, zoom, label, val, groupId, groupSize }
//     type  三个字母的 CODE V 补偿器类型：DLT DSZ DLZ DSX DSY BTX BTY ……（别的类型原样写进公差宏，但降敏项不解释）
//     a, b  面号（数字）；b 省略时 = a；面写成 SI / S^si（像面）时 a = b = null、img = true
//     surf  写进命令的面限定符，如 "S3..4"、"S13"、"S^si"
//     text  写进公差宏的整行，如 "CMP DLZ S3..4"（手写行里的数值、注释原样带上）
//   axialComps(list, onWarn) → 轴向补偿器，按出现顺序去重：
//        { kind: 'DLT', a }        面 a 之后的厚度（CMP DLT Sa：后面所有的面跟着走）
//        { kind: 'DSZ', a, b }     面 a..b 这一组沿光轴移动，别的面不动（= a 之前的厚度加、b 之后的厚度减同一个量）
//        { kind: 'IMG' }           像面离焦（CMP DLZ SI、CMP DLT SI）
//      CODE V 的含义（Tolerancing Reference Manual）：
//        DSZ Sa..b = 整组一起移动，一个补偿器；
//        DLZ Sa..b = 范围里的每个面各自单独移动，b - a + 1 个互相独立的补偿器（DLZ Sk = S(k-1) 的厚度加、Sk 的厚度减）；
//        CMP DLT Sa C -v + CMP DLT Sb +v（同幅反号耦合）与 CMP DSZ S(lo+1)..hi 张成同一 1 维组移动子空间。
//   elementRanges(list, onWarn) → 元件补偿器，按面范围合并：{ a, b, ds, bt }（ds = 有 DSX / DSY，bt = 有 BTX / BTY）

const isNum = (v) => /^\d+$/.test(String(v ?? '').trim());

/** 剥离引号外的 ! 注释，再解析尾部的耦合标记 C、状态 D、组态 Zk、标签 L'...' 与首个数值 */
function parseTail(tail) {
  const s = String(tail ?? '');
  let q = null;
  let cut = s.length;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === q) q = null;
    } else if (ch === "'" || ch === '"') {
      q = ch;
    } else if (ch === '!') {
      cut = i;
      break;
    }
  }
  const tokens = s.slice(0, cut).match(/L'[^']*'|L"[^"]*"|\S+/gi) || [];
  let coupled = false;
  let dropped = false;
  let zoom = null;
  let label = null;
  let val = null;
  for (const tok of tokens) {
    if (/^C$/i.test(tok)) coupled = true;
    else if (/^D$/i.test(tok)) dropped = true;
    else if (/^Z(\d+)$/i.test(tok)) zoom = Number(tok.slice(1));
    else if (/^L(['"])(.*)\1$/i.test(tok)) label = tok.slice(2, -1);
    else if (val === null && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][+-]?\d+)?$/.test(tok)) {
      const n = Number(tok.replace(/[dD]/, 'e'));
      if (Number.isFinite(n)) val = n;
    }
  }
  return { coupled, dropped, zoom, label, val };
}

function entry(type, a, b, img, tail, src) {
  const T = String(type).toUpperCase();
  let surf;
  if (img) surf = 'S^si';
  else surf = b !== null && b !== a ? `S${a}..${b}` : `S${a}`;
  const t = String(tail || '').trim();
  const meta = parseTail(t);
  return {
    type: T,
    a: img ? null : a,
    b: img ? null : (b ?? a),
    img: !!img,
    surf,
    text: `CMP ${T} ${surf}${t ? ' ' + t : ''}`,
    src,
    ...meta,
    groupId: null,
    groupSize: 1,
  };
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
    return {
      type: T,
      a: null,
      b: null,
      img: false,
      opaque: true,
      surf,
      text: `CMP ${T} ${surf}${t ? ' ' + t : ''}`,
      src: 'manual',
      ...parseTail(t),
      groupId: null,
      groupSize: 1,
    };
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

/** 表 + 手写行：独立条目按"类型 + 面"去重，耦合组（C 标记）整组保留不断链 */
export function compList(ctx) {
  const list = [];
  const bad = [];
  const warns = [];
  const seen = new Set();
  const seenGroups = new Set();
  const pushSingle = (e) => {
    const k = `${e.type} ${e.surf}`;
    if (seen.has(k)) return;
    seen.add(k);
    list.push(e);
  };
  for (const r of ctx.p('comp').rows || []) rowEntries(r).forEach(pushSingle);

  // 将手写行按耦合标记 C 切分成逻辑组（遇无法解析行强制断组）
  let nextGroupId = 1;
  let curGroup = [];
  const flushGroup = (dangling) => {
    if (!curGroup.length) return;
    if (dangling) {
      warns.push(`手写补偿器末尾行带有耦合标记 C 但缺少下一条配对行："${curGroup[curGroup.length - 1].text}"。`);
    }
    if (curGroup.length === 1) {
      pushSingle(curGroup[0]);
    } else {
      const gid = nextGroupId++;
      const gsig = curGroup.map((x) => `${x.type} ${x.surf} ${x.val ?? ''}`).join(' | ');
      if (!seenGroups.has(gsig)) {
        seenGroups.add(gsig);
        for (const item of curGroup) {
          item.groupId = gid;
          item.groupSize = curGroup.length;
          list.push(item);
        }
      }
    }
    curGroup = [];
  };

  for (const line of String(ctx.p('tolerance').cmp ?? '').split(/\r?\n/)) {
    const e = parseCmpLine(line);
    if (!e) continue;
    if (e.bad) {
      flushGroup(curGroup.length > 0 && curGroup[curGroup.length - 1].coupled);
      bad.push(e.bad);
      continue;
    }
    curGroup.push(e);
    if (!e.coupled) flushGroup(false);
  }
  if (curGroup.length) flushGroup(true);
  return { list, bad, warns };
}

/** 将 list 按连续 groupId 聚合为逻辑组数组 */
function groupEntries(list) {
  const groups = [];
  let i = 0;
  while (i < (list || []).length) {
    const e = list[i];
    if (e.groupId == null) {
      groups.push([e]);
      i++;
    } else {
      const g = [e];
      i++;
      while (i < list.length && list[i].groupId === e.groupId) {
        g.push(list[i]);
        i++;
      }
      groups.push(g);
    }
  }
  return groups;
}

export function axialComps(list, onWarn) {
  const out = [];
  const seen = new Set();
  const warn = (msg) => { if (typeof onWarn === 'function') onWarn(msg); };
  const addComp = (c) => {
    const k = `${c.kind} ${c.a ?? ''} ${c.b ?? ''}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(c);
  };

  for (const g of groupEntries(list)) {
    const tail = g[g.length - 1];
    const hasAxial = g.some((e) => ['DLT', 'DSZ', 'DLZ'].includes(e.type));
    if (tail.dropped) {
      if (hasAxial) warn(`补偿器已标记为 D（Dropped，不启用）：${g.map((x) => x.surf).join(' + ')}，降敏项已跳过。`);
      continue;
    }
    if (g.length === 1) {
      const e = g[0];
      if (e.opaque) continue;
      if (e.coupled && hasAxial) {
        warn(`耦合补偿器 "${e.text}" 缺少后续配对行，降敏项按单条处理。`);
      }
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
      cs.forEach(addComp);
      continue;
    }

    // 耦合组（≥2 条）
    if (!hasAxial) continue;
    const allSingleDlt = g.every((e) => e.type === 'DLT' && !e.img && !e.opaque && e.a !== null && e.a === e.b);
    if (g.length === 2 && allSingleDlt) {
      const [g0, g1] = g;
      const sameScope = g0.zoom === g1.zoom && g0.label === g1.label;
      const validNums = g0.val !== null && g1.val !== null && g0.val !== 0 && g1.val !== 0;
      const oppEqual = validNums && g0.val * g1.val < 0 &&
        Math.abs(Math.abs(g0.val) - Math.abs(g1.val)) <= 1e-6 * Math.max(Math.abs(g0.val), Math.abs(g1.val));
      if (g0.a !== g1.a && sameScope && oppEqual) {
        const lo = Math.min(g0.a, g1.a);
        const hi = Math.max(g0.a, g1.a);
        addComp({ kind: 'DSZ', a: lo + 1, b: hi, fromCoupledDlt: [lo, hi] });
        continue;
      }
      const why = g0.a === g1.a
        ? '两行指向同一面'
        : !sameScope
          ? '组态或标签不一致'
          : !validNums
            ? '未写明反号等幅数值'
            : g0.val * g1.val > 0
              ? '两行同号（非整组平移）'
              : '两行幅值不等';
      warn(`耦合厚度补偿器（${g0.surf} / ${g1.surf}）${why}，无法等效为整组移动 DSZ，降敏项已跳过（set_tol.seq 仍原样保留）。`);
      continue;
    }
    warn(`耦合补偿器组（${g.map((x) => `${x.type} ${x.surf}`).join(' + ')}）超出两行同幅反号 DLT 范围，降敏项不支持该耦合形式，已跳过（set_tol.seq 仍原样保留）。`);
  }
  // 降敏函数最多用两个：由范围展开出来的逐面补偿器排在后面，先保住明确写出的（像面、单个厚度、整组移动）
  return [...out.filter((c) => !c.ex), ...out.filter((c) => c.ex)];
}

/** 手写行里看不懂的：公差宏模块开着时由它报错；关着时由用到补偿器的降敏模块报 */
export function reportBadComps(ctx, bad, who) {
  if (ctx.on('tolerance')) return;
  for (const b of bad) ctx.error(`${who}：手写补偿器这一行看不懂："${b}"。写成 CMP DSZ S3..4、CMP DLT S13 这样（类型 3 个字母 + 面）。`);
}

export function elementRanges(list, onWarn) {
  const out = [];
  const warn = (msg) => { if (typeof onWarn === 'function') onWarn(msg); };
  for (const g of groupEntries(list)) {
    const tail = g[g.length - 1];
    if (tail.dropped) continue;
    const elems = g.filter((e) => !e.img && ['DSX', 'DSY', 'BTX', 'BTY'].includes(e.type));
    if (g.length > 1 && elems.length > 0) {
      warn(`耦合补偿器组（${g.map((x) => `${x.type} ${x.surf}`).join(' + ')}）含元件偏心/倾斜，降敏项将其按独立自由度处理，未按耦合比例约束。`);
    }
    for (const e of elems) {
      let r = out.find((x) => x.a === e.a && x.b === e.b);
      if (!r) out.push((r = { a: e.a, b: e.b, ds: false, bt: false }));
      if (e.type[0] === 'D') r.ds = true;
      else r.bt = true;
    }
  }
  return out;
}

/** 轴向补偿器的一句话说明（写进宏的注释里） */
export function axialNote(c) {
  if (!c) return '没有';
  if (c.kind === 'IMG') return '像面离焦';
  if (c.kind === 'DLT') return `S${c.a} 的厚度`;
  if (c.fromCoupledDlt) {
    const [lo, hi] = c.fromCoupledDlt;
    const grp = c.a === c.b ? `S${c.a} 这一个面沿轴移动` : `S${c.a}..${c.b} 这一组沿轴移动`;
    return `${grp}（由耦合 DLT S${lo} / S${hi} 等效）`;
  }
  return c.a === c.b ? `S${c.a} 这一个面沿轴移动` : `S${c.a}..${c.b} 这一组沿轴移动`;
}
