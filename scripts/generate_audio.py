#!/usr/bin/env python3
"""
合成 OpenCET 全部 10 段零个人隐私真人语音 MP3 音频：
- 5 段真题级盲听录音（audio/drill_*.mp3）：Google Neural TTS 24kHz 64kbps 三声线（en-US / en-GB / en-AU），
  统一 0xFF 0xF3 0x84 0xC4 帧头 + 零爆音静音帧（每帧 192 字节 = 24ms）；
- 4 段中英双语「🌙 睡前磨耳朵」（bedtime_01, 02, 04, 05）：零废话直入核心，百度 TTS 16kHz 快语速通道
  （zh spd=7 64kbps + en/uk spd=5 24kbps + 16kHz 静音帧 0xFF 0xF3 0x38 0xC4 108 字节 = 36ms），
  文件头写入标准 288 字节 MPEG-2 Mono Xing 帧头（0xFF 0xF3 0x88 0xC4 + offset 13 Xing），防变调且进度条精准；
- 1 段纯英「🌙 睡前磨耳朵」（bedtime_03_listening.mp3）：0 中文废话，Google 24kHz 64kbps 三声线 + 极短 Part 标记；
- 输出 audio/manifest.json 供前端精准标注时长。
"""

import json
import os
import re
import struct
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
AUDIO_DIR = BASE_DIR / "audio"

PROXY_URL = os.environ.get(
    "OPENCET_TTS_PROXY", os.environ.get("CET6_TTS_PROXY", "http://127.0.0.1:7897")
)
GOOGLE_TTS_ENDPOINT = "https://translate.google.com/translate_tts"
BAIDU_TTS_ENDPOINT = "https://fanyi.baidu.com/gettts"

# MPEG-2 Layer III, 24kHz, 64kbps, Mono, no CRC, padding=0 -> 192 bytes = 24ms
SILENCE_FRAME_24K = b"\xff\xf3\x84\xc4" + (b"\x00" * 188)
FRAME_DURATION_24K_SEC = 0.024

# MPEG-2 Layer III, 16kHz, 24kbps, Mono, no CRC, padding=0 -> 108 bytes = 36ms
SILENCE_FRAME_16K = b"\xff\xf3\x38\xc4" + (b"\x00" * 104)
FRAME_DURATION_16K_SEC = 0.036

MAX_CHUNK_CHARS = 160
REQUEST_DELAY_SEC = 0.12
MAX_RETRIES = 3

_google_opener = urllib.request.build_opener(
    urllib.request.ProxyHandler({"http": PROXY_URL, "https": PROXY_URL})
)
_direct_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def make_silence_24k(seconds: float) -> bytes:
    """生成 24kHz 零爆音数字静音帧（每帧 24ms）。"""
    count = max(1, round(seconds / FRAME_DURATION_24K_SEC))
    return SILENCE_FRAME_24K * count


def make_silence_16k(seconds: float) -> bytes:
    """生成 16kHz 零爆音数字静音帧（每帧 36ms）。"""
    count = max(1, round(seconds / FRAME_DURATION_16K_SEC))
    return SILENCE_FRAME_16K * count


def make_xing_header_16k(audio_frames: int, audio_bytes: int) -> bytes:
    """构造 288 字节标准 MPEG-2 Mono Xing 帧头，确保混合 64kbps/24kbps 16kHz 音频进度条时长精准。"""
    total_frames = audio_frames + 1
    total_bytes = 288 + audio_bytes
    frame = bytearray(288)
    frame[0:4] = b"\xff\xf3\x88\xc4"
    xing_payload = b"Xing" + struct.pack(">III", 3, total_frames, total_bytes)
    frame[13 : 13 + len(xing_payload)] = xing_payload
    return bytes(frame)


def split_text_chunks(text: str, max_len: int = MAX_CHUNK_CHARS) -> list[str]:
    """按句末标点/逗号/空格安全切分，确保每段严格 <= max_len 字符。"""
    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return []
    if len(cleaned) <= max_len:
        return [cleaned]

    chunks: list[str] = []
    remaining = cleaned
    while len(remaining) > max_len:
        window = remaining[:max_len]
        split_at = -1
        for pattern in (
            r"[.!?。！？;；](?=\s|$)",
            r"[,，、:：](?=\s|$|[^\d])",
            r"\s+",
        ):
            matches = list(re.finditer(pattern, window))
            if matches:
                pos = matches[-1].end()
                if pos >= max_len // 3:
                    split_at = pos
                    break
        if split_at == -1:
            split_at = max_len
        part = remaining[:split_at].strip()
        if part:
            chunks.append(part)
        remaining = remaining[split_at:].strip()
    if remaining:
        chunks.append(remaining)
    return chunks


