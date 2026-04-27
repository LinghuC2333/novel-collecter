---
name: novel-collecter
description: 在 Wattpad 上搜集适合改编为互动游戏的小说素材，并发下载到本地。用户在 Claude chat 里说明主题和数量（如"找 10 部 mafia romance"），skill 自动搜索、展示候选让用户挑选、最多 10 个 sub-agent 并发下载，失败自动重试 3 次。是改编流水线的第 0 步，下一步是 novel-evaluator。当用户说"找/搜/下载 N 部 XX 题材小说"或"帮我在 Wattpad 上找..."时触发。
allowed-tools: Read, Write, Bash(node:*, cd:*, mkdir:*, ls:*), WebSearch, Agent, mcp__Claude_in_Chrome__navigate, mcp__Claude_in_Chrome__get_page_text, mcp__Claude_in_Chrome__find, mcp__Claude_in_Chrome__read_page
---

# Novel Collecter — Wattpad 小说搜集

在 Wattpad 上搜索**适合改编为北美女性向互动游戏**的小说，并发下载到本地。改编流水线第 0 步。

## 什么样的小说值得搜？

搜索时优先找这类题材和特征，以提高后续 novel-evaluator 通过率：

**优选题材**（北美受众零解释成本）：
- High school / 大学校园
- Mafia / 黑帮
- 职场 / 霸总
- 小镇秘密
- 吸血鬼（流行文化已建立认知）

**优选特征**：
- Reads 数高（100万+），市场已验证受众喜欢
- 有 slow-burn、enemies-to-lovers、fake dating、forced proximity 等标签
- 女主角有主见，不是纯被动工具人
- 有 2-3 个有个性的男性角色

**主动回避**：
- 修仙 / 玄幻 / 东方宫廷
- Fate Bond / 灵魂绑定 / 宿命配对
- 纯靠身份反转爽感（"她其实是首富之女"）
- 恋综 / 真人秀配对机制

---

## 工作流（严格按顺序）

### Step 1 — 解析用户意图

从用户输入中提取：
- **主题关键词**（theme）：如 `mafia`、`enemies-to-lovers`、`high school bad boy`
- **数量 n**：要下载多少部

如果用户没说数量，默认 10 部。
如果意图模糊，直接问用户一个问题澄清，不要猜。

---

### Step 2 — 召唤 SearchAgent

spawn 一个独立 SearchAgent，传入 theme 和 n，让它返回候选列表。

**SearchAgent 指令模板：**

```
你是一个 Wattpad 小说搜索 agent。

任务：在 Wattpad 上找 {n×2} 部符合以下主题的小说候选：{theme}

搜索标准（按优先级）：
1. 题材：high school / mafia / 大学 / 职场 / 小镇 / 吸血鬼
2. 有 slow-burn / enemies-to-lovers / fake dating 等 romance 标签
3. Reads 数 > 100万
4. 避免：修仙、玄幻、Fate Bond、宿命配对、恋综配对机制

搜索方式：
Phase 1 — WebSearch：
  用以下查询搜 2-3 次（换同义词）：
  - site:wattpad.com/story {theme} romance
  - site:wattpad.com/story {keywords} completed
  去重，得到初始 URL 池。

Phase 2 — Browser：
  打开 https://www.wattpad.com/search?q={theme}&filter=romance
  翻前 3 页，抓取书名、reads、tags、简介。
  与 Phase 1 合并去重（同一 story ID 只保留一条）。
  如果 Browser 打不开，跳过 Phase 2 用 Phase 1 结果。

返回格式（JSON 数组，按 reads 数从高到低排序）：
[
  {
    "title": "书名",
    "url": "https://www.wattpad.com/story/xxxxx",
    "reads": "45.2M",
    "tags": ["enemies to lovers", "high school", "bad boy"],
    "summary": "一句话简介（英文原文）",
    "source": "browser 或 websearch"
  }
]

如果找不够 {n×2} 个，返回所有找到的，在 JSON 前面注明实际数量。
```

---

### Step 3 — 展示候选，等用户选择

把 SearchAgent 返回的结果格式化成表格展示：

```
找到以下候选，请选择要下载的编号（支持：单个如 1 3 5、范围如 1-10、或直接说"全要"）：

 #  | 书名                        | Reads   | 标签                          | 简介
----|-----------------------------|---------|-----------------------------|--------
 1  | The Bad Boy's List          | 45.2M   | enemies to lovers, HS       | ...
 2  | After                       | 1.2B    | bad boy, high school        | ...
 3  | Chasing Red                 | 89.3M   | romance, college            | ...
...

（共找到 X 个候选，建议下载前 N 部 reads 最高的）
```

等待用户回复，解析用户选择的编号，得到 confirmed_urls 列表。

---

### Step 4 — 动态下载池

使用动态 worker pool 并发下载，上限 10 个 DownloadAgent 同时运行。

**执行逻辑：**

```
queue = confirmed_urls（待下载队列）
in_flight = []（当前运行中的 agent，最多 10 个）
results = []（完成记录）

while queue 非空 or in_flight 非空：

  // 填满空位
  while len(in_flight) < 10 and queue 非空：
    url = queue.pop()
    agent = spawn DownloadAgent(url)  // 后台运行，不阻塞
    in_flight.append(agent)

  // 等待任意一个完成
  finished = wait_any(in_flight)
  results.append(finished.result)
  in_flight.remove(finished)

  // 继续循环，直到全部完成
```

**每个 DownloadAgent 的指令模板：**

```
下载以下 Wattpad 小说到本地：{url}

执行命令：
  cd ~/Downloads/novel-collecter
  node download.js {url}

重试规则：
  - 如果命令失败（exit code 非 0，或输出包含 Error），等 5 秒后重试
  - 第二次失败，等 10 秒后再试一次
  - 第三次仍然失败，停止重试

返回：
  成功 → { "status": "ok", "title": "书名", "url": "...", "chapters": N }
  失败 → { "status": "error", "url": "...", "reason": "错误信息", "attempts": 3 }
```

---

### Step 5 — 输出完成报告

所有 agent 完成后，输出汇总：

```
✅ 成功下载 X 部：
  - 书名 A（N 章）
  - 书名 B（N 章）
  - ...

❌ 失败 Y 部（已重试 3 次）：
  - https://wattpad.com/story/xxxxx — socket hang up
  - https://wattpad.com/story/yyyyy — No chapters found

所有文件已落地：~/Downloads/novel-collecter/

下一步：运行 /novel-evaluator 评估哪部适合改编
```

---

## 注意事项

- download.js 每章请求间隔 1.5 秒，单部小说下载需要 1-5 分钟，请耐心等待
- 10 个 agent 并发时网络压力较大，遇到大批量失败可适当减少并发数
- 下载内容仅供个人研究，版权归原作者所有
