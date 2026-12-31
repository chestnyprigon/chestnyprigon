#!/usr/bin/env python3
"""Refresh expired Dongchedi image URLs in published China catalog rows.

The previous repair refreshed a listing's primary image but only refreshed
gallery rows when the old CDN path still matched. This script replaces gallery
rows by the source's current ordered image list and resumes from a local SQLite
checkpoint. It changes only image URL/media columns.
"""
from __future__ import annotations

import argparse
import fcntl
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import os
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OLD_CHECKPOINT = Path(
    "/Users/koredigital/.gemini/antigravity/brain/7e658a9a-eb03-4a60-8dc4-caa948be01aa/scratch/refresh_images_checkpoint_20261227.db"
)
SOURCE_SNAPSHOT = Path(
    "/Users/koredigital/.gemini/antigravity/brain/7e658a9a-eb03-4a60-8dc4-caa948be01aa/scratch/china_images_backup_20261227.json"
)
CHECKPOINT = ROOT / "scratch" / "china_image_gallery_repair_20261229.db"
LOCK_PATH = ROOT / "scratch" / "china_image_gallery_repair_20261229.lock"
SOURCE_HEADERS = {
    "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
    "Accept": "application/json, text/plain, */*",
    "Referer": "https://m.dongchedi.com/",
}


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    for path in (ROOT / ".env.local", ROOT / ".env"):
        if not path.exists():
            continue
        for line in path.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                env.setdefault(key.strip(), value.strip().strip('"').strip("'"))
    return env


def request_json(url: str, headers: dict[str, str], method: str = "GET", body: object | None = None):
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode()
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=30) as response:
        raw = response.read()
        return response.status, json.loads(raw) if raw else None


def cdn_path(url: str) -> str:
    return urllib.parse.urlparse(url).path.strip("/")


def extract_urls(payload: dict) -> list[str]:
    data = payload.get("data") or {}
    candidates: list[object] = []
    if isinstance(data, dict):
        for key in ("image_list", "pic_list", "list", "images"):
            if isinstance(data.get(key), list):
                candidates.extend(data[key])
        for tab in data.get("tab_list") or []:
            if isinstance(tab, dict):
                for key in ("image_list", "pic_list", "list", "images"):
                    if isinstance(tab.get(key), list):
                        candidates.extend(tab[key])
    elif isinstance(data, list):
        candidates.extend(data)
    urls: list[str] = []
    seen: set[str] = set()
    for item in candidates:
        if isinstance(item, str):
            url = item
        elif isinstance(item, dict):
            info = item.get("info") if isinstance(item.get("info"), dict) else item
            url = info.get("img_url") or info.get("url") or info.get("image_url") or info.get("origin_url") or info.get("pic_url")
        else:
            continue
        if isinstance(url, str) and url.startswith("http") and cdn_path(url) not in seen:
            seen.add(cdn_path(url))
            urls.append(url)
    return urls


