#!/usr/bin/env python3
"""cv_check.py -- CODE V 优化宏的语法 / 加载检查（无界面 COM，只跑 1 个优化循环）。

用法
----
    python tools\cv_check.py --project <宏所在文件夹> --macro <主宏文件名> --lens <镜头 .seq/.len>
                             [--vars auto|none] [--progid CodeV.Command] [--timeout 180]
                             [--start-timeout 60] [--keep] [--json report.json] [--log transcript.txt]

    例：python tools\cv_check.py --project E:\Download\35LAB --macro SAB_desens_F1_E2.seq ^
                                  --lens E:\Download\35LAB\MEIKE_35mm_F12_Pro.seq --json r.json

做什么
------
1. 把 --project 里所有 *.seq / *.SEQ（主宏 + 旁边的宏函数文件）和 --lens 复制到新建的工作目录
   E:\claude_cache\cvcheck\k_<id>\（纯 ASCII；原文件夹一个字节都不动）。文件名不适合直接写进
   CODE V 命令的（非 ASCII、空格、主名里带点）主宏改名 chkmacro.seq、镜头改名 chklens.seq/.len。
2. 只改副本里的循环数：`^ncyc == n`、`^mnc == n` 设成 1；字面量 `MXC n` / `MNC n` 改成 1；
   宏里一个 MXC 都没有时在每个 AUT 行后补一行 `MXC 1`。其他内容不动。
3. COM 起 CODE V（SetStartingDirectory(工作目录) → StartCodeV），命令里只用不带路径的文件名：
   读镜头（.seq 用 IN，.len 用 RES）→ --vars auto 时把 S1..S(NUM S)-1 里非光阑、曲率非零的面设成
   曲率变量（CCY Sk 0）→ IN 主宏。每一步单独一次 Command()（每次返回文本上限约 256k 字符）。
4. 在宏的输出里找 Error/ERROR/错误/Unable/not found/Undefined/out of range/Invalid command/
   Sequence aborted/Abnormal AUTO Completion（算错误）和 Warning（单列），每条带前后 2 行和它前面
   最近一条回显的命令（"CODE V> ..." / "AUT> ..."，回显行本身不参与匹配）；再打印宏输出最后 40 行
   和 AUT 结束语（Normal/Abnormal AUTO Completion），宏里有 AUT 却一个循环都没跑也算 FAIL。
   读镜头 / 设变量阶段的消息（玻璃可用性等）单列，不计入结论。
5. 收尾：StopCodeV；之后仍残留的 codevm.exe 只结束「本次运行后新出现、命令行带 -com、
   startingDirectoryID 是本次工作目录（或由本次新起的 cvcommand.exe 拉起）」的那几只；
   用户自己开的 CODE V 界面（命令行只有 -gui2、没有 -com）绝不碰。结束不了就打印 PID。
   超时时（StartCodeV > --start-timeout 或总时长 > --timeout）先结束本次的 -com 引擎，调用还卡着就
   再结束本次新起的 cvcommand.exe（COM 服务器；运行前就有的不碰）。不加 --keep 时删掉工作目录。

退出码：0 = PASS（宏输出里没有错误）；1 = FAIL（有错误）；
        2 = 没检查成（CODE V 起不来 / 许可证 / 镜头读不进来 / 超时 / 参数错），JSON 里 verdict = "ERROR"。

CODE V 11.5 实测的报错原文（给静态检查器参考）
--------------------------------------------
    IN 文件不存在     Error:   Unable to open requested file nosuchfile.seq      （不带扩展名时自动补 .seq）
    未定义变量        Error:   Undefined variable encountered within expression   （编译期，整个文件不执行：）
                      Warning:   **** COMPILATION ERRORS - SEQUENCE NOT EXECUTED ****
    声明在可执行语句后 Error:   Definitions are only allowed before any executable statement
    括号/2026 语法    Error:   Right parenthesis expected, but not found          （如 11.5 的 (IND S17 ABS)）
    缺 END IF         Error:   End of file encountered before END IF.
    标量加下标        Error:   Subscripts are not valid on scalar variables
    EVA 面号超界      Error:   Surface number  99 is out of range                 （EVA 照样返回 = 0）
    命令/约束面号超界 Error:   Surface qualifier out of range for zoom position  1 （每个变焦位置一行）
    视场 / 变焦超界   Error:   Field qualifier out of range  /  Error:   Zoom qualifier out of range
    未定义宏函数      Error:   Unable to find user defined function @NOFUNC.
    参数个数不对      Error:   Argument count mismatch while evaluating user defined function @UNIFORM_EX.
    运行期出错后      Warning:   Sequence aborted   →  AUT 收尾 "Abnormal AUTO Completion - Error computing derivatives"
    命令只认前 3 个字母：FOOBAR = FOO（进了 FOO 选项），之后的 RES/EVA 报 "Error:   Invalid command RES"。
    2026 存的 .len：Warning: File was saved on more recent version of CODE V - unable to restore

坑（都已在代码里处理）
----------------------
- CODE V 在带引号的路径里把 \a \b \f \n \r \t \v 当转义字符：工作目录各级都不以这些字母开头，
  并且命令里一律不写路径，只写文件名。
- ProgID CodeV.Command 目前指向 CODE V 11.5（2026 的许可证服务器停了）；CodeV.Command.2026 没有许可证时
  StartCodeV 一直卡住——超过 --start-timeout 就判「多半没有许可证」并以 2 退出。
- 11.5 遇到 2026 才有的 DOR / GDP 会中止整个序列、私有玻璃名不能超过 8 个字符：引擎是 11.5 时
  对镜头 .seq 副本去掉 DOR/GDP 行、把超长私有玻璃名改成 PG01、PG02…；宏文件不改，只提示其中
  11.5 不认的写法（DOR/GDP、IND ... ABS）。2026 存的 .len 11.5 读不了，那就换 .seq。
- 一次只跑一个 CODE V COM 作业：本工具用全局互斥量 Global\CODEV_CVCHECK 排队；启动时若已有别的
  -com 引擎在跑会提示。
- 约束里写的面号 / 视场号和测试镜头对不上时出现的 "out of range"、光线失败（全反射等），是镜头与
  约束不匹配，不一定是宏的语法错误——看报错前面回显的那条命令判断。

只依赖 pywin32（win32com、pythoncom）。
"""
import argparse
import ctypes
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid

WORK_ROOT = r"E:\claude_cache\cvcheck"
MUTEX_NAME = "Global\\CODEV_CVCHECK"
ESCAPE_LETTERS = set("abfnrtvABFNRTV")
DROP_115 = {"DOR", "GDP"}               # 2026-only commands that abort a sequence in CODE V 11.5
CTX = 2                                  # context lines around each hit
TAIL = 40
_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)

ERR_RE = re.compile(r"Error|ERROR|错误|Unable|not found|Undefined|out of range|Sequence aborted"
                    r"|Invalid command|Abnormal AUTO Completion")
AUT_DONE_RE = re.compile(r"(Normal|Abnormal) AUTO Completion[^\n]*|CYCLE NUMBER\s+\d+")
WARN_RE = re.compile(r"Warning|WARNING|警告")
LOAD_FAIL_RE = re.compile(r"restore operation failed|unable to restore|Unable to open|Sequence aborted", re.I)
ECHO_RE = re.compile(r"^\s*[A-Z][A-Z0-9 ]{0,10}>\s")    # echoed input line, e.g. "CODE V> ...", "AUT> ..."
NUM_RE = re.compile(r"=\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][-+]?\d+)?)")


# --------------------------------------------------------------------------- small helpers
def log(msg=""):
    print(msg, flush=True)


def read_text(path):
    with open(path, "rb") as f:
        return f.read().decode("utf-8", "surrogateescape")


def write_text(path, text):
    with open(path, "wb") as f:
        f.write(text.encode("utf-8", "surrogateescape"))


def safe_name(name):
    """File name usable bare in a CODE V command: ASCII letters/digits/_/-, one extension dot."""
    stem, ext = os.path.splitext(name)
    return bool(re.fullmatch(r"[A-Za-z0-9_-]+", stem)) and bool(re.fullmatch(r"\.[A-Za-z0-9]+", ext))


def check_path_segments(path):
    """CODE V escape quirk: no path segment after a backslash may start with a/b/f/n/r/t/v; ASCII only."""
    if not path.isascii() or " " in path:
        return "path must be ASCII without spaces: " + path
    for seg in re.split(r"[\\/]", path)[1:]:
        if seg and seg[0] in ESCAPE_LETTERS:
            return f"path segment '{seg}' starts with an escape letter (a b f n r t v): {path}"
    return None


