# CODE V 优化宏项目生成器（codev-macro-kit）

每开一个新镜头设计，就在网页上一键生成规范的项目文件夹：优化宏、公差宏、函数库、项目说明。
不用再从上个项目拷宏、改约束，也不会留下上个项目的残留（旧文件头、写死的 F10 / 面号 30、两处手填的补偿器……）。

纯静态网页，所有计算都在浏览器里完成，不上传任何数据。

**在线使用：https://anvcor.github.io/codev-macro-kit/** （写入文件夹需要 Chrome / Edge；其他浏览器用下载 zip）

右上角「主题」按钮切换 自动（跟随系统）/ 浅色 / 深色，选择会记住。

## 生成的项目文件夹

```
P85/                         项目名只能用英文、数字、_ - .（CODE V 优化目录不能有中文）
  P85_opt_v1.seq             优化宏（v2、v3… 新版本另存，旧版本不动）
  set_tol.seq                公差宏（set_tol_v2 写法，补偿器来自项目的补偿器表）
  UNIFORMEXDEF.SEQ …         宏用到的函数库（相对路径 IN，必须同目录）
  project.json               全部生成参数：拖回网页继续编辑、升级
  README.md                  项目卡：用法、模块说明、版本记录
  AGENTS.md / CLAUDE.md      给 AI 助手看的约定（宏结构、CODE V 的坑）
```

## 优化宏里有什么（默认 = E11 骨架）

| 模块 | 默认 | 说明 |
|---|---|---|
| 基本约束 | 开 | 一行一条 CODE V 约束（EFL / DIY / OAL / ET / CT / SD / RDY …），关掉的行写成注释保留 |
| 主光线角 CRA | R1 < 30° | 也可用 R6（Zemax 口径：渐晕后光瞳中心），可加最大视场下限 |
| 非球面不反曲 | 开 | **自动识别非球面**，口径内局部曲率和顶点 R 同向；起点已反曲的面自动用软约束 |
| 非球面 SNA 上限 | 20 | 自动对所有非球面加 SNA < 上限；在 CODE V 11.5 里运行时自动跳过（11.5 算不出 SNA） |
| 三阶均匀化 | 0.0007 | @UNIFORM_EX，SA / TCO / TAS，跳过补偿元件和哑面 |
| SNS 降敏 | 0.035 | @SENS_EX 标准差；也可选官方逐面写法、只压列表里的面 |
| 三阶公差敏感度（松居） | 关 | @TOL_T3：元件偏心 / 倾斜、厚度的三阶敏感度求和（单面楔角、胶合滚动可选），一个权重（0.004~0.008）。**元件自动识别**，公差量取自公差宏，调焦面取自补偿器表 |
| AUT 控制 | 200 / 35 | INT NO、ROU、DRA、EFP、MXT/MNT/MNE/MNA、GLA 替换表 |
| 优化后 TOR | 关 | ^do_tor = 1 时 AUT 后跑 TOR |
| 边缘光线夹角 | 关 | Sk 之后 R2 与光轴夹角上限 |
| 半径边界（专利还原） | 关 | 球面 ±5%、非球面同号 |R| 30~500，可从镜头 .seq 一键读入 |
| 手写代码 | — | 生成器没有的东西写这里，重新生成不会丢 |

最大视场号、参考波长号由宏从镜头读取（`F^FMAX`、`W^WREF`），面范围用 `(NUM S) - 1`，换镜头不用改。
选「CODE V 11.5」时，只有 2026 才支持的写法（SNA 约束、`IND … ABS`）会自动去掉或报错。

预设：**降敏优化（E11）**、**纯 SNS 实验（E12）**、**专利还原（短宏）**。

## 用法

1. 打开网页 → 新建项目 → 选预设、填项目名。
2. 改约束和参数，右边实时预览生成的宏；有错误（中文文件名、未配对的 IF……）会标红。
3. 「写入文件夹」（Chrome / Edge：直接写到你选的目录）或「下载 zip」。
4. CODE V 工作目录设到项目文件夹 → 打开镜头、设好变量 → `IN P85_opt_v1`。
5. 下次改约束：「打开项目」选项目文件夹（或拖入 project.json）→ 改 →「新版本」写一句说明 → 写入。
   旧版本的宏不会被覆盖。

## 部署到 GitHub Pages

本仓库已部署在 https://anvcor.github.io/codev-macro-kit/ （Settings → Pages → Deploy from a branch，`main` / `(root)`），
推送到 `main` 后一两分钟自动更新。自己 fork 部署时步骤相同。

注意：免费账号的 Pages 只能用公开仓库，`lib/` 里的函数库（降敏方法）会公开。

本地预览（ES module 不能直接双击 index.html 打开）：

```bash
python -c "import http.server as h;h.SimpleHTTPRequestHandler.extensions_map['.js']='text/javascript';h.test(HandlerClass=h.SimpleHTTPRequestHandler,port=8793,bind='127.0.0.1')"
```

然后打开 http://127.0.0.1:8793/ 。（Windows 上 `python -m http.server` 会把 .js 当成 text/plain 发出去，
浏览器拒绝加载模块，所以要像上面这样强制 MIME；`.claude/launch.json` 里的 `cvkit` 配置也是这么起的。）

## 开发 / 扩展

给 AI 助手的开发约定在 [AGENTS.md](AGENTS.md)：模块契约（加一个模块文件，界面自动出现）、
CODE V 宏的硬规矩、测试（`node tests/run.mjs`）和 CODE V 实机检查（`tools/cv_check.py`，只跑 1 个循环）。