def extract_clean_mp3_frames(
    raw: bytes, expected_sr: int | None = None
) -> tuple[bytes, int, float]:
    """定位首个 0xFF 0xF3 帧头，逐帧提取有效 MPEG-2 Layer III 帧并返回 (bytes, frame_count, duration_sec)。"""
    idx = raw.find(b"\xff\xf3")
    if idx == -1:
        raise ValueError("未在返回数据中找到有效的 0xFF 0xF3 MP3 帧头")

    bitrates_mpeg2_l3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
    sample_rates_mpeg2 = [22050, 24000, 16000, 0]

    frames = bytearray()
    frame_count = 0
    duration_sec = 0.0
    pos = idx
    n = len(raw)

    while pos + 4 <= n:
        if raw[pos] == 0xFF and (raw[pos + 1] & 0xFE) == 0xF2:
            b2 = raw[pos + 2]
            br_idx = (b2 >> 4) & 0x0F
            sr_idx = (b2 >> 2) & 0x03
            padding = (b2 >> 1) & 0x01
            br = bitrates_mpeg2_l3[br_idx] * 1000
            sr = sample_rates_mpeg2[sr_idx]
            if br > 0 and sr > 0 and (expected_sr is None or sr == expected_sr):
                frame_len = (72 * br) // sr + padding
                if pos + frame_len <= n:
                    chunk = raw[pos : pos + frame_len]
                    frames.extend(chunk)
                    # Xing 元信息帧不计入语音时长，仅计入物理帧头
                    if not (frame_count == 0 and len(chunk) >= 17 and chunk[13:17] == b"Xing"):
                        duration_sec += 576.0 / sr
                    frame_count += 1
                    pos += frame_len
                    continue
        next_pos = raw.find(b"\xff\xf3", pos + 1)
        if next_pos == -1:
            break
        pos = next_pos

    if frame_count == 0 or not frames.startswith(b"\xff\xf3"):
        raise ValueError("未能提取出有效的 MPEG-2 Layer III 帧")
    return bytes(frames), frame_count, duration_sec


def fetch_google_tts_segment(text: str, lang: str) -> bytes:
    """请求 Google Neural TTS 24kHz 音频，带限流间隔与 3 次重试。"""
    chunks = split_text_chunks(text, MAX_CHUNK_CHARS)
    out = bytearray()

    for chunk in chunks:
        params = urllib.parse.urlencode(
            {"ie": "UTF-8", "tl": lang, "client": "tw-ob", "q": chunk}
        )
        url = f"{GOOGLE_TTS_ENDPOINT}?{params}"
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/124.0.0.0 Safari/537.36"
                ),
                "Referer": "https://translate.google.com/",
            },
        )

        last_err: Exception | None = None
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                with _google_opener.open(req, timeout=20) as resp:
                    raw = resp.read()
                clean_frames, _cnt, _dur = extract_clean_mp3_frames(raw, expected_sr=24000)
                out.extend(clean_frames)
                time.sleep(REQUEST_DELAY_SEC)
                last_err = None
                break
            except (urllib.error.URLError, TimeoutError, ValueError, OSError) as err:
                last_err = err
                wait_sec = 0.8 * attempt
                print(
                    f"  [google retry {attempt}/{MAX_RETRIES}] lang={lang} err={err} -> sleep {wait_sec:.1f}s",
                    flush=True,
                )
                time.sleep(wait_sec)
        if last_err is not None:
            raise RuntimeError(f"Google TTS 合成失败 (lang={lang}, text={chunk!r}): {last_err}") from last_err

    return bytes(out)