# --------------------------------------------------------------------------- macro patch
def patch_macro(text):
    """Set the AUT cycle count to 1. Returns (new_text, list_of_changes, list_of_notes)."""
    changes, notes = [], []

    def lineno(pos):
        return text.count("\n", 0, pos) + 1

    def rep_var(m):
        if m.group(3) != "1":
            changes.append(f"line {lineno(m.start())}: ^{m.group(2)} == {m.group(3)} -> 1")
        return m.group(1) + "1"

    text2 = re.sub(r"(?im)^([ \t]*\^(ncyc|mnc)[ \t]*==[ \t]*)([^\s!;]+)", rep_var, text)
    text = text2

    def rep_lit(m):
        if m.group(5) != "1":
            changes.append(f"line {lineno(m.start())}: {m.group(3)} {m.group(5)} -> 1")
        return m.group(1) + m.group(2) + m.group(3) + m.group(4) + "1"

    text = re.sub(r"(?im)(^|;)([ \t]*)(MXC|MNC)([ \t]+)(\d+)(?=[ \t]*(?:[;!]|\r?$))", rep_lit, text)

    # MXC/MNC with an expression that we did not patch
    for m in re.finditer(r"(?im)(?:^|;)[ \t]*(MXC|MNC)[ \t]+([^\s;!]+)", text):
        arg = m.group(2)
        if arg == "1" or re.fullmatch(r"\^(ncyc|mnc)", arg, re.I):
            continue
        notes.append(f"line {lineno(m.start())}: {m.group(1)} {arg} not patched (expression) -- check it is 1")
    has_mxc = re.search(r"(?im)(?:^|;)[ \t]*MXC\b", text)
    has_aut = re.search(r"(?im)(?:^|;)[ \t]*AUT\b", text)
    if has_aut and not has_mxc:
        text = re.sub(r"(?im)^([ \t]*AUT\b[^\n]*?)(\r?)$", r"\1\2\n" + "MXC 1" + r"\2", text)
        changes.append("no MXC in macro: inserted 'MXC 1' after each AUT line")
    if re.search(r"(?im)(?:^|;)[ \t]*INT[ \t]+(Y|YES)\b", text):
        notes.append("macro has INT YES -- interactive AUT may block under COM (timeout will catch it)")
    return text, changes, notes


# --------------------------------------------------------------------------- CODE V 11.5 lens filter
def convert_115(text):
    """Minimal re-implementation of E:\\claude_cache\\cv\\seq115.py: drop DOR/GDP lines, shorten PRV names > 8."""
    notes = []
    names = re.findall(r"^\s*'([^']+)'\s+[-\d.]", text, re.M)
    n = 0
    for name in dict.fromkeys(names):
        if len(name) > 8:
            n += 1
            new = "PG%02d" % n
            text = text.replace("'" + name + "'", "'" + new + "'")
            notes.append(f"private glass '{name}' -> '{new}'")
    out = []
    for line in text.splitlines():
        st = line.strip()
        head = re.split(r"[\s;]+", st, maxsplit=1)[0].upper() if st else ""
        if head in DROP_115:
            out.append("! [cv_check 11.5 dropped] " + line)
            notes.append(f"dropped 2026-only line: {st[:60]}")
            continue
        out.append(line)
    return "\n".join(out) + "\n", notes


LEGACY_SYNTAX = [
    (re.compile(r"(?im)^[ \t]*(DOR|GDP)\b[^\n]*"), "command only exists in CODE V 2026"),
    (re.compile(r"(?i)\(\s*IND\b[^()]*\bABS\s*\)"), "IND ... ABS qualifier is 2026-only (11.5: 'Right parenthesis expected')"),
]


def legacy_syntax_notes(workdir, names):
    """Macro/helper lines that CODE V 11.5 rejects although 2026 accepts them (files are not changed)."""
    notes = []
    for name in sorted(names):
        try:
            text = read_text(os.path.join(workdir, name))
        except OSError:
            continue
        if re.search(r"(?im)^[ \t]*(RDM[ \t]*;[ \t]*)?LEN\b|^[ \t]*SO[ \t]", text[:5000]):
            continue                                      # a lens file lying in the project folder
        for rx, why in LEGACY_SYNTAX:
            for m in rx.finditer(text):
                ln = text.count("\n", 0, m.start()) + 1
                notes.append(f"11.5 engine: {name} line {ln}: '{m.group(0).strip()[:50]}' -- {why}")
    return notes


def is_legacy(version):
    m = re.search(r"(\d{4}|\d{1,2}\.\d+)", str(version or ""))
    return bool(m) and float(m.group(1)) < 2000


