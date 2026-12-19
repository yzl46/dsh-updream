# dsh-updream

> [English](./README.en.md) | 简体中文

> 一个面向 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai) 的**多平台积分聚合 + 全模态创作**插件：既把 [Updream](https://www.updream.cn/) 的图片 / 视频 / 文本 / 语音 / 音乐生成交给模型调用，也把 Updream、DeepSeek、豆包 / 火山方舟、任意 CLI 或 HTTP 服务的余额统一收进右下角的「Updream 娘」桌宠挂件。**接入新平台不用改代码，改配置即可。**

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![version](https://img.shields.io/badge/version-0.2.0-green.svg)](./package.json)
[![platform](https://img.shields.io/badge/platform-DSH%20%3E%3D0.2.0--rc.1%20%3C0.3.0-lightgrey.svg)](./package.json)

一个插件，四件事：

1. **全模态创作**——向模型暴露 `updream` 命令，图片 / 视频 / 文本 / 语音 / 音乐生成，以及项目、画布、素材管理，输出稳定 JSON。
2. **技能**——自动注册 `updream-cli` 技能，让模型知道每个子命令怎么用、有哪些坑（幂等键、超时、计费等）。
3. **多平台积分聚合**——**不止 Updream**：内置 Updream、DeepSeek、豆包（火山方舟）等 provider，任何 CLI 或 HTTP 余额接口都能挂进来，挂件同时显示各平台余额、今日已用与最近消耗。
4. **桌宠挂件**——浏览器右下角的 Updream 娘，生成完成后自动弹出「-N 积分」气泡，可拖拽、可播放音效 / 歌单 / MV / 歌词。

> **能力边界**：生成工具当前对接 Updream CLI；多平台 provider 负责**余额查询与消耗展示**。两者分工明确—— Updream 负责"创作"，provider 体系负责"看清各平台还有多少额度"。

---

## 目录

- [特性一览](#特性一览)
- [支持的平台](#支持的平台)
- [快速开始](#快速开始)
  - [1. 安装插件](#1-安装插件)
  - [2. 安装 Updream CLI](#2-安装-updream-cli)
  - [3. 配置 API Key](#3-配置-api-key)
- [给模型用的工具](#给模型用的工具)
- [常用调用示例](#常用调用示例)
- [积分挂件与桌宠](#积分挂件与桌宠)
- [设置面板](#设置面板)
  - [总览 / 账号 / CLI / 平台](#总览--账号--cli--平台)
  - [生成设置与积分上限](#生成设置与积分上限)
  - [聊天框旁的生成模型选择器](#聊天框旁的生成模型选择器)
  - [桌宠：音效、歌单、MV、歌词](#桌宠音效歌单mv歌词)
- [价格表与积分估算](#价格表与积分估算)
- [接入其它平台（无需改代码）](#接入其它平台无需改代码)
- [安全设计](#安全设计)
- [配置参考](#配置参考)
- [已知限制](#已知限制)
- [开发](#开发)
- [目录结构](#目录结构)
- [许可证](#许可证)

---

## 特性一览

| 分类 | 能力 |
|---|---|
| 🎨 全模态生成 | 图片 / 视频 / 文本 / 语音 / 音乐，项目与画布节点管理、素材上传下载 |
| 🤖 Agent 友好 | 2 个工具 + 1 个自动注册技能，稳定 JSON 输出，把 CLI 的坑写进技能说明 |
| 💰 积分可视化 | 多平台余额快照、最近消耗记录、生成完成自动记账气泡 |
| 🖥️ 桌面挂件 | Updream 娘桌宠：可拖拽、点击音效、歌单、MV 小窗、歌词、闲聊提示 |
| ⚙️ 面板内配置 | 登录、一键安装 CLI、默认模型与参数、单次积分上限、无价格表策略 |
| 🔌 可插拔平台 | `cli` / `http` / `deepseekAccount` / `command` 四种 provider，改配置即可接入 |
| 🔐 凭据安全 | Key 存 DSH credentials 服务，不落文件、不进对话与日志；路由信任栅栏 fail-closed |

---

## 支持的平台

这个插件**不是只能接 Updream**。挂件背后的 provider 体系是通用的：任何「能查到余额」的服务——不管是命令行、HTTP 接口还是 DSH 自带账号——都能作为一个平台接进来，在挂件里统一显示余额和消耗。

### 开箱即用的 provider

`cordis.patch.yml` 默认内置以下平台（后三个默认关闭，填好凭据后开启即可）：

| 平台 | id | kind | 余额来源 | 默认 |
|---|---|---|---|---|
| **Updream** | `updream` | `cli` | `updream auth status` 的积分余额 | ✅ 开启 |
| **DeepSeek** | `deepseek` | `deepseekAccount` | DSH 自带账号服务 | ⚪ 关闭 |
| **豆包 / Seed（火山方舟）** | `seed-ark` | `http` | 火山方舟配额接口 | ⚪ 关闭 |
| **OtherCLI**（示例） | `othercli` | `cli` | 任意输出 JSON 的 CLI | ⚪ 关闭 |

### 四种接入方式

| kind | 适合什么 | 怎么取余额 |
|---|---|---|
| `cli` | 任何带余额查询命令的官方 CLI | 跑一条命令，把 stdout 当 JSON，按 `creditsPath` 取值 |
| `command` | 同 `cli`，只是名字更直白 | 同上 |
| `http` | 自建网关、厂商公开的余额 / 配额 API | 打 HTTP 接口，按 `creditsPath` 取值，Bearer 可用凭据引用 |
| `deepseekAccount` | DSH 自带的账号服务 | 走 `ctx.deepseekAccount.getBalance()` |

### 接入新平台只需三步

1. 在 `cordis.patch.yml` 的 `config.providers` 里加一项，填入 `id`、`kind`、余额来源和 `creditsPath`；
2. 凭据用**引用名**（如 `SEED_ARK_API_KEY`），明文只存进 DSH credentials 服务；
3. 把 `enabled` 设为 `true`。

无需改一行代码。完整示例见下方 [接入其它平台（无需改代码）](#接入其它平台无需改代码)。

> 提示：`seed-ark` 的 URL 与 `creditsPath` 是按火山方舟接口结构写的**示例**，尚未实测；接入任何平台前请按厂商最新文档核对字段路径。

---

## 快速开始

### 1. 安装插件

本插件是 DSH 的 bundle 插件，通过 `cordis.patch.yml` 注入。把本仓库放到 DSH 的插件目录后按 DSH 的常规方式加载即可（本仓库即 `plugins/dsh-updream`）。

### 2. 安装 Updream CLI

插件本身不包含 CLI，需要一个可用的 `updream` 命令。两种方式任选：

- **面板一键安装（推荐）**：打开 DSH 设置 → 「Updream 积分」→ `CLI` 页签 → 一键安装。插件会从官方 CDN 下载并用官方 `SHA256SUMS` 校验后安装到 `%USERPROFILE%\bin\updream.exe` 并加入用户 PATH。校验失败或拿不到清单一律拒绝安装。
- **手动安装**：下载官方 Windows 包 `updream-windows-amd64.exe`，改名为 `updream.exe` 放到 PATH 目录（例如 `%USERPROFILE%\bin\`）。

> 仅 Windows 会自动改 PATH；PATH 改动对已运行进程不生效，装完重启 Harness 后命令行才能直接用 `updream`。插件内部已切到新安装的 exe，工具调用不受影响。

### 3. 配置 API Key

在 [updream.cn](https://www.updream.cn/) 的「设置 → API 密钥」创建一个 `sk-` 开头的 Key（只显示一次）。同样有两种方式：

- **面板登录（推荐）**：设置 → 「Updream 积分」→ `账号` 页签 → 粘贴 Key → 登录。Key 存进 **DSH credentials 服务**，不写插件文件、不进 shell 历史、不进对话与日志；同时顺带交给 CLI 写 `~/.updream/cli.json`，供脱离 DSH 单独使用 CLI 时回退。
- **命令行登录**：

  ```powershell
  $k = Read-Host -AsSecureString "API Key"
  $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($k))
  $plain | updream auth login --api-key -
  updream auth status
  ```

验证：`$plain | updream auth status` 或让模型调用 `updream_status` 工具，能看到会员等级与积分余额即成功。

---

## 给模型用的工具

| 工具 | 作用 |
|---|---|
| `updream` | 透传任意 `updream` 子命令，返回 JSON；`generate` 类命令会自动套用面板默认参数、估算积分并按上限拦截 |
| `updream_status` | 查询登录状态、会员等级与积分余额 |
| `updream-cli`（技能） | 自动注册的技能，说明所有子命令用法与注意事项（幂等键、超时、错误码、计费等），`invocation: auto` |

常用的 `updream` 子命令（完整清单见内置技能 `skills/updream-cli/SKILL.md`）：

| 子命令 | 说明 |
|---|---|
| `auth status` | 登录状态、会员、积分余额 |
| `project list / create / use / open` | 项目管理，`open` 返回网页地址 |
| `model list --type <image\|video\|text\|audio\|music>` | 查看模型与参数 |
| `canvas inspect` | 汇总画布节点与连线 |
| `asset upload <路径>` | 上传素材，返回可用于生成的 URL |
| `generate <kind> --new-node --model <key> --prompt "..." --wait` | 生成并写入新节点 |
| `task wait <task_id>` | 等待任务（只读，不取消） |

---

## 常用调用示例

下面的 JSON 是传给 `updream` 工具的 `args`（可选 `timeoutMs`）：

```jsonc
// 查余额
{"args": ["auth", "status"]}

// 查看图片模型
{"args": ["model", "list", "--type", "image", "--human"]}

// 生成一张图（qwen-image-3.0）
{"args": ["generate", "image", "--new-node", "--model", "qwen-image-3.0",
          "--prompt", "一只橘猫，午后阳光", "--wait"]}

// 生成音乐（视频 / 音乐建议给足超时）
{"args": ["generate", "music", "--new-node", "--model", "music-2.6-free",
          "--prompt", "军鼓进行曲，铜管", "--wait"], "timeoutMs": 600000}

// 任务超时后继续等待，不要重复提交
{"args": ["task", "wait", "<task_id>"]}
```

> **重要**：生成会消耗积分。`TASK_TIMEOUT` 只表示任务仍在服务端运行，用 `task wait <id>` 继续即可，**切勿重复提交**（会重复扣费）。网页画布不会实时刷新，生成后让用户刷新页面查看结果。

---

## 积分挂件与桌宠

浏览器右下角的 Updream 娘桌宠，是插件最有辨识度的部分：

- **卡片在上、圆头像在下、气泡从头顶冒出**，头像使用 `assets/musume-avatar.svg`（圆裁清晰），全身版 `musume.svg` 保留。
- **可拖拽**，位置存 localStorage。
- **每次 `generate` 完成自动弹「-N 积分」气泡**：插件在生成前后各读一次余额，差值即实际消耗。只有 `generate` 命令会触发记账，其它命令不会白跑余额查询。
- 平时气泡在几句提示间轮换（TASK_TIMEOUT 别重复提交、Key 走 stdin 等）。
- 点开面板可查看各平台余额、最近消耗，以及最近七天的消耗柱状图。

---

## 设置面板

在 DSH 设置 → 「Updream 积分」中打开，共五个页签。

### 总览 / 账号 / CLI / 平台

- **总览**：各平台余额、今日已用、最近消耗记录与消耗统计图表。
- **账号**：面板内登录 Updream（Key 存 DSH 凭据服务）、清除已保存的 Key。
- **CLI**：查看 CLI 安装状态、一键安装（官方 CDN + SHA256 校验）、设置离线包路径或自定义直链（仅白名单官方域 HTTPS）。
- **平台**：接入的平台列表与挂件默认显示项，可启用 / 停用 provider。

### 生成设置与积分上限

在「生成」页签，为图片 / 视频 / 音乐分别设置**默认模型与参数**（分辨率、时长、比例、码率、格式、质量等，按该模型实际支持的枚举显示，不支持的栏自动隐藏）。

- **生效方式**：模型调用 `generate` 时若没显式指定模型 / 参数，插件自动补上面板默认值；显式传入的永远优先。返回里会标注「已套用面板默认」「估算约 N 积分」「实际消耗 M 积分」。
- **单次积分上限**：估算超过上限则在上报服务端之前拒绝提交，不扣积分；`0` 表示不拦截。
- 改参数时**实时估算积分**，数据来自官方计费表。

### 聊天框旁的生成模型选择器

挂在 `conversation.input.left`（工具行左侧，list 槽），与宿主聊天模型栏**并列新增、互不替换**。点开即可选图片 / 视频 / 音乐模型与参数，实时估算，保存后写入与设置页相同的一份配置。

### 桌宠：音效、歌单、MV、歌词

点击桌宠可切换三种音效模式：

- **关**：不发声。
- **普通**：短「摸头」音（与 dsh-whale-widget 同款，随包存于 `assets/sound/press.mp3`）。
- **音乐**：每次点击播放下一片（默认 0.55s），快速连点连成一首歌，停顿超过 1.5 秒回到开头。音频支持 HTTP Range，用 Web Audio 预解码后播放，避免 `<audio>` 反复 seek 的问题。

「桌宠」页签可管理：

- **歌单**：导入多首音频或带 MV 的 MP4，切换当前曲、删除。文件存 `~/.dsh/updream-credits/sound/`，插件升级不丢。
- **MV 小窗**：导入的 MP4 保留原视频当 MV（另抽音轨当音频）。小窗静音只放画面，定位在娘左上方，宽 320px，**只在放歌期间显示**，歌停自动隐藏。
- **歌词**：优先读音频内嵌歌词标签（ffmpeg `ffmetadata` 的 `lyric=`），无则走本机 faster-whisper ASR 识别；音乐模式下点击时气泡显示对应歌词行。说明：whisper 对唱歌识别质量有限，内嵌标签仍是首选。

---

## 价格表与积分估算

- **数据来源**：Updream 官网「积分计费表」（图片 / 视频 / 音频三栏），抓取存于 `lib/prices.raw.json`，经 `build_prices.py` 生成 `lib/prices.json`。
- **匹配策略**：只做严格 label 匹配 + 人工核对的别名，拒绝模糊匹配——实测模糊匹配会把 Seedance 2.0 Fast 错配到 sed2、Kling 2.5 错配到 Turbo，错价格比没价格更危险。
- **保守原则**：同档多价取高；视频时长未知按 5 秒估并说明。
- **无法匹配**：返回 `noPrice`，面板可设「无价格表时放行 / 拦截」（默认放行并提示）。
- 价格随官方变动时运行 `python build_prices.py` 重建。

---

## 接入其它平台（无需改代码）

在 `cordis.patch.yml` 的 `config.providers` 中加一项即可，支持四种 `kind`：

| kind | 说明 |
|---|---|
| `cli` | 跑命令，stdout 当 JSON，按 `creditsPath` 取余额 |
| `command` | `cli` 的别名 |
| `http` | 打 HTTP 接口，按 `creditsPath` 取余额，Bearer 可用凭据引用 |
| `deepseekAccount` | 走 DSH 自带的账号服务 |

```yaml
providers:
  - id: updream            # cli：跑命令取 JSON，凭据注入 env
    kind: cli
    command: ['updream', 'auth', 'status']
    apiKeyEnv: UPDREAM_API_KEY
    creditsPath: data.credits.balance_credits
  - id: seed-ark           # http：直连火山方舟余额接口，Bearer 用凭据引用
    kind: http
    # ⚠ url 与 creditsPath 为示例结构，未实测；接入前按厂商文档核对
    url: https://ark.cn-beijing.volces.com/api/v3/quota
    headers: { Authorization: 'Bearer {key}', $key: SEED_ARK_API_KEY }
    creditsPath: data.total
    unit: 元
    enabled: false
  - id: deepseek           # 走 DSH 自带账号服务
    kind: deepseekAccount
    enabled: false
```

凭据一律用**引用名**（大写 `_API_KEY` / `_KEY` / `_TOKEN` 结尾），明文只进 DSH credentials 服务，绝不出现在配置或浏览器里。

---

## 安全设计

- **凭据不落文件**：面板登录的 API Key 存进 DSH credentials 服务（引用名 `UPDREAM_API_KEY`），调用时解析后显式注入子进程 env。DSH 会剥离凭证型环境变量，因此必须显式注入而非依赖继承。Key 不进 shell 历史、对话、日志或插件文件。
- **一键安装可信**：默认从官方 CDN 下载，用官方 `SHA256SUMS` 校验后才落地；校验不过或拿不到清单一律拒绝安装（fail-closed）；自定义直链仅白名单官方 HTTPS 域。
- **路由信任栅栏**：`/dsh-updream/api/*` 做回环 + 同源 + 可选 connection 校验，无认证请求一律 403 fail-closed。挂件能读写 Key 状态，但不向任意站点开放。
- **输出脱敏**：CLI 输出里的 `api_key` 已脱敏，不要把完整密钥写进任何文件或回复。

---

## 配置参考

`cordis.patch.yml` 中 `config` 的主要字段：

| 字段 | 默认值 | 说明 |
|---|---|---|
| `executable` | `''`（回退到 PATH 里的 `updream`） | CLI 可执行文件路径 |
| `defaultTimeoutMs` | `600000` | 工具默认超时（毫秒） |
| `selected` | `updream` | 挂件默认显示的 provider id |
| `installVersion` | `0.2.0` | 一键安装的 CLI 版本 |
| `installBaseUrl` | 官方 CDN | 自定义安装源基址 |
| `installAllowedHosts` | 官方域白名单 | 自定义直链允许的主机 |
| `providers` | 见文件 | 平台列表，四种 kind |

完整注释见 [`cordis.patch.yml`](./cordis.patch.yml)。

---

## 已知限制

- **消耗记账**只在「生成命令执行前后各能读到一次余额」时成立；余额接口挂了则该次不记账，不会编造数字。
- **气泡 / 记录是内存态**，重启后清空。持久账本（按日对账）尚未实现。
- **桌宠是内置 SVG**；换成 AI 生成立绘需把文件放进 `assets/` 并保持文件名 `musume.svg`。
- **网页画布不会实时刷新**，生成后需手动刷新页面。
- 价格表依赖官方计费表，模型更新后可能出现 `noPrice`，需按上文重建。

---

## 开发

```bash
# 单元测试 / 端到端测试（需 Node）
node test.mjs
node test-e2e.mjs

# 价格表随官方变动时重建（需 Python）
python build_prices.py

# 重抠桌宠贴纸（需 Python + numpy/scipy/PIL；源图从命令行传入）
python cut_pet.py <源图路径>
```

GitHub Actions 会在 Node 20 和 22 上自动跑这两套测试。版本变更见 [CHANGELOG.md](./CHANGELOG.md)。

---

## 目录结构

```
dsh-updream/
├── index.js            # 宿主半：工具注册、路由、凭据、CLI 调用、积分记账
├── client.js           # 浏览器半：桌宠挂件、设置面板、生成模型选择器
├── cordis.patch.yml    # bundle 补丁：CLI 路径、多平台 providers
├── lib/
│   ├── cli.js          # CLI 状态查询与一键安装（下载 + SHA256 校验）
│   ├── providers.js    # 多平台余额读取（cli/http/deepseekAccount）、凭据解析
│   ├── pricing.js      # 积分估算与上限拦截
│   ├── results.js      # 生成结果解析
│   ├── sound.js        # 歌单、MV、歌词（ffmpeg + faster-whisper）
│   ├── store.js        # 本地设置存储
│   ├── models.json     # 模型清单快照（CLI 拉不到时回退）
│   ├── prices.json     # 价格表（由 build_prices.py 生成）
│   └── prices.raw.json # 官网计费表原始抓取
├── assets/             # 桌宠贴纸、音效
├── locale/             # 中英文文案（zh.json / en.json）
├── skills/             # updream-cli 技能说明
├── test.mjs            # 单元测试
├── test-e2e.mjs        # 端到端测试
├── build_prices.py     # 价格表重建脚本
└── cut_pet.py          # 贴纸抠图（可复现）
```

---

## 许可证

[MIT](./LICENSE) © dsh-updream contributors

> 本项目是 Updream 与 DeepSeek Harness 的第三方接入插件，与 Updream 官方无隶属关系。使用 Updream 服务需遵守其官方条款；生成内容会消耗 Updream 积分。
