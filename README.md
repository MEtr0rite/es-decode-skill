# Endstep Replay · 万智牌录像解码与复盘

将 Endstep 的 `.esreplay` 录像整理为逐回合记录、可查询的决策数据和离线回放页。作为 Codex Skill 使用时，Agent 会先交付记录，再询问是否需要 AI 复盘。已经指定复盘范围时会直接按要求执行。

## 安装

需要 Node.js 22 或更高版本，无需安装 npm 依赖。把仓库克隆为个人 Skills 目录中的 `endstep-replay` 文件夹。

```sh
git clone https://github.com/MEtr0rite/es-decode-skill.git "$HOME/.codex/skills/endstep-replay"
```

如果自定义了 CODEX_HOME，请改用该目录下的 skills 文件夹。新开对话，附上录像，或输入以下请求。

> 用 $endstep-replay 整理这份录像，先给我逐回合记录。

> 只复盘第二局。先看当时能获得的信息，再比较实际打法和替代路线。

## 独立运行

在仓库根目录执行以下命令。将路径换成自己的录像文件。

```sh
node scripts/run.cjs "match.esreplay" "EndstepResults"
```

每次运行会在输出目录下创建独立子目录，路径显示在终端的 Output 行。脚本只在本地解码，AI 复盘由 Agent 在用户选择后完成。

| 文件 | 内容 |
| --- | --- |
| summary.json | 玩家、比分、回合数、提示版本异常 |
| turns.md | 按局和回合整理的时间线 |
| turns.jsonl | 各回合首末状态和重点事件 |
| decisions.jsonl | 客户端请求、操作前局面、候选项和实际选择 |
| replay.html | 可直接在浏览器打开的离线回放 |
| replay.jsonl | 解码后的完整记录 |

### 盲评单次选择

从 turns.md 找到决策编号。以下示例中的 G1T12L819 表示第一局第 12 回合、原始记录第 819 行。请换成实际编号和输出路径。

```sh
node scripts/query.cjs "结果目录/decisions.jsonl" G1T12L819
node scripts/query.cjs "结果目录/decisions.jsonl" G1T12L819 --reveal
```

第一条隐藏当前选择，第二条显示选择。T0 表示起手。操作请求可能只是付费、让过或撤销，需要结合后续事件确认是否结算。aligned 为 false 时应回查提示和事件。

## 支持范围与隐私

目前按 Endstep v1 双人录像实现，入口解压上限为 128 MiB。录像由 gzip 压缩的 JSON Lines 组成，解码器用 key 快照和 diff 增量还原客户端可见状态。没有记录的隐藏手牌无法恢复。

生成的 HTML 内嵌完整录像，其他输出也可能含有玩家名、手牌及牌库信息。请勿把私人录像或输出提交到公开仓库。使用 AI 复盘时，请按所用 Agent 的数据处理方式决定是否分享对局信息。
