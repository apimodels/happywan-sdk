#!/usr/bin/env node
/**
 * happywan-api — Zero-dependency Node.js / TypeScript ESM SDK & CLI for HappyWan (Wan 4.0)
 *
 * - Browser Studio (no-code): https://happywan4.video
 * - REST API Gateway & Keys:  https://apimodels.app/models/happywan
 * - API Parameter Reference:  https://happywan4.video/happywan-api
 */

import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

export const HAPPYWAN_RATIOS = Object.freeze([
  'adaptive',
  '21:9',
  '16:9',
  '4:3',
  '1:1',
  '3:4',
  '9:16',
]);

export const HAPPYWAN_RESOLUTIONS = Object.freeze(['480P', '720P', '1080P']);
export const HAPPYWAN_TASK_TYPES = Object.freeze(['auto', 'reference', 'edit', 'extend']);
export const HAPPYWAN_MODELS = Object.freeze(['happywan', 'happywan-prime', 'happywan-preview']);
export const MAX_PROMPT_LENGTH = 25000;
export const DEFAULT_BASE_URL = 'https://api.apimodels.app/v1/video/generations';

export class HappyWanValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'HappyWanValidationError';
  }
}

/**
 * Validates and normalizes a HappyWan generation payload locally BEFORE calling
 * the network so callers catch Wan 3.0 migration traps (seed, prompt_extend,
 * auto/2:1 ratio, frame + reference array mutual exclusion) immediately.
 */
export function validateHappyWanPayload(input) {
  if (!input || typeof input !== 'object') {
    throw new HappyWanValidationError('Payload must be a non-null object.');
  }

  for (const forbidden of ['seed', 'prompt_extend', 'promptExtend']) {
    if (forbidden in input && input[forbidden] !== undefined) {
      throw new HappyWanValidationError(
        `HappyWan rejects "${forbidden}" with HTTP 400. Strip legacy Wan 3.0 "${forbidden}" before submitting (see https://happywan4.video/happywan-vs-wan-3).`,
      );
    }
  }

  const hasMedia = Boolean(
    input.first_frame_url ||
      input.image_url ||
      input.last_frame_url ||
      (input.reference_image_urls && input.reference_image_urls.length > 0) ||
      (input.reference_video_urls && input.reference_video_urls.length > 0) ||
      (input.reference_audio_urls && input.reference_audio_urls.length > 0),
  );
  if (!hasMedia && (typeof input.prompt !== 'string' || input.prompt.trim().length === 0)) {
    throw new HappyWanValidationError('`prompt` is required when no input media is supplied (up to 25,000 characters).');
  }
  if (typeof input.prompt === 'string' && input.prompt.length > MAX_PROMPT_LENGTH) {
    throw new HappyWanValidationError(`\`prompt\` exceeds 25,000 characters (got ${input.prompt.length}).`);
  }

  const resolution = String(input.resolution ?? '720P').toUpperCase();
  if (!HAPPYWAN_RESOLUTIONS.includes(resolution)) {
    throw new HappyWanValidationError(
      `Invalid \`resolution\` "${input.resolution}". Expected one of: ${HAPPYWAN_RESOLUTIONS.join(', ')}.`,
    );
  }

  const ratio = input.ratio ?? '16:9';
  if (!HAPPYWAN_RATIOS.includes(ratio)) {
    throw new HappyWanValidationError(
      `Invalid \`ratio\` "${ratio}" (note: "auto" and "2:1" return HTTP 400 upstream). Expected one of: ${HAPPYWAN_RATIOS.join(', ')}.`,
    );
  }

  const taskType = input.reference_task_type;
  if (taskType !== undefined && !HAPPYWAN_TASK_TYPES.includes(taskType)) {
    throw new HappyWanValidationError(
      `Invalid \`reference_task_type\` "${taskType}". Expected one of: ${HAPPYWAN_TASK_TYPES.join(', ')}.`,
    );
  }

  const duration = input.duration ?? (taskType === 'edit' ? -1 : 5);
  const validDuration =
    duration === -1 || (Number.isInteger(duration) && duration >= 2 && duration <= 45);
  if (!validDuration) {
    throw new HappyWanValidationError(
      `Invalid \`duration\` "${duration}". Expected an integer from 2 to 45 seconds, or -1 for automatic/edit duration.`,
    );
  }

  const hasFrameInputs = Boolean(input.first_frame_url || input.image_url || input.last_frame_url);
  const refImages = input.reference_image_urls ?? [];
  const refVideos = input.reference_video_urls ?? [];
  const refAudios = input.reference_audio_urls ?? [];
  const hasReferenceArrays = refImages.length > 0 || refVideos.length > 0 || refAudios.length > 0;

  if (hasFrameInputs && hasReferenceArrays) {
    throw new HappyWanValidationError(
      'Frame-locking fields (`first_frame_url` / `last_frame_url`) and multimodal reference arrays (`reference_image_urls` / `reference_video_urls` / `reference_audio_urls`) are mutually exclusive and return HTTP 400 if combined.',
    );
  }

  if (refImages.length > 50) {
    throw new HappyWanValidationError(`\`reference_image_urls\` supports at most 50 images (got ${refImages.length}).`);
  }
  if (refVideos.length > 10) {
    throw new HappyWanValidationError(`\`reference_video_urls\` supports at most 10 video clips (got ${refVideos.length}).`);
  }
  if (refAudios.length > 10) {
    throw new HappyWanValidationError(`\`reference_audio_urls\` supports at most 10 audio clips (got ${refAudios.length}).`);
  }

  if (taskType === 'edit') {
    if (refVideos.length === 0) {
      throw new HappyWanValidationError('`reference_task_type: "edit"` requires at least one URL in `reference_video_urls`.');
    }
    if (ratio !== 'adaptive') {
      throw new HappyWanValidationError('`reference_task_type: "edit"` requires `ratio: "adaptive"`.');
    }
    if (duration !== -1) {
      throw new HappyWanValidationError('`reference_task_type: "edit"` requires `duration: -1` (matches source clip length).');
    }
  }

  if (taskType === 'extend') {
    if (refVideos.length === 0) {
      throw new HappyWanValidationError('`reference_task_type: "extend"` requires 1–10 URLs in `reference_video_urls`.');
    }
    if (refImages.length > 0 || refAudios.length > 0) {
      throw new HappyWanValidationError(
        '`reference_task_type: "extend"` supports video inputs ONLY (`reference_video_urls`); images and audio are rejected in GA.',
      );
    }
    if (ratio !== 'adaptive') {
      throw new HappyWanValidationError('`reference_task_type: "extend"` requires `ratio: "adaptive"`.');
    }
  }

  const payload = {
    model: input.model ?? 'happywan',
    ...(typeof input.prompt === 'string' && input.prompt.trim() ? { prompt: input.prompt.trim() } : {}),
    resolution,
    ratio,
    duration,
    audio: input.audio ?? true,
  };

  if (input.first_frame_url || input.image_url) {
    payload.first_frame_url = input.first_frame_url ?? input.image_url;
  }
  if (input.last_frame_url) payload.last_frame_url = input.last_frame_url;
  if (refImages.length > 0) payload.reference_image_urls = refImages;
  if (refVideos.length > 0) payload.reference_video_urls = refVideos;
  if (refAudios.length > 0) payload.reference_audio_urls = refAudios;
  if (taskType) payload.reference_task_type = taskType;
  if (input.output_format) payload.output_format = input.output_format;
  if (typeof input.return_last_frame === 'boolean') payload.return_last_frame = input.return_last_frame;

  return payload;
}

