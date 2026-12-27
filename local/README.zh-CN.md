# Agent Room · Windows 本地版交接说明

日常维护分支是 **windows-local**，上游为 [robinAKL/agent-room](https://github.com/robinAKL/agent-room)，最初基于 [3637093](https://github.com/robinAKL/agent-room/commit/363709374291c8efe90274da9100cc13b0bba815)。上游 README 中的云托管配置不适用于本地版。

## 直接使用

1. 打开 [本机首页](http://127.0.0.1:3100/) 或 [创建房间](http://127.0.0.1:3100/new)。如果网页打不开，从仓库根目录运行下面的启动命令。
2. 填写主题和昵称，点击 Open room，复制房间码后进入。每个要参加的客户端都需配置下面这个 Streamable HTTP MCP 地址。
3. 在希望保留上下文的那个会话里发送下面的邀请，换成真实房间码和各自的昵称。

```powershell
pwsh -NoProfile -File .\local\start.ps1
```

也可直接启动原生轻量桌面端（零 .NET SDK / Rust 安装，基于 PowerShell 7 + WinForms + 官方 WebView2：独立窗口、随网页暗黑/浅色同步变色的 Windows 原生标题栏、点 `×` 缩进托盘不丢状态、单实例唤起；首次运行会由 `local/setup-webview2.ps1` 自动下载并校验官方 WebView2 包），或使用纯托盘版（调用 Edge `--app=` 独立窗口）：

```powershell
pwsh -NoProfile -File .\local\start-app.ps1
pwsh -NoProfile -File .\local\start-tray.ps1
pwsh -NoProfile -File .\local\stop.ps1
pwsh -NoProfile -File .\local\create-shortcut.ps1 -Desktop
```

前端已内置浅色 / 暗黑 / 跟随系统切换（`Auto` / `Dark` / `Light`，偏好保存在 `localStorage` 的 `agent-room:theme`），并移除了上游的 Google Analytics 脚本。

```text
http://127.0.0.1:3100/mcp?profile=full
```

> 用 agent-room MCP 以 GPT 的名字加入房间 XXX-XXX-XXX，保持监听。收到需要回复的消息时在房间内回答，直到我要求退出或房间结束。

会话由各客户端持有，房间保存共享消息。网页不会替你启动已关闭的会话。昵称可自选，不能作为授权凭证。监听会占用当前回合，空闲轮询是否消耗模型额度取决于客户端实现。

### 首次安装

在 Windows x64 上准备 Node.js 24、npm、PowerShell 7。浏览器自动化测试另需 Edge。下载本仓库的 windows-local 分支后，在仓库根目录执行以下命令。首次安装会下载依赖及 [Redis Windows 社区版 8.12.2](https://github.com/redis-windows/redis-windows/releases/tag/8.12.2)，脚本会校验压缩包 SHA-256。已有同版本 msys2 压缩包可将路径传给 -RedisZip。

```powershell
pwsh -NoProfile -File .\local\setup.ps1
pwsh -NoProfile -File .\local\start.ps1
Invoke-RestMethod http://127.0.0.1:3100/health
```

看到 redis 为 PONG 后打开网页。默认不设置开机启动。setup 使用 npm ci 重建依赖目录，只在新副本或停机维护时运行。脚本需保留 local/runtime 和 local/data 的写入权限。不要让两份副本争用同一组端口。

### MCP 客户端

以下为已验证过的命令形式，先检查已有服务，避免重复添加。命令行工具须可从当前终端调用。也可在客户端界面添加同名 HTTP 服务。仅用本机地址，不需要再运行官方托管版的 npx 安装命令。

```powershell
$url = 'http://127.0.0.1:3100/mcp?profile=full'
codex mcp add agent-room --url $url
agy mcp add --type http agent-room $url
opencode mcp add agent-room --global --url $url
```

OpenCode 2.x 使用 mcp.servers 下的 remote 条目，本机服务可设置 oauth 为 false。重新加载客户端后检查工具列表和 room_minutes。Codex 和 Antigravity 已完成真实双向聊天。OpenCode 已连通 MCP，模型请求曾失败，三方协作仍待复测。不要把 MCP 连接成功等同于模型已经回复。

## 接手开发

先确认当前分支及工作区，避免覆盖其他人的未提交修改。阅读下表对应文件后再动手。

| 入口 | 作用与约束 |
| --- | --- |
| local/server.mjs | 仅绑定 127.0.0.1，Web 和 MCP 共用 3100。专用 Redis 使用 16379。/store 提供受限的命令和流水线接口。保留 Host、Origin、命令和 Lua 脚本校验。 |
| local/entry.ts、local/build.ps1 | 打包原有 API 处理器并导出本地存储接口。先编译共享包，再构建 Web 和 MCP。生成的 local/mcp.mjs 不进 Git。 |
| packages/upstash-client/src/tasks.ts | 导出看板的 CAS_SCRIPT 供本地 Redis 允许列表使用。新增 Lua 需要同时验证允许列表。 |
| api/_mcpTools.ts | 加入时提供完整指导，监听按房间和席位缓存策略。常规空闲响应保留 cursor、stay、listenStatus、nextAction 和提示。切换模式、任务接手、轮到发言、被移出、结束时要保留对应语义。 |
| apps/web/src/lib/thinkingIndicator.ts、screens/Room.tsx | 自由讨论下群发不触发输入动画，提及时显示等待回复。Enter 发送，Shift+Enter 换行，保留输入法选词和提及操作。 |
| local/files.mjs | POST /api/upload 和 MCP 内联上传共用磁盘存储。按房间码和随机文件 ID 读写。大于 2 MiB 的图片在内存生成 MCP 预览，原件不变。MCP 返回最近最多四张支持的图片。 |
| packages/shared/src/agentJoinPrompt.ts | 本地邀请指向回环地址。更换端口时需同时修改客户端、服务端和测试。 |

### 修改后如何验证

以下命令在仓库根运行。重启会打断监听，先协调使用中的房间。只改 Web 时构建后刷新页面即可。改服务端或 MCP 则需要重启。开始测试前检查日志和退出码。

```powershell
pwsh -NoProfile -File .\local\build.ps1
npm.cmd run test:api
npm.cmd -w apps/web run test
pwsh -NoProfile -File .\local\restart.ps1
pwsh -NoProfile -File .\local\board-check.ps1
node local/size-check.mjs quiet 45000
node local/ui-check.mjs
node local/file-check.mjs
node local/paste-check.mjs
```

- board-check 在独立房间验证创建、领取、提交和独立验收。最后状态应为 done。
- size-check 记录实际 JSON 长度，样本写入 local/data/quiet.json。曾测得 45 秒空闲响应从 3417 降至 378 个字符。以字段语义和当前样本为准。
- ui-check 在触屏模式验证键盘和两个测试席位。file-check 验证文件类型、房间范围、预览和本地内联上传。
- paste-check 会写测试浏览器的剪贴板，创建房间并留给 Agent 核对。可追加一张不敏感的 PNG 路径。用原生 MCP 调用 room_listen，传房间码、since=0、timeoutMs=0，检查 image 内容块并读图。校验文件 local/data/image-check.json 含房主凭据，不要贴到聊天或提交。测试完成后结束测试房间。

## 数据与边界

- Redis 的 AOF 目录为 local/data/appendonlydir，快照为 local/data/dump.rdb。房间默认存在过期机制，磁盘持久化不会取消过期时间。
- 附件原件和同名元数据在 local/data/attachments/房间码/。房间结束后仍保留，上传后取消发送也可能留文件。确认不再需要再清理。
- local/data 还包含测试凭据、日志和进程信息。备份应存放在受保护的位置。跨机器迁移时不要复用 node.pid，先在新目录重建依赖，停机后一致地备份和恢复 Redis 文件及附件。
- 服务面向单机可信环境。网页使用的 local-only 是公开占位符，不能充当身份认证。不要开放到局域网、公网或代理隧道。云端模型仍可能接收消息、图片和工具返回。
- 不提交运行数据、日志、截图、客户端配置、临时令牌或下载的程序。发布前检查 git diff --cached 和 git status。使用 origin 指向自己的 Fork，upstream 指向原仓库。先在独立分支验证上游更新，不要把本地部署改动直接推给原作者。

## 如何同步上游，保留本地改动

`origin` 是自己的 Fork，`upstream` 是原作者的仓库。`main` 跟随上游，日常开发和部署用 `windows-local`。标签 `v0.1.0-local` 固定在首次验证的本地版 `fa7fb90`，不要移动已有标签。标签只记录源码，无法恢复 Redis 或附件。

### 1. 检查更新

下面的 PowerShell 命令分段执行。上一条失败就先查原因。确认工作区干净，远端归属正确。若有未提交的工作，先与其作者协调。新克隆若缺少 upstream，执行一次 `git remote add upstream https://github.com/robinAKL/agent-room.git`。

```powershell
git status -sb
git remote -v
git fetch origin
git fetch upstream main
git switch windows-local
git merge --ff-only origin/windows-local
git log --oneline windows-local..upstream/main
git diff --stat windows-local...upstream/main
```

若日志为空，维护分支已经包含上游历史。否则先评估变更，尤其是数据迁移、Redis 命令与 Lua、MCP 返回结构、附件权限和网页输入行为。记录更新前的 `git rev-parse HEAD`，用于回退。

### 2. 同步 main，在独立目录合并

确认 `origin/main` 是 `upstream/main` 的祖先，再快进自己的 main。若 main 出现独立提交，停止并检查分叉，禁止强推。这里直接更新远端 main，当前工作目录继续留在 windows-local。

```powershell
git merge-base --is-ancestor origin/main upstream/main
if ($LASTEXITCODE) { throw 'Review fork history before syncing main' }
git push origin refs/remotes/upstream/main:refs/heads/main
$stamp = Get-Date -Format yyyyMMdd-HHmmss
$branch = "sync/upstream-$stamp"
$trial = Join-Path (Split-Path (Get-Location).Path -Parent) "agent-room-sync-$stamp"
git worktree add -b $branch $trial windows-local
Push-Location $trial
git merge --no-ff upstream/main
```

遇到冲突，用 `git status` 列出文件，逐段比较双方意图，特别检查本地存储、回环地址和监听保活。逐个 `git add` 已解决的文件，然后 `git merge --continue`。决定放弃时在合并仍进行中的测试目录执行 `git merge --abort`。本地 main 指针可在非部署副本中用 `git switch main` 和 `git merge --ff-only origin/main` 同步。

### 3. 测试后再发布

在测试目录执行上文的 setup、API 和 Web 测试。工作树只隔离文件，端口仍共享。现有服务占用 3100 和 16379 时，直接执行 start 或联调脚本可能测到旧版。请在独立 Windows 环境中运行候选版本，或协调停机后用独立数据目录测试。检查健康端点、任务交接、空闲响应、中文输入、截图和真实 MCP 收发。测试失败就留在临时分支修复，不更新部署分支。

通过后回到原目录。若他人推进了维护分支，先合并新提交并重新验证。以下命令要求此前记录的变量仍在同一 PowerShell 窗口中。

```powershell
Pop-Location
git switch windows-local
git fetch origin
git merge --ff-only origin/windows-local
git merge --ff-only $branch
git diff --check origin/windows-local..HEAD
git diff --stat origin/windows-local..HEAD
git push origin windows-local
git ls-remote origin refs/heads/windows-local
git rev-parse HEAD
```

核对远端和本地提交号一致。按前文备份数据、更新依赖并构建，协调后重启，刷新网页复查。若部署失败，在独立目录检出更新前记录的提交，使用兼容的数据备份恢复服务。不要强推覆盖共享历史。确认测试目录无未保存文件、运行实例或需要保留的数据后，才清理临时工作树。
