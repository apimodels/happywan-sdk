#!/usr/bin/env python3
"""
happywan.py — Zero-dependency Python 3.9+ SDK & CLI for HappyWan (Alibaba Wan 4.0)

- Zero-code Browser Studio: https://happywan4.video
- REST API Keys & Docs:     https://apimodels.app/models/happywan
- Parameter Specification:  https://happywan4.video/happywan-api
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable, Dict, Optional

HAPPYWAN_RATIOS = ("adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16")
HAPPYWAN_RESOLUTIONS = ("480P", "720P", "1080P")
HAPPYWAN_TASK_TYPES = ("auto", "reference", "edit", "extend")
MAX_PROMPT_LENGTH = 25000
DEFAULT_BASE_URL = "https://api.apimodels.app/v1/video/generations"


class HappyWanValidationError(ValueError):
    """Raised before network submission when payload violates HappyWan constraints."""


def validate_payload(data: Dict[str, Any]) -> Dict[str, Any]:
    for forbidden in ("seed", "prompt_extend", "promptExtend"):
        if forbidden in data and data[forbidden] is not None:
            raise HappyWanValidationError(
                f'HappyWan rejects "{forbidden}" with HTTP 400. '
                f"Remove legacy Wan 3.0 '{forbidden}' (https://happywan4.video/happywan-vs-wan-3)."
            )

    prompt = data.get("prompt")
    has_media = bool(
        data.get("first_frame_url")
        or data.get("image_url")
        or data.get("last_frame_url")
        or data.get("reference_image_urls")
        or data.get("reference_video_urls")
        or data.get("reference_audio_urls")
    )
    if not has_media and (not isinstance(prompt, str) or not prompt.strip()):
        raise HappyWanValidationError("`prompt` is required when no input media is supplied (max 25,000 chars).")
    if isinstance(prompt, str) and len(prompt) > MAX_PROMPT_LENGTH:
        raise HappyWanValidationError(f"`prompt` exceeds 25,000 characters (got {len(prompt)}).")

    resolution = str(data.get("resolution", "720P")).upper()
    if resolution not in HAPPYWAN_RESOLUTIONS:
        raise HappyWanValidationError(
            f"Invalid `resolution` {resolution!r}. Expected one of {HAPPYWAN_RESOLUTIONS}."
        )

    ratio = data.get("ratio", "16:9")
    if ratio not in HAPPYWAN_RATIOS:
        raise HappyWanValidationError(
            f"Invalid `ratio` {ratio!r} ('auto' and '2:1' return HTTP 400). Expected one of {HAPPYWAN_RATIOS}."
        )

    task_type = data.get("reference_task_type")
    if task_type is not None and task_type not in HAPPYWAN_TASK_TYPES:
        raise HappyWanValidationError(
            f"Invalid `reference_task_type` {task_type!r}. Expected one of {HAPPYWAN_TASK_TYPES}."
        )

    default_dur = -1 if task_type == "edit" else 5
    duration = data.get("duration", default_dur)
    if isinstance(duration, bool) or not isinstance(duration, int) or not (duration == -1 or 2 <= duration <= 45):
        raise HappyWanValidationError(
            f"Invalid `duration` {duration!r}. Expected integer 2..45 or -1."
        )

    has_frames = bool(data.get("first_frame_url") or data.get("image_url") or data.get("last_frame_url"))
    ref_images = data.get("reference_image_urls") or []
    ref_videos = data.get("reference_video_urls") or []
    ref_audios = data.get("reference_audio_urls") or []
    has_refs = bool(ref_images or ref_videos or ref_audios)

    if has_frames and has_refs:
        raise HappyWanValidationError(
            "Frame inputs (`first_frame_url` / `last_frame_url`) and multimodal reference arrays "
            "(`reference_image_urls` / `reference_video_urls` / `reference_audio_urls`) are mutually exclusive."
        )
    if len(ref_images) > 50:
        raise HappyWanValidationError("`reference_image_urls` accepts at most 50 images.")
    if len(ref_videos) > 10 or len(ref_audios) > 10:
        raise HappyWanValidationError("`reference_video_urls` / `reference_audio_urls` accept at most 10 items each.")

    if task_type == "edit":
        if not ref_videos or ratio != "adaptive" or duration != -1:
            raise HappyWanValidationError(
                '`reference_task_type="edit"` requires `reference_video_urls`, `ratio="adaptive"`, and `duration=-1`.'
            )
    if task_type == "extend":
        if not ref_videos or ratio != "adaptive":
            raise HappyWanValidationError(
                '`reference_task_type="extend"` requires `reference_video_urls` (1-10 clips) and `ratio="adaptive"`.'
            )
        if ref_images or ref_audios:
            raise HappyWanValidationError(
                '`reference_task_type="extend"` accepts video inputs ONLY (`reference_video_urls`); images and audio are rejected.'
            )

    payload: Dict[str, Any] = {
        "model": data.get("model", "happywan"),
        "resolution": resolution,
        "ratio": ratio,
        "duration": duration,
        "audio": bool(data.get("audio", True)),
    }
    if isinstance(prompt, str) and prompt.strip():
        payload["prompt"] = prompt.strip()
    first_frame = data.get("first_frame_url") or data.get("image_url")
    if first_frame:
        payload["first_frame_url"] = first_frame
    if data.get("last_frame_url"):
        payload["last_frame_url"] = data["last_frame_url"]
    if ref_images:
        payload["reference_image_urls"] = list(ref_images)
    if ref_videos:
        payload["reference_video_urls"] = list(ref_videos)
    if ref_audios:
        payload["reference_audio_urls"] = list(ref_audios)
    if task_type:
        payload["reference_task_type"] = task_type
    if data.get("output_format"):
        payload["output_format"] = data["output_format"]
    if isinstance(data.get("return_last_frame"), bool):
        payload["return_last_frame"] = data["return_last_frame"]
    return payload


def _request_json(url: str, api_key: str, payload: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Accept": "application/json",
        "User-Agent": "happywan-api-python/1.0 (+https://happywan4.video)",
    }
    body = None
    method = "GET"
    if payload is not None:
        method = "POST"
        headers["Content-Type"] = "application/json"
        body = json.dumps(payload).encode("utf-8")

    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")
        raise RuntimeError(f"HappyWan HTTP {exc.code}: {detail}") from exc


def submit_task(
    data: Dict[str, Any],
    api_key: Optional[str] = None,
    base_url: str = DEFAULT_BASE_URL,
) -> str:
    key = api_key or os.environ.get("APIMODELS_API_KEY")
    if not key:
        raise RuntimeError(
            "Missing APIMODELS_API_KEY. Create one at https://apimodels.app/models/happywan "
            "or generate without code at https://happywan4.video."
        )
    validated = validate_payload(data)
    res = _request_json(base_url, key, validated)
    data_obj = res.get("data") or {}
    task_id = data_obj.get("taskId") or data_obj.get("task_id") or res.get("taskId") or res.get("task_id") or res.get("id")
    if not task_id:
        raise RuntimeError(f"Response missing task_id: {res}")
    return str(task_id)


def generate_video(
    data: Dict[str, Any],
    api_key: Optional[str] = None,
    base_url: str = DEFAULT_BASE_URL,
    poll_interval: float = 4.0,
    timeout: float = 900.0,
    on_progress: Optional[Callable[[str, str], None]] = None,
) -> Dict[str, Any]:
    key = api_key or os.environ.get("APIMODELS_API_KEY")
    if not key:
        raise RuntimeError("Missing APIMODELS_API_KEY.")
    task_id = submit_task(data, api_key=key, base_url=base_url)
    deadline = time.monotonic() + timeout

    while time.monotonic() < deadline:
        time.sleep(poll_interval)
        url = f"{base_url}?{urllib.parse.urlencode({'task_id': task_id})}"
        status = _request_json(url, key)
        state = str(
            status.get("state") or status.get("status") or (status.get("data") or {}).get("state") or ""
        ).lower()
        if on_progress:
            on_progress(task_id, state)
        if state in ("completed", "succeeded", "success"):
            data_obj = status.get("data") or {}
            result_urls = data_obj.get("resultUrls") or status.get("resultUrls") or []
            video_url = (
                (result_urls[0] if result_urls else None)
                or status.get("video_url")
                or (status.get("output") or {}).get("video_url")
                or data_obj.get("video_url")
            )
            last_frame_url = data_obj.get("lastFrameUrl") or (status.get("output") or {}).get("last_frame_url")
            return {
                "task_id": task_id,
                "state": state,
                "video_url": video_url,
                "last_frame_url": last_frame_url,
                "raw": status,
            }
        if state in ("failed", "error", "canceled", "cancelled"):
            raise RuntimeError(f"HappyWan task {task_id} failed (0 charge): {status}")

    raise TimeoutError(f"HappyWan task {task_id} timed out after {timeout}s.")


def _run_self_test() -> None:
    p = validate_payload({"prompt": "21:9 alpine train with whistle", "duration": 10, "resolution": "720p", "ratio": "21:9"})
    assert p["resolution"] == "720P" and p["duration"] == 10
    for bad in (
        {"prompt": "x", "seed": 1},
        {"prompt": "x", "prompt_extend": True},
        {"prompt": "x", "ratio": "auto"},
        {"prompt": "x", "first_frame_url": "https://a/1.png", "reference_image_urls": ["https://a/2.png"]},
        {"prompt": "x", "reference_task_type": "edit", "reference_video_urls": ["https://a/1.mp4"], "ratio": "16:9", "duration": -1},
        {"prompt": "x", "reference_task_type": "extend", "reference_video_urls": ["https://a/1.mp4"], "reference_image_urls": ["https://a/2.png"], "ratio": "adaptive"},
    ):
        try:
            validate_payload(bad)
        except HappyWanValidationError:
            pass
        else:
            raise AssertionError(f"Expected validation failure for {bad}")
    assert validate_payload({"prompt": "a" * 24500, "model": "happywan-prime"})["model"] == "happywan-prime"
    print("happywan-api Python SDK self-test: 8/8 checks passed.")


def main() -> None:
    parser = argparse.ArgumentParser(description="HappyWan (Wan 4.0) Video Generation Python CLI")
    parser.add_argument("-p", "--prompt", help="Video & audio prompt (max 25,000 chars)")
    parser.add_argument("--model", default="happywan", help="happywan (Standard) or happywan-prime (Prime speed pool)")
    parser.add_argument("--duration", type=int, default=5, help="Duration 2..45 seconds or -1")
    parser.add_argument("--resolution", default="720P", help="480P, 720P, or 1080P")
    parser.add_argument("--ratio", default="16:9", help="adaptive, 21:9, 16:9, 4:3, 1:1, 3:4, or 9:16")
    parser.add_argument("--first-frame", help="Opening keyframe URL")
    parser.add_argument("--last-frame", help="Destination ending keyframe URL")
    parser.add_argument("--no-audio", action="store_true", help="Disable synchronized audio")
    parser.add_argument("--dry-run", action="store_true", help="Validate payload locally and print JSON")
    parser.add_argument("--self-test", action="store_true", help="Run built-in unit checks")
    args = parser.parse_args()

    if args.self_test:
        _run_self_test()
        return
    if not args.prompt:
        parser.print_help()
        return

    payload = validate_payload(
        {
            "model": args.model,
            "prompt": args.prompt,
            "duration": args.duration,
            "resolution": args.resolution,
            "ratio": args.ratio,
            "audio": not args.no_audio,
            "first_frame_url": args.first_frame,
            "last_frame_url": args.last_frame,
        }
    )
    if args.dry_run:
        print(json.dumps(payload, indent=2))
        return

    res = generate_video(
        payload,
        on_progress=lambda tid, st: print(f"[{tid}] state={st or 'queued'}", file=sys.stderr),
    )
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