# --------------------------------------------------------------------------- process snapshot / reap
_PS_SNAP = (
    "[Console]::OutputEncoding=[Text.Encoding]::UTF8; "
    "Get-CimInstance Win32_Process -Filter \"Name='codevm.exe' or Name='cvcommand.exe'\" | "
    "Select-Object ProcessId,Name,CommandLine,"
    "@{n='Created';e={$_.CreationDate.ToString('yyyy-MM-ddTHH:mm:ss.fff')}} | "
    "ConvertTo-Json -Compress -Depth 2"
)


def cv_procs():
    """{pid: (name, cmdline, created)} for codevm.exe / cvcommand.exe; {} on any failure."""
    try:
        r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", _PS_SNAP],
                           capture_output=True, timeout=60, creationflags=_NO_WINDOW)
        txt = (r.stdout or b"").decode("utf-8", "replace").strip()
        if not txt:
            return {}
        data = json.loads(txt)
        if isinstance(data, dict):
            data = [data]
        return {int(d["ProcessId"]): (str(d.get("Name") or "").lower(), str(d.get("CommandLine") or ""),
                                      str(d.get("Created") or "")) for d in data}
    except Exception:
        return {}


def _norm(p):
    try:
        return os.path.normcase(os.path.abspath(p.strip().rstrip("\\/")))
    except Exception:
        return None


def is_com_engine(cmdline):
    return bool(re.search(r"\s-com(\s|$)", cmdline or "", re.I))


def ours(before, now, workdir, t_start):
    """codevm.exe pids that this run started: new since `before`, -com in the command line, created after
    t_start, and startingDirectoryID == workdir or launched by a cvcommand.exe that is new since `before`."""
    new_launchers = {p for p, (n, _, _) in now.items() if n == "cvcommand.exe" and p not in before}
    wd = _norm(workdir)
    mine, foreign = {}, []
    for pid, (name, cmd, created) in now.items():
        if name != "codevm.exe" or pid in before or not is_com_engine(cmd):
            continue
        try:
            if datetime.datetime.strptime(created, "%Y-%m-%dT%H:%M:%S.%f") < t_start - datetime.timedelta(seconds=2):
                continue
        except ValueError:
            pass
        sdir = re.search(r"startingDirectoryID\|([^|]*)\|", cmd)
        gpid = re.search(r"guiPidID\|(\d+)\|", cmd)
        if (sdir and _norm(sdir.group(1)) == wd) or (gpid and int(gpid.group(1)) in new_launchers):
            mine[pid] = created
        else:
            foreign.append(pid)
    return mine, foreign


def reap(before, workdir, t_start, grace=2.0):
    """Terminate lingering -com engines of this run. Returns (killed, refused, foreign_new)."""
    mine, foreign = ours(before, cv_procs(), workdir, t_start)
    if mine and grace > 0:
        time.sleep(grace)
        now = cv_procs()
        mine = {p: c for p, c in mine.items() if p in now and now[p][2] == c}
    killed, refused = _kill(sorted(mine))
    return killed, refused, foreign


def _kill(pids):
    killed, refused = [], []
    for pid in pids:
        r = subprocess.run(["taskkill", "/F", "/PID", str(pid)], capture_output=True, creationflags=_NO_WINDOW)
        (killed if r.returncode == 0 else refused).append(pid)
    return killed, refused


def reap_launchers(before, t_start):
    """cvcommand.exe (COM local server) processes that appeared during this run -- only used when
    StartCodeV hung, i.e. the server never produced an engine."""
    pids = []
    for pid, (name, cmd, created) in cv_procs().items():
        if name != "cvcommand.exe" or pid in before:
            continue
        try:
            if datetime.datetime.strptime(created, "%Y-%m-%dT%H:%M:%S.%f") < t_start - datetime.timedelta(seconds=2):
                continue
        except ValueError:
            continue
        pids.append(pid)
    return _kill(sorted(pids))


# --------------------------------------------------------------------------- one-job-at-a-time lock
class GlobalLock:
    def __init__(self, name, wait_s):
        self.name, self.wait_s, self.h = name, wait_s, None

    def __enter__(self):
        k32 = ctypes.windll.kernel32
        k32.CreateMutexW.restype = ctypes.c_void_p
        self.h = k32.CreateMutexW(None, False, self.name)
        if not self.h:
            return self                                   # cannot create: run unlocked
        r = k32.WaitForSingleObject(ctypes.c_void_p(self.h), int(self.wait_s * 1000))
        if r not in (0, 0x80):                            # WAIT_OBJECT_0 / WAIT_ABANDONED
            k32.CloseHandle(ctypes.c_void_p(self.h))
            self.h = None
            raise TimeoutError(f"another cv_check run holds {self.name} for > {self.wait_s:.0f} s")
        return self

    def __exit__(self, *exc):
        if self.h:
            ctypes.windll.kernel32.ReleaseMutex(ctypes.c_void_p(self.h))
            ctypes.windll.kernel32.CloseHandle(ctypes.c_void_p(self.h))
        return False


