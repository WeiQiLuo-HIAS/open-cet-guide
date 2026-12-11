# OpenCET · 四六级全周期双语通关讲义

[English](README.en.md) | [完整使用与部署教程](docs/GUIDE.md) | [更新日志](CHANGELOG.md)

- 🌐 **在线学习网站**：https://weiqiluo-hias.github.io/open-cet-guide/
- 📱 **单文件离线演示页**：https://weiqiluo-hias.github.io/open-cet-guide/demo/
- 📦 **GitHub 开源仓库**：https://github.com/WeiQiLuo-HIAS/open-cet-guide

**OpenCET** 是一个**零外网依赖、零隐私追踪、开箱即学**的大学英语四六级（CET-4 / CET-6）全周期双语备考开源项目。

严格按**备考时间长短**划分为五大阶段，无论你距离考试还有半年、一个月、一周还是只剩最后 48 小时，打开网页即可从对应阶段直接开始；全站继承 **100% 中英双语对照**、**全站离线点词即查**、**单词卡内原地多轮 AI 对话气泡**、**免费 DeepSeek 账号 / DSH / 手机 App 零门槛接入**以及 **QQ浏览器五通道防丢持久化**。

---

## 核心亮点

- **五大备考时间跨度阶段（打开即学·去花哨）**
  1. **阶段一：长线筑基期（距考 90~180 天）**：16 个真题最高频“熟词僻义 & 学术核心动词”双语精讲 + 长难句四步“卸妆抓主干” + 听力影子跟读（Shadowing）与 12 周打卡清单。
  2. **阶段二：半程强化期（距考 45~90 天）**：仔细阅读四大母题定位逻辑 + 听力四步精听法与 CET-6/CET-4 分题型突破 + 写作防错底线与「连皮带肉整块语法替换卡（第 1~5 组）」+ 汉译英中英句法转换。
  3. **阶段三：考前一个月突破期（距考 15~30 天）**：套卷黄金倒序做题顺序（14.2分→7.1分→翻译→3.55分）与 4 周复盘表 + 14 分钟段落匹配“双锚点扫读” + 选词填空四大词性后缀速判 + 阅读听力“四大设坑套路”错题诊断 + 整块替换卡（第 6~10 组）与长句三层拆干。
  4. **阶段四：考前一周决战期（距考 3~7 天）**：考前 7 天生物钟与涂卡节奏清单 + 万能三段式 7 句双轨骨架（✨高分 + 🛡️保底）+ 3 篇完整双语范文与实时计词默写框 + 45 个生死高频词总表（筛选/遮罩/未熟AI串词）+ 汉译英 10 组“说人话”降维对照与 12 中国主题词块。
  5. **阶段五：考前两天极限冲刺期（距考 ≤ 48 小时）**：倒数第 2 天急救（阅读同义替换、听力竖扫横划/反义二选一/包容取大、前 4 句速背）+ 倒数第 1 天红线（停音秒收答题卡 1、无主句被动保底、后 3 句合龙）+ 考前 3 小时浓缩突击单（7 句一张表、语法三查、**智能个人生词扫盲**、费曼 6 问、CET-6/CET-4 考场逐分钟时间轴、一键打印 A4）。
- **CET-4 / CET-6 一键考纲切换 + 可选目标考试日推荐**：顶栏随时切换四级/六级考纲（联动听力结构重点、作文字数区间与考场时间表）；可选填“我的目标考试日”自动计算距考天数并高亮推荐当前阶段（不填也可自由切换）。
- **100% 全双语对照 + 真题演练译文默认隐藏按需展开**：所有教学例句、替换卡、范文全双语对照；全站五大阶段实战选择题与段落匹配**默认隐藏中文译文**以模拟真实英文考场环境（保留单个生词虚线点查），点击单题「👁️ 点击查看本题译文」或选定答案后自动展开译文与逐项解析，也可在顶栏一键切换「练习译文：默认隐藏 / 全部显示」。
- **100% 离线点词即查 + 双引擎美/英真人单词发音**：内置完整 `CET_GLOSSARY`（1300+ 词条）与 `CET_LEMMA_MAP`（1000+ 词形映射），点击全站任意英文单词（含选择题选项内部，绝不误触选项）立即底部弹出音标、词性、释义、避坑用法与收藏按钮；内置 `playWordAudio()` 双引擎发音（单词/短词组在线优先请求美音/英音真人发音，`2000ms` 超时或离线/整句朗读自动降级为 `window.speechSynthesis`），弹窗提供 `🔊 美音`、`🔉 英音`、`🎧 点词自动读`、`🔊 朗读原句`，全站词表卡片均配 `🔊` 快捷发音按钮。
- **单词卡内原地多轮 AI 对话气泡**：点词弹出卡片内嵌 3 个快问胶囊 + 多轮对话气泡 + 输入框，自动抓取单词所在原句上下文。支持：
  - **电脑端免费 DS 账号直连（推荐）**：通过 [scripts/dsh_bridge_server.js](scripts/dsh_bridge_server.js) 自动桥接本机 DeepSeek Harness（DSH），读取 `/api/workbench-v2/` 或 `/api/dsh-bridge/` 的 `item.summary` 回显免费账号回复，零 API 费用；
  - **手机端免费 DeepSeek App 一键唤起**：隐藏 `iframe` 静默触发 `deepseek://` 并自动复制完整上下文提示词，不跳丢当前复习页面；
  - **可选自填 API Key**：仅保存在本机 `localStorage['opcet_ai_key_only']`，绝不进入 URL Hash、`OPENCET-v1:` 进度码、Cookie 或导出的离线 HTML。
