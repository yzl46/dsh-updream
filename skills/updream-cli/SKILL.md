---
name: updream-cli
description: 用 updream 命令行操作 Updream（updream.cn）创作平台：查/建项目、查看画布节点与连线、上传/下载项目素材、调用图片/视频/文本/语音/音乐生成并等待结果。当用户要求在 Updream 项目里生成图片或视频、往画布加节点或连线、上传本地素材到 Updream、查询生成任务进度，或提到 updream CLI / Updream API Key（sk-）时使用。
---

# Updream CLI

`updream` 是 Updream 后端 REST API 的命令行封装，输出稳定的 JSON，适合 Agent 调用。

## 安装

如果 `updream --version` 报命令不存在，按系统下载二进制（完整教程见发布页）：

```bash
# macOS Apple 芯片（Intel 把 darwin-arm64 换成 darwin-amd64）
curl -fL -o updream https://boss.hdslb.com/updream/cli/0.0.0-beta/updream-darwin-arm64
chmod +x updream && xattr -d com.apple.quarantine updream 2>/dev/null
sudo mv updream /usr/local/bin/
updream --version
```

Windows 下载 `https://boss.hdslb.com/updream/cli/0.0.0-beta/updream-windows-amd64.exe`，改名为 `updream.exe` 并放到 PATH 目录。

## 配置 API Key

1. 在 Updream 网页「设置 → API 密钥」创建一个 `sk-` 开头的 Key（只在创建时显示一次，请立即保存）。API Key 是 CLI 唯一的认证方式。
   - 设置页看不到「API 密钥」分区：说明该功能尚未对你开放，请联系 Updream 管理员开通；不要尝试用账号密码或网页登录态代替。
   - 每个账号最多 10 个 Key。Key 只有在网页上手动删除后才失效，修改密码不会使其失效；泄露后请立即到该页面删除。
2. 保存到本机（从 stdin 读，避免 Key 进入 shell 历史）：

```bash
printf '%s' "$UPDREAM_API_KEY" | updream auth login --api-key -
updream auth status          # 校验 Key，输出用户与积分摘要
```

配置优先级：命令行 `--api-key/--base-url/--project` > 环境变量 `UPDREAM_API_KEY/UPDREAM_BASE_URL/UPDREAM_PROJECT` > `~/.updream/cli.json`（权限 0600）。
`base_url` 默认 `https://www.updream.cn/api`（必须带 `/api`）。团队空间项目需加 `--team <team_id>`。

## 输出约定

- 默认 JSON 写 stdout；加 `--human` 输出表格。日志与进度写 stderr，`--verbose` 打印脱敏后的请求日志。
- 成功：`{"schema":"updream.cli/v1","ok":true,"data":{...}}`
- 失败（同样写 stdout）：`{"schema":"updream.cli/v1","ok":false,"error":{"code","message","http_status","request_id","details"},"data":{...可选}}`
  - `error.details.backend_code` 保留服务端原始错误码（如 `MODEL_LEVEL_INSUFFICIENT`）。
  - `data` 在部分失败时携带已完成的信息（如已建的 node_id、超时前最后一次任务状态）。
- 对外只用雪花 `project_id`（字符串）。节点、连线 ID 是数字。

## 典型工作流

```bash
# 1. 选项目
updream project list --search 猫
updream project use 1900000000000000001        # 之后命令默认使用该项目

# 2. 看画布
updream canvas inspect                          # 节点 id/type/title/result_url/位置 + 连线

# 3. 上传参考素材（得到可用于生成的 url）
updream asset upload ./ref.png                  # data.asset.url

# 4. 选模型（参数取值以服务端返回为准）
updream model list --type image
updream model get b-pro

# 5. 生成并等待（--new-node：先建节点再生成，结果写回该节点）
#    未传的 ratio/image_resolution/image_quality 自动取该模型的 default_*；要指定就用 --param 覆盖
updream generate image --new-node --prompt "一只橘猫" --model gpt-image-2 \
  --param 'reference_images=["https://.../ref.png"]' --wait
updream generate image --new-node --prompt "一只橘猫" --model gpt-image-2 \
  --param ratio=16:9 --param image_resolution=2K --param image_quality=high --wait

# 6. 读结果
updream task get <task_id>                      # data.result_urls / data.result_text
updream node get <node_id>                      # result_url；history_count/latest_history 见注意事项
```