# --------------------------------------------------------------------------- COM engine
def com_text(e):
    """Readable text of a pywintypes.com_error / any exception."""
    try:
        parts = [str(a) for a in e.args if a and not isinstance(a, tuple)]
        for a in e.args:
            if isinstance(a, tuple):
                parts += [str(x) for x in a if isinstance(x, str) and x]
        return " | ".join(parts) or repr(e)
    except Exception:
        return repr(e)


class Engine:
    """CODE V COM session; every Command() is recorded as (section, command, output)."""

    def __init__(self, progid, workdir):
        self.progid, self.workdir = progid, workdir
        self.cv, self.version = None, ""
        self.transcript = []

    def start(self):
        import win32com.client
        self.cv = win32com.client.Dispatch(self.progid)
        self.cv.SetStartingDirectory(self.workdir)
        self.cv.StartCodeV()
        try:
            self.version = str(self.cv.GetCodeVVersion())
        except Exception as e:
            self.version = "unknown (%s)" % com_text(e)

    def cmd(self, text, section):
        out = self.cv.Command(text)
        out = "" if out is None else str(out)
        self.transcript.append((section, text, out))
        return out

    def eva(self, expr, section="setup"):
        m = NUM_RE.search(self.cmd(f"EVA {expr}", section) or "")
        return float(m.group(1).replace("D", "E").replace("d", "e")) if m else None

    def stop(self):
        if self.cv is not None:
            try:
                self.cv.StopCodeV()
            finally:
                self.cv = None


def run_check(eng, st, lens_name, macro_name, vars_mode):
    """The command sequence (runs in the worker thread). Fills st (shared dict)."""
    eng.start()
    st["engine_version"] = eng.version
    st["stage"] = "lens"
    if lens_name.lower().endswith(".seq"):
        if is_legacy(eng.version):
            path = os.path.join(eng.workdir, lens_name)
            new, notes = convert_115(read_text(path))
            write_text(path, new)
            st["lens_notes"] += notes
        eng.cmd(f'IN "{lens_name}"', "load")
    else:
        eng.cmd(f'RES "{lens_name}"', "load")
    load_out = eng.transcript[-1][2]
    nsurf = eng.eva("(NUM S)")
    st["num_s"] = int(nsurf) if nsurf else 0
    if not nsurf or nsurf < 2 or LOAD_FAIL_RE.search(load_out):
        st["lens_failed"] = True
        return
    sto = eng.eva("(STO)")
    st["stop"] = int(sto) if sto else None
    if vars_mode == "auto":
        st["stage"] = "vars"
        vs = []
        for k in range(1, int(nsurf)):
            if st["stop"] is not None and k == st["stop"]:
                continue
            c = eng.eva(f"(CUY S{k})")
            if c is not None and abs(c) > 1e-12:
                vs.append(k)
        if vs:
            eng.cmd("; ".join(f"CCY S{k} 0" for k in vs), "vars")
        st["vars"] = vs
    st["stage"] = "macro"
    t0 = time.time()
    eng.cmd(f'IN "{macro_name}"', "macro")
    st["macro_seconds"] = round(time.time() - t0, 1)
    st["stage"] = "done"


def worker(progid, workdir, st, lens_name, macro_name, vars_mode, eng_box):
    import pythoncom
    pythoncom.CoInitialize()
    eng = Engine(progid, workdir)
    eng_box.append(eng)
    try:
        run_check(eng, st, lens_name, macro_name, vars_mode)
    except Exception as e:
        st["exception"] = com_text(e)
    finally:
        try:
            eng.stop()
        except Exception as e:
            st["stop_error"] = com_text(e)
        try:
            pythoncom.CoUninitialize()
        except Exception:
            pass
        st["finished"] = True


# --------------------------------------------------------------------------- output analysis
AUT_SUMMARY_RE = re.compile(r"ERR(OR)?\.?\s*F(UNCTION|UNC|\.)|ERROR FUNCTION|MANUFACTURING ERRORS?", re.I)