- **QQ浏览器五通道防丢持久化 + 滚动位置自动恢复**：`localStorage` + `IndexedDB` + `document.cookie` + `URL Hash #s=` + `window.name` 五重备份；节流保存每个阶段的阅读滚动位置与小节打卡，重开/刷新自动恢复原位；支持 `💾 进度码` 一键复制、粘贴还原与导出带进度的独立离线 HTML。

---

## 快速开始

### 方式 1：在线访问或直接打开本地文件（零构建）
- 直接访问在线版：https://weiqiluo-hias.github.io/open-cet-guide/（或单文件演示页 https://weiqiluo-hias.github.io/open-cet-guide/demo/）；
- 或克隆仓库后用 Chrome / Edge / QQ浏览器 打开根目录 `index.html` / 单文件离线版 [docs/demo/index.html](docs/demo/index.html)：
```bash
git clone https://github.com/WeiQiLuo-HIAS/open-cet-guide.git
```

### 方式 2：启动本地服务 + DSH 免费 AI 账号桥接（推荐）
在仓库根目录执行（需 Node.js >= 18，零第三方依赖）：
```bash
node scripts/dsh_bridge_server.js
```
浏览器访问 `http://127.0.0.1:8097`：
- 若电脑已运行 DeepSeek Harness（DSH），脚本会自动读取 `~/.dsh/workbench-v2/runtime-endpoint.json` 并开启 `/api/dsh-bridge/` 同源直连通道，网页与单词卡内即可直接免费多轮对话。

### 方式 3：GitHub Actions 自动部署到 GitHub Pages
仓库已内置 [.github/workflows/pages.yml](.github/workflows/pages.yml)：
1. Fork 或推送到你自己的 GitHub 仓库 `main` 分支；
2. 打开仓库 `Settings → Pages`，将 `Source` 设为 `GitHub Actions`；
3. 每次更新 `index.html`、`css/**`、`js/**` 或 `docs/demo/**` 并推送到 `main`，工作流会自动构建 `_site/`（含主站与 `/demo/`）并发布！

---

## 目录结构

```text
open-cet-guide/
├── index.html                  # 主入口页面（无 type="module"，支持 file:// 与 http）
├── css/
│   └── styles.css              # 安静学术讲义排版、护眼暗色主题、手机5格拇指栏、A4打印样式
├── js/
│   ├── data.js                 # 五大阶段全双语数据 + CET_LEMMA_MAP + CET_GLOSSARY
│   └── app.js                  # 交互引擎、五通道持久化、原地多轮AI对话、进度码导入导出
├── scripts/
│   ├── dsh_bridge_server.js    # 零依赖本地静态服务 + DSH 自动桥接代理（端口 8097）
│   ├── build_portable.py       # 打包单文件离线演示页至 docs/demo/index.html
│   └── audit_opensource.js     # 自动化门禁：隐私扫描 / 语法 / 零外网 / 100%双语 / 100%词典覆盖
├── docs/
│   ├── GUIDE.md                # 详细使用、GitHub Pages 部署、DSH 接入与二次开发指南
│   └── demo/
│       └── index.html          # 自动生成的单文件零依赖离线演示页
├── README.md                   # 中文主页
├── README.en.md                # 英文主页
├── CHANGELOG.md                # 版本更新日志
└── LICENSE                     # MIT 开源协议
```

---

## 质量与隐私门禁校验

仓库内置全自动审计与打包脚本，提交前运行：
```bash
node scripts/audit_opensource.js
python scripts/build_portable.py
```
审计脚本强制验证：
1. 全仓个人隐私敏感词扫描 **0 命中**；
2. 全部 JS 文件 `node --check` 语法校验通过；
3. 零外网 CDN 资源、无 `type="module"`、API Key 严格隔离；
4. 五大阶段所有教学内容、练习题、范文、替换卡 **100% 双语非空**；
5. 全站非基础英文词汇 **100.00%** 命中离线词典 `CET_GLOSSARY`。

## 开源协议

基于 [MIT License](LICENSE) 开源，欢迎 Star、Fork 与贡献 PR！
