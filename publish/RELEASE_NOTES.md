# v0.7.0 — 回退功能并入同一个插件（只装一个就能用两个功能）

0.7.0 把「消息回退（撤销）」合并进 `dsh-prompt-optimizer-button`：不再需要单独安装 `dsh-message-rollback`。

## 新增

- 自己发的消息悬停出现 ↺：一次确认后，同一条会话内折叠这条消息及其后的内容（宿主 `surfaceOp: 'replace'`，append-only），模型上下文也回到撤销点。
- 默认勾选「还原文件更改」：按该轮 `workspaceChanges.diff` 的反向 hunk 还原文件（新增的删除、修改的恢复），内容对不上就跳过。
- 撤销后消息原文回到输入框，可直接改完重发。
- 宿主侧新增 `POST /message-rollback/{rewind,ranges,report}` 三条路由；`ranges` 供页面刷新后复原隐藏状态。

## 说明

- 合并方式：`index.js` 通过 `rollback-host.js` 挂载回退半边；`client.js` 里两个功能各一个 IIFE，导出服务取并集。
- 回退只在当前宿主进程内可还原文件；宿主重启后只折叠对话、不还原文件。

## 验证

- `node --check` 三个文件；`_test_po_client.mjs` / `_test_po_plugin.mjs` / `_test_rollback_client.mjs` / `_test_rollback_host.mjs` 全过。
- `npm` 安装与页面实测待发布后补记。

---
# v0.6.1 — 润色默认走固定快路由（deepseek-account / deepseek-flash + low）

0.6.0 解决了「max 思考吃光输出预算」，0.6.1 把默认路由也钉死：一次点击的润色不再跟着 composer 当前选的模型跑。

## 变更

- **默认路由固定**：每次润色都用 `deepseek-account` / `deepseek-flash`，思考等级 `low`。理由：润色是内部辅助调用，快、稳、便宜优先；composer 选 token-plan provider 或 `Max` 时，单次可能等 10–35 秒，深思考还会和正文抢输出上限（就是 0.6.0 修的那个「输出被截断」）。
- **自动回退**：只当这个 provider/model 在你账号里不存在（404 / unknown provider / not registered 之类）时，才退回 composer 当前选的模型跑一次；模型自身失败（截断、空输出、超时）不会触发换路由重试。
- **面板显示实际路由**：结果面板提示行下方显示「润色模型：provider/model · effort」，方便确认这次到底用了谁。

## 说明

- 想改默认（例如换成本地 ollama）：改 `client.js` 里的 `DEFAULT_REWRITE_ROUTE` 常量，宿主侧只透传 route，不校验。
- 回退路径仍保留 0.6.0 的思考等级封顶（≤ medium）与截断自动重试。

## 验证

- 离线 harness：断言 `DEFAULT_REWRITE_ROUTE` 三个字段、`isRouteFailure` 对 404 / unknown provider / not registered 返回 true，对 `model returned no text`、`provider and model are required`、中文截断错误返回 false；`CLIENT BUNDLE SMOKE PASS`。
- 本地重载后直连 `POST /prompt-optimizer/rewrite`（deepseek-account/deepseek-flash/low）冒烟 200。

---

# v0.6.0 — 修好「输出被截断」：思考等级封顶 + 截断自动重试

0.5.3 之后的稳定性修复：composer 选了 `Max` 思考等级时，点润色会失败并提示「输出被截断（达到 max tokens）」。

## 修复

- **深思考不再撑爆输出预算**：推理 token 与正文共用 `maxTokens`，此前固定 4000 的预算在 `max` 档会被思考全部吃光，模型一个可见字符都没输出，直接报错。现在输出预算按思考等级给（low 4000 / medium 5000），并把这次调用的思考等级**封顶到 medium**：composer 选 `high` / `max` 时按模型支持的最高 ≤`medium` 档跑，`low` / `medium` 原样透传。理由是一次点击的润色是编辑任务，深思考只会让按钮等 20–35 秒，且更容易把预算吃光。
- **截断后自动恢复**：若仍以 `max-tokens` 结束且没解析出完整提示词，宿主自动重试一次——先降到该模型最便宜的思考等级，再不行把预算翻倍（上限 16000）；两次都失败才报错，且错误文案改为「请缩短草稿、降低思考等级或重试」。
- **面板提示截断**：结果被截断但已保留可用部分时，面板显示「输出被截断，已保留可用部分…」。
- **与平台惯例对齐**：DSH 自带的辅助调用（会话标题等）也用「模型最便宜的思考等级」，本插件此前 honoring composer 的 `max` 属于特例。

## 说明