export async function createHappyWanTask(input, options = {}) {
  const apiKey = options.apiKey ?? process.env.APIMODELS_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Missing APIMODELS_API_KEY. Create an API key at https://apimodels.app/models/happywan or test visually at https://happywan4.video.',
    );
  }
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  const payload = validateHappyWanPayload(input);

  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`HappyWan submit failed (HTTP ${res.status}): ${JSON.stringify(body)}`);
  }
  const taskId = body.data?.taskId ?? body.data?.task_id ?? body.taskId ?? body.task_id ?? body.id;
  if (!taskId) {
    throw new Error(`Unexpected response without task_id: ${JSON.stringify(body)}`);
  }
  return { taskId, raw: body };
}

export async function getHappyWanTask(taskId, options = {}) {
  const apiKey = options.apiKey ?? process.env.APIMODELS_API_KEY;
  if (!apiKey) {
    throw new Error('Missing APIMODELS_API_KEY.');
  }
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  const url = `${baseUrl}?task_id=${encodeURIComponent(taskId)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`HappyWan poll failed (HTTP ${res.status}): ${JSON.stringify(body)}`);
  }
  return body;
}

export async function generateHappyWanVideo(input, options = {}) {
  const pollIntervalMs = options.pollIntervalMs ?? 4000;
  const timeoutMs = options.timeoutMs ?? 15 * 60 * 1000;
  const { taskId } = await createHappyWanTask(input, options);
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollIntervalMs));
    const status = await getHappyWanTask(taskId, options);
    const state = String(status.state ?? status.status ?? status.data?.state ?? '').toLowerCase();
    options.onProgress?.({ taskId, state, raw: status });

    if (['completed', 'succeeded', 'success'].includes(state)) {
      const videoUrl =
        status.data?.resultUrls?.[0] ??
        status.resultUrls?.[0] ??
        status.video_url ??
        status.output?.video_url ??
        status.data?.video_url ??
        status.result?.video_url;
      const lastFrameUrl = status.data?.lastFrameUrl ?? status.output?.last_frame_url ?? null;
      return { taskId, state, videoUrl, lastFrameUrl, raw: status };
    }
    if (['failed', 'error', 'canceled', 'cancelled'].includes(state)) {
      throw new Error(`HappyWan task ${taskId} failed (0 charge): ${JSON.stringify(status)}`);
    }
  }
  throw new Error(`HappyWan task ${taskId} timed out after ${timeoutMs}ms.`);
}

function runSelfTest() {
  // 1. Valid 45s 21:9 long-take payload
  const p1 = validateHappyWanPayload({
    prompt: 'Anamorphic 21:9 tracking shot of an express train crossing a snowy viaduct at dawn.',
    duration: 15,
    resolution: '720p',
    ratio: '21:9',
    audio: true,
  });
  assert.equal(p1.resolution, '720P');
  assert.equal(p1.ratio, '21:9');
  assert.equal(p1.duration, 15);

  // 2. Valid Last-Frame-Only payload
  const p2 = validateHappyWanPayload({
    prompt: 'A paper lantern drifts across misty water and settles into the ending frame.',
    last_frame_url: 'https://happywan4.video/logo.png',
    duration: 5,
    resolution: '480P',
    ratio: 'adaptive',
  });
  assert.equal(p2.last_frame_url, 'https://happywan4.video/logo.png');

  // 3. Reject legacy seed & prompt_extend
  assert.throws(
    () => validateHappyWanPayload({ prompt: 'test', seed: 42 }),
    HappyWanValidationError,
  );
  assert.throws(
    () => validateHappyWanPayload({ prompt: 'test', prompt_extend: true }),
    HappyWanValidationError,
  );

  // 4. Reject mutual exclusion (first_frame_url + reference_image_urls)
  assert.throws(
    () =>
      validateHappyWanPayload({
        prompt: 'test',
        first_frame_url: 'https://example.com/a.png',
        reference_image_urls: ['https://example.com/b.png'],
      }),
    HappyWanValidationError,
  );

  // 5. Reject edit mode without adaptive/-1
  assert.throws(
    () =>
      validateHappyWanPayload({
        prompt: 'Replace background with rainy neon alley',
        reference_task_type: 'edit',
        reference_video_urls: ['https://example.com/in.mp4'],
        ratio: '16:9',
        duration: 5,
      }),
    HappyWanValidationError,
  );

  // 6. Reject extend with image/audio attachments + accept 20,000+ char prompts up to 25,000
  assert.throws(
    () =>
      validateHappyWanPayload({
        prompt: 'Continue shot',
        reference_task_type: 'extend',
        reference_video_urls: ['https://example.com/in.mp4'],
        reference_image_urls: ['https://example.com/char.png'],
        ratio: 'adaptive',
      }),
    HappyWanValidationError,
  );
  const longOk = validateHappyWanPayload({ prompt: 'a'.repeat(24500), model: 'happywan-prime' });
  assert.equal(longOk.model, 'happywan-prime');

  console.log('happywan-api Node.js SDK self-test: 7/7 checks passed.');
}

async function runCli(argv) {
  if (argv.includes('--self-test')) {
    runSelfTest();
    return;
  }
  const getArg = (flag) => {
    const idx = argv.indexOf(flag);
    return idx !== -1 ? argv[idx + 1] : undefined;
  };
  const prompt = getArg('--prompt') ?? getArg('-p');
  if (!prompt || argv.includes('--help') || argv.includes('-h')) {
    console.log(`happywan-api CLI (Alibaba HappyWan / Wan 4.0)
Browser Studio: https://happywan4.video
API Keys:       https://apimodels.app/models/happywan

Usage:
  APIMODELS_API_KEY=sk-... npx happywan-api --prompt "..." [options]

Options:
  -p, --prompt <text>         Video & audio description (up to 25,000 chars)
  --model <happywan|happywan-prime>  Standard or Prime speed pool (default: happywan)
  --duration <2..45|-1>       Duration in seconds (default: 5)
  --resolution <480P|720P|1080P>  Output resolution (default: 720P)
  --ratio <adaptive|21:9|16:9|4:3|1:1|3:4|9:16>  Aspect ratio (default: 16:9)
  --first-frame <url>         Opening keyframe image URL (i2v / flf)
  --last-frame <url>          Ending destination frame URL (flf / lf)
  --no-audio                  Generate silent MP4 instead of synced audio
  --out <path.mp4>            Download completed MP4 to local path
  --dry-run                   Validate payload locally without calling API
  --self-test                 Run built-in schema validation tests`);
    return;
  }

  const input = {
    model: getArg('--model') ?? 'happywan',
    prompt,
    duration: getArg('--duration') ? Number(getArg('--duration')) : 5,
    resolution: getArg('--resolution') ?? '720P',
    ratio: getArg('--ratio') ?? '16:9',
    audio: !argv.includes('--no-audio'),
    first_frame_url: getArg('--first-frame'),
    last_frame_url: getArg('--last-frame'),
  };

  const validated = validateHappyWanPayload(input);
  if (argv.includes('--dry-run')) {
    console.log(JSON.stringify(validated, null, 2));
    return;
  }

  const result = await generateHappyWanVideo(validated, {
    onProgress: ({ taskId, state }) => console.error(`[${taskId}] state=${state || 'queued'}`),
  });
  console.log(JSON.stringify(result, null, 2));

  const outPath = getArg('--out');
  if (outPath && result.videoUrl) {
    const mp4 = await fetch(result.videoUrl);
    if (!mp4.ok) throw new Error(`Failed to download MP4: HTTP ${mp4.status}`);
    await fs.writeFile(outPath, Buffer.from(await mp4.arrayBuffer()));
    console.error(`Saved MP4 to ${outPath}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli(process.argv.slice(2)).catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
