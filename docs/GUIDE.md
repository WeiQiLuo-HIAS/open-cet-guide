# OpenCET 使用、部署、DSH 接入与二次开发指南

本指南帮助你快速上手 **OpenCET**，完成 GitHub Pages 一分钟发布、电脑端免费 DeepSeek 账号桥接，以及自定义扩展词库与题库。

---

## 一、快速上手与备考路线

1. **选择你的考纲**：点击页面顶栏右侧 `CET-6` / `CET-4` 按钮切换考纲。
   - **CET-6**：重点提示学术讲座（20%）报告结构听法，作文目标 `150~200` 词，下午 `15:00~17:25` 考场时间轴。
   - **CET-4**：重点提示短篇新闻（7%）导语听法，作文目标 `120~180` 词，上午 `09:00~11:20` 考场时间轴。
2. **可选填写目标考试日**：在顶栏选择考试日期后，系统自动计算距考天数并高亮「推荐」阶段标签；不填也可点击顶部或手机端底部 5 格导航随时学习任意阶段。
3. **真题演练译文默认隐藏，听力真题真盲听不剧透**：
   - **阅读与段落匹配**：所有实战选择题与段落匹配默认隐藏段落/题干/选项的中文译文（保留英文虚线生词随时点查）；点击每题顶部的 `👁️ 点击查看本题译文` 可单独展开/收起本题译文，选中 A/B/C/D 作答后自动展开译文与逐项解析；如需全局常显，可点击顶栏 `练习译文：默认隐藏` 切换为 `练习译文：全部显示`。
   - **听力真题真盲听模式（阶段二 `2-2` 与阶段五 `5-1`）**：每道听力实战题内置完整双人对话或学术讲座 MP3 录音播放器（支持 `0.85x / 1.0x / 1.15x` 语速、`↺ -5s` 倒退与 `🔁 重听本题`）；**未作答前默认隐藏完整英文原文、英文提问 `Question:` 与选项中文译文**，让你模拟考场先听完作答，作答后自动展开完整原文（绿框高亮考点关键句 `isKey: true`）、逐句译文与逐项解析；也可按需点击 `📜 查看听力英文原文与提问` 或 `👁️ 查看本题中文译文` 单独展开。
4. **网页内置「🌙 睡前磨耳朵」5 轨连播播放器**：
   - 点击顶栏 `🌙 睡前磨耳朵` 按钮（或阶段四、阶段五页首快捷卡片），即可弹出 5 轨连播播放器，包含：阅读态度与强转折 15 词、因果逻辑与写作高频 15 词（含保底替换词）、4 段纯英长对话与讲座串烧、写作万能 7 句骨架、12 个中国主题翻译高频词块；
   - 支持 `0.85x / 1.0x / 1.15x` 倍速、顺序连播/单曲循环、**🌙 睡眠定时关闭（`不定时` / `播完本首` / `10分钟` / `20分钟` / `30分钟` 实时倒计时，到点自动暂停并静音）**、护眼暗色同步切换、锁屏界面 `MediaSession` 上/下一首与暂停控制、默认折叠的双语同步字幕（点击虚线英文词可直接弹出单词卡，浮层自动叠在播放器之上），并与听力真题、单词发音严格互斥。
5. **点词即查、双引擎真人发音与原地多轮 AI 对话**：
   - 全站所有带柔和虚线下划线的英文词均可点击，在底部弹出音标、词性、释义、搭配避坑与收藏按钮；
   - 选择题选项内的单词也已做防误触拦截，放心点词查询，不会误判交卷；
   - 弹窗顶部配备 `🔊 美音`、`🔉 英音`、`🎧 点词自动读` 开关及原句旁的 `🔊 朗读原句`；全站 16 熟词僻义、45 核心词与阶段五生词扫盲本卡片均配备 `🔊` 快捷发音按钮（在线优先真人发音，2 秒超时或离线/整句自动切换至浏览器 `speechSynthesis`）；
   - 弹窗内自带 **3 个快问胶囊** 与 **多轮对话气泡框**，自动携带当前单词所在原句上下文追问。
6. **进度防丢失与跨设备同步**：
   - 网页通过 `localStorage` + `IndexedDB` + `document.cookie` + `URL Hash #s=` + `window.name` 五通道实时保存你的滚动位置、小节打卡、做题记录、已熟词汇、睡前听完记录与作文草稿；
   - 手机微信聊天内若误点开临时预览页，建议点右上角「···」选「用 QQ浏览器 打开」并添加书签，或随时点顶栏 `💾 进度码` 复制 `OPENCET-v1:...` 备份，亦可一键导出包含当前进度的独立 HTML 文件。

