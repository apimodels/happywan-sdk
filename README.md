# HappyWan API & Online Studio Guide — TypeScript & Python SDK (Wan 4.0)

> **Limited-Time 10% Off Official Price (until `2026-12-14 00:00 UTC`):** Both `happywan` Standard (**480P `$0.045/s` · 720P `$0.09/s` · 1080P `$0.18/s`**, regular GA `$0.05/$0.10/$0.20/s`) and `happywan-prime` Prime (**`$0.07344/$0.1512/$0.3024/s`** out) settle automatically at 90% of official rates across the SDK, [Web Playground](https://apimodels.app/models/happywan), [Creator MCP Studio (`/mcp`)](https://apimodels.app/mcp), and ComfyUI!

**English** | [简体中文](./README.zh-CN.md)

Zero-dependency **TypeScript / Node.js 18+** and **Python 3.9+** SDK, CLI, and pre-flight schema validator for **HappyWan** (`happywan` Standard & `happywan-prime` high-speed Prime, Alibaba's Wan 4.0 GA multimodal AI video generation model): **2 to 45 second** continuous single-pass MP4/MOV video synthesis (prompts up to **25,000 characters**) with **native synchronized audio**, **First-Frame**, **First + Last Frame**, **Last-Frame-Only**, **up to 70 multimodal reference assets** (50 images + 10 video clips + 10 audio tracks), watermark-free `lastFrameUrl`, and **1080p video edit & extend**.

- **Try HappyWan Online (No Code Browser Studio):** [**https://happywan4.video**](https://happywan4.video) — 4 interactive modes (`Text`, `Image`, `First+Last`, `Last Frame`), 2–45s duration, 7 aspect ratios including `21:9`, 75 one-time welcome credits for eligible new Google accounts (1× 5s 720p or 9s 480p clip), and 0 charge on failed renders.
- **50-Image Omni-Reference Web Playground & Instant REST API Keys (No Enterprise Cloud KYB):** [**https://apimodels.app/models/happywan**](https://apimodels.app/models/happywan) ([Official Usage & Prompt Guide](https://apimodels.app/happywan-guide) · [API Docs](https://apimodels.app/docs/happywan) · [184 Verified Clips & Prompts](https://apimodels.app/happywan-prompts)) — Permanently live in General Availability (no preview cutoff date), billed strictly per succeeded second: Standard (`model: "happywan"`) at **`$0.05/s` 480P · `$0.10/s` 720P · `$0.20/s` 1080P**, or Prime high-speed pool (`model: "happywan-prime"`) at **`$0.0816/s` · `$0.168/s` · `$0.336/s`** output (`$0.049 / $0.1008 / $0.2016/s` on input reference video).

---

## Where to Use HappyWan Online vs. REST API (Verified Dec 8, 2026)

| Access Option | Best For | Modes Supported | Pricing (Verified 2026-12-08) | Enterprise KYB Required? |
| :--- | :--- | :--- | :--- | :--- |
| **[HappyWan Web Studio (`happywan4.video`)](https://happywan4.video)** | Creators, filmmakers & marketers in browser | Text-to-Video, First-Frame, First+Last Frame, [Last-Frame-Only](https://happywan4.video/happywan-image-to-video) (2–45s + synced audio) | **8 / 15 / 30 credits/s** (480p / 720p / 1080p); **75 free welcome credits**; packs from **$11.90** ([Pricing](https://happywan4.video/pricing)) | **No** (1-click Google Sign-In) |
| **[apimodels.app Playground & REST API](https://apimodels.app/models/happywan)** | Creators (50-image web UI) & SaaS backends | Browser Playground (T2V, Frames, ≤50 ref images) **plus** REST API 70-asset `reference`, 1080p `edit`, `extend`, `mov`, clean `lastFrameUrl` | **Standard:** **$0.05/s** (480P) · **$0.10/s** (720P) · **$0.20/s** (1080P); **Prime:** $0.0816 / $0.168 / $0.336/s; failed **$0** | **No** (instant account & API key, permanent GA) |
| **Alibaba Cloud Model Studio** | Enterprise teams already on Alibaba Cloud | Full upstream `input.media[]` DashScope schema (`ap-southeast-1`) | Regional cloud metering (note: omitted resolution defaults to 1080P) | **Yes** (cloud account & regional setup) |

> **Production Availability Note:** Both `https://happywan4.video` and `https://apimodels.app/models/happywan` run HappyWan in **active general availability** (no preview cutoff date).

---

## 1. Quickstart: cURL (Async Submit & Poll)

HappyWan generation is asynchronous: submit a `POST` job to receive a `task_id`, then poll `GET ?task_id=...` every 3–5 seconds until `state` reaches `completed`.

```bash
# 1) Submit a 10-second 21:9 cinematic clip with native synchronized audio
curl -X POST https://api.apimodels.app/v1/video/generations \
  -H "Authorization: Bearer $APIMODELS_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "happywan",
    "prompt": "Anamorphic 21:9 tracking shot of a steam train crossing an alpine viaduct at sunrise. Steel wheels on rails and distant whistle.",
    "resolution": "720P",
    "ratio": "21:9",
    "duration": 10,
    "audio": true
  }'

# 2) Poll status until state === "completed"
curl "https://api.apimodels.app/v1/video/generations?task_id=YOUR_TASK_ID" \
  -H "Authorization: Bearer $APIMODELS_API_KEY"
```

---

## 2. Node.js / TypeScript SDK & CLI (Zero Dependencies)

```bash
git clone https://github.com/stimQQ/happywan-api.git
cd happywan-api
npm test
```

### CLI Usage

```bash
# Validate payload locally without spending credits (--dry-run)
node ./src/index.mjs \
  --prompt "A paper lantern drifts across misty dark water and settles into the ending frame, soft water ripples and night crickets." \
  --last-frame "https://happywan4.video/logo.png" \
  --duration 5 \
  --resolution 720P \
  --ratio adaptive \
  --dry-run

# Submit, poll, and download the finished MP4
APIMODELS_API_KEY="sk-..." node ./src/index.mjs \
  --prompt " Handheld 9:16 street-food closeup: sizzling chili oil poured over hand-pulled noodles, crisp crackle and steam." \
  --duration 8 \
  --resolution 720P \
  --ratio 9:16 \
  --out ./noodles.mp4
```

### Programmatic ESM / TypeScript Import

```ts
import { generateHappyWanVideo, validateHappyWanPayload } from './src/index.mjs';

const result = await generateHappyWanVideo(
  {
    prompt: 'Continuous 20-second steadicam shot following a cyclist through a neon night market in rain, wet tires and crowd chatter.',
    duration: 20,
    resolution: '720P',
    ratio: '16:9',
    audio: true,
  },
  {
    apiKey: process.env.APIMODELS_API_KEY,
    onProgress: ({ taskId, state }) => console.log(taskId, state),
  },
);

console.log('MP4 URL:', result.videoUrl);
```

---

## 3. Python 3.9+ SDK & CLI (Zero External Packages)

Uses Python's standard library only (`urllib.request`) — drop `python/happywan.py` directly into any FastAPI, Django, Airflow, or ComfyUI workflow.

```python
from python.happywan import generate_video

res = generate_video(
    {
        "prompt": "Macro product reveal: frosted glass perfume bottle rotating into the final hero frame, subtle glass chime.",
        "last_frame_url": "https://example.com/final-hero-frame.png",
        "duration": 6,
        "resolution": "1080P",
        "ratio": "adaptive",
        "audio": True,
    },
    on_progress=lambda task_id, state: print(f"[{task_id}] {state}"),
)
print("Rendered MP4:", res["video_url"])
```

---

## 4. Five HTTP 400 Traps Caught Automatically by This SDK

Migrating from **Wan 3.0** ([full Wan 3.0 → HappyWan diff](https://happywan4.video/happywan-vs-wan-3)) or **Seedance 2.5** ([HappyWan vs Seedance 2.5 benchmark](https://happywan4.video/happywan-vs-seedance-2-5))? Both `validateHappyWanPayload()` (JS/TS) and `validate_payload()` (Python) catch these 5 upstream HTTP 400 rejections locally before any network call:

1. **Removed legacy fields (`seed`, `prompt_extend`):** HappyWan rejects `seed` and `prompt_extend` with HTTP 400 instead of silently ignoring them.
2. **Strict `ratio` enum:** Only `adaptive`, `21:9`, `16:9`, `4:3`, `1:1`, `3:4`, and `9:16` are valid. Passing `"auto"` or `"2:1"` returns HTTP 400.
3. **Frame vs. Reference Mutual Exclusion:** You cannot combine `first_frame_url` / `last_frame_url` with `reference_image_urls` / `reference_video_urls` / `reference_audio_urls` in the same request.
4. **Video `edit` constraints:** `reference_task_type: "edit"` requires `reference_video_urls` (≥1 clip), `ratio: "adaptive"`, and `duration: -1` (matches input length).
5. **Video `extend` constraints:** `reference_task_type: "extend"` requires `reference_video_urls` (1–10 video clips ONLY; images and audio are rejected in GA) and `ratio: "adaptive"`. Note that tasks with input videos bill `input_video_seconds + output_video_seconds` (40% lower on input video in `happywan-prime`).

---

## Resources & Guides

- **Online Video Generator Studio:** [https://happywan4.video](https://happywan4.video)
- **First-Frame, First+Last & Last-Frame-Only Studio:** [https://happywan4.video/happywan-image-to-video](https://happywan4.video/happywan-image-to-video)
- **24 Copy-Ready HappyWan Prompts (45s & 21:9):** [https://happywan4.video/happywan-prompts](https://happywan4.video/happywan-prompts)
- **Wan 3.0 → HappyWan (Wan 4) Migration Guide:** [https://happywan4.video/happywan-vs-wan-3](https://happywan4.video/happywan-vs-wan-3)
- **HappyWan vs. Seedance 2.5 Comparison:** [https://happywan4.video/happywan-vs-seedance-2-5](https://happywan4.video/happywan-vs-seedance-2-5)
- **Free Credits & Per-Second Cost Calculator:** [https://happywan4.video/happywan-free](https://happywan4.video/happywan-free)
- **Structured AI & Product Facts (`/ai-info`):** [https://happywan4.video/ai-info](https://happywan4.video/ai-info) · [`llms.txt`](https://happywan4.video/llms.txt)
- **Official HappyWan Usage & Prompting Guide (EN/ZH/ES/PT):** [https://apimodels.app/happywan-guide](https://apimodels.app/happywan-guide)
- **184 Verified Community Clips & Prompts:** [https://apimodels.app/happywan-prompts](https://apimodels.app/happywan-prompts) · [Engineering Review](https://apimodels.app/happywan-review)
- **Developer Playground, REST API Keys & Docs:** [https://apimodels.app/models/happywan](https://apimodels.app/models/happywan) · [https://apimodels.app/docs/happywan](https://apimodels.app/docs/happywan)

## Disclaimer

`HappyWan (happywan4.video)` is an independent browser video generation studio powered by `apimodels.app` and is not affiliated with, endorsed by, or sponsored by Alibaba Group, Alibaba Cloud, Tongyi Lab, or Model Studio.

## License

MIT