- 润色调用仍使用 composer 里当前选的 provider / model，只是思考等级有上限。
- 想恢复「完全 honor max」：把 `index.js` 里 `AUX_EFFORT_RANK` 调大或让 `clampEffort` 直接返回入参即可，代价是 max 档单次可能 20–35 秒、且仍有被截断风险。
- 输出预算阶梯与重试只影响这一次辅助调用，不影响会话本身的模型参数。

## 验证

- 复现：`qwen-token-plan-cn/deepseek-v4.1-flash` 在 `max` 档、4000 预算下 `finish=max-tokens` 且零输出（502，22 秒）。
- 修复后同一 provider 四档全部 200（max 从 37 秒降到 ~11 秒，具体时长随上游波动）。
- 离线 harness 新增断言：`high` 被钳成 `medium` 且预算 5000、`low` 原样透传、首次截断后重试降档成功、连续两次截断返回含「降低思考等级」的 502；`CLIENT BUNDLE SMOKE PASS`、`ALL PASS`。

---

# v0.5.3 — 附件与文件引用不进入润色

0.5.2 之后的安全修复：输入框里带 `@文件` 时，润色只改写文字，文件引用原样保留。

## 修复

- **文件引用不再被当作正文改写**：输入框里用 `@` 附加的文件 / 文件夹是引用 chip，此前它作为 `@路径` 文本混在草稿里一起发给模型，模型可能改写、翻译甚至编造路径。现在润色前把每个 chip 替换成 `[[1]]`、`[[2]]` 占位符，模型只看到占位符（系统提示要求原样保留），返回后插件按占位符把 chip 嵌回新文本；模型漏掉的占位符会把 chip 补在末尾，重复引用同一个占位符只保留一个 chip（重复处变成纯文本路径，避免同一文件在发送时被展开两次），用户自己敲的 `[[7]]` 之类标记原样保留。文件内容从头到尾不进这次调用——它只在真正发送消息时由 DSH 展开。
- **写回不再冲掉 chip**：写回改用 `inputActions.setDraft({ text, references })` 对象形式，composer 按 `references` 的 `offset` / `length` / `clipboardText` 重建 chip；此前纯字符串 `setDraft` 会把 chip 冲掉、只剩裸路径文本。
- **撤销也恢复 chip**：撤销条目同时记录 `beforeReferences`，撤销后文件引用 chip 一并回来。

## 说明

- 有附件时不做选区润色（选区与 chip 无法安全对齐），整段改写文字；草稿里除 chip 外没有文字时按钮置灰，面板顶部提示「附加的文件不参与润色」。
- 附件识别依赖 composer 输入态的 `occurrences` 结构；DSH 升级若改变该结构，会退化为「引用路径当普通文字参与改写」（文件内容仍然不会被发送）。
- 润色请求只发文字 + 占位符，不发附件 id，也不走 `serializeReference` 展开，所以文件不会被整份读取。

## 验证

- 离线 harness：`maskChipSpans` / `restoreChipSpans`（乱序占位符、offset 跟随、漏占位符补末尾、undo 保留 references）断言通过；宿主 harness 断言 system prompt 含 `[[1]]` 规则、`比较 [[1]] 和 [[2]] 的差异` 原样透传且不含 `@`（`CLIENT BUNDLE SMOKE PASS`、`ALL PASS`）。
- 本地 `plugin_manager` 重载后直连 `POST /prompt-optimizer/rewrite` 冒烟确认模型保留占位符。

---

# v0.5.2 — 停止润色、选区润色、撤销历史持久化

0.5.1 之后的三项交互补齐：可取消、可局部改、刷新后仍可撤销。

## 新增

- **停止润色**：请求进行中，星星图标变为停止按钮（实心方块），再点一下立即取消本次请求；草稿保持原样，不写回半截结果，面板也不会留下错误提示。宿主侧连接断开即中止；90 秒超时仍保留。
- **只润色选中片段**：在输入框里选中一段文字再点按钮，只有选中的那一段被改写并替换，草稿其余内容逐字不动；没有选区时保持整段改写。面板会标注「只替换了选中的片段」。
- **撤销历史按会话持久化**：撤销栈从内存改为 `localStorage`（键前缀 `dsh-prompt-optimizer-button:undo:`，按 sessionId 分开），刷新页面或切换会话后仍能撤销上一轮润色；上限仍是 10 步。

## 说明

- 停止属于客户端取消：宿主侧中断后不会把半个结果写回，但已产生的上游 token 不退。
- 撤销历史含草稿原文，仅保存在本机浏览器；清站点数据即清空。
- 选区与草稿文本对不上时（跨复杂结构、或请求期间草稿被大幅改动），退化为整段润色。

## 验证

- `node --check` 两个入口通过；客户端 harness 新增撤销持久化（按会话隔离、损坏 JSON、上限裁剪、清空删键）与选区定位（重复片段取最近命中）断言；宿主 harness 的 route / 场景 / 拒绝路径无回归（`CLIENT BUNDLE SMOKE PASS`、`ALL PASS`）。

