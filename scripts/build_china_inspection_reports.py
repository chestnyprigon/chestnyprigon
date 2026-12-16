#!/usr/bin/env python3
"""Build public-safe Russian summaries from Dongchedi full inspection reports.

The source databases are opened read-only. Only an explicit allowlist of report
fields is exported; VIN, inspector identity, seller data and source JSON are
never copied to the public summary.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlparse


SECTION_NAMES = {
    "外观检测": "Кузов и внешние элементы",
    "内饰检测": "Салон и оборудование",
    "重要部件检测": "Важные узлы автомобиля",
    "动力检测": "Силовая установка",
    "底盘检测": "Ходовая часть",
    "路试检测": "Проверка в движении",
}
BATTERY_NAMES = {
    "容量健康度": "Ёмкость батареи",
    "内阻健康度": "Внутреннее сопротивление",
    "电极健康度": "Состояние электродов",
    "电解质健康度": "Состояние электролита",
    "界面健康度": "Состояние элементов батареи",
}
PHOTO_CATEGORIES = {
    "外观": "Кузов и внешние элементы",
    "车辆外观": "Кузов и внешние элементы",
    "加强及结构件": "Структурные элементы кузова",
    "骨架检测": "Структурные элементы кузова",
    "内饰": "Салон и оборудование",
    "内饰功能": "Салон и оборудование",
    "底盘": "Ходовая часть",
    "动力": "Силовая установка",
    "核心驾驶": "Системы автомобиля",
    "重大问题检测": "Основные проверки",
    "路试": "Проверка в движении",
}
ALLOWED_IMAGE_HOST_SUFFIXES = (".byteimg.com", ".dcarimg.com")
MAX_PHOTOS_PER_CATEGORY = 8
MAX_REPORT_PHOTOS = 24


def json_object(value: object) -> dict:
    return value if isinstance(value, dict) else {}


def safe_count(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    integer = int(value)
    return integer if 0 <= integer <= 10000 else None


def safe_score(value: object, maximum: float = 10.0) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = float(value)
    return round(number, 2) if 0 <= number <= maximum else None


def image_url_allowed(value: object) -> bool:
    if not isinstance(value, str) or len(value) > 4096:
        return False
    parsed = urlparse(value)
    host = (parsed.hostname or "").lower()
    return parsed.scheme == "https" and any(
        host.endswith(suffix) for suffix in ALLOWED_IMAGE_HOST_SUFFIXES
    )


def source_payload(payload: str) -> dict:
    root = json_object(json.loads(payload))
    return json_object(root.get("data"))


def normalize_display(display: dict) -> dict | None:
    header = json_object(display.get("header_info"))
    date = header.get("inspection_time")
    if not isinstance(date, str) or len(date) > 32:
        date = None
    total_checks = safe_count(header.get("inspection_detect_count"))
    scores = json_object(header.get("inspection_condition_score"))
    total_score = safe_score(scores.get("total"))

    sections: list[dict] = []
    total_findings = 0
    tab_list = display.get("tab_list")
    if not isinstance(tab_list, list):
        return None
    for tab in tab_list:
        tab = json_object(tab)
        if tab.get("type") != 1001 or not isinstance(tab.get("data"), list):
            continue
        for item in tab["data"]:
            item = json_object(item)
            raw_name = item.get("name")
            label = SECTION_NAMES.get(raw_name) if isinstance(raw_name, str) else None
            if not label:
                continue
            counts = json_object(item.get("count"))
            passed = safe_count(counts.get("pass"))
            fixed = safe_count(counts.get("fixed"))
            warnings = safe_count(counts.get("warning"))
            finding_count = safe_count(item.get("defect_count"))
            if finding_count is None:
                finding_count = warnings
            score = safe_score(item.get("score"))
            section: dict = {"name": label}
            if passed is not None:
                section["passed"] = passed
            if fixed is not None:
                section["repaired"] = fixed
            if warnings is not None:
                section["remarks"] = warnings
                total_findings += warnings
            elif finding_count is not None:
                section["remarks"] = finding_count
                total_findings += finding_count
            if score is not None:
                section["score"] = score
            if isinstance(item.get("defect_image_list"), list):
                section["photoCount"] = safe_count(len(item["defect_image_list"])) or 0
            sections.append(section)

    if not sections:
        return None

    report: dict = {
        "version": 1,
        "provider": "Dongchedi",
        "date": date,
        "totalChecks": total_checks,
        "totalScore": total_score,
        "remarks": total_findings,
        "sections": sections,
        "evidencePhotos": [],
        "sourceNotice": "Сведения и оценки переданы Dongchedi; Честный пригон не проводил независимую проверку.",
    }

    for tab in tab_list:
        tab = json_object(tab)
        if tab.get("type") != 1002 or not isinstance(tab.get("data"), dict):
            continue
        battery = tab["data"]
        categories = []
        for item in battery.get("cate_list", []):
            item = json_object(item)
            raw_name = item.get("cate_name")
            name = BATTERY_NAMES.get(raw_name) if isinstance(raw_name, str) else None
            score = safe_score(item.get("score"), 100)
            if name and score is not None:
                categories.append({"name": name, "score": score})
        battery_score = safe_score(battery.get("score"), 100)
        if battery_score is not None:
            report["battery"] = {"score": battery_score, "categories": categories}
        break

    return report


def image_candidates(payload: str) -> dict[str, list[str]]:
    try:
        data = source_payload(payload)
    except (json.JSONDecodeError, TypeError):
        return {}
    grouped: dict[str, list[str]] = defaultdict(list)
    seen: set[str] = set()
    for group in data.get("detect_img_list", []):
        group = json_object(group)
        raw_category = group.get("cate_name")
        category = PHOTO_CATEGORIES.get(raw_category, "Фото замечаний")
        for defect in group.get("defect_list", []):
            defect = json_object(defect)
            for flaw in defect.get("flaw_detail", []):
                flaw = json_object(flaw)
                for detail in flaw.get("detail", []):
                    detail = json_object(detail)
                    urls = detail.get("picture")
                    if isinstance(urls, str):
                        urls = [urls]
                    if not isinstance(urls, list):
                        urls = []
                    for url in urls:
                        if image_url_allowed(url) and url not in seen:
                            seen.add(url)
                            grouped[category].append(url)
    return grouped


def build(args: argparse.Namespace) -> tuple[list[tuple[str, dict]], dict]:
    rows: dict[str, dict] = {}
    source_counts = {"raw_reports": 0, "normalized_reports": 0, "missing_sections": 0}
    for source_path in [args.bulk_db, args.mercedes_db]:
        path = Path(source_path)
        if not path.is_file():
            raise SystemExit(f"Missing read-only source database: {path}")
        db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
        query = """
            select r.sku_id, r.payload_json
            from raw_responses r
            join car_inspections i on i.sku_id = r.sku_id
            where r.endpoint_name = 'sku_detail_full'
              and i.has_dongchedi_10000622 = 1
            order by r.sku_id
        """
        source_ids: list[str] = []
        for sku_id, payload in db.execute(query):
            source_counts["raw_reports"] += 1
            try:
                data = source_payload(payload)
            except (json.JSONDecodeError, TypeError):
                source_counts["missing_sections"] += 1
                continue
            component = next(
                (
                    item
                    for item in data.get("components", [])
                    if str(json_object(item).get("type")) == "10000622"
                ),
                None,
            )
            if not component:
                source_counts["missing_sections"] += 1
                continue
            display = json_object(json_object(component.get("vo")).get("display"))
            report = normalize_display(display)
            if report:
                rows[str(sku_id)] = report
                source_ids.append(str(sku_id))
                source_counts["normalized_reports"] += 1
            else:
                source_counts["missing_sections"] += 1

        # Fetch only the defect-image payloads for normalized direct-report SKUs.
        query = """
            select sku_id, payload_json from raw_responses
            where endpoint_name = 'defect_imgs' and sku_id = ?
        """
        for sku_id in source_ids:
            found = db.execute(query, (sku_id,)).fetchall()
            grouped: dict[str, list[str]] = defaultdict(list)
            used: set[str] = set()
            for (_, payload) in found:
                for category, urls in image_candidates(payload).items():
                    for url in urls:
                        if url in used:
                            continue
                        used.add(url)
                        if len(grouped[category]) < MAX_PHOTOS_PER_CATEGORY and sum(map(len, grouped.values())) < MAX_REPORT_PHOTOS:
                            grouped[category].append(url)
            rows[sku_id]["evidencePhotos"] = [
                {"category": category, "url": url}
                for category, urls in grouped.items()
                for url in urls
            ][:MAX_REPORT_PHOTOS]
        db.close()

    with Path(args.output).open("w", encoding="utf-8") as output:
        for sku_id in sorted(rows, key=lambda value: (not value.isdigit(), int(value) if value.isdigit() else value)):
            output.write(json.dumps({"sku_id": sku_id, "reviewed_report_ru": rows[sku_id]}, ensure_ascii=False) + "\n")
    return list(rows.items()), source_counts


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--bulk-db", required=True)
    parser.add_argument("--mercedes-db", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    reports, stats = build(args)
    print(json.dumps({**stats, "output_rows": len(reports), "output_path": args.output}, ensure_ascii=False))


if __name__ == "__main__":
    main()