## 命令速查

| 命令 | 说明 |
|---|---|
| `auth login [--api-key -] [--no-verify]` / `auth status` | 保存、校验 Key |
| `project list [--page --size --search]` / `get [id]` / `create --name N [--use]` / `update [id] --name N` / `use <id>` / `open [id] [--browser]` | 项目；`open` 默认只输出网页 URL |
| `model list [--type image\|video\|text\|audio\|music]` / `model get <key> [--type]` | 服务端模型与参数，原样透传 |
| `canvas inspect [id] [--full]` | 汇总节点和连线；group 节点带 `child_node_ids` |
| `node get <id> [--full]` / `create --type image\|video\|text\|audio [--title --prompt --model --x --y --ratio]` / `update <id> [...]` / `delete <id>` / `restore <id>` / `duplicate <id>... [--dx --dy]` / `generate <id> [--kind music]` | 节点；update 只发显式传入的字段 |
| `connection list` / `add --from A --to B` / `remove <id>` / `update <id> --reference=false` | 连线；`--reference=false` 保留连线但不把上游素材注入下游 |
| `asset list [--type image\|video\|audio]` / `get <id>` / `upload <file> [--name --parent]` / `download <id> [-o path] [--force]` | 项目素材；`get` 补查文件 url 失败时照常返回节点并带 `url_error`，`download` 则直接失败 |
| `generate image\|video\|text\|audio\|music [--node ID \| --new-node] [--prompt --model] [--param k=v]... [--params-json f] [--idempotency-key K] [--wait --wait-timeout 10m --interval 3s]` | 生成 |
| `task get <task_id>` / `task wait <task_id> [--timeout 10m --interval 3s]` | 只读查询、轮询 |
| `debug color [value] [--clear]` | 预发染色（调试用），见下文 |

生成参数：
- `--param` 的值按 JSON 解析：`duration=5` 是数字，`audio=true` 是布尔，`ref_images=["u1","u2"]` 是数组，其余是字符串。`--params-json` 读文件，`--param` 覆盖同名字段。
- 参数名就是服务端请求字段。图片：`ratio`、`image_resolution`、`image_quality`、`num_images`、`reference_images`。视频：`duration`、`resolution`、`aspect_ratio`、`generate_type`、`image`（首帧）、`last_image`、`ref_images`。语音（TTS）：`--prompt` 即合成文本，另有 `voice_id`、`speed`。音乐：`lyrics`、`is_instrumental`。
- **默认参数**：`generate image`/`generate video` 未传的参数会从 `model list` 里该模型的默认值补齐（与网页端一致）：图片 `ratio`←`default_ratio`、`image_resolution`←`default_resolution`、`image_quality`←`default_quality`；视频的 `duration`、`resolution`、`aspect_ratio`、`mode`、`bitrate_mode`、`output_format` 依次取 `default_*` → 对应枚举（`durations`/`resolutions`/`aspect_ratios`/`modes`/`bitrate_modes`/`output_formats`）的第一项（`default_*` 为空或不在枚举里时也取第一项）；模型没有该枚举时不传，由服务端默认（如 720p），只有 `duration` 在没有枚举时兜底为 4。从不发空串。`duration=-1` 表示自动时长，是合法值。Midjourney：`mj_version` 未传时取 `default_mj_version`，再兜底 `v7`；有效版本为 `v7` 时 `image_resolution` 强制为 `1k`（服务端对 v7 最终也只会按 1k 生成；CLI 提前改写是为了让返回与实际一致，传了别的值会在 stderr 告警）。只补不校验，不覆盖 `--param` 传的值；默认值为空、模型不在列表里或取列表失败时不补，交给服务端处理。不补时服务端会按自己的默认值（如图片 2K）计费，模型不支持该档位就可能报「模型不可用 / 前端版本过旧」这类错误，此时请显式传 `--param image_resolution=...`。
- 可选值看 `model get`：ratios→`ratio`，resolutions→`image_resolution`，qualities→`image_quality`，durations→`duration`；视频的 `operations` 和 `operation_constraints` 是参考素材的数量约束。CLI 不做本地校验，非法参数由服务端返回 `INVALID_ARGUMENT`。
- `project_id`、`node_id`、`user_id`、`source`、`skip_billing`、`debug_skill`、`root_trace_id`、`tool_call_id`、`tool_task_item_id`、`use_local`、`config_name` 由 CLI 或服务端控制，不能通过 `--param`/`--params-json` 传。
- **必须先有项目**：所有生成命令都要指定项目（`--project <project_id>`，或先 `updream project use <project_id>`），没有项目会报 `INVALID_ARGUMENT`。即使是不上画布的纯生成，任务也归属于该项目。`--node` 指定的节点必须属于该项目，否则返回 `NOT_FOUND`。
- 生成目标：
  - `--node <id>`：写回已有节点，追加一条生成历史；失败只把节点 task_status 置为 failed，不覆盖旧结果。
  - `--new-node`：先建对应类型的节点再生成（音乐写回 `audio` 节点）。
  - 都不传：只生成，不上画布，结果只在任务里。
