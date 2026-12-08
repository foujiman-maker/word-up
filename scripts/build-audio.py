# Builds data/audio/*.mp3 — the recorded voice for every word (data/words.csv) and sentence (data/phrases.csv) —
# plus data/audio/index.json (text -> file) that the app reads. Free: Kokoro-82M runs on this computer (Apache-2.0).
#
# Setup (once): python -m venv venv; venv/Scripts/pip install kokoro-onnx==0.6.1 soundfile
#   and download kokoro-v1.0.onnx + voices-v1.0.bin from github.com/thewh1teagle/kokoro-onnx/releases (model-files-v1.0)
# Usage (from the app folder): venv/Scripts/python scripts/build-audio.py path/to/model-folder [voice]
#   voice defaults to af_heart. Re-run after editing words.csv or phrases.csv; only missing clips are made
#   (delete data/audio/*.mp3 first to re-record everything, e.g. with another voice).
import csv, io, json, os, sys
import soundfile as sf
from kokoro_onnx import Kokoro

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
model_dir = sys.argv[1]
voice = sys.argv[2] if len(sys.argv) > 2 else "af_heart"
lang = "en-gb" if voice.startswith("b") else "en-us"
out = os.path.join(root, "data", "audio")
os.makedirs(out, exist_ok=True)

def rows(name):
    with open(os.path.join(root, "data", name), encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))

# same key as audioKey() in js/core.js
key = lambda t: " ".join(t.strip().lower().split())
jobs = {}  # key -> (file, text); first text wins when a word and a sentence read the same
for r in rows("words.csv"):
    if r.get("id", "").strip().isdigit() and r.get("en", "").strip():
        jobs.setdefault(key(r["en"]), ("w%s.mp3" % r["id"].strip(), r["en"].strip()))
for r in rows("phrases.csv"):
    if r.get("id", "").strip().isdigit() and r.get("en", "").strip():
        jobs.setdefault(key(r["en"]), ("p%s.mp3" % r["id"].strip(), r["en"].strip()))

k = Kokoro(os.path.join(model_dir, "kokoro-v1.0.onnx"), os.path.join(model_dir, "voices-v1.0.bin"))
made = 0
for i, (file, text) in enumerate(jobs.values()):
    path = os.path.join(out, file)
    if os.path.exists(path):
        continue
    samples, sr = k.create(text, voice=voice, speed=1.0, lang=lang)
    sf.write(path, samples, sr, format="MP3", subtype="MPEG_LAYER_III")
    made += 1
    if made % 100 == 0:
        print("made", made, "of", len(jobs), flush=True)

index = {"voice": "Kokoro-82M " + voice, "files": {kk: f for kk, (f, _) in sorted(jobs.items())}}
with open(os.path.join(out, "index.json"), "w", encoding="utf-8") as f:
    json.dump(index, f, ensure_ascii=False, separators=(",", ":"))
size = sum(os.path.getsize(os.path.join(out, f)) for f, _ in jobs.values() if os.path.exists(os.path.join(out, f)))
print("clips:", len(jobs), "new:", made, "total MB:", round(size / 1e6, 1))