def fetch_baidu_tts_segment(text: str, lan: str, spd: int) -> bytes:
    """直连百度 TTS 16kHz 通道（zh spd=7 / en spd=5 / uk spd=5），无需代理。"""
    chunks = split_text_chunks(text, 180)
    out = bytearray()

    for chunk in chunks:
        params = urllib.parse.urlencode(
            {"lan": lan, "text": chunk, "spd": str(spd), "source": "web"}
        )
        url = f"{BAIDU_TTS_ENDPOINT}?{params}"
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/124.0.0.0 Safari/537.36"
                ),
                "Referer": "https://fanyi.baidu.com/",
            },
        )

        last_err: Exception | None = None
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                with _direct_opener.open(req, timeout=20) as resp:
                    raw = resp.read()
                clean_frames, _cnt, _dur = extract_clean_mp3_frames(raw, expected_sr=16000)
                out.extend(clean_frames)
                time.sleep(REQUEST_DELAY_SEC)
                last_err = None
                break
            except (urllib.error.URLError, TimeoutError, ValueError, OSError) as err:
                last_err = err
                wait_sec = 0.8 * attempt
                print(
                    f"  [baidu retry {attempt}/{MAX_RETRIES}] lan={lan} err={err} -> sleep {wait_sec:.1f}s",
                    flush=True,
                )
                time.sleep(wait_sec)
        if last_err is not None:
            raise RuntimeError(f"Baidu TTS 合成失败 (lan={lan}, text={chunk!r}): {last_err}") from last_err

    return bytes(out)


def render_script_to_mp3(
    filename: str,
    mode: str,
    steps: list[tuple[str, str | float]],
    force: bool = False,
) -> dict:
    """
    执行音频脚本并写入 audio/<filename>。
    mode:
      - "google24k": Google 24kHz 64kbps 三声线 + 24kHz 静音帧
      - "baidu16k": 百度 16kHz 通道（zh spd=7, en/uk spd=5）+ 16kHz 静音帧 + 288 字节 Xing 帧头
    """
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    out_path = AUDIO_DIR / filename

    if not force and out_path.is_file():
        existing = out_path.read_bytes()
        if len(existing) > 20 * 1024 and existing[:2] == b"\xff\xf3":
            _, frame_count, dur_sec = extract_clean_mp3_frames(existing)
            duration_sec = round(dur_sec, 2)
            mins = int(round(duration_sec)) // 60
            secs = int(round(duration_sec)) % 60
            duration_label = f"{mins:02d}:{secs:02d}"
            size_kb = round(len(existing) / 1024.0, 1)
            print(
                f"  -> SKIP (valid existing): {out_path.name} | {size_kb:.1f} KB | {duration_sec:.2f}s ({duration_label}) | header={existing[:4].hex()}",
                flush=True,
            )
            return {
                "file": f"audio/{filename}",
                "bytes": len(existing),
                "sizeKb": size_kb,
                "frames": frame_count,
                "durationSec": duration_sec,
                "durationLabel": duration_label,
            }

    buf = bytearray()
    print(f"Synthesizing {filename} ({mode}, {len(steps)} steps)...", flush=True)

    if mode == "baidu16k":
        for kind, val in steps:
            if kind == "pause":
                buf.extend(make_silence_16k(float(val)))
            elif kind == "zh":
                buf.extend(fetch_baidu_tts_segment(str(val), "zh", 7))
            elif kind == "en":
                buf.extend(fetch_baidu_tts_segment(str(val), "en", 5))
            elif kind == "uk":
                buf.extend(fetch_baidu_tts_segment(str(val), "uk", 5))
            else:
                raise ValueError(f"未知 baidu16k 步骤类型: {kind}")

        audio_body = bytes(buf)
        _, audio_frames, _ = extract_clean_mp3_frames(audio_body, expected_sr=16000)
        xing_hdr = make_xing_header_16k(audio_frames, len(audio_body))
        data = xing_hdr + audio_body
    elif mode == "google24k":
        for kind, val in steps:
            if kind == "pause":
                buf.extend(make_silence_24k(float(val)))
            else:
                buf.extend(fetch_google_tts_segment(str(val), kind))
        data = bytes(buf)
    else:
        raise ValueError(f"未知合成模式: {mode}")

    if len(data) == 0 or data[:2] != b"\xff\xf3":
        raise RuntimeError(f"输出校验失败：{filename} 为空或前两字节非 0xFF 0xF3")

    _, frame_count, dur_sec = extract_clean_mp3_frames(data)
    duration_sec = round(dur_sec, 2)
    mins = int(round(duration_sec)) // 60
    secs = int(round(duration_sec)) % 60
    duration_label = f"{mins:02d}:{secs:02d}"

    out_path.write_bytes(data)
    size_kb = round(len(data) / 1024.0, 1)
    print(
        f"  -> OK: {out_path.name} | {size_kb:.1f} KB | {duration_sec:.2f}s ({duration_label}) | header={data[:4].hex()}",
        flush=True,
    )
    return {
        "file": f"audio/{filename}",
        "bytes": len(data),
        "sizeKb": size_kb,
        "frames": frame_count,
        "durationSec": duration_sec,
        "durationLabel": duration_label,
    }


