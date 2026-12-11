#!/usr/bin/env python3
"""将 OpenCET 讲义与 audio/*.mp3 打包为单个零依赖离线演示 HTML（输出至 docs/demo/index.html）。"""

import base64
import json
import re
from pathlib import Path


def build_embedded_audio_map(audio_dir: Path) -> dict[str, str]:
    embedded: dict[str, str] = {}
    if not audio_dir.is_dir():
        return embedded
    for mp3_path in sorted(audio_dir.glob("*.mp3")):
        raw = mp3_path.read_bytes()
        if not raw:
            continue
        b64 = base64.b64encode(raw).decode("ascii")
        embedded[f"audio/{mp3_path.name}"] = f"data:audio/mpeg;base64,{b64}"
    return embedded


def build_portable() -> tuple[Path, int]:
    root_dir = Path(__file__).resolve().parent.parent
    html_path = root_dir / "index.html"
    css_path = root_dir / "css" / "styles.css"
    data_js_path = root_dir / "js" / "data.js"
    app_js_path = root_dir / "js" / "app.js"
    audio_dir = root_dir / "audio"
    out_dir = root_dir / "docs" / "demo"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "index.html"

    html = html_path.read_text(encoding="utf-8")
    css = css_path.read_text(encoding="utf-8")
    data_js = data_js_path.read_text(encoding="utf-8").replace("</script>", "<\\/script>")
    app_js = app_js_path.read_text(encoding="utf-8").replace("</script>", "<\\/script>")

    embedded_audio = build_embedded_audio_map(audio_dir)
    audio_json = json.dumps(
        embedded_audio, ensure_ascii=True, separators=(",", ":")
    ).replace("</script>", "<\\/script>")
    audio_script = f"<script>\nwindow.CET_EMBEDDED_AUDIO = {audio_json};\n</script>"

    html = re.sub(
        r'<link\s+rel="stylesheet"\s+href="css/styles\.css"\s*/?>',
        lambda _m: f"<style>\n{css}\n</style>",
        html,
        count=1,
    )
    html = re.sub(
        r'<script\s+src="js/data\.js"\s*>\s*</script>',
        lambda _m: f"<script>\n{data_js}\n</script>\n{audio_script}",
        html,
        count=1,
    )
    html = re.sub(
        r'<script\s+src="js/app\.js"\s*>\s*</script>',
        lambda _m: f"<script>\n{app_js}\n</script>",
        html,
        count=1,
    )

    out_path.write_text(html, encoding="utf-8")
    return out_path, len(embedded_audio)


if __name__ == "__main__":
    output_file, audio_count = build_portable()
    size_bytes = output_file.stat().st_size
    size_kb = size_bytes / 1024
    size_mb = size_bytes / (1024 * 1024)
    print(
        f"Generated standalone demo HTML: {output_file} "
        f"({size_kb:.1f} KB / {size_mb:.2f} MB, embedded {audio_count} MP3 tracks)"
    )
