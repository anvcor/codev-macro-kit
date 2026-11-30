# AGENTS.md — codev-macro-kit 开发约定

给接手开发的 AI 助手（Claude Code / Codex 等）。先读完再动手。

## 这是什么

静态网页（GitHub Pages，无构建步骤、纯 ES module），为 CODE V 镜头设计项目一键生成项目文件夹：

```
<项目名>/                     ← 只能 ASCII（CODE V 对中文/空格路径处理不好）
  <项目名>_opt_v<N>.seq       优化宏（版本号递增，旧版本不覆盖）
  set_tol.seq                 公差宏
  *DEF.SEQ / *_DEF.SEQ        函数库（宏用相对路径 IN，必须同目录）
  project.json                全部生成参数（拖回网页可继续编辑、升级）
  README.md AGENTS.md CLAUDE.md
```

默认内容 = 用户 E11 骨架（三阶均匀化 + SNS 标准差 + 不反曲 + SNA 上限 + CRA），各项可开关。

## 目录

| 路径 | 内容 |
|---|---|
| `index.html` `css/` `js/app.js` `js/ui/` | 网页界面（只负责表单、预览、写文件；不含任何 CODE V 知识） |
| `js/core/generator.js` | `build(config, libs)` → 全部文件；`resolve()` 处理默认值 / alwaysOn / requires |
| `js/core/lint.js` | 生成后的静态检查（模仿 CODE V 编译期报错） |
| `js/core/docs.js` | 项目里的 README / AGENTS / CLAUDE 模板 |
| `js/core/presets.js` | 预设（E11 默认 / 纯 SNS / 专利还原） |
| `js/core/seq.js` | 小工具（CRLF、数字格式、声明解析） |
| `js/modules/*.js` | **一个功能一个模块**；`index.js` 里的数组顺序 = 宏里的代码顺序 |
| `lib/*.SEQ` | CODE V 函数库原文件，原样拷进项目 |
| `tests/run.mjs` `tests/cases.mjs` | 生成 + 静态检查 + 期望文本；输出到 `tests/out/<用例>/` |
| `tools/cv_check.py` | 用 CODE V（COM）把生成的宏在副本上跑 1 个循环，查加载/语法错误 |

## 模块契约（加功能 = 加一个模块文件，界面自动出现，不用改 UI 代码）

```js
export default {
  id: 'xxx',                 // 唯一，小写；宏里的分块标记 "! ---- [xxx] 标题 ----"
  title: '中文标题', summary: '一句话说明', version: '1.0.0',
  category: 'project'|'constraints'|'shape'|'desens'|'control'|'post'|'custom'|'tol',
  alwaysOn: true | defaultOn: true/false | auto: true,   // auto = 只在被别的模块 requires 时打开
  requires: ['desens_common'] | (p, cfg) => [...],      // 依赖的模块，自动打开
  libs: ['XXXDEF.SEQ', 'XXX_DEF.SEQ'] | (p, ctx) => [...],  // 要拷进项目的 lib 文件
  params: [ { key, label, type, default, help, step, options, columns, showIf, fills } ],
  tools: [ { id, label, input: 'text', prompt, run(text, p) => newP } ],  // 可选：按钮 + 粘贴框
  describe(p, ctx) { return '文件头里的一行说明'; },      // 可选
  emit(p, ctx) {
    return {
      decl: ['GBL NUM ^A ^B(20)', 'LCL NUM ^i'],  // 生成器合并去重，统一放最前
      settings: [...], pre: [...], aut: [...], control: [...], post: [...],  // 各区的行
      files: { 'set_tol.seq': [...行] },          // 额外文件（可选）
    };
  },
};
```

- `type`：`number` `text` `bool` `select` `multi` `table`（columns 同样的类型）`code`。
- `showIf: { 另一个key: 值 | [值...] }`；`fills`（select 上）：选中时把一组值填进别的参数。
- `ctx`：`ctx.cv`（'2026' | '11.5'）、`ctx.zoom` / `ctx.Z`（优化组态，'Z1'）、`ctx.p(id)` 读别的模块参数、
  `ctx.on(id)`、`ctx.warn(msg)` / `ctx.error(msg)`。
- 宏 5 个区的顺序固定：声明 → 设置 → AUT 之前 → AUT（约束 + 控制）→ GO 之后。
- 函数库沿用用户的套路：入口 `XXXDEF.SEQ` 只有 `DRO FCT XXX` + `IN XXX_DEF`，定义放 `XXX_DEF.SEQ`
  （FCT 是预编译的、DRO 是运行时的，不能写在一个文件里）。

## 写 CODE V 宏的硬规矩