- `node generate <id>` 未传 `--prompt`/`--model` 时沿用节点上的值。

## 预发染色（调试）

只在需要把请求打到预发/测试泳道时使用。染色值写进请求头 `x1-bilispy-color`，只发给 Updream backend，不会发给对象存储和 CDN（素材直传、直链下载）。

```bash
updream debug color xizi      # 写入 ~/.updream/cli.json，之后所有命令都带染色
updream debug color           # 查看当前生效的值和来源（env / config / none）
updream debug color --clear   # 清除配置文件里的值
UPDREAM_COLOR=xizi updream project list   # 只对这一条命令生效，优先级高于配置文件
```

- 值只能包含字母、数字和 `._-`，长度 1–64，否则报 `INVALID_ARGUMENT`。
- 染色生效时，每条命令会在 stderr 打一行 `[debug] x1-bilispy-color=<值>`；`auth status` 会输出 `color` 和 `color_source`；`--verbose` 的请求日志里也会带上。
- **用完记得 `updream debug color --clear`**，否则之后的所有请求（包括扣积分的生成）都会继续打到预发泳道。如果设置过 `UPDREAM_COLOR` 环境变量，也要一起 unset。

## 错误码与退出码

| error.code | 含义 | 退出码 |
|---|---|---|
| `INVALID_ARGUMENT` | 参数错误（本地校验或服务端 400/422，含模型计费配置未命中 `MODEL_NOT_AVAILABLE`） | 2 |
| `AUTH_INVALID` | 未配置 Key，或 Key 无效、已吊销（401） | 3 |
| `TASK_TIMEOUT` | `--wait` 或 `task wait` 超时（到期时刻会再查一次，最多再多等约 5 秒）；`data` 是最后一次状态，任务仍在运行 | 4 |
| `INTERRUPTED` | 收到 Ctrl-C（SIGINT）或 SIGTERM 被中断；`data` 带已知信息（最后一次任务状态、幂等键），服务端任务不会被取消 | 130 |
| `UPGRADE_REQUIRED` | 服务端不再支持当前 CLI 版本（HTTP 426）。重试无效，告诉用户升级 updream-cli（`updream --version` 看当前版本） | 5 |
| `PERMISSION_DENIED` | 无权限、会员等级不足、模型未开放（403）；该接口不允许用 API Key 调用（`backend_code=API_KEY_NOT_ALLOWED`） | 1 |
| `NOT_FOUND` | 资源不存在或无权访问（服务端对无权访问的对象也返回 404） | 1 |
| `INSUFFICIENT_CREDIT` | 积分或模型额度不足（402） | 1 |
| `CONFLICT` | 幂等键复用于不同请求、连线已存在（409） | 1 |
| `UPSTREAM_ERROR` | 服务端 5xx，或任务生成失败（failed/cancelled） | 1 |
| `NETWORK_ERROR` | 连接失败或请求超时 | 1 |

## 注意事项