def analyse(transcript, sections):
    """Return (errors, warnings) found in the given sections, each with +-CTX lines of context."""
    errors, warnings = [], []
    for idx, (sec, command, out) in enumerate(transcript):
        if sec not in sections:
            continue
        lines = out.replace("\r\n", "\n").replace("\r", "\n").split("\n")
        last_echo = ""
        for i, ln in enumerate(lines):
            if ECHO_RE.match(ln):
                last_echo = ln.strip()
                continue                             # the command text itself, not a message
            is_err = bool(ERR_RE.search(ln))
            if is_err and AUT_SUMMARY_RE.search(ln) and not re.search(r"\*\*\*|Error:|ERROR:|错误", ln):
                is_err = False                       # AUT "ERROR FUNCTION" column header or TOR table heading ("MANUFACTURING ERROR"), not a message
            is_warn = bool(WARN_RE.search(ln)) and not is_err
            if not (is_err or is_warn):
                continue
            item = {"section": sec, "command": command, "line": i + 1, "text": ln.rstrip(), "after": last_echo,
                    "context": "\n".join(x.rstrip() for x in lines[max(0, i - CTX): i + CTX + 1])}
            (errors if is_err else warnings).append(item)
    return errors, warnings


def tail_lines(text, n):
    lines = [x.rstrip() for x in text.replace("\r\n", "\n").split("\n")]
    while lines and not lines[-1]:
        lines.pop()
    return lines[-n:]


def show(items, title, context=True):
    log(f"=== {title} ({len(items)}) ===")
    last_ctx = None
    for it in items:
        log(f"[{it['section']}] output line {it['line']}: {it['text'].strip()}"
            + (f"   <- after '{it['after'][:70]}'" if it.get("after") else ""))
        if context and it["context"] != last_ctx:
            for c in it["context"].split("\n"):
                log("    | " + c)
        last_ctx = it["context"]