---

## 二、免费 AI 助教接入教程（电脑 DSH 免费账号 & 手机 App）

### 1. 电脑端零 API 费用直连（DSH 免费账号桥接，推荐）
如果你在电脑使用 **DeepSeek Harness (DSH)** 并已登录免费 DeepSeek 账号：
1. 在项目根目录执行：
   ```bash
   node scripts/dsh_bridge_server.js
   ```
   （如需修改端口可传环境变量 `PORT=8899 node scripts/dsh_bridge_server.js`。）
2. 脚本会自动读取 `~/.dsh/workbench-v2/runtime-endpoint.json` 获取本机 DSH 服务地址，建立同源 `/api/dsh-bridge/` 与 `/api/workbench-v2/` 转发代理，并支持 `.mp3` 音频 MIME 类型与 HTTP `Range` (`206 Partial Content`) 进度条拖动。
3. 用浏览器打开 `http://127.0.0.1:8097`，顶栏及单词卡内通道会自动变为 `🟢 本地桥接 DSH 免费通道`，提交问题后会自动通过 `POST /dialogue` 发送并轮询读取 `item.summary` 回显回复。
4. 如果你直接通过 DSH 工作台的 `/preview` 同源路由打开本讲义，网页也会自动识别 `/api/workbench-v2/` 并免配置直连。

### 2. 手机端零配置使用（DeepSeek 免费 App）
1. 手机安装官方免费 **DeepSeek App**；
2. 在单词卡或全局 `🤖 AI 助教` 抽屉点 `📱 复制并唤起免费 DeepSeek App`，网页会把带上下文的完整提问写入剪贴板，并通过隐藏 `iframe` 静默唤起 `deepseek://`；
3. 切入 App 长按粘贴即可发送，复习完按返回键回到网页原进度位置。

### 3. 可选自填 API Key（严格本机隐私隔离）
若你希望在纯静态托管页面（如 GitHub Pages）上直接在网页流式输出回复，可在 `🤖 AI 助教 → ⚙️ 通道与接口设置` 中填入兼容 OpenAI Chat Completions 格式的接口地址与 API Key：
- API Key **仅写入浏览器独立键 `localStorage['opcet_ai_key_only']`**；
- **绝不会**出现在 URL `#s=`、进度码 `OPENCET-v1:`、Cookie、`window.name` 或“导出离线 HTML”档案中。

---

## 三、在线体验与 GitHub Pages 自动部署

- **在线学习网站**：https://weiqiluo-hias.github.io/open-cet-guide/
- **单文件离线演示页**：https://weiqiluo-hias.github.io/open-cet-guide/demo/
- **开源仓库地址**：https://github.com/WeiQiLuo-HIAS/open-cet-guide

1. **GitHub Actions 自动部署（内置工作流 [.github/workflows/pages.yml](../.github/workflows/pages.yml)）**：
   - 将仓库推送至 GitHub `main` 分支；
   - 进入仓库 `Settings → Pages`，`Build and deployment` 的 `Source` 选择 `GitHub Actions`；
   - 当 `index.html`、`css/**`、`js/**`、`audio/**`、`docs/demo/**` 或工作流本身发生变更推送时，工作流会自动构建 `_site/`（包含根路径主站、`audio/` 静态音频、`/demo/index.html` 单文件版与 `.nojekyll`）并发布上线。
2. **手动刷新音频与单文件离线演示版**：
   - 若更新了 `audio/` 下音频脚本，可运行 `python scripts/generate_audio.py` 生成标准 MP3 与 `audio/manifest.json`；
   - 每次修改 `index.html`、`css/`、`js/` 或 `audio/` 后，请运行：
     ```bash
     python scripts/build_portable.py
     ```
     将全部代码与 `audio/*.mp3`（内嵌为离线 Base64 音频表）打包为单个零依赖版至 `docs/demo/index.html`，再一并提交推送，即可同步更新 `/demo/` 页面。

---

## 四、二开与贡献指南（PR 提交前必跑门禁）

1. 所有教学文案、双语例句、词典词条位于 `js/data.js`；
2. 渲染逻辑与状态引擎位于 `js/app.js`；
3. 新增或修改任何英文内容后，务必同步补充 `CET_GLOSSARY`（与必要的 `CET_LEMMA_MAP`）并运行全自动审计门禁：
   ```bash
   node scripts/audit_opensource.js
   python scripts/build_portable.py
   ```
4. 门禁全部 PASS（隐私扫描 0 命中、JS 语法无误、零外网 CDN、100% 双语非空、100.00% 离线词典覆盖、API Key 隔离验证通过）后即可提交 Pull Request！
