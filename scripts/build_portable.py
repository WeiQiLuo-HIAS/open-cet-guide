#!/usr/bin/env python3
"""将 OpenCET 讲义打包为单个零依赖离线演示 HTML（输出至 docs/demo/index.html）。"""

import re
from pathlib import Path


def build_portable() -> Path:
    root_dir = Path(__file__).resolve().parent.parent
    html_path = root_dir / "index.html"
    css_path = root_dir / "css" / "styles.css"
    data_js_path = root_dir / "js" / "data.js"
    app_js_path = root_dir / "js" / "app.js"
    out_dir = root_dir / "docs" / "demo"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "index.html"

    html = html_path.read_text(encoding="utf-8")
    css = css_path.read_text(encoding="utf-8")
    data_js = data_js_path.read_text(encoding="utf-8").replace("</script>", "<\\/script>")
    app_js = app_js_path.read_text(encoding="utf-8").replace("</script>", "<\\/script>")

    html = re.sub(
        r'<link\s+rel="stylesheet"\s+href="css/styles\.css"\s*/?>',
        lambda _m: f"<style>\n{css}\n</style>",
        html,
        count=1,
    )
    html = re.sub(
        r'<script\s+src="js/data\.js"\s*>\s*</script>',
        lambda _m: f"<script>\n{data_js}\n</script>",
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
    return out_path


if __name__ == "__main__":
    output_file = build_portable()
    size_kb = output_file.stat().st_size / 1024
    print(f"Generated standalone demo HTML: {output_file} ({size_kb:.1f} KB)")