1. 声明（LCL/GBL）必须在任何可执行语句之前 —— 模块只往 `decl` 里放，生成器会统一提到最前。
2. 用户定义约束 `@X == …` 里只能用 GBL 变量。`@X = 0` 不带 WTC 是硬等式；贡献 = (WTC×1000×值)²。
3. 不写死 F10 / W3 / 面号上限：用 `F^FMAX` `W^WREF`（lens 模块从镜头读）和 `(NUM S) - 1`。
4. 面号能自动判断的就自动判断（例：非球面用 `TYP SUR` 识别，见 `aspheres.js`）——用户明确要求过不手填符号/边界。
5. 目标 11.5 时不能出现：`IND … ABS`、`DOR`、`GDP`（11.5 编译期就报错，整个宏不执行）；
   AUT 的 `SNA` 约束 11.5 能识别但算不出（值 -9999 → 求导时 Invalid data 中止），
   所以 `sna_cap` 在运行时读 `(CVV)`，10.x/11.x 自动跳过。lint 对 11.5 目标会报这些。
6. 文件 UTF-8 无 BOM、CRLF；文件名 ASCII。`WRI` 里尽量用英文（11.5 对中文输出未验证）。
7. 用户自己跑优化：工具只生成宏，不写批量优化/扫描脚本。`cv_check.py` 只跑 1 个循环做加载检查。

## 用户的设计经验（来自 AF2 / 35LAB 等项目，改默认值前要和用户确认）

- 降敏：三阶均匀化 SA/TCO/TAS（0.0007~0.0012）+ SNS **标准差**（0.035~0.06）一起用；
  SN2、SNS 求和会让胶合组厚度公差变敏感，默认不用。均匀化/SNS 都不依赖镜头里的公差表。
- 三阶公差敏感度 `@TOL_T3`（`tolt3` 模块，默认关；2026-11-28）：默认只算元件偏心 / 倾斜 / 厚度，单面楔角和胶合滚动是可选项
  （用户原话"楔形作为可选项吧，计算偏心、倾斜、厚度公差就行"）。元件在 CODE V 里运行时自动识别（`lib/TOL_T3_SETUP.SEQ`），
  公差量取自 `tolerance` 模块、厚度类的调焦面取自 `comp` 表的第一条 DLT。一只真实设计的短试跑里权重 0.004~0.008 比较划算，求和比标准差好。
  宏函数里不要在每次调用时读 `(MAP Sk)`：这个数据库项很贵（22 次占 2 毫秒），需要的量在 SETUP 里取一次。
- 色球差收拢 `@SPHCHR`（`sphchr` 模块，默认关；2026-11-30）：用户想让 LSA 图上各波长的曲线在光瞳边缘收拢，`FIE` 的 `LSA` 进不了 AUT，
  所以用实光线算同一个量（轴上和 LSA 表逐位一致），轴外用上下一对光线的交点和一条弧矢光线。
  - 默认"逐项"写法：每个视场 / 环带 / 方向 / 波长一条软约束。同样的总权重下比合成一个 RMS 收敛好（RMS 在 0 附近斜率不连续，
    手册点名要避免；第一轮步子也容易过大）。子午、弧矢、各环带必须分开成项：带符号的偏差取平均会互相抵消。
  - 所有项由 `@SPHCHRA` 一次算完放进 `^SC_D`，一条 `DSP` 的 `@SPHRUN` 带着它重算，其余约束只读数组（官方 SDERIVF / MTF_1FLD /
    `@FIFTH` 的套路；手册要求驱动的那条写在读数组的约束前面，别挪）。GBL 变量每个线程各一份，这个套路在多线程下靠的是
    "同一次扰动的所有约束在同一个线程里按顺序算"——手册没有明说，所以和逐条调用的写法对过：MPP 14 下 10 轮的误差函数逐位相同。
    以后改这一块，改完要重做这个对比（`E:\claude_cache\cv_sphchr\gen3.mjs` 的 e0a / e0b）。
  - 约束的名字和条数在运行时生成：把一行命令拼成字符串、用 `$变量` 执行（官方 `fit_dnc.seq` 的写法）。`NUM_TO_STR(3)` 给出 "3"。
    生成器因此不用按"最多几个视场 / 波长"留位置。
  - 视场写 `all` = 全部视场（运行时读 `^FMAX`，最多 12 个）。实际 WTC = 权重 / √视场数，加视场不改总权重。
  - 试跑用的镜头有 10 片玻璃是变量：这一项主要靠改玻璃起作用（第一片 vd 60 → 31~33，折射率不变，有的停在玻璃边界上）。
    解释这类试跑的结果之前先看变量里有没有玻璃（列表里 GLA 一栏是 627830.597841 这种六位数.六位数的就是变量玻璃）；
    玻璃固定的情况没有试过。只约束 ρ = 1 时内侧环带会张开（ρ = 0.3：24.6 → 29.2 µm），要整条曲线收拢得多写几个环带。
  - 全部视场的试跑结论（一只 F1.8 定焦，玻璃是变量，30 轮）：弧矢方向和前 7 个视场的子午方向，离散和轴上差不多，
    最边缘的子午大得多（第 10 视场 53 µm 对轴上 20 µm）；只管轴上时前一部分已经一起降了；
    加轴外视场只多改善最边缘几个视场的子午方向（最大视场 53 → 25~33 µm），像质部分再让 2%~8%。默认仍然只管轴上。
  - 轴外默认按光束会聚角折算（`^SC_NORM = 1`）：渐晕大的视场光束窄，纵向量被放大（最大视场约 1.8 倍），不折算时边缘视场权重过大。
  - 光线用 `RAYTRA`（只给像面数据、走数组）：换上以后整个函数快约 2.6 倍（10 个视场 500 次：2.1 秒 → 0.8 秒），追不过去时不往 AUT 列表里打印 Error（`RAYSIN` / `RAYRSI` 会打印，
    `cv_check.py` 会把它当成错误）。
  - R4 在光瞳 y = 0 的高度上，不在渐晕后光瞳的中心；函数里的弧矢光线取渐晕后光瞳的中心高度。
  - 视场清单要在运行时检查：函数把超出范围的视场号当成 1，不报错；`max` 和写明的视场号在某只镜头上可能是同一个。
    生成的宏在 AUT 之前去掉镜头里没有的和重复的视场（独立复核查出来的：之前会生成同名约束、把轴上算两次）。
  - 同一设置重复跑，30 轮总耗时的出入是 2%~7%（不是 10%~20%）。
  - 教训：UDC 写在 `AUT` 和 `GO` 之外会报 `Invalid command @`，这不是名字的问题（第一次试跑时把约束块插错了位置，误判成名字不合法）。
    CODE V 的变量名不分大小写：`^sc_ts` 和 `^SC_TS` 是同一个变量（生成器的检查能查出来）。