---

# v0.5.1 — 撤销润色 + 修复 opencode-go 等按会话路由的 provider（#1）

Patch release on top of 0.5.0. 新增「撤销润色」，并修复 GitHub issue #1：在按会话路由的 `pi-ai` provider（如 OpenCode Go `opencode-go`）上，优化请求总是失败并报 `model returned no text`。

## 新增

- **撤销润色**：润色成功后，徽标与星星之间出现「↶」按钮，点一下把草稿恢复成这次润色之前的原文；连续撤销最多 10 步。仅在草稿仍是润色结果时出现——一旦你手动改过输入框或进行了下一次润色，当前这一步的撤销机会收起，避免覆盖你自己的编辑。

## 修复

- **带上 session id**：优化调用现在把稳定的 `sessionId`（`dsh-prompt-optimizer`）作为传输元数据传给 `ctx.llm.stream`。OpenCode 一类网关要求 `x-opencode-session` 头，缺失时返回 `400 MissingSessionID`；该 id 只用于路由/缓存，不会进入模型输入。
- **尊重输入框的 reasoningEffort**：此前永远用默认 `low`，现在优先使用 `modelDirectories` 里当前模型的 effort，只有缺失时才回退。
- **失败不再被吞**：空输出时把 `finish` 原因与 adapter 失败写进错误，例如 `model returned no text [finish=error / INVALID_REQUEST | 400: {"type":"MissingSessionID"}]`；服务端非 stop 结束时也会带上原因，方便自查。

## 验证

- 离线 harness 新增三条断言：`sessionId === 'dsh-prompt-optimizer'`、`reasoningEffort: "high"` 会透传、rejected finish 原因进入响应错误。
- 直线 HTTP 冒烟：`deepseek-account` 正常返回；错误配置的模型名现在会直接显示上游 400 原因，而不是笼统的 “no text”。

---

# v0.5.0 — 新增「项目评估」场景

Prompt optimizer for the DSH composer. 点输入框里的小星星，用当前选中的模型就地润色草稿，不新增对话轮次。

## 功能

- **就地润色**：替换当前草稿，不产生新的 user message，不浪费一轮对话。
- **新增「项目评估」场景（repo）**：草稿里出现 GitHub / GitLab / Gitee / 项目主页链接或明确项目名，且核心决策是「用不用它」时触发。改写沿一条决策链走：确认项目身份与官方来源 → 事实只取一手材料并写核查日期 → 把用户环境当硬约束逐项对照（OS / 运行时 / 已有依赖与插件 / 权限与沙箱 / 网络）→ 给最小验证命令与失败回滚 → 三选一结论（现在能用 / 改造后用 / 不用 + 替代）并写前提与可证伪条件。拿不到的事实标「未核实」，不许凭记忆报版本号与兼容性。
- **场景识别 + 手动钉住**：自动判断 论文 / 项目评估 / 给 agent 派活 / 日常提问 / 英文写作；徽标显示识别结果，点开可手动改。
- **三自检诊断面板**：验收能否机器判定、缺的是信息还是能力、在抬深度还是扩范围；每条给出结论和依据。
- **当前模型**：使用输入框里选中的 provider / model / reasoningEffort，一次独立调用，不带聊天历史。
- **结构化输出协议**：`SCENARIO:` / `DIAGNOSIS:` / `PROMPT:` 行标记，解析失败时回退纯文本，不把 JSON 写进输入框。
- **自定义场景**：chips 末尾 `＋` 可新建；内置场景可重命名、追加说明、临时隐藏，存在本地 `localStorage`。

## 安装

在 DSH 里：设置 → 插件 → 添加插件，填 `dsh-prompt-optimizer-button`。

或命令行：

```bash
dsh plugin --profile desktop add dsh-prompt-optimizer-button
```

## 限制

- 宿主侧需要 `ctx.llm` 与 `webServer` 服务（桌面版与 Web 版均自带）。
- 一次调用：输入 ≤ 20k 字符，输出 ≤ 4000 tokens，超时 90s。
- 按钮依赖 composer DOM（`[data-composer-card]` / `.standardControls`），非公开 API；DSH 大改版可能需要适配。
- 只改写、不提交；润色后仍需你按 Enter 发送。
- 评估场景对「未联网 / 读不到仓库」的处理是标「未核实」并写成能力缺口，不会替你猜版本或兼容性。

## 兼容

- DSH 0.2.2-rc.1 及以上（`engines.dsh: >=0.2.2-rc.1 <0.3.0-0`）。
- 第三方 bundle，不依赖任何 `@deepseek-ai/*` 的 import（宿主侧只走 `ctx.llm` / `ctx.webServer` 服务）。
