"""Solana Stories narration: one episode's script -> one voice track + the timing the film is cut to.

Reads  web/src/short/episodes/<episode>/narration.script.json
       {"voice": "af_heart", "speed": 0.9, "lead": 0.6, "tail": 2.5,
        "lines": [{"id": "hook", "say": "text the voice reads", "caption": "text on screen", "pause": 0.4}, ...]}
       With "engine": "gemini", "voice" is a Gemini voice ("Charon") and "style" says how to read every line (a line
       can carry its own); "speed" doesn't apply.
Writes web/public/stories/<slug>/narration.m4a   (AAC, mono 48 kHz)
       web/src/short/episodes/<episode>/narration.ts
       export const NARRATION: Narration = {duration, lines: [{id, start, end, caption, chunks: [{text, start, end}],
                                                    words: [{text, start, end}]}]}

Every line is spoken on its own, so a re-take of one line leaves the others alone. Whisper then listens to each take:
its words time the captions and each caption word, for the film's beats (each clause's edges then move onto the pauses
in the take, which Whisper times loosely),
and a take whose words don't match the script fails the run, since nobody on this machine can listen to it. Kokoro and
Whisper run locally, so no text leaves the machine; with Gemini, each line's text goes to Google's Gemini API, and a
take Whisper doesn't match is retried up to twice.

Needs  macOS (afconvert encodes the AAC) and a Python 3 with numpy, soundfile and faster-whisper (Whisper small.en
       downloads on first use); kokoro-onnx for Kokoro.
Usage: python narrate.py <episode-dir-name> <slug> --models <dir with kokoro-v1.0.onnx, voices-v1.0.bin>
       python narrate.py <episode-dir-name> <slug> --key-file <file holding a Gemini API key>   (or GEMINI_API_KEY)
       Add --retake <id,...> to re-voice only those lines: every other line keeps its take and its caption timing
       from the current narration (re-encoded once more), and moves only as much as the lines before it do.
       Add --rechunk <id,...> to re-split those lines' captions on their kept takes, which Whisper times again.
A caption splits into phrases at its punctuation and halves long clauses on its own; a " / " in a script's caption
forces a break there and never shows.
"""

import argparse
import base64
import difflib
import io
import json
import os
import re
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parents[2]
RATE = 48_000
TARGET_RMS_DB = -19.0
PEAK_DB = -1.5
# A caption shows at most this many words, and breaks after punctuation when it can.
CHUNK_WORDS = 7


def norm_words(s: str) -> list[str]:
    # "$5 billion" is said "five billion dollars".
    s = re.sub(r"\$([0-9][0-9.,]*)\s*(billion|million|thousand)?", lambda m: f" {m[1]} {m[2] or ''} dollars ", s.lower())
    s = s.replace("$", " dollars ").replace("%", " percent ")
    s = re.sub(r"[^a-z0-9' ]+", " ", s)
    return [w for w in s.split() if w]


NUMBER_WORDS = set(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen "
    "eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand and".split()
)


def letters(words: list[str]) -> str:
    """The words as one run of letters, numbers dropped and homophones folded.

    Whisper writes numbers as digits where the script spells them out, joins "every one" into "everyone" and picks one
    of "they're / their / there", none of which is the voice getting a word wrong.
    """
    fold = {"they're": "there", "their": "there", "it's": "its", "you're": "your"}
    kept = [fold.get(w, w) for w in words if w not in NUMBER_WORDS and not re.fullmatch(r"[0-9]+", w)]
    return "".join(kept).replace("'", "")


def resample(a: np.ndarray, src: int, dst: int) -> np.ndarray:
    if src == dst:
        return a
    n = int(round(len(a) * dst / src))
    x = np.linspace(0, len(a) - 1, n)
    return np.interp(x, np.arange(len(a)), a).astype(np.float32)


def level(a: np.ndarray) -> np.ndarray:
    """Speech to a common loudness, then a hard ceiling under full scale."""
    voiced = a[np.abs(a) > 0.01]
    rms = np.sqrt(np.mean(voiced**2)) if len(voiced) else 1.0
    a = a * (10 ** (TARGET_RMS_DB / 20) / max(rms, 1e-6))
    ceil = 10 ** (PEAK_DB / 20)
    return np.clip(a, -ceil, ceil).astype(np.float32)