- AUT 的光线网格：含非球面的系统 CODE V 默认 `DEL 0.22`（半光瞳 34 条光线），纯球面 0.385（12 条）。`aut_control` 的 DEL 留空 = 不写。
  一只带 6 个非球面的定焦镜头上改 0.385 后 50 轮总耗时约少 18%（不带自定义函数时每轮 0.25 → 0.18 秒），但误差函数量级会变、降敏权重要重看，
  只建议粗优化时用；默认值不要改。
- 提速的教训（2026-11-28）：`@NOINFL` 单次调用 87 微秒里读 `(MAP Sk)` 占大半，把通光口径改成 AUT 前取一次后单次只要 25 微秒，
  但 AUT 每轮耗时测不出差别（50 轮 20.4 对 21.9 秒），所以没有采用，`noinfl` 模块保持原样。给自定义函数提速前先测 AUT 的每轮耗时：
  重复 2~3 次，用 (T50 − T10)/40；确认没有别的 CODE V 任务在占 CPU；开/关某个约束会改变优化路径，两者的耗时差不等于函数耗时。
- 降敏项只在优化组态 Z1 上算（`desens_common` 默认）；多个组态一起降敏会拖累 INF 像质，填多个组态时生成器会提示。
- 不反曲 = 口径内局部曲率和顶点 R 同向（`@NOINFL`：(d²z/dy²)/c 最小值 > 0）。
  **不要**用官方例子的「边缘 d²z/dy² = 0」（会把面掰平）。起点已反曲的面用软约束（模块默认"自动"）。
- CRA：R1 是过光阑中心的光线；上下渐晕不对称时 Zemax 主光线 = 渐晕后光瞳中心 R6 ((VLX-VUX)/2, (VLY-VUY)/2)。
- 专利还原：只优化 INF；球面 R ±5%，非球面 R 同号 |R| 30~500；交给用户手动修正，不要自动一直优化。

## 怎么验证

```bash
node tests/run.mjs                       # 必须"全部通过"；Node: E:\claude_cache\node\node-v24.22.2-win-x64\node.exe
python tools/cv_check.py --project tests/out/e11_cv115 --macro T35F14_opt_v1.seq --lens <带非球面的镜头 .seq>
```

- 加模块时在 `tests/cases.mjs` 加用例（`expect` 写宏里应有/不应有的文字）。
- 加了新的 `lib/` 文件，要同时写进 `js/app.js` 的 `LIB_FILES`（网页按这份清单取文件，GitHub Pages 没有目录列表）；
  漏了的话 Node 测试能生成、浏览器里却报"函数库文件没找到"。`tests/run.mjs` 末尾有一项专门查这个。
- 改了会进宏的代码，用 `cv_check.py` 在 CODE V 里跑一遍（只跑 1 轮，用副本）。RAY ERROR 多半是测试镜头 +
  全曲率变量 + 1 轮大步长造成的，先用不带该模块的同一宏做对照，再判断是不是模块的问题。
- 界面：`.claude/launch.json` 起本地静态服务（ES module 不能从 file:// 加载），在浏览器里点一遍。

## 不要做

- 不要 commit / push，除非用户明确要求。
- 不要改 `lib/` 里用户原有的函数（UNIFORM_EX / SENS_EX）的算法；要改先写新函数、新模块。
- 不要往界面代码里写 CODE V 知识（命令、面号规则）——放进模块。
