# tools

## cv_check.py — 优化宏的语法 / 加载检查（CODE V COM，只跑 1 个循环）

```
python tools\cv_check.py --project <宏文件夹> --macro <主宏.seq> --lens <镜头.seq|.len> [--vars auto|none]
                         [--progid CodeV.Command] [--timeout 180] [--start-timeout 60] [--keep] [--json r.json] [--log t.txt]
```

- 把文件夹里的 `*.seq/*.SEQ` 和镜头复制到 `E:\claude_cache\cvcheck\k_<id>\`，副本里把 `^ncyc`/`^mnc` 和字面量 `MXC`/`MNC` 改成 1，读镜头 → 设曲率变量（`--vars auto`）→ `IN` 主宏，然后在输出里找错误。原文件不动。
- 退出码 0 = PASS，1 = FAIL（有 Error / Sequence aborted / Abnormal AUTO Completion，或宏里有 AUT 却没跑循环），2 = 没检查成（许可证、镜头读不进、超时）。
- 每条错误附带它前面回显的那条命令（`AUT> DIY F10 Z1 < 0.03`），用来区分「宏写错」和「测试镜头的面号 / 视场号对不上」。

坑：
- CODE V 把带引号路径里的 `\a \b \f \n \r \t \v` 当转义：工作目录各级不以这些字母开头，命令里只写文件名（SetStartingDirectory）。
- `CodeV.Command` 现在是 11.5；`CodeV.Command.2026` 没许可证时 StartCodeV 卡死，超过 `--start-timeout` 判为许可证失败。
- 11.5：镜头副本自动去掉 DOR/GDP、超 8 字符私有玻璃名改 PG01…；2026 存的 `.len` 读不了（用 `.seq`）；`(IND Sk ABS)` 是 2026 语法，11.5 报 "Right parenthesis expected"。
- 只结束本次新起、命令行带 ` -com ` 的 codevm.exe（卡住时再加本次新起的 cvcommand.exe）；用户的 CODE V 界面绝不碰。同一时间只跑一个（全局互斥量）。
- 只依赖 pywin32；Python 用 `E:\Python\python.exe`。
