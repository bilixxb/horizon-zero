# HORIZON ZERO · 地平线 / 零

> **NO PIXELS. NO CEILING.**  
> 一款全部由 **ASCII 字符（0x20–0x7E）** 渲染画面与机载 HUD 的超音速地平线飞行游戏。  
> 从 **60 km/h** 起飞，按住 **F** 加力——没有速度上限，直到音爆在机翼上炸开。

[![License: MIT](https://img.shields.io/badge/License-MIT-ff934d.svg)](LICENSE)
![Single HTML](https://img.shields.io/badge/build-single%20HTML-f2ecdd.svg)
![ASCII only](https://img.shields.io/badge/render-ASCII%200x20--0x7E-8debe4.svg)

![HORIZON ZERO — 全 ASCII 超音速飞行](https://github.com/bilixxb/horizon-zero/releases/download/v1.0.0/cover.jpg)

**在线玩 / Play now：** <https://bilixxb.github.io/horizon-zero/> （GitHub Pages）  
**离线玩：** 打开仓库里的单文件版本 [`horizon-zero.html`](horizon-zero.html)（完全离线、零依赖，双击即可飞行）。  
**仓库：** <https://github.com/bilixxb/horizon-zero>

---

## 最初的请求（原文）

> 使用你最强的能力，使用html网页制作一个地平线飞行游戏，按F加速，初始速度为60km/h，可以无限加速到超音速，AAA级，包含平原，城市等场景地图，全部使用ascii字符渲染，包括HUD

本项目由 DeepSeek V4.1 Flash 在「1214 许愿式编程」中一轮直出：从空白文件夹开始，到可玩的单文件网页、五张程序化地图、测试、展示视频与开源发布。

## 它是什么

- **纯字符渲染**：实时 3D 场景、地形、城市天际线、玩家战机、检查门、速度线、音爆环、尾焰、爆炸与全部机载 HUD 都写在同一张字符网格里；画面缓冲区中只出现可打印 ASCII，不含任何位图、SVG 或 Canvas 矢量/像素绘图。网页外壳（标题、扇区列表、说明文案）才是普通 HTML/CSS。
- **真正没有速度上限**：速度以对数速度 `lnV = ln(v / 1 m/s)` 积分。按住 `F` 时 `d(lnV)/dt = 0.012 + 28 / e^lnV`，因此速度永远继续增长；HUD 的 `SPD` 与 `MACH` 从三位小数一路显示到科学计数法，不存在封顶值。
- **初始速度严格 60.0 km/h**：每次进入扇区、重飞或自动恢复后都精确回到 `60.0`。`Enter` 或点击橙色按钮开始。
- **HORIZON RUN 玩法**：沿扇区规划航线穿过发光的 `[ G-01 ]` 检查门。擦心穿门判定 `PERFECT PASS`，连击倍率与速度都会加分；漏门会断连击。撞上建筑/地形会损失机腹完整度并自动恢复到最近检查门前方，速度重置为 60.0 km/h，得分保留。
- **五张程序化扇区**：每张都有独立的地貌生成器、晨昏天空、材质配色、HUD 主题、航线和检查门高度。
- **程序化音频**：引擎、风噪、超燃冲压啸叫、过门和弦、音爆与坠毁全部由 Web Audio API 现场合成，不依赖音频文件。
- **单文件离线构建**：字体（WOFF2）、CSS 与全部 JS 被内联到一个 HTML 中，适合分享、投稿简介与离线保存。

### 实机截图

| | |
|---|---|
| ![出发终端](docs/screenshots/title.png) | ![AURELIA 暮光都会 · 60.0 km/h](docs/screenshots/city-60.png) |
| ![VERDANT DRIFT 超音速](docs/screenshots/plains-supersonic.png) | ![FROSTSPINE 极夜极光](docs/screenshots/frostspine.png) |
| ![COCKPIT 第一人称](docs/screenshots/cockpit.png) | ![HORIZON RUN 穿门得分](docs/screenshots/qa-gate.png) |

## 五张扇区

| # | 扇区 | 地貌与氛围 | 生成要点 |
|---|---|---|---|
| 01 | **AURELIA** 奥蕾莉亚 | 暮光都会、奥蕾莉亚河、中枢尖塔 | 160 m 城市街廓、程序化窗格与亮灯、跨河大桥、滨水高楼 |
| 02 | **VERDANT DRIFT** 翠野平原 | 晨光、金色麦田、林带、湖泊与远山 | 6 级 FBM 地形、旋转 24° 的拼布农田条纹、林地隆起、湖盆与雪线 |
| 03 | **CRIMSON MESA** 赤岩台地 | 正午、红砂岩台地、干河床 | 36 m 阶地量化、按高度分层着色的沉积岩带、沙丘波纹 |
| 04 | **PELAGIC BLUE** 翡翠群岛 | 碧海、浅滩、沙洲、棕榈岛链 | 噪声阈值岛屿、随水深变色的浅滩、波光、棕榈树冠 `A/v/^` |
| 05 | **FROSTSPINE** 霜脊极境 | 极夜、雪峰、冰川、冻结海面与极光 | 脊状噪声雪峰、冰裂缝字符、动态极光帘幕、星空 |

## 操作

| 按键 | 功能 |
|---|---|
| `Enter` / 点击 **开始飞行** | 从出发终端起飞（60.0 km/h） |
| **`F`（按住）** | **加力**——速度没有上限；`ArrowUp` 只负责抬头，不会加力 |
| `W` / `S`（或 ↑ / ↓） | 抬头 / 俯冲；松开后缓慢回平 |
| `A` / `D`（或 ← / →） | 左 / 右压坡度并协调转弯 |
| `Q` / `E` | 左 / 右方向舵微调 |
| `C` | 切换 追尾机位 / 座舱第一人称 |
| `H` | 切换 完整 HUD / 精简 HUD |
| `P` / `Esc` | 暂停 / 继续；暂停菜单可用鼠标点击 |
| `R` | 从当前扇区起点以 60.0 km/h 重新起飞 |
| `M` | 静音 / 恢复音频 |
| `1`–`5` | 切换扇区（标题界面预览，飞行中直接切场） |

> 触屏/手机：标题、扇区选择与暂停菜单支持点击；飞行操纵需要键盘。竖屏手机会转为可滚动的出发终端，横屏或桌面体验最佳。

## HUD 布局

- 顶部：品牌/扇区/`RUN` 计时/音频状态 + 方向刻度带。
- 中央：ILS 式 `+` 准星与 `±10 / ±20 / ±30` 俯仰梯（保持固定位置）。
- **底部居中**：`PROPULSION / ENVELOPE` 与 `NAVIGATION / HORIZON RUN` 两块数据面板并排（按用户后续要求从上方移到机尾/排气口所在的黄圈位置；会先清空该区域的场景字符以保证可读，但所有面板、边框与数据仍是 ASCII 字符）。
- 追尾机位把飞机上移，给底部数据面板让出空间；座舱模式保留同样的准星、梯尺和面板位置。

## 运行与开发

### 直接玩

下载或克隆仓库后，双击 [`horizon-zero.html`](horizon-zero.html) 即可。无需安装、无需联网。

### 从源码运行

```powershell
# 任意静态服务器都可以；仓库自带零依赖预览服务器
node tests/server.mjs
# 打开 http://127.0.0.1:4173/src/index.html
```

### 重新打包单文件

```powershell
node build.mjs
# 输出 ./horizon-zero.html
```

### 自动验收

```powershell
npm install            # 仅 playwright-core，本地浏览器测试用
node tests/qa.mjs      # 启动/60.0 km/h/F 加力/超音速/马赫 5/超长加速无溢出/过门/暂停/切图/控制台零错误
node tests/maps.mjs    # 逐张截图五张扇区
```

`tests/qa-report.json` 保存最近一次验收的逐项结果。验收使用真实 Chrome（Playwright CDP）执行，`window.HorizonZero` 提供只读状态与 `simulate(seconds, {thrust:true})` 固定步长测试入口。

## 实现说明

### 渲染管线

1. **字符网格**：桌面端约 112 × 41 个大号等宽字符，纵向按窗口比例自适应。每个格子只有一个 ASCII 码和颜色。
2. **DDA 体素/高度场求交**：读取 24×24 格（480 m 见方）的程序化区块；先沿网格推进，再在同一格内求顶面精确交点。高塔会截住从下向上看的射线，因此是真正的 3D 遮挡而不是背景贴片。
3. **语义字符**：不同材质有不同"字母表"——水波 `~ - =`、作物条纹 `= - ~`、草叶 `" ^ v`、冰面裂缝 `+ = - ~`、砂岩 `- = ~ +`、楼体按材质三档 `: + #` 与暖/冷窗灯 `O o * / = +`。
4. **天空**：解析渐变 + 有序抖动字符、太阳/月亮圆盘（`@` 与 `+` 光晕）、投影在 2450 m 云层平面的 FBM 云团、星点与双帘幕动态极光。
5. **飞机**：100 个三角面的 HZN-7 三角翼超音速战机（机身、座舱、两片主翼、尾翼、双垂尾、腹鳍、橙色脊线与前缘），逐三角面做 ASCII 光栅化与平面着色；另有双发尾焰、翼尖凝结尾迹、马赫锥冲击环、径向速度线与坠毁火球。
6. **HUD**：直接写入独立字符缓冲区，先清空面板区域的场景字符，再用两遍文字绘制（深色投影 + 彩色字形）保证任何背景上都能读清。

### 飞行与速度模型

- 初始 `v0 = 60 / 3.6 m/s`；`F` 按住时 `d(lnV)/dt = 0.012 + 28·e^(−lnV)`，即 `dv/dt = 0.012v + 28`。
- 松开 `F` 后 `dv/dt = -0.22·(v − v0)`，速度会缓慢回落到 60.0 km/h，但永远不会低于 60.0。
- 跨过马赫 1、2、5、10、25、50、100、250、1000 会依次播报飞行包线里程碑，并触发屏幕震动、音爆环节与 Web Audio 音爆。
- **极速状态**：HUD 的 `SPD` / `MACH` 可以直接进入 `E+06`…`E+300` 的科学计数法，状态行变为 `ULTRA-HYPER`。由于对 `lnV` 积分，放热/浮点溢出都发生在极远的未来。
- **位移压缩（游戏性设计）**：为了在几何级增长的速度下仍能操纵飞机并流式生成地块，超过约马赫 1.2 后的**世界位移速度**按对数压缩（`390 + 125·ln(1+(v−390)/125)`，更高区间再取一次对数），而**显示速度与马赫数不压缩、不封顶**。因此显示的马赫数始终是真实积分值，只是超高速时单位时间飞过的游戏世界距离增长得更慢——这是可玩性取舍，不是速度上限。

### 目录

```
horizon-zero/
├─ horizon-zero.html       ← 单文件成品（字体/CSS/JS 全部内联）
├─ src/
│  ├─ index.html           页面结构与文案
│  ├─ styles.css           出发终端、扇区面板、暂停弹窗、响应式
│  └─ js/
│     ├─ core.js           数学、噪声、颜色、格式、存储
│     ├─ scenarios.js      五张地图的配色与程序化区块生成器
│     ├─ world.js          区块流式加载、列高采样、碰撞查询
│     ├─ renderer.js       字符网格、天空、DDA 光线投射、材质字符、Canvas 文字绘制
│     ├─ aircraft.js       HZN-7 网格、三角面光栅化、尾焰/凝结尾迹/速度线/冲击环/火球
│     ├─ gates.js          检查门双环与航线标签
│     ├─ hud.js            全 ASCII HUD、方向带、俯仰梯、准星、警告与提示
│     ├─ audio.js          Web Audio 程序化引擎/风噪/音效
│     └─ game.js           飞行模型、规则、输入、菜单、主循环、公共验收接口
├─ assets/fonts/           JetBrains Mono / Barlow Condensed（OFL，运行时内联）
├─ tests/                  Playwright 冒烟/五图/验收/视频录制脚本
├─ build.mjs               单文件打包
└─ LICENSE                 MIT
```

### 已知边界

- 战机的世界位移在超高马赫数下采用上述对数压缩；HUD 的 `SPD`/`MACH` 数值本身无上限。
- 音频依赖浏览器 Web Audio（首次点击/按键后解锁），无声卡或系统禁用音频时会静默降级。
- 页面为桌面键盘飞行设计；触屏可完成选择扇区、开始、暂停与继续，但没有虚拟摇杆。
- 需要支持 Canvas 2D、Web Audio、ES2020 的现代浏览器（Chrome / Edge / Firefox / Safari 近两年版本）。

## 素材与许可

- 代码与文档：**MIT**，见 [LICENSE](LICENSE)。
- 字体：**JetBrains Mono**（JetBrains，SIL Open Font License 1.1）与 **Barlow Condensed**（Jeremy Tribby，SIL Open Font License 1.1），通过 Google Fonts API 获取精简拉丁子集并内联。
- 画面、飞机、地图、HUD、程序化音效均为本项目原创，无外部图片/音频/模型素材。

## 展示视频

约 60 秒的特色展示（真实 Chrome 运行录屏 + 章节标注 + 脚本合成的原创 Synthwave 配乐）：

- **成片下载（GitHub Release v1.0.0）：** [HORIZON-ZERO-showcase-60s.mp4](https://github.com/bilixxb/horizon-zero/releases/download/v1.0.0/horizon-zero-showcase.mp4)
- **封面：** [cover.jpg](https://github.com/bilixxb/horizon-zero/releases/download/v1.0.0/cover.jpg)
- 仓库内保留封面与投稿文案：[docs/video/cover.jpg](docs/video/cover.jpg)、[docs/video/bilibili-title.txt](docs/video/bilibili-title.txt)、[docs/video/bilibili-description.txt](docs/video/bilibili-description.txt)。

投稿标题：

> **震撼瘫坐！DeepSeek V4.1Flash 1214许愿式编程一轮直出超音速地平线飞行！**

> **发布状态说明**：视频、封面、标题与简介（含第一条消息原文与开源地址）均已备好；B 站上传页会强制跳转账号登录。制作环境中的浏览器只有游客 Cookie（无 `SESSDATA`/`DedeUserID`），因此在未扫码登录的情况下无法完成最终投稿，未生成 BV 号。登录后可先运行 `node tests/bili_probe.mjs` 复检登录态，再按 [docs/video/bilibili-description.txt](docs/video/bilibili-description.txt) 粘贴简介并上传。

---

**HORIZON ZERO** · HZN-7 Hypersonic Flight System · No pixels. No ceiling.