def build_all_scripts() -> list[tuple[str, str, list[tuple[str, str | float]]]]:
    # 1. 阶段二 sec2B 听力实战 1 · 6 轮双人长对话（市立博物馆翻修）
    l1_dialogue = [
        ("en-US", "Hi Claire, I heard the municipal museum just wrapped up its spring renovation. Did the west wing stay open to the public?"),
        ("pause", 0.65),
        ("en-GB", "Yes, thankfully. The contractors worked in stages, so the west wing stayed open the entire time and visitors were really happy with the new lighting."),
        ("pause", 0.65),
        ("en-US", "That sounds ideal. I was worried people might complain about construction noise or that the city council might delay the expansion proposal."),
        ("pause", 0.65),
        ("en-GB", "Actually, the council approved our plan months ago, and the noise barriers worked surprisingly well. However, we did run into a serious financial headache."),
        ("pause", 0.65),
        ("en-US", "Oh no, what happened? Did the new gallery displays turn out too costly?"),
        ("pause", 0.65),
        ("en-GB", "Not the displays. While the museum renovated its west wing smoothly, the original roof repairs exceeded the municipal budget by nearly forty percent."),
    ]
    drill_l1_steps = [
        ("pause", 0.35),
        *l1_dialogue,
        ("pause", 1.0),
        ("en-AU", "Question: What problem did the museum encounter during the renovation?"),
        ("pause", 0.4),
    ]

    # 2. 阶段二 sec2B 听力实战 2 · Section C 学术讲座（远程办公与团队创新）
    l2_lecture = [
        ("en-AU", "Today, let us examine a puzzling trend in modern workplaces: why do remote teams often struggle to generate breakthrough ideas?"),
        ("pause", 0.55),
        ("en-AU", "When innovation slows down, many managers first blame video software that crashes during brainstorming, or they suspect that employees work shorter hours at home."),
        ("pause", 0.55),
        ("en-AU", "Yet recent productivity data reveals that remote staff actually log longer daily hours and complete routine tasks efficiently."),
        ("pause", 0.6),
        ("en-AU", "However, the primary reason remote teams lose creative spark is not poor software, but the disappearance of spontaneous hallway conversations."),
        ("pause", 0.55),
        ("en-AU", "Without those brief, unplanned chats between meetings, colleagues rarely stumble upon fresh connections across different departments."),
    ]
    drill_l2_steps = [
        ("pause", 0.35),
        *l2_lecture,
        ("pause", 1.0),
        ("en-US", "Question: According to the speaker, why do remote teams often lose creativity?"),
        ("pause", 0.4),
    ]

    # 3. 阶段二 sec2B 听力实战 3 · Section C 学术讲座结尾建议段（可穿戴健康设备）
    l3_lecture = [
        ("en-GB", "Before we finish today's lecture on digital medicine, let us look closely at wearable health trackers, such as smart watches and fitness bands."),
        ("pause", 0.55),
        ("en-GB", "Over the past few years, manufacturers have raced to extend battery life, lower retail prices, and install ever more sensitive heart-rate sensors."),
        ("pause", 0.55),
        ("en-GB", "While these hardware upgrades are impressive, many patients still hesitate to share continuous medical records because they worry about unauthorized leaks."),
        ("pause", 0.6),
        ("en-GB", "Ultimately, to ensure wearable health trackers truly serve patients, engineers must prioritize clear data privacy rules before adding new sensors."),
        ("pause", 0.55),
        ("en-GB", "Only when users feel their personal health information is genuinely safe will these devices reach their clinical potential."),
    ]
    drill_l3_steps = [
        ("pause", 0.35),
        *l3_lecture,
        ("pause", 1.0),
        ("en-US", "Question: What does the speaker advise engineers to do first?"),
        ("pause", 0.4),
    ]

    # 4. 阶段五 sec5A 听力实战 1 · 双人对话（专注学习块与记忆提取，严格吻合 s5_l1）
    s5_l1_dialogue = [
        ("en-GB", "Professor Lee, final exams are coming up soon. Many of my classmates are studying nonstop for several hours each night to cover every chapter."),
        ("pause", 0.6),
        ("en-US", "I see that quite often, Maya. Some students even consider skipping breaks before major examinations because they feel guilty whenever they pause."),
        ("pause", 0.6),
        ("en-GB", "Others think reviewing notes only once a month is enough if they read slowly. What routine actually works best?"),
        ("pause", 0.6),
        ("en-US", "Well, reviewing once a month lets key details fade, while marathon sessions quickly exhaust your working memory."),
        ("pause", 0.6),
        ("en-US", "Many listeners assume that longer study sessions automatically produce better grades. Actually, breaking study into focused twenty-five-minute blocks with short breaks improves recall far more."),
        ("pause", 0.6),
        ("en-GB", "That makes complete sense. So short focused sessions followed by brief rests really do keep the brain sharper."),
    ]
    drill_s5_l1_steps = [
        ("pause", 0.35),
        *s5_l1_dialogue,
        ("pause", 1.0),
        ("en-AU", "Question: What does the speaker recommend for better recall?"),
        ("pause", 0.4),
    ]

    # 5. 阶段五 sec5A 听力实战 2 · Section C 讲座（城市行道树环境与经济收益，严格吻合 s5_l2）
    s5_l2_lecture = [
        ("en-AU", "Today, let us examine why urban planners are rethinking the value of planting trees along city streets."),
        ("pause", 0.55),
        ("en-AU", "In the past, some officials treated street trees merely as visual decoration, while critics warned that pruning branches and clearing leaves raise city maintenance costs."),
        ("pause", 0.55),
        ("en-AU", "Meanwhile, when intense summer heat waves arrive, many households simply buy cooling fans and run air conditioners longer."),
        ("pause", 0.55),
        ("en-AU", "Yet field measurements across several cities show that shady tree canopies noticeably reduce street temperatures and shield apartment walls from direct sunlight."),
        ("pause", 0.6),
        ("en-AU", "To sum up, urban trees do far more than decorate streets; they cool neighborhoods during heat waves and lower household electricity bills."),
    ]
    drill_s5_l2_steps = [
        ("pause", 0.35),
        *s5_l2_lecture,
        ("pause", 1.0),
        ("en-US", "Question: What is the main point of the lecturer's conclusion?"),
        ("pause", 0.4),
    ]

    # 6. 睡前磨耳朵 01 · 阅读态度与强转折 15 词磨耳（零废话直出 · 百度 16kHz 快中文）
    vocab_a_items = [
        ("skeptical", "怀疑的，持保留态度的"),
        ("cautious", "谨慎的，小心的"),
        ("critical", "批评的，至关重要的"),
        ("objective", "客观的，目标"),
        ("optimistic", "乐观的"),
        ("disappointed", "失望的，沮丧的"),
        ("approving", "赞许的，认可的"),
        ("concerned", "担忧的，关切的"),
        ("whereas", "然而，鉴于，表对比"),
        ("nevertheless", "尽管如此，然而"),
        ("conversely", "相反地"),
        ("paradoxically", "矛盾的是，反常地"),
        ("albeit", "尽管，虽然，接短语"),
        ("notwithstanding", "尽管，虽然"),
        ("instead", "反而，取而代之"),
    ]
    bedtime_01_steps: list[tuple[str, str | float]] = [("pause", 0.15)]
    for word, zh in vocab_a_items:
        bedtime_01_steps.extend([
            ("en", word),
            ("pause", 0.25),
            ("uk", word),
            ("pause", 0.25),
            ("zh", zh),
            ("pause", 0.45),
        ])

    # 7. 睡前磨耳朵 02 · 因果逻辑与写作高频 15 词磨耳（零废话直出 · 百度 16kHz 快中文）
    vocab_b_items = [
        ("attribute", "把某事归因于", ""),
        ("stem", "源自，起源于", ""),
        ("trigger", "引发，触发", ""),
        ("consequence", "后果，负面结果", ""),
        ("inevitably", "不可避免地，必然地", ""),
        ("undermine", "逐渐削弱，破坏", ""),
        ("alleviate", "缓解，减轻", ""),
        ("indispensable", "不可或缺的", "necessary"),
        ("cultivate", "培养能力或习惯", "develop"),
        ("profound", "深远的，深刻的", "deep"),
        ("resilience", "韧性，抗压恢复力", "strength"),
        ("perspective", "视角，观点", "opinion"),
        ("sustainable", "可持续的，长期可维持的", "lasting"),
        ("perseverance", "毅力，坚持不懈", "effort"),
        ("prioritize", "优先考虑，把某事放首位", "focus on"),
    ]
    bedtime_02_steps: list[tuple[str, str | float]] = [("pause", 0.15)]
    for word, zh, backup in vocab_b_items:
        bedtime_02_steps.extend([
            ("en", word),
            ("pause", 0.25),
            ("uk", word),
            ("pause", 0.25),
            ("zh", zh),
        ])
        if backup:
            bedtime_02_steps.extend([
                ("pause", 0.20),
                ("zh", "保底"),
                ("pause", 0.15),
                ("en", backup),
            ])
        bedtime_02_steps.append(("pause", 0.45))

    # 8. 睡前磨耳朵 03 · 真题长对话与学术讲座纯英盲听串烧（0 中文废话 · Google 24kHz 三声线）
    urban_trees_demo = [
        ("en-AU", "Today, let us explore why urban trees grow faster yet die younger than forest trees."),
        ("pause", 0.55),
        ("en-AU", "At first glance, warmer city air and regular watering appear helpful for young saplings."),
        ("pause", 0.55),
        ("en-AU", "Surprisingly, excessive street lighting disrupts trees' seasonal dormancy and weakens frost resistance."),
        ("pause", 0.55),
        ("en-AU", "Ultimately, smart city planning should balance artificial lighting with ecological rhythms."),
    ]
    bedtime_03_steps: list[tuple[str, str | float]] = [
        ("pause", 0.25),
        ("en-US", "Part one."),
        ("pause", 0.45),
        *urban_trees_demo,
        ("pause", 0.9),
        ("en-US", "Part two."),
        ("pause", 0.45),
        *l1_dialogue,
        ("pause", 0.9),
        ("en-US", "Part three."),
        ("pause", 0.45),
        *l2_lecture,
        ("pause", 0.9),
        ("en-US", "Part four."),
        ("pause", 0.45),
        *l3_lecture,
        ("pause", 0.5),
    ]

    # 9. 睡前磨耳朵 04 · 写作 7 句万能三段式骨架循环（零废话直出 · 百度 16kHz 快中文）
    writing7_items = [
        (
            "Currently, an increasing number of individuals have come to recognize the immense significance of independent thinking, which sparks widespread discussion across society.",
            "如今，越来越多的人已经认识到独立思考的巨大意义，这在全社会引发了广泛讨论。",
        ),
        (
            "From my perspective, embracing technological innovation serves as an indispensable driving force behind both personal advancement and social progress.",
            "在我看来，拥抱技术创新是推动个人进步与社会发展的不可或缺的动力。",
        ),
        (
            "This phenomenon can primarily be attributed to the fact that modern knowledge updates rapidly, enabling individuals to fulfill their potential more effectively.",
            "这一现象主要归因于现代知识更新迅速，从而使个人能够更高效地发挥潜力。",
        ),
        (
            "Furthermore, cultivating independent thinking fosters lasting resilience, without which one can hardly thrive in an increasingly competitive era.",
            "此外，培养独立思考能够塑造持久的韧性，缺乏它便难以在竞争日益激烈的时代茁壮成长。",
        ),
        (
            "Conversely, without continuous innovation, it would be exceedingly difficult for young people to adapt to rapid changes or achieve lasting breakthroughs.",
            "相反，如果没有持续创新，年轻人将极难适应快速变化或取得持久突破。",
        ),
        (
            "Therefore, concerted efforts are required: on the one hand, individuals should proactively embrace new tools; on the other hand, schools and authorities ought to provide supportive platforms.",
            "因此，需要各方齐心协力：一方面，个人应当积极主动地拥抱新工具；另一方面，学校和有关部门应当提供支持平台。",
        ),
        (
            "Only in this way can we truly unlock the full potential of lifelong learning and embrace a more promising future.",
            "唯有如此，我们才能真正释放终身学习的全部潜力，并拥抱更加光明美好的未来。",
        ),
    ]
    bedtime_04_steps: list[tuple[str, str | float]] = [("pause", 0.15)]
    for en_sent, zh_sent in writing7_items:
        bedtime_04_steps.extend([
            ("en", en_sent),
            ("pause", 0.35),
            ("zh", zh_sent),
            ("pause", 0.55),
        ])

    # 10. 睡前磨耳朵 05 · 汉译英 12 个中国主题必背词块速听（零废话直出 · 百度 16kHz 快中文）
    trans12_items = [
        ("高铁网络", "high-speed railway network"),
        ("移动支付", "mobile payment"),
        ("义务教育", "compulsory education"),
        ("乡村振兴", "rural revitalization"),
        ("碳中和，减排", "carbon neutrality, cut emissions"),
        ("文化遗产", "cultural heritage"),
        ("改革开放", "reform and opening-up"),
        ("生活水平提升", "living standards have risen"),
        ("传统美德", "traditional virtues"),
        ("城乡差距缩小", "narrow the urban-rural gap"),
        ("绿色出行", "green commuting, eco-friendly travel"),
        ("历史悠久", "enjoy a long history"),
    ]
    bedtime_05_steps: list[tuple[str, str | float]] = [("pause", 0.15)]
    for zh_chunk, en_chunk in trans12_items:
        bedtime_05_steps.extend([
            ("zh", zh_chunk),
            ("pause", 0.25),
            ("en", en_chunk),
            ("pause", 0.30),
            ("en", en_chunk),
            ("pause", 0.45),
        ])

    return [
        ("drill_l1.mp3", "google24k", drill_l1_steps),
        ("drill_l2.mp3", "google24k", drill_l2_steps),
        ("drill_l3.mp3", "google24k", drill_l3_steps),
        ("drill_s5_l1.mp3", "google24k", drill_s5_l1_steps),
        ("drill_s5_l2.mp3", "google24k", drill_s5_l2_steps),
        ("bedtime_01_vocab_a.mp3", "baidu16k", bedtime_01_steps),
        ("bedtime_02_vocab_b.mp3", "baidu16k", bedtime_02_steps),
        ("bedtime_03_listening.mp3", "google24k", bedtime_03_steps),
        ("bedtime_04_writing7.mp3", "baidu16k", bedtime_04_steps),
        ("bedtime_05_trans12.mp3", "baidu16k", bedtime_05_steps),
    ]