def trim(a: np.ndarray, rate: int) -> np.ndarray:
    """Cut the take's leading and trailing silence, keeping 40 ms of air."""
    on = np.where(np.abs(a) > 0.02)[0]
    if not len(on):
        return a
    pad = int(0.04 * rate)
    return a[max(0, on[0] - pad) : min(len(a), on[-1] + pad)]


# Where a caption line breaks well: before a verb or conjunction (subject | predicate), less so before a preposition,
# and never straight after a copula ("was | worth less" reads as two thoughts).
STRONG_STARTS = set("and but or which who was were is are be has have had take takes took kept brings lift reached".split())
WEAK_STARTS = set("than that after before with in on of for to one worth".split())
COPULAS = set("was were is are be been".split())


def split_clause(idx: list[int], cap: list[str]) -> list[list[int]]:
    """Halve a long clause near its middle at the best break; recurse."""
    n = len(idx)
    if n <= CHUNK_WORDS:
        return [idx]

    def bare(i: int) -> str:
        return re.sub(r"[^a-z']", "", cap[idx[i]].lower())

    def cost(p: int) -> float:
        word = bare(p)
        start = 0 if word in STRONG_STARTS else 0.5 if word in WEAK_STARTS else 2.0
        return abs(p - n / 2) + start + (2.0 if bare(p - 1) in COPULAS else 0) - p * 1e-3

    p = min(range(max(2, n // 2 - 2), min(n - 1, n // 2 + 3)), key=cost)
    return split_clause(idx[:p], cap) + split_clause(idx[p:], cap)


def shown(caption: str) -> str:
    """A script caption as it shows: without its " / " breaks."""
    return " ".join(w for w in caption.split() if w != "/")


def chunks(words: list[dict], caption: str) -> list[dict]:
    """Group the caption's words into short on-screen phrases, timed by Whisper's words.

    The caption is the script's text (it keeps "$599" and "BONK"); Whisper's words only supply the clock. The two
    split words differently ("memecoins" is heard as "meme coins"), so both sides are measured in letters, and a
    caption phrase starts and ends where its share of the line's letters falls in the spoken words.
    """
    cap: list[str] = []
    forced: set[int] = set()
    for w in caption.split():
        if w != "/":
            cap.append(w)
        elif cap:
            forced.add(len(cap) - 1)
    if not words or not cap:
        return []
    # Caption words that open a sentence (after a full stop, question or exclamation mark), not the line's first.
    opener = {i for i in range(1, len(cap)) if re.search(r"[.?!][\"'”’]?$", cap[i - 1])}
    # A word with no letters (a number) takes no share of the clock; its neighbours carry it.
    cap_len = [len(letters(norm_words(w))) for w in cap]
    spk_len = [len(letters(norm_words(w["word"]))) for w in words]
    cap_total, spk_total = max(1, sum(cap_len)), max(1, sum(spk_len))

    def time_at(frac: float, start: bool, number: bool) -> float:
        """A phrase that starts on a word boundary starts when the next word does, not when the last one ended. The two
        sides' letters drift by a letter here and there ("SOL" is heard as "Saul"), so within half a letter of a word's
        edge counts as on it.

        A number at the phrase's edge has no letters, so the letters stop short of it: "In November 2022," would end
        with "November" and leave the caption off screen while "2022" is still being said. Such an edge takes in the
        spoken numbers just outside it.
        """
        target = frac * spk_total
        acc = 0
        for i, (w, n) in enumerate(zip(words, spk_len)):
            if n == 0:
                continue
            if (start and target < acc + n - 0.5) or (not start and target <= acc + n + 0.5):
                t = w["start"] + (w["end"] - w["start"]) * max(0.0, target - acc) / n
                step = -1 if start else 1
                while number and 0 <= i + step < len(words) and spk_len[i + step] == 0:
                    i += step
                    t = words[i]["start" if start else "end"]
                return t
            acc += n
        return words[-1]["end"]

    def seam(frac: float) -> list[float]:
        """Where Whisper heard the two words either side of a phrase's start: from the start of the word before to the
        end of its first word. The pause the phrase starts after lies in there. The two sides' letters drift apart by a
        letter or two ("SOL" is heard as "Saul"), so the start goes to the nearest word boundary."""
        target = frac * spk_total
        acc = 0
        for i, n in enumerate(spk_len):
            if n and target < acc + n - 1e-6:
                b = i + 1 if target - acc > n / 2 and i + 1 < len(words) else i
                return [words[max(0, b - 1)]["start"], words[b]["end"]]
            acc += n
        return [words[-1]["start"], words[-1]["end"]]

    # Clauses end at punctuation; a long clause splits into balanced parts, so no phrase ends on a stray word. A phrase
    # the script marked off with " / " stays whole up to two words over the limit.
    groups: list[list[int]] = []
    clause: list[int] = []
    for i, w in enumerate(cap):
        clause.append(i)
        if re.search(r"[.,:;?!]$", w) or i in forced or i == len(cap) - 1:
            marked = i in forced or clause[0] - 1 in forced
            groups += [clause] if marked and len(clause) <= CHUNK_WORDS + 2 else split_clause(clause, cap)
            clause = []
    # A one-word clause rides with its neighbour when they fit together: the clause after it when it opens a sentence
    # ("anything. / Then, in its busiest month,"), since it's said after the full stop's pause; otherwise the one before.
    merged_groups: list[list[int]] = []
    for k, grp in enumerate(groups):
        lead = merged_groups[-1] if merged_groups else None
        fits = lead is not None and len(lead) + len(grp) <= CHUNK_WORDS + 1
        held_back = len(grp) == 1 and grp[0] in opener and k + 1 < len(groups)
        if fits and len(lead) == 1 and lead[0] in opener:
            merged_groups[-1] = lead + grp
        elif fits and (len(grp) == 1 or len(lead) == 1) and not held_back:
            merged_groups[-1] = lead + grp
        else:
            merged_groups.append(grp)
    before = [sum(cap_len[:i]) for i in range(len(cap) + 1)]

    def timed(i: int, j: int) -> dict:
        """Caption words i..j-1 as one timed span."""
        return {
            "text": " ".join(cap[i:j]),
            "start": time_at(before[i] / cap_total, True, cap_len[i] == 0),
            "end": time_at(before[j] / cap_total, False, cap_len[j - 1] == 0),
        }

    def opens(i: int) -> bool:
        """Caption word i starts a clause, or a phrase the script marked off with " / "."""
        return i == 0 or i - 1 in forced or bool(re.search(r"[.,:;?!]$", cap[i - 1]))

    return [
        {
            **timed(grp[0], grp[-1] + 1),
            "seam": seam(before[grp[0]] / cap_total),
            "opens": opens(grp[0]),
            "words": [timed(i, i + 1) for i in grp],
        }
        for grp in merged_groups
    ]


# A 10 ms frame of a levelled take this far below full scale is silence, and this much silence in a row is a pause.
QUIET_DB = -40.0
PAUSE_S = 0.12


def pauses(audio: np.ndarray) -> list[tuple[float, float]]:
    """A take's pauses, as (start, end) in seconds."""
    hop = RATE // 100
    n = len(audio) // hop
    rms = np.sqrt(np.mean(audio[: n * hop].reshape(n, hop) ** 2, axis=1))
    quiet = 20 * np.log10(rms + 1e-9) < QUIET_DB
    out: list[tuple[float, float]] = []
    i = 0
    while i < n:
        j = i
        while j < n and quiet[j]:
            j += 1
        if (j - i) / 100 >= PAUSE_S:
            # A breath under 80 ms doesn't end a pause.
            if out and i / 100 - out[-1][1] < 0.08:
                out[-1] = (out[-1][0], j / 100)
            else:
                out.append((i / 100, j / 100))
        i = j + 1
    return out


def snap(phrases: list[dict], audio: np.ndarray, at: float) -> list[dict]:
    """Put each clause's edges on the pause before it, in the take placed at `at` seconds.

    Whisper's word times drift by a few tenths of a second, most near numbers and pauses (it can stretch an "and" over
    the silence before it). A phrase that opens a clause, or one the script marked off with " / ", comes after a pause
    ("artists and collectors / a present:"), and that pause lies between the two words
    either side of the phrase's start, give or take Whisper's drift (`seam`): the longest pause there is where the
    phrase before ends and this one starts. A pause elsewhere is never taken: not a comma's inside the phrase before
    ("Saga, | Anatoly's phone,"), nor a hesitation inside this one ("was | selling"), nor a dip a word away from the
    real pause. With no pause at the seam, Whisper's guess stands.
    """
    gaps = [(at + a, at + b) for a, b in pauses(audio)]
    for prev, c in zip(phrases, phrases[1:]):
        if not c["opens"]:
            continue
        lo, hi = c["seam"][0] - 0.1, c["seam"][1] + 0.1
        fits = [g for g in gaps if g[0] < hi and g[1] > lo and g[0] > prev["start"] + 0.2 and g[1] < c["end"] - 0.2]
        if fits:
            a, b = max(fits, key=lambda g: (g[1] - g[0]) - 0.3 * abs(g[1] - c["start"]))
            prev["end"], c["start"] = a, b
    # A word's edges follow its phrase's, and none starts or ends inside a pause (Whisper stretches words over them).
    for c in phrases:
        ws = c["words"]
        ws[0]["start"], ws[-1]["end"] = c["start"], c["end"]
        for w in ws:
            for a, b in gaps:
                if a <= w["start"] < b and b < w["end"]:
                    w["start"] = b
                elif w["start"] < a < w["end"] <= b:
                    w["end"] = a
                elif w["start"] < a and b < w["end"]:
                    # A pause inside a word: it was heard on the longer side of it ("was | selling").
                    if a - w["start"] < w["end"] - b:
                        w["start"] = b
                    else:
                        w["end"] = a
            # A weak word said in the pause ("collectors / a present:") is moved to its phrase's start, past its end.
            w["end"] = max(w["end"], w["start"])
    r = lambda x: round(float(x), 3)
    return [
        {"text": c["text"], "start": r(c["start"]), "end": r(c["end"]), "words": [{"text": w["text"], "start": r(w["start"]), "end": r(w["end"])} for w in c["words"]]}
        for c in phrases
    ]


def line_out(lid: str, start: float, end: float, caption: str, phrases: list[dict]) -> dict:
    """A line as narration.ts holds it: its captions' phrases, and each caption word's time for the film's beats."""
    return {
        "id": lid,
        "start": round(start, 3),
        "end": round(end, 3),
        "caption": caption,
        "chunks": [{k: v for k, v in c.items() if k != "words"} for c in phrases],
        "words": [w for c in phrases for w in c.get("words", [])],
    }


GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
GEMINI_MODEL = "gemini-3.8-flash-tts"


def gemini_voice(key: str, model: str, voice: str):
    """A speak(text, style) for one Gemini voice: 24 kHz mono takes, retried on rate limits and server errors."""
    try:
        import certifi

        ctx = ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        ctx = ssl.create_default_context(cafile="/etc/ssl/cert.pem")

    def speak(text: str, style: str) -> tuple[np.ndarray, int]:
        content: dict = {"type": "text", "text": text}
        if style:
            content["annotations"] = [{"type": "speech_metadata", "style": style}]
        body = {
            "model": model,
            "input": [{"type": "user_input", "content": [content]}],
            "response_format": {"type": "audio"},
            "generation_config": {"speech_config": [{"voice": voice}]},
        }
        req = urllib.request.Request(
            GEMINI_URL, data=json.dumps(body).encode(), headers={"x-goog-api-key": key, "Content-Type": "application/json"}
        )
        for attempt in range(5):
            try:
                with urllib.request.urlopen(req, timeout=180, context=ctx) as r:
                    reply = json.load(r)
                break
            except urllib.error.HTTPError as e:
                if e.code in (429, 500, 502, 503) and attempt < 4:
                    time.sleep(15 * (attempt + 1))
                    continue
                sys.exit(f"Gemini TTS: HTTP {e.code}: {e.read().decode(errors='replace')[:400]}")
        audio = [c for s in reply.get("steps", []) if s.get("type") == "model_output" for c in s.get("content", []) if c.get("type") == "audio"]
        if not audio:
            sys.exit(f"Gemini TTS: no audio in the reply: {json.dumps(reply)[:400]}")
        a, sr = sf.read(io.BytesIO(base64.b64decode(audio[-1]["data"])), dtype="float32")
        return (a if a.ndim == 1 else a.mean(axis=1)), sr

    return speak


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("episode")
    ap.add_argument("slug")
    ap.add_argument("--models", help="Kokoro: the folder with kokoro-v1.0.onnx and voices-v1.0.bin")
    ap.add_argument("--key-file", help="Gemini: a file holding the API key (else GEMINI_API_KEY)")
    ap.add_argument("--retake", help="re-voice only these line ids (comma-separated); keep the rest as voiced")
    ap.add_argument("--rechunk", help="re-split these lines' captions on their kept takes (comma-separated ids)")
    args = ap.parse_args()

    ep_dir = ROOT / "web/src/short/episodes" / args.episode
    spec = json.loads((ep_dir / "narration.script.json").read_text())
    ears = WhisperModel("small.en", device="cpu", compute_type="int8")
    out_dir = ROOT / "web/public/stories" / args.slug
    ts = ep_dir / "narration.ts"
    m4a = out_dir / "narration.m4a"

    # A line kept from the current narration: its take, its phrases (with their words) timed from the take's start, and
    # its caption.
    kept: dict[str, tuple[np.ndarray, list[dict], str]] = {}
    rechunk = set(args.rechunk.split(",")) if args.rechunk else set()
    if args.retake or rechunk:
        retake = set(args.retake.split(",")) if args.retake else set()
        unknown = (retake | rechunk) - {line["id"] for line in spec["lines"]}
        if unknown:
            sys.exit(f"No line with the id {', '.join(sorted(unknown))}")
        src = ts.read_text()
        old = json.loads(src[src.index("= {") + 2 : src.rindex("}") + 1])
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "old.wav"
            subprocess.run(["afconvert", "-f", "WAVE", "-d", f"LEF32@{RATE}", str(m4a), str(wav)], check=True)
            whole, _ = sf.read(wav, dtype="float32")
        whole = whole if whole.ndim == 1 else whole.mean(axis=1)
        for line in old["lines"]:
            if line["id"] not in retake:
                a = whole[int(round(line["start"] * RATE)) : int(round(line["end"] * RATE))]
                # Each word goes back to one phrase, the last to start by its start: a word on the seam between two
                # phrases once went to both, doubling on every retake. Doubles an earlier run left are dropped.
                ws = [w for i, w in enumerate(line.get("words", [])) if i == 0 or w != line["words"][i - 1]]
                owner = [max((k for k, c in enumerate(line["chunks"]) if c["start"] - 1e-6 <= w["start"]), default=0) for w in ws]
                rel = [
                    {
                        **c,
                        "start": c["start"] - line["start"],
                        "end": c["end"] - line["start"],
                        "words": [{**w, "start": w["start"] - line["start"], "end": w["end"] - line["start"]} for w, o in zip(ws, owner) if o == k],
                    }
                    for k, c in enumerate(line["chunks"])
                ]
                kept[line["id"]] = (a, rel, line["caption"])

    voice, speed = spec["voice"], spec.get("speed", 1.0)
    if spec.get("engine") == "gemini":
        key = Path(args.key_file).read_text().strip() if args.key_file else os.environ.get("GEMINI_API_KEY", "")
        if not key and any(line["id"] not in kept for line in spec["lines"]):
            sys.exit("Gemini needs --key-file or GEMINI_API_KEY")
        speak = gemini_voice(key, spec.get("model", GEMINI_MODEL), voice)
        takes = 3

        def take(line: dict) -> tuple[np.ndarray, int]:
            return speak(line["say"], line.get("style", spec.get("style", "")))

    else:
        from kokoro_onnx import Kokoro

        if not args.models:
            sys.exit("Kokoro needs --models")
        models = Path(args.models)
        tts = Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))
        lang = "en-gb" if voice.startswith("b") else "en-us"
        takes = 1

        def take(line: dict) -> tuple[np.ndarray, int]:
            audio, sr = tts.create(line["say"], voice=voice, speed=line.get("speed", speed), lang=lang)
            return np.asarray(audio, dtype=np.float32), sr
    cursor = spec.get("lead", 0.6)
    track: list[np.ndarray] = []
    placed = 0
    lines_out = []
    failures = []

    for line in spec["lines"]:
        if line["id"] in kept:
            audio, rel, caption = kept[line["id"]]
            if caption != shown(line["caption"]) and line["id"] not in rechunk:
                sys.exit(f'"{line["id"]}" has changed since it was voiced: retake or rechunk it too.')
            start = cursor
            track.append(np.zeros(max(0, int(round((start - placed) * RATE))), dtype=np.float32))
            track.append(audio)
            placed = start + len(audio) / RATE
            if line["id"] in rechunk:
                with tempfile.NamedTemporaryFile(suffix=".wav") as f:
                    sf.write(f.name, audio, RATE)
                    segs, _ = ears.transcribe(f.name, language="en", word_timestamps=True, beam_size=5)
                    words = [{"word": w.word, "start": w.start + start, "end": w.end + start} for s in segs for w in s.words]
                caption = shown(line["caption"])
                phrases = snap(chunks(words, line["caption"]), audio, start)
            else:
                at = lambda x: round(x + start, 3)
                phrases = [{**c, "start": at(c["start"]), "end": at(c["end"]), "words": [{**w, "start": at(w["start"]), "end": at(w["end"])} for w in c["words"]]} for c in rel]
            lines_out.append(line_out(line["id"], start, placed, caption, phrases))
            print(f'{line["id"]:>12}  {start:6.2f} -> {placed:6.2f}  ({len(audio) / RATE:4.1f}s)  kept{", re-split" if line["id"] in rechunk else ""}')
            cursor = placed + line.get("pause", 0.35)
            continue
        said = norm_words(line["say"])
        best = None
        for _ in range(takes):
            audio, sr = take(line)
            audio = level(trim(resample(np.asarray(audio, dtype=np.float32), sr, RATE), RATE))
            with tempfile.NamedTemporaryFile(suffix=".wav") as f:
                sf.write(f.name, audio, RATE)
                segs, _ = ears.transcribe(f.name, language="en", word_timestamps=True, beam_size=5)
                words = [{"word": w.word, "start": w.start, "end": w.end} for s in segs for w in s.words]
            heard = norm_words(" ".join(w["word"] for w in words))
            match = difflib.SequenceMatcher(None, letters(said), letters(heard)).ratio()
            if best is None or match > best[0]:
                best = (match, audio, words, heard)
            if match >= 0.9:
                break
        match, audio, words, heard = best
        if match < 0.9:
            failures.append(f'{line["id"]} ({match:.2f}): heard "{" ".join(heard)}" for "{line["say"]}"')

        start = cursor
        gap = int(round((start - placed) * RATE))
        track.append(np.zeros(max(0, gap), dtype=np.float32))
        track.append(audio)
        placed = start + len(audio) / RATE
        for w in words:
            w["start"] += start
            w["end"] += start
        lines_out.append(line_out(line["id"], start, placed, shown(line["caption"]), snap(chunks(words, line["caption"]), audio, start)))
        print(f'{line["id"]:>12}  {start:6.2f} -> {placed:6.2f}  ({len(audio) / RATE:4.1f}s)  heard: {" ".join(heard)}')
        cursor = placed + line.get("pause", 0.35)

    duration = round(placed + spec.get("tail", 2.5), 3)
    track.append(np.zeros(int(round((duration - placed) * RATE)), dtype=np.float32))
    full = np.concatenate(track)

    if failures:
        print("\nThe voice didn't say what the script says:\n  " + "\n  ".join(failures), file=sys.stderr)
        sys.exit(1)

    out_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "narration.wav"
        sf.write(wav, full, RATE, subtype="PCM_16")
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "128000", str(wav), str(m4a)], check=True)
    body = json.dumps({"duration": duration, "lines": lines_out}, indent=1, ensure_ascii=False)
    ts.write_text(
        "// Generated by tools/narrate/narrate.py from narration.script.json; edit the script and re-run, not this file.\n"
        "import type { Narration } from '../../engine/narrated.ts';\n\n"
        f"export const NARRATION: Narration = {body};\n"
    )
    print(f"\n{len(lines_out)} lines, {duration:.1f}s -> {m4a.relative_to(ROOT)}, {ts.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