def source_urls(sku_id: str, delay: float) -> list[str]:
    time.sleep(delay)
    url = f"https://api.dcarapi.com/motor/sh_info/api/picture/detail?sku_id={urllib.parse.quote(sku_id)}"
    status, payload = request_json(url, SOURCE_HEADERS)
    if status != 200 or not isinstance(payload, dict) or payload.get("status") not in (0, 200, None):
        return []
    return extract_urls(payload)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sku", help="repair one SKU only")
    parser.add_argument("--limit", type=int, help="limit this run for a canary")
    parser.add_argument("--delay", type=float, default=0.25, help="delay before each source request")
    parser.add_argument("--workers", type=int, default=2, help="concurrent source requests")
    args = parser.parse_args()
    LOCK_PATH.parent.mkdir(parents=True, exist_ok=True)
    lock_handle = LOCK_PATH.open("a", encoding="utf-8")
    try:
        fcntl.flock(lock_handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("A repair worker already holds the image-repair lock", flush=True)
        return

    env = load_env()
    base = env.get("NEXT_PUBLIC_SUPABASE_URL")
    key = env.get("SUPABASE_SERVICE_ROLE_KEY")
    if not base or not key:
        raise SystemExit("Supabase URL or service key is missing from .env.local")
    supa_headers = {"apikey": key, "Authorization": f"Bearer {key}", "Accept": "application/json"}
    backup_headers = {**supa_headers, "Prefer": "return=representation"}

    old = sqlite3.connect(f"file:{OLD_CHECKPOINT}?mode=ro", uri=True)
    candidates = [row[0] for row in old.execute("SELECT sku_id FROM sku_refresh_status WHERE status IN ('updated','unresolved') ORDER BY sku_id")]
    old.close()
    with SOURCE_SNAPSHOT.open(encoding="utf-8") as snapshot_file:
        snapshot = json.load(snapshot_file)
    listings_by_sku = {str(row["sku_id"]): row for row in snapshot["listings"]}
    images_by_sku: dict[str, list[dict]] = {}
    for image in snapshot["images"]:
        images_by_sku.setdefault(str(image["sku_id"]), []).append(image)
    if args.sku:
        candidates = [args.sku]

    CHECKPOINT.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(CHECKPOINT)
    conn.execute("CREATE TABLE IF NOT EXISTS repair_status (sku_id TEXT PRIMARY KEY, status TEXT NOT NULL, reason TEXT, photos INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)")
    conn.commit()
    completed = {row[0] for row in conn.execute("SELECT sku_id FROM repair_status WHERE status='completed'")}
    pending = [sku for sku in candidates if sku not in completed]
    if args.limit:
        pending = pending[:args.limit]
    print(f"Candidates={len(candidates)} completed={len(completed)} pending_this_run={len(pending)}", flush=True)

    def repair_sku(sku_id: str):
        stamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
        urls = source_urls(sku_id, args.delay)
        if not urls:
            raise RuntimeError("empty_fresh_gallery")
        old_listing = listings_by_sku.get(sku_id, {})
        old_images = images_by_sku.get(sku_id, [])
        old_primary_path = cdn_path(old_listing.get("primary_image_url") or "")
        primary_index = next((i for i, url in enumerate(urls) if cdn_path(url) == old_primary_path), 0)
        rows = [
            {"sku_id": sku_id, "position": pos, "public_url": image_url, "is_primary": pos == primary_index, "media_status": "ready"}
            for pos, image_url in enumerate(urls)
        ]
        upsert_url = f"{base}/rest/v1/china_catalog_images?on_conflict=sku_id%2Cposition"
        upsert_headers = {**backup_headers, "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"}
        request_json(upsert_url, upsert_headers, "POST", rows)
        patch_url = f"{base}/rest/v1/china_catalog_listings?{urllib.parse.urlencode({'sku_id': f'eq.{sku_id}'})}"
        request_json(patch_url, {**supa_headers, "Content-Type": "application/json", "Prefer": "return=minimal"}, "PATCH", {"primary_image_url": urls[primary_index]})
        if len(old_images) > len(urls):
            q = urllib.parse.urlencode({"sku_id": f"eq.{sku_id}", "position": f"gte.{len(urls)}"})
            request_json(f"{base}/rest/v1/china_catalog_images?{q}", {**supa_headers, "Content-Type": "application/json", "Prefer": "return=minimal"}, "PATCH", {"media_status": "failed", "is_primary": False})
        return sku_id, len(urls), stamp

    processed = 0
    with ThreadPoolExecutor(max_workers=max(1, min(args.workers, 4))) as pool:
        futures = {pool.submit(repair_sku, sku_id): sku_id for sku_id in pending}
        for future in as_completed(futures):
            sku_id = futures[future]
            stamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
            try:
                _, count, stamp = future.result()
                conn.execute("INSERT OR REPLACE INTO repair_status VALUES (?,?,?,?,?)", (sku_id, "completed", None, count, stamp))
            except Exception as error:
                conn.execute("INSERT OR REPLACE INTO repair_status VALUES (?,?,?,?,?)", (sku_id, "unresolved", str(error)[:160], 0, stamp))
            processed += 1
            if processed % 25 == 0:
                conn.commit()
                print(f"Progress={processed}/{len(pending)}", flush=True)
    conn.commit()
    done = conn.execute("SELECT count(*) FROM repair_status WHERE status='completed'").fetchone()[0]
    unresolved = conn.execute("SELECT count(*) FROM repair_status WHERE status='unresolved'").fetchone()[0]
    conn.close()
    print(f"RUN_COMPLETE completed_total={done} unresolved_total={unresolved}", flush=True)


if __name__ == "__main__":
    main()
