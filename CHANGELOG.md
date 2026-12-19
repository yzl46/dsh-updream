# 更新日志

本项目遵循 [语义化版本](https://semver.org/lang/zh-CN/) 规范。

## [0.2.0] - 2025-12-09

第二版，重心从「能用 CLI」升级到「可见、可配、可扩展」：新增积分桌宠挂件、面板内配置与多平台接入。

### 新增

- **右下角积分挂件（Updream 娘桌宠）**：卡片 + 圆头像 + 气泡布局，可拖拽（位置存 localStorage）；点开可看各平台余额与最近消耗；每次 `generate` 完成后自动弹出「-N 积分」消耗气泡（前后各读一次余额求差，仅生成命令触发记账）。
- **一键安装 CLI（设置页）**：默认从官方 CDN 下载当前版本，用官方 `SHA256SUMS` 校验后落地到 `%USERPROFILE%\bin\updream.exe` 并加入用户 PATH；校验失败或拿不到清单一律拒绝安装（fail-closed）；「高级」可填离线本地官方包或白名单官方 HTTPS 直链；装完即用无需重启 Harness。
- **面板内登录**：API Key 存进 DSH credentials 服务（引用名 `UPDREAM_API_KEY`），调用时解析注入子进程 env——不落插件文件、不进 shell 历史、不进对话与日志；同时写 `~/.updream/cli.json` 作为 standalone 回退。
- **生成设置**：为图片 / 视频 / 音乐设置默认模型与参数（按模型实际支持的枚举显示），agent 生成时自动套用、显式参数优先；改参数实时估算积分；**单次积分上限**估算拦截（超限在 spawn 前拒绝，不扣积分）。
- **聊天框旁的生成模型选择器**：挂在 `conversation.input.left`，与宿主模型栏并列新增，选模型 + 参数 + 实时估算，保存写入与设置页同一份配置。
- **价格表与积分估算**：抓取官网积分计费表存 `lib/prices.raw.json`，`build_prices.py` 生成 `lib/prices.json`；严格 label 匹配 + 人工别名，拒绝模糊匹配；同档多价取高，视频时长未知按 5 秒估；无价格表返回 `noPrice` 并可配置放行/拦截。
- **多平台 provider**：`cordis.patch.yml` 的 `providers` 支持 `cli` / `http` / `deepseekAccount`（及 `command` 别名）四种 kind，凭据一律用引用名，接入新平台无需改代码。
- **桌宠音效与娱乐**：三态音效（关 / 普通摸头音 / 音乐切片），歌单导入与管理，带 MV 的 MP4 保留原视频做静音 MV 小窗（娘左上方、放歌期间显示），歌词优先读内嵌标签、无则走本机 faster-whisper ASR；音频支持 HTTP Range + Web Audio 预解码。
- **消耗统计**：设置面板展示最近七天每日消耗柱状图。
- **路由信任栅栏**：`/dsh-updream/api/*` 做回环 + 同源 + 可选 connection 校验，无认证一律 403 fail-closed。
- **工具与技能**：注册 `updream` / `updream_status` 工具；自动注册 `updream-cli` 技能（`invocation: auto`），把命令用法与幂等键、超时、错误码等坑写进技能说明。
- **中英双语文案**：`locale/zh.json` / `locale/en.json`。

### 修复

- 主题 token 从不存在的 `--dsw-alias-text-primary` 等改为实测存在的 `--dsw-alias-label-primary` / `bg-layer-1` / `border-l1` 等，解决暗色主题下设置面板文字不可见。
- 资源路由 `send()` 不再对 Buffer 做 `JSON.stringify`，SVG / PNG 以真实字节返回，解决桌宠显示异常。
- 登出同时清除 credentials 服务与 `~/.updream/cli.json`，避免「点了清除仍显示已登录」的假状态。

### 已知限制

- 消耗记账只在生成前后都能读到余额时成立；余额接口异常则该次不记账，不编造数字。
- 气泡与消耗记录为内存态，重启清空；持久账本（按日对账）尚未实现。
- 桌宠为内置 SVG，换 AI 立绘需替换 `assets/musume.svg` 并保持文件名。

## [0.1.0] - 2025-11-22

首个版本，打通 Updream CLI 与 DSH 的基本链路。

### 新增

- 把 `updream` 命令透传给模型，输出稳定 JSON。
- `updream_status` 工具查询登录状态、会员等级与积分余额。
- 项目 / 画布 / 素材 / 生成 / 任务等核心子命令的模型调用支持。

[0.2.0]: https://github.com/yzl46/dsh-updream/releases/tag/v0.2.0
[0.1.0]: https://github.com/yzl46/dsh-updream/releases/tag/v0.1.0