# --------------------------------------------------------------------------- main
def main(argv=None):
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(errors="replace")
        except Exception:
            pass
    ap = argparse.ArgumentParser(description="CODE V optimization-macro load/syntax check (1 AUT cycle, COM).")
    ap.add_argument("--project", required=True, help="folder with the main macro and helper .SEQ files")
    ap.add_argument("--macro", required=True, help="main macro file name inside --project")
    ap.add_argument("--lens", required=True, help="test lens .seq or .len")
    ap.add_argument("--vars", choices=["auto", "none"], default="auto",
                    help="auto (default): curvature variables on S1..S(NUM S)-1 except stop and flat surfaces")
    ap.add_argument("--progid", default="CodeV.Command", help="COM ProgID (CodeV.Command / CodeV.Command.2026)")
    ap.add_argument("--timeout", type=float, default=180, help="overall time limit in seconds (default 180)")
    ap.add_argument("--start-timeout", type=float, default=60,
                    help="StartCodeV time limit in seconds (default 60); a hang here usually means no license")
    ap.add_argument("--keep", action="store_true", help="keep the work dir")
    ap.add_argument("--json", help="write a JSON report here")
    ap.add_argument("--log", help="also save the full CODE V transcript here")
    ap.add_argument("--workroot", default=WORK_ROOT, help=argparse.SUPPRESS)
    a = ap.parse_args(argv)

    t_start = datetime.datetime.now()
    report = {"verdict": "ERROR", "errors": [], "warnings": [], "engine_version": "", "workdir": "",
              "reason": "", "patches": [], "notes": [], "setup_messages": []}

    def finish(code):
        if a.json:
            with open(a.json, "w", encoding="utf-8") as f:
                json.dump(report, f, ensure_ascii=False, indent=1)
        log(f"VERDICT: {report['verdict']}" + (f"  ({report['reason']})" if report["reason"] else ""))
        return code

    # ---- inputs
    project = os.path.abspath(a.project)
    lens_src = os.path.abspath(a.lens)
    if not os.path.isdir(project):
        report["reason"] = "project folder not found: " + project
        return finish(2)
    files = {f.lower(): f for f in os.listdir(project) if os.path.isfile(os.path.join(project, f))}
    macro_real = files.get(os.path.basename(a.macro).lower())
    if not macro_real:
        report["reason"] = f"macro {a.macro} not found in {project}"
        return finish(2)
    if not os.path.isfile(lens_src) or os.path.splitext(lens_src)[1].lower() not in (".seq", ".len"):
        report["reason"] = "lens must be an existing .seq or .len file: " + lens_src
        return finish(2)
    bad = check_path_segments(a.workroot)
    if bad:
        report["reason"] = bad
        return finish(2)

    # ---- work dir + copies
    workdir = os.path.join(a.workroot, "k_" + uuid.uuid4().hex[:6])
    os.makedirs(workdir)
    report["workdir"] = workdir
    seqs = [f for f in files.values() if f.lower().endswith(".seq")]
    for f in seqs:
        shutil.copy2(os.path.join(project, f), os.path.join(workdir, f))
        if not f.isascii():
            report["notes"].append(f"helper file name is not ASCII: {f}")
    macro_name = macro_real
    if not safe_name(macro_real):
        macro_name = "chkmacro.seq"
        os.replace(os.path.join(workdir, macro_real), os.path.join(workdir, macro_name))
        report["notes"].append(f"macro copied as {macro_name} (name not CODE V-safe)")
    lens_base = os.path.basename(lens_src)
    lens_name = lens_base if safe_name(lens_base) else "chklens" + os.path.splitext(lens_base)[1].lower()
    if lens_name.lower() == macro_name.lower():
        lens_name = "chklens" + os.path.splitext(lens_base)[1].lower()
    shutil.copy2(lens_src, os.path.join(workdir, lens_name))
    if lens_name != lens_base:
        report["notes"].append(f"lens copied as {lens_name} (name not CODE V-safe)")

    mpath = os.path.join(workdir, macro_name)
    new, changes, notes = patch_macro(read_text(mpath))
    write_text(mpath, new)
    report["patches"], report["notes"] = changes, report["notes"] + notes

    log(f"cv_check  project={project}  macro={macro_real}  lens={lens_src}")
    log(f"workdir   {workdir}  ({len(seqs)} .seq copied)")
    for c in changes:
        log("patch     " + c)
    if not changes:
        log("patch     (no cycle settings changed)")

    # ---- run CODE V (worker thread + watchdog)
    st = {"lens_notes": [], "vars": [], "finished": False, "stage": "start", "lens_failed": False}
    eng_box = []
    code = 2
    timed_out = start_hung = False
    before = {}
    try:
        with GlobalLock(MUTEX_NAME, wait_s=a.timeout):
            before = cv_procs()
            others = [p for p, (n, c, _) in before.items() if n == "codevm.exe" and is_com_engine(c)]
            if others:
                log(f"note      other COM CODE V engine(s) already running: {others} (not touched)")
            th = threading.Thread(target=worker, daemon=True,
                                  args=(a.progid, workdir, st, lens_name, macro_name, a.vars, eng_box))
            th.start()
            t_run = time.time()
            while th.is_alive():
                th.join(0.5)
                if st["stage"] == "start" and time.time() - t_run > a.start_timeout:
                    start_hung = True
                    break
                if time.time() - t_run > a.timeout:
                    break
            if th.is_alive():
                timed_out = True
                if start_hung:
                    log(f"TIMEOUT   CODE V did not start within {a.start_timeout:.0f} s ({a.progid})")
                else:
                    log(f"TIMEOUT   no result after {a.timeout:.0f} s (stage: {st['stage']}) -- stopping this run's engine")
                killed, refused, _ = reap(before, workdir, t_start, grace=0)
                if killed:
                    log(f"reap      terminated codevm.exe {killed}")
                if refused:
                    log(f"reap      could not terminate codevm.exe {refused} -- end it in Task Manager")
                th.join(5)
                if th.is_alive():
                    # Command()/StartCodeV() still blocked inside the COM server (no engine, e.g. waiting for a
                    # license, or its engine was just killed): end the cvcommand.exe that THIS run launched --
                    # it is useless now and keeps the work dir locked. Pre-existing servers are never touched.
                    k2, r2 = reap_launchers(before, t_start)
                    if k2:
                        log(f"reap      terminated stuck COM server cvcommand.exe {k2} (launched by this run)")
                    if r2:
                        log(f"reap      could not terminate cvcommand.exe {r2}")
                    th.join(20)
            if not timed_out or st.get("finished"):
                killed, refused, foreign = reap(before, workdir, t_start)
                if killed:
                    log(f"reap      lingering engine(s) terminated: {killed}")
                if refused:
                    log(f"reap      lingering engine(s) could not be terminated: {refused}")
                if foreign:
                    log(f"note      new -com engine(s) not from this run, not touched: {foreign}")
    except TimeoutError as e:
        report["reason"] = str(e)
        return finish(2)
    except KeyboardInterrupt:
        killed, refused, _ = reap(before, workdir, t_start, grace=0)
        report["reason"] = f"interrupted; terminated {killed}, refused {refused}"
        return finish(2)

    eng = eng_box[0] if eng_box else None
    transcript = eng.transcript if eng else []
    report["engine_version"] = st.get("engine_version", "")
    log(f"engine    {report['engine_version'] or '-'}  ({a.progid})")

    # transcript file
    tpath = os.path.join(workdir, "transcript.txt")
    with open(tpath, "w", encoding="utf-8", errors="replace") as f:
        for sec, command, out in transcript:
            f.write(f"===== [{sec}] {command}\n{out}\n")
    if a.log:
        shutil.copyfile(tpath, a.log)

    if start_hung:
        report["reason"] = (f"CODE V ({a.progid}) did not start within {a.start_timeout:.0f} s -- most likely "
                            "NO LICENSE (license server down); try another --progid")
        code = 2
    elif timed_out:
        report["reason"] = f"timeout after {a.timeout:.0f} s at stage {st['stage']}"
        code = 2
    elif "exception" in st and st.get("stage") == "start":
        msg = st["exception"]
        lic = re.search(r"licen", msg, re.I)
        report["reason"] = ("CODE V LICENSE failure: " if lic else "CODE V could not start: ") + msg
        if not lic and re.search(r"Invalid class string|not registered|类", msg, re.I):
            report["reason"] = f"ProgID {a.progid} is not registered: " + msg
        code = 2
    elif "exception" in st:
        report["reason"] = f"COM error at stage {st['stage']}: {st['exception']}"
        code = 2
    else:
        setup_err, setup_warn = analyse(transcript, {"load", "vars"})
        report["setup_messages"] = setup_err + setup_warn
        for n in st["lens_notes"]:
            log("lens      11.5 filter: " + n)
        if st["lens_failed"]:
            show(sorted(setup_err + setup_warn, key=lambda x: x["line"]), "lens load messages")
            report["reason"] = f"lens {lens_name} not loaded (NUM S = {st.get('num_s')})"
            code = 2
        else:
            log(f"lens      {lens_name}: {st['num_s']} surfaces, stop S{st.get('stop')}")
            if a.vars == "auto":
                vs = st["vars"]
                log(f"vars      {len(vs)} curvature variables: " + (" ".join(f"S{k}" for k in vs) or "none"))
            if setup_err or setup_warn:
                show(sorted(setup_err + setup_warn, key=lambda x: x["line"]), "lens/vars messages (not counted in verdict)",
                     context=False)
            errors, warnings = analyse(transcript, {"macro"})
            report["errors"], report["warnings"] = errors, warnings
            macro_out = next((o for s, _, o in transcript if s == "macro"), "")
            if len(macro_out) >= 250000:
                report["notes"].append(f"macro output {len(macro_out)} chars -- may be truncated (~256k cap)")
            if warnings:
                show(warnings, "warnings")
            if errors:
                show(errors, "errors")
            log(f"=== macro output tail (last {TAIL} lines, {st.get('macro_seconds', '?')} s) ===")
            for ln in tail_lines(macro_out, TAIL):
                log("    " + ln)
            m = list(AUT_DONE_RE.finditer(macro_out))
            report["aut_status"] = m[-1].group(0).strip() if m else ""
            log("AUT       " + (report["aut_status"] or "no AUT cycle / completion message in the output"))
            expects_aut = bool(re.search(r"(?im)(?:^|;)[ \t]*AUT\b", read_text(mpath)))
            report["verdict"] = "FAIL" if errors else "PASS"
            code = 1 if errors else 0
            if not errors and expects_aut and not m:
                report["verdict"], code = "FAIL", 1
                report["reason"] = "macro contains AUT but no AUT cycle ran"
    report["lens"] = {"file": lens_name, "num_s": st.get("num_s"), "stop": st.get("stop"), "vars": st["vars"],
                      "notes": st["lens_notes"]}
    report["macro_seconds"] = st.get("macro_seconds")
    if is_legacy(report["engine_version"]):
        report["notes"] += legacy_syntax_notes(workdir, [f for f in os.listdir(workdir)
                                                         if f.lower().endswith(".seq") and f != lens_name])
    for n in report["notes"]:
        log("note      " + n)
    if st.get("stop_error"):
        log("note      StopCodeV: " + st["stop_error"])

    # ---- cleanup
    if a.keep:
        log(f"kept      {workdir}")
    else:
        for _ in range(5):
            try:
                shutil.rmtree(workdir)
                break
            except OSError:
                time.sleep(1)
        else:
            log(f"note      could not delete {workdir} (engine still holding it?)")
    rc = finish(code)
    if timed_out and not st.get("finished"):
        sys.stdout.flush()
        os._exit(rc)                     # worker thread is stuck inside COM; do not wait for it
    return rc


if __name__ == "__main__":
    sys.exit(main())
