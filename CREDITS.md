# Credits, Licenses & Originality Statement（制作与版权说明）

## 1. 文学灵感与原创红线

- **灵感来源**：Margaret Atwood, *The Blind Assassin*（2000，布克奖获奖作品）。本作仅借其**套层叙事（现实中的人写小说、小说里的世界反照现实）**、**Zycron / 萨基尔-诺恩星球与盲刺客的意象**、**被剥夺声音者以指尖书写**以及**纽扣、剪刀/袖刃、相机银盐、署名权**等母题进行原创演绎。
- **著作权保护声明**：原小说仍在著作权保护期内。本作是非官方、非商业的文学致敬作品，与 Margaret Atwood、McClelland & Stewart 或任何出版方无关。
- **100% 原创文本**：游戏内所有连载小说（36 页、6 章）、18 份剪报、6 封萨布丽娜书信、24 枚纽扣标本故事、NPC 对白、掌心释义、契约「记忆白页」独白、结局诗行与主线叙事**全部由本项目原创撰写**，未摘录、未翻译、未改写复述原著具体段落。游戏内标题页、帮助页与「关于」页均展示此声明。
- **玩法借鉴边界**：跑酷、攀爬、信仰之跃、草车藏身、鸟瞰同步、契约暗杀与防反属于动作潜行游戏的通用机制致敬；本作**不使用**任何刺客信条 / 育碧专有名称（无 Animus、Abstergo、Assassin Brotherhood 标识等）、角色、地图、文本或美术素材。对应概念均为本作原创命名：「翻页换相」「灵视 / 盲感声呐」「盲梭行会」「织梭刃」「记忆白页」。

## 2. 角色与阵营命名说明

艾丽丝（Iris）、劳拉（Laura）、雷妮（Reenie）、迈拉·斯特吉斯（Myra Sturgess）、诺瓦尔·切斯（Norval Chase）、亚历克斯·托马斯（Alex Thomas）、格里芬（Griffen）等角色姓名与部分家族姓氏呼应原作人物关系以建立文学致敬坐标；但其在游戏中的身份细节、经历、对白、命运分支与全部剧情事件均为本作重新创作的架空演绎，与小说原文情节不逐一对应。白纱祭女、织针长者、白冠执政官、萨基尔-诺恩各契约目标等均为本作原创角色。

## 3. 美术资产（`public/art/`，本地打包）

以下 **10 张 WebP 图像**由 AI 图像生成工具按本项目撰写的详细油画厚涂提示词专门生成，并在本地经 PIL 统一裁切/缩放/转码，无任何外部图床或网络热链：

| 文件 | 用途 | 规格 |
| --- | --- | --- |
| `key-art.webp` | 标题页主视觉背景（双相之城与纽扣/袖刃意象油画） | 1920×1080 |
| `char-assassin.webp` | 织书相盲刺客 / 织针长者立绘 | 768×1152 |
| `char-iris.webp` | 艾丽丝（现实相主角）立绘 | 768×1152 |
| `char-laura.webp` | 劳拉·切斯立绘 | 768×1152 |
| `char-maiden.webp` | 白纱祭女立绘 | 768×1152 |
| `char-alex.webp` | 亚历克斯·托马斯立绘 | 768×1152 |
| `char-reenie.webp` | 雷妮立绘 | 768×1152 |
| `char-myra.webp` | 迈拉·斯特吉斯立绘（绿裙围裙杂货铺柜台） | 768×1152 |
| `char-norval.webp` | 诺瓦尔·切斯立绘（粗花呢三件套与怀表、纽扣样板办公室） | 768×1152 |
| `boss-regent.webp` | 白冠执政官（Zycron 反派）立绘 | 768×1152 |

其余视觉资产全部为**程序化生成**：
- 路人/契约目标头像：内联 SVG data URI 木刻剪影（`game.ts` `cameoPortraitDataUri`、`dialogues.ts` `CITIZEN_PORTRAIT`）；
- 双月表面月海纹理与月晕：Canvas 2D 径向渐变 + 伪随机月海斑（`game.ts` `buildSkies`）；
- 所有 PBR 材质贴图（砖、石、湿鹅卵石、木、织物、金属等颜色/法线/粗糙度图）、UI 图标、打字机 SVG、羊皮纸纹理、光晕贴图：代码内 Canvas 2D / SVG 实时绘制。

## 4. 3D 建模、动画与音频

- **3D 模型**：100% 由 Three.js 参数几何体（`BoxGeometry`、`CylinderGeometry`、`SphereGeometry`、`ConeGeometry`、自定义缓冲几何合并等）程序化构建并写入 `GeoBatch` / `InstancedMesh`，**零外部 `.glb` / `.fbx` / `.obj` 模型文件**。大神塔、庄园宅邸、教堂、工厂、纺织车间、吊桥、渡槽、紫海黑帆船队、灯塔、陵墓、剧场舞台等均代码建模。
- **角色与动画**：自研 `HeroRig` 关节层级角色（头/躯干/肩/肘/髋/膝多关节）与程序化步态/攀爬/刺杀/防反/背尸/舞蹈姿态驱动，披风与织毯为风动布料模拟。
- **音频**：100% 由 Web Audio API（OscillatorNode、BiquadFilterNode、程序噪声 AudioBuffer）实时合成，**零外部音频采样文件**。

## 5. 开源运行时与第三方库

- **Three.js**（`three`）— MIT License。用于 WebGL 渲染、材质/几何合并、后处理（`EffectComposer` / `RenderPass` / `UnrealBloomPass` / `ShaderPass` / `OutputPass` 仅在「电影」画质启用）。
- **React / React DOM / React Router** — MIT License。来自模板工程，仅作为 `src/pages/Home.tsx` 页面挂载外壳（游戏本体由 `src/game/boot.ts` 单例启动并管理生命周期，兼容 React StrictMode 双挂载）。
- **Vite / TypeScript** — 构建工具链。
- **Playwright** — 开发期自动化验证工具（`scripts/verify-game.mjs`、`scripts/full-test.mjs`、`scripts/perf-test.mjs`），不打包进游戏产物。

## 6. 性能与测试环境记录

- 测试机型 GPU：`AMD Radeon 760M Graphics`（驱动接口 `ANGLE (AMD, ..., Direct3D11 vs_5_0 ps_5_0, D3D11)`，Windows，硬件加速开启）。
- 所有截图与性能数字均取自该真实硬件 GPU 的 Chrome 运行，不使用 SwiftShader 软件渲染冒充实测帧率。
- 最终交付构建：`npm run verify` 通过、`npm run verify:full` 24/24 大项通过、`npm run verify:perf` 14 组中位帧率全部 ≥ 60 FPS（具体逐场景数值见 `README.md` 第六节）。