- **幂等键**：生成命令不传 `--idempotency-key` 时自动生成 UUID，成功时在 `data.idempotency_key` 返回；提交失败时（网络错误、超时、服务端 5xx 等）也一定在 **`error.data.idempotency_key`** 返回。
  - 不确定是否已提交（`NETWORK_ERROR`、`UPSTREAM_ERROR`、`INTERRUPTED`）：从 `error.data.idempotency_key` 取出键，用 `--idempotency-key <该键>` 原样重试同一个请求。服务端会返回原任务（`idempotent_replay: true`），不会重复扣费。
  - 任务已明确返回 `failed`（如提交即返回「排队已满」，或 `task wait` 报任务失败）：这个键已绑定一个失败任务，重试会拿回同一个失败结果，要**换新键**（不传 `--idempotency-key` 即自动生成）重新提交。
  - 换了参数必须换键，否则返回 `CONFLICT`。
  - `--new-node` 失败重试时，从 `error.data.node_id` 取出已建的节点，改用 `--node <node_id>`，避免重复建节点。
- **版本门禁**：CLI 每个请求都会带 `X-Client-Type: updream-cli` 与 `X-Client-Version`，服务端可要求最低版本或封禁某个版本；本地 `go build` 出来的开发版（`0.0.0-dev`）在服务端设了最低版本后会被拒绝，请使用发布的二进制。
- **中断**：Ctrl-C 或 SIGTERM 会让 CLI 以 `INTERRUPTED`（退出码 130）退出，不会取消服务端任务；之后用 `task wait <task_id>` 继续等待即可。
- **不要打印或回显 API Key**：用 `auth login --api-key -` 从 stdin 传入。CLI 的所有输出都已把 Key 脱敏为 `sk-abcd...wxyz`。不要把 `~/.updream/cli.json` 的内容贴进对话。
- **部分接口不允许用 API Key 调用**：API Key 管理、团队写操作、桌面客户端（dc）等高危接口对 `sk-` 返回 403 `API_KEY_NOT_ALLOWED`（映射为 `PERMISSION_DENIED`），请到 Updream 网页操作，不要重试。
- **生成会消耗积分**，提交前确认模型与参数。`task wait` 只轮询，不会取消或修改任务。
- **重复删除不算成功**：`node delete` 走按项目过滤的批量删除，节点不存在、已删除或不属于当前项目时服务端删除数为 0，CLI 返回 `NOT_FOUND`。重试删除时看到 `NOT_FOUND` 通常意味着上一次已经删掉了，可用 `canvas inspect` 确认。
- **生成历史**：`node get` 输出节点当前结果（`result_url`）和 `history_count`；`latest_history` 只在服务端返回了生成历史时才有。要看全部版本（每节点最近 20 条），用 `node get <id> --full` 或 `canvas inspect --full` 读 `generation_history`。两者走同一个服务端历史加载逻辑：如果 `history_count` 为 0 却确实生成过，通常是服务端历史读取失败，不是 CLI 问题。
- **`task get` 查不到任务**：任务不存在、已过期或 ID 写错时，服务端不返回 404，而是返回 `status=failed`、`error_code=SERVICE_UNAVAILABLE`、`error`「图片生成繁忙，请稍后重试」（存量行为，CLI 原样透传）。看到这个组合时，大概率是任务 ID 错误或任务已过期，先核对 task_id，不要据此重试生成。
- **网页不会自动刷新**：CLI 的写入不会推送到已打开的画布网页，需要手动刷新页面才能看到新节点和结果（`project open` 可拿到网页地址）。
- 下载：`asset download` 默认上限 2GiB（`--max-size <字节>` 调整），超限会中止并删除临时文件。直链只允许 https 公网地址，指向本机/内网/保留网段或重定向到这些地址的会被拒绝（`PERMISSION_DENIED`）。
- 下载视频、音频经服务端下载代理（写入合规的 AI 标识，可见水印按用户设置），图片直接下载原文件。
- 上传素材：图片不超过 20MB；视频不超过 50MB 时直接上传，更大的走分片；同一目录重名会失败，可用 `--name` 改名。
- 人脸审核：图片和 50MB 以内的视频由服务端审核。超过 50MB 的视频在分片上传前，CLI 会用本机 `ffmpeg` 抽首帧调用 `/upload/face-precheck`；被判定不通过时返回 `INVALID_ARGUMENT`（`backend_code=FACE_AUDIT_REJECTED`），不会上传，换素材而不是重试。本机没有 ffmpeg 或预检服务异常时跳过预检并在 stderr 告警（与网页端一致，审核故障不阻塞上传）。
- **第一期不支持**：`task cancel`、group（分组）的创建与编辑、图片和视频的高级处理（局部重绘、扩图、超分、编辑等）、素材版本（`asset download --version`）。
