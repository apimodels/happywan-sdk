# HappyWan（阿里万相 4.0 / Wan 4）在线体验与 REST API 开源 SDK（TypeScript & Python）

[English](./README.md) | **简体中文**

零外部依赖的 **HappyWan（正式版标准档 `happywan` 与高速档 `happywan-prime`，兼容别名 `happywan-preview`，阿里万相 4.0 / Wan 4.0 多模态视频生成模型）** **Node.js / TypeScript** 与 **Python 3.9+** 异步调用 SDK、命令行工具（CLI）及本地参数校验器。支持最长 **25,000 字符**分镜提示词、单次连续直出 **2–45 秒** 带**原生同步语音/音效**的 480P / 720P / 1080P 视频，涵盖**文生视频**、**首帧图生视频**、**首尾帧过渡**、**仅尾帧（Last-Frame-Only 终点反推）**、**最多 70 个多模态参考素材**（50 图 + 10 视频 + 10 音频）、无水印尾帧 `lastFrameUrl` 以及 **1080P 视频编辑（`edit`）与续写延长（`extend`）**。

---

## 一、不用阿里云企业认证，现在哪里可以在线体验 HappyWan 或调用 API？

| 使用方式 | 适合人群 | 支持模式 | 计费与免费额度（2026-12-08 核验） | 是否需要企业认证 |
| :--- | :--- | :--- | :--- | :--- |
| **[HappyWan 在线视频工作台 (`happywan4.video`)](https://happywan4.video)** | 创作者、剪辑师、运营（网页免代码即开即用） | 文生视频、首帧图生视频、首尾帧、[仅尾帧控制](https://happywan4.video/happywan-image-to-video)（2–45 秒整数时长 + 7 种画幅含 `21:9` + 原生有声） | **480p: 8 积分/秒 · 720p: 15 积分/秒 · 1080p: 30 积分/秒**；符合条件的新 Google 账号赠送 **75 积分**（可免费生成 1 条 5 秒 720p 或 9 秒 480p 视频）；加油包 **$11.90 起永不过期**，生成失败 100% 退回积分 | **不需要**（Google 一键登录） |
| **[apimodels.app 在线工作台 + 统一 REST API](https://apimodels.app/zh/models/happywan)** | 创作者（50图参考网页直出）、独立开发者、SaaS 后端 | 网页端免代码工作台（文生/首尾帧/50图参考，Standard & Prime 双档）+ API 70 素材参考（`reference`）+ 1080P 视频编辑（`edit`）+ 续写（`extend`）+ 无水印 `lastFrameUrl` | **Standard 标准档：$0.05/秒**（480P）· **$0.10/秒**（720P）· **$0.20/秒**（1080P）；**Prime 高速档**：输出 $0.0816 / $0.168 / $0.336/秒（输入参考视频 $0.049 / $0.1008 / $0.2016/秒）；失败 **$0** | **不需要**（个人注册即用，**GA 正式版长期稳定开放，无 12 月 7 日预览过期限制**） |
| **阿里云百炼 / Model Studio** | 已有阿里云国际站/国内站企业体系的团队 | 官方原生 DashScope 接口 | 按云账号区域计费（注：不传分辨率默认按 1080P 计费） | **需要**实名认证与云账号配置 |

> **可用性说明**：`https://happywan4.video` 与 `https://apimodels.app/models/happywan` 均处于**正式版长期稳定运行状态**（早期预览阶段已升级为 Standard / Prime 正式通道，不存在过期停用问题）。

---

## 二、30 秒快速调用（cURL / Node.js / Python）

### 1. cURL 异步提交与轮询

```bash
# 第一步：提交 10 秒 21:9 电影宽画幅有声视频任务
curl -X POST https://api.apimodels.app/v1/video/generations \
  -H "Authorization: Bearer $APIMODELS_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "happywan",
    "prompt": "21:9 变形宽银幕跟拍镜头：清晨蒸汽火车驶过白雪覆盖的高架石桥，铁轨摩擦声与远处清脆汽笛声同步。",
    "resolution": "720P",
    "ratio": "21:9",
    "duration": 10,
    "audio": true
  }'

# 第二步：每 3-5 秒轮询一次任务状态，state 为 completed 时返回 video_url
curl "https://api.apimodels.app/v1/video/generations?task_id=返回的TASK_ID" \
  -H "Authorization: Bearer $APIMODELS_API_KEY"
```

### 2. Node.js / TypeScript 命令行与 SDK

```bash
git clone https://github.com/stimQQ/happywan-api.git
cd happywan-api
npm test

# 先在本地离线校验参数合法性（不消耗额度）
node ./src/index.mjs \
  --prompt "纸灯笼顺着薄雾缭绕的夜色水面缓缓漂流，最终精准停靠在尾帧构图位置，轻柔水波声与夜虫鸣叫。" \
  --last-frame "https://happywan4.video/logo.png" \
  --duration 5 \
  --resolution 720P \
  --ratio adaptive \
  --dry-run

# 正式提交并自动下载成片 MP4
APIMODELS_API_KEY="sk-..." node ./src/index.mjs \
  --prompt "9:16 竖屏特写：滚烫红油淋在手擀面上，滋啦作响并腾起热气。" \
  --duration 8 \
  --resolution 720P \
  --ratio 9:16 \
  --out ./output.mp4
```

### 3. Python 3.9+ 零依赖调用（仅标准库）

```python
from python.happywan import generate_video

result = generate_video(
    {
        "prompt": "20 秒一镜到底跟拍：雨夜霓虹夜市里骑行者穿行而过，湿滑地面轮胎水花声与人群环境音。",
        "duration": 20,
        "resolution": "720P",
        "ratio": "16:9",
        "audio": True,
    },
    on_progress=lambda tid, state: print(f"[{tid}] 状态={state}"),
)
print("成片地址:", result["video_url"])
```

---

## 三、从 Wan 3.0 / Seedance 迁移必看的 5 个 HTTP 400 避坑规则

本仓库内置的 `validateHappyWanPayload()`（JS/TS）与 `validate_payload()`（Python）会在发请求前本地拦截以下 5 个高频报错（详见 [Wan 3.0 升级差异指南](https://happywan4.video/happywan-vs-wan-3)）：

1. **禁止传 `seed` 与 `prompt_extend`**：HappyWan 上游不兼容这两个字段，传入会直接返回 `HTTP 400`。
2. **`ratio` 仅限 7 个合法枚举**：`adaptive`、`21:9`、`16:9`、`4:3`、`1:1`、`3:4`、`9:16`（传 `auto` 或 `2:1` 会直接 400）。
3. **首尾帧与多参考数组互斥**：`first_frame_url` / `last_frame_url` 不能与 `reference_image_urls` / `reference_video_urls` / `reference_audio_urls` 同时传入。
4. **`edit` 视频编辑模式硬性约束**：`reference_task_type: "edit"` 必须传入 `reference_video_urls`、设置 `ratio: "adaptive"` 且 `duration: -1`。
5. **`extend` 视频延长模式硬性约束**：正式版 `reference_task_type: "extend"` **仅支持传入 1–10 段视频文件（`reference_video_urls`）**，不支持混传图片或音频，且必须设置 `ratio: "adaptive"`（含输入视频的任务按 `输入视频秒数 + 输出视频秒数` 计费，Prime 高速档输入视频享 6 折单价）。

---

## 四、实用文档与提示词库

- **HappyWan 在线生成工作台**：[https://happywan4.video](https://happywan4.video)
- **首帧 / 首尾帧 / 仅尾帧在线生成指南**：[https://happywan4.video/happywan-image-to-video](https://happywan4.video/happywan-image-to-video)
- **24 条可直接复制的 45 秒长镜头与有声提示词**：[https://happywan4.video/happywan-prompts](https://happywan4.video/happywan-prompts)
- **HappyWan vs Seedance 2.5 深度对比**：[https://happywan4.video/happywan-vs-seedance-2-5](https://happywan4.video/happywan-vs-seedance-2-5)
- **HappyWan 官方使用与提示词实战指南（45 秒分镜公式 / 70 素材 @ 绑定 / 声音方言符号）**：[https://apimodels.app/zh/happywan-guide](https://apimodels.app/zh/happywan-guide)
- **184 条实测视频与逐字提示词库**：[https://apimodels.app/zh/happywan-prompts](https://apimodels.app/zh/happywan-prompts) · [深度工程测评](https://apimodels.app/zh/happywan-review)
- **在线工作台、REST API 参数手册与价格表**：[https://apimodels.app/zh/models/happywan](https://apimodels.app/zh/models/happywan) · [https://apimodels.app/zh/docs/happywan](https://apimodels.app/zh/docs/happywan) · [https://happywan4.video/happywan-api](https://happywan4.video/happywan-api)

## 独立性声明

`HappyWan (happywan4.video)` 是基于 `apimodels.app` 接口构建的独立在线视频生成工作台，与阿里巴巴集团、阿里云、通义实验室及 Model Studio 无隶属或官方背书关系。
