# novel-collecter

专门在 Wattpad 上搜集**适合改编为互动游戏**的小说素材。跟 Claude 说"帮我找 10 部 mafia romance"，它自动搜索、列出候选让你挑、并发下载。也可以直接用命令行下载单部。

这是 [novels_to_moonscript](../novels_to_moonscript) 改编流水线的第 0 步。

---

## 找什么样的小说？

目标受众是**北美 18-24 岁女性**，适合改编的小说通常有这些特征：

- **题材**：高中、大学校园、mafia、职场、小镇秘密、吸血鬼——不需要前置知识就能进入
- **关系结构**：slow-burn 拉扯感，靠近→推远→靠近的循环
- **女主角**：有主见、能做真实选择，不是纯被推着走的工具人
- **男性角色**：最好有 2-3 个性格各异的可攻略角色
- **爽点**：靠关系张力，不靠身份反转或宿命绑定

不适合的：修仙、玄幻、东方宫廷、纯靠"她其实是首富之女"类反转、Fate Bond 宿命配对。

---

## 用 AI 搜索并下载（推荐）

在 Claude chat 里直接说你想要什么：

> "帮我在 Wattpad 上找 10 部 enemies-to-lovers 高中题材的小说"  
> "找 5 部 mafia romance，要 reads 高的"  
> "搜集一些 slow-burn 大学校园故事，要 8 部"

Claude 会：

1. **搜索 Wattpad** — 同时用 Google 搜索和浏览器直接翻 Wattpad，找出符合条件的候选
2. **列出候选** — 把书名、reads 数、标签、一句话简介列出来，你选哪几部
3. **并发下载** — 最多同时跑 10 个下载任务，哪个完成了就自动领下一个，失败会自动重试 3 次
4. **汇报结果** — 告诉你哪些成功了、哪些实在下不下来

所有文件都落在这个目录里，每本书一个文件夹。

---

## 手动下载单部（命令行）

不想走 AI 流程，直接下：

```bash
node download.js https://www.wattpad.com/story/xxxxxx
```

把 `xxxxxx` 换成 Wattpad 故事 ID 或完整链接。下完后当前目录会多出一个以书名命名的文件夹。

**环境要求：** 只需要 Node.js，不用装任何依赖。

---

## 文件结构

```
novel-collecter/
├── download.js              # 底层下载脚本
├── skill.md                 # AI skill 定义
├── README.md                # 就是这个文件
│
├── Chasing Red/
│   ├── 01_Chapter One.md
│   ├── 02_Chapter Two.md
│   ├── ...
│   └── Chasing Red_full.md  # 全书合并版，适合丢给 AI 直接分析
│
└── (其他书名文件夹)
```

每本书的 `_full.md` 是把所有章节拼在一起的完整版。

---

## 下载完然后呢

跑 `/novel-evaluator` 评估哪部适合改编成互动游戏。

---

## 已下载书目

| # | 书名 | Wattpad ID |
|---|------|-----------|
| 1 | I Sold Myself to the Devil for Vinyls... Pitiful I Know | 559 |
| 2 | The Cell Phone Swap | 1994914 |
| 3 | The Bad Boy's Girl | 2376933 |
| 4 | Ice cream, Teasing and Awkward Situations | 229409579 |
| 5 | She's With Me (Book 1) | 31871058 |
| 6 | Chasing Red | 18024139 |
| 7 | Thin Ice | 314729022 |
| 8 | My Fake Boyfriend | 7483469 |
| 9 | I Hate You Too | 356883020 |
| 10 | Unexpectedly Yours | 375003486 |
| 11 | Knox (Marino Brothers Duet, #1) | 251765570 |
| 12 | Ruthless Saint | 310903044 |
| 13 | Perfect Addiction | 33105325 |
| 14 | Fall For Me | 16284952 |
| 15 | Fraternizing with the Enemy | 35908482 |
| 16 | He Shoots, She Scores | 329872459 |
| 17 | The Deal | 47979207 |
| 18 | The Ecstasy Of Faking It | 284020367 |
| 19 | No Rules In Bad Ideas (TMHES Book 1) | 161621291 |
| 20 | The Last Virgin Standing | 351374779 |

---

## 注意事项

- 下载请求之间有 1.5 秒间隔，对服务器友好一点。
- 偶尔碰到网络断开报错是正常的，AI 流程会自动重试 3 次；手动模式重新跑一遍就好。
- 内容仅供个人研究，版权归原作者所有。