def main() -> None:
    force = "--force" in sys.argv[1:]
    scripts = build_all_scripts()
    manifest: dict[str, dict] = {}
    total_bytes = 0
    total_sec = 0.0
    bedtime_sec = 0.0

    for filename, mode, steps in scripts:
        info = render_script_to_mp3(filename, mode, steps, force=force)
        manifest[info["file"]] = info
        total_bytes += info["bytes"]
        total_sec += info["durationSec"]
        if filename.startswith("bedtime_"):
            bedtime_sec += info["durationSec"]

    for filename, _, _ in scripts:
        p = AUDIO_DIR / filename
        if not p.is_file() or p.stat().st_size == 0:
            raise RuntimeError(f"校验失败：音频文件不存在或为空 -> {p}")
        head = p.read_bytes()[:2]
        if head != b"\xff\xf3":
            raise RuntimeError(f"校验失败：音频帧头非 0xFF 0xF3 -> {p} ({head.hex()})")

    manifest_path = AUDIO_DIR / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\n=== ALL {len(scripts)} MP3 TRACKS GENERATED & VERIFIED ===")
    print(f"Total size: {total_bytes / 1024:.1f} KB ({total_bytes / (1024 * 1024):.2f} MB)")
    print(f"Total {len(scripts)} tracks duration: {total_sec:.1f}s ({total_sec / 60:.2f} min)")
    print(f"Bedtime 5 tracks duration: {bedtime_sec:.1f}s ({bedtime_sec / 60:.2f} min)")
    print(f"Manifest written: {manifest_path}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
