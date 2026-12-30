"""Church Presenter - a small, fast presentation server for Bible verses and song lyrics.

Uses only the Python standard library (no installs needed).

  * Control screen ............ http://127.0.0.1:5100/
  * Output (projector / vMix) . http://127.0.0.1:5100/output
  * Live updates are pushed to every output page instantly (Server-Sent Events).
  * Optionally also sends the text to a vMix title input via the vMix HTTP API.
"""

import base64
import csv
import ctypes
import json
import os
import queue
import re
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

APP_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(APP_DIR)
WEB_DIR = os.path.join(APP_DIR, "web")
BIBLE_DIR = os.path.join(APP_DIR, "bibles")
MY_BIBLE_DIR = os.path.join(ROOT_DIR, "my bibles")
SONG_DIR = os.path.join(ROOT_DIR, "songs")
BG_DIR = os.path.join(ROOT_DIR, "backgrounds")
PICTURE_TYPES = (".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp")
VIDEO_TYPES = (".mp4", ".webm", ".m4v", ".mov", ".ogv")
BACKGROUND_TYPES = PICTURE_TYPES + VIDEO_TYPES
DATA_DIR = os.path.join(ROOT_DIR, "data")
SETTINGS_FILE = os.path.join(DATA_DIR, "settings.json")

PORT = int(os.environ.get("CP_PORT", "5100"))
COMPUTER = os.environ.get("CP_COMPUTER") or socket.gethostname()

DEFAULT_SETTINGS = {
    "bible": "KJV",
    "allow_other_computers": False,
    "display": {
        "font": "Segoe UI",
        "color": "#ffffff",
        "max_font_size": 90,
        "show_reference": True,
        "uppercase_songs": False,
        "full_bg": "#000000",
        "lower_bg": "rgba(0,0,0,0.72)",
        "shadow": True,
        "bold": True,
        "size_full": 100,           # text size in full screen, percent of the standard size
        "size_lower": 100,          # text size in the lower third, percent of the standard size
        "stream_layout": "lower",   # vMix/stream output: "lower" third or "full" screen
        "layout_bible": "",        # the same, for Bible verses only ("" = as stream_layout)
        "layout_song": "",         # the same, for songs and typed words
        # what the words sit on: "picture" = your background, "shadow" = see-through, "box" = dark box
        "style_bible_full": "picture", "style_bible_lower": "shadow",
        "style_song_full": "picture", "style_song_lower": "shadow",
        # (before 2.2 there was one style for everything)
        "stream_style": "shadow",   # "shadow" = see-through text; "box" = dark box; "picture" = background (full screen)
        "bg_kind": "color",         # projector background: "color", "preset" (ready-made style) or "image" (your picture)
        "bg_preset": "midnight",
        "bg_image": "",             # chosen picture OR video file in the backgrounds folder
        "bg_dim": 30,               # how much to darken a picture so words stay readable (0-80 %)
        "split_chars": 230,         # long verses are split into parts of about this many letters (0 = never split)
        "ref_full": "under",        # where the Bible reference goes: under | above | end | corner | none
        "ref_lower": "under",
        # default backgrounds per kind of content: "color:#000" | "gradient:id" | "photo:id" | "motion:id" | "file:name"
        "backgrounds": {"bible": "", "song": "", "service": "template", "countdown": "template"},
    },
    "click_to": "preview",           # a click shows things in Preview first; "live" = straight on screen
    "first_run_done": False,         # the welcome wizard has been completed
    "remote": {"enabled": True, "pin": ""},     # phone remote (needs "vMix on another computer"/network mode)
    "update_repo": "laytostudio/church-presenter",  # GitHub repository that publishes new versions
    "auto_update_check": True,
    "ndi": {"enabled": False},                  # stream picture as an NDI video source (app/ndi.py)
    "vmix": {
        "enabled": False,
        "host": "127.0.0.1",
        "port": 8088,
        "title_input": "",
        "text_field": "",
        "reference_field": "",
        "overlay": 0,
    },
}

BOOK_NAMES = [
    "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth",
    "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles", "Ezra",
    "Nehemiah", "Esther", "Job", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon",
    "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos",
    "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah",
    "Malachi", "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians",
    "2 Corinthians", "Galatians", "Ephesians", "Philippians", "Colossians", "1 Thessalonians",
    "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon", "Hebrews", "James",
    "1 Peter", "2 Peter", "1 John", "2 John", "3 John", "Jude", "Revelation",
]


# --------------------------------------------------------------------------- settings
def deep_merge(base, extra):
    out = dict(base)
    for k, v in (extra or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = deep_merge(out[k], v)
        else:
            out[k] = v
    return out


def migrate_settings(s):
    """Bring settings from version 1 into the version 2 shape."""
    d = s["display"]
    bgs = d.setdefault("backgrounds", {})
    if not bgs.get("bible") or not bgs.get("song"):
        kind = d.get("bg_kind")
        if kind == "preset":
            old = {"warm": "ember", "forest": "emerald-deep", "sky": "ocean"}.get(d.get("bg_preset"), d.get("bg_preset") or "midnight")
            spec = "gradient:" + old
        elif kind == "image" and d.get("bg_image"):
            spec = "file:" + d["bg_image"]
        else:
            spec = "color:" + (d.get("full_bg") or "#000000")
        bgs.setdefault("bible", spec) if bgs.get("bible") else bgs.__setitem__("bible", spec)
        if not bgs.get("song"):
            bgs["song"] = spec
    if d.get("show_reference") is False and d.get("ref_full") == "under" and not s.get("_ref_migrated"):
        d["ref_full"] = d["ref_lower"] = "none"
    s["_ref_migrated"] = True
    if not s["remote"].get("pin"):
        import random
        s["remote"]["pin"] = "%04d" % random.randint(0, 9999)
    return s


def load_settings():
    try:
        with open(SETTINGS_FILE, encoding="utf-8") as f:
            raw = json.load(f)
        s = deep_merge(DEFAULT_SETTINGS, raw)
        old = raw.get("display", {})
        if old.get("stream_style") == "box" and "style_bible_full" not in old:      # keep a dark box someone chose
            lay = "full" if old.get("stream_layout") == "full" else "lower"
            s["display"]["style_bible_" + lay] = s["display"]["style_song_" + lay] = "box"
        if "first_run_done" not in raw:
            s["first_run_done"] = True      # someone already using version 1: no welcome wizard needed
    except Exception:
        s = json.loads(json.dumps(DEFAULT_SETTINGS))
    return migrate_settings(s)


def save_settings(s):
    os.makedirs(DATA_DIR, exist_ok=True)
    with open(SETTINGS_FILE, "w", encoding="utf-8") as f:
        json.dump(s, f, indent=2)


SETTINGS = load_settings()


# --------------------------------------------------------------------------- bibles
def _book_name(raw, index):
    """Turn whatever a file calls a book into our standard name."""
    if isinstance(raw, int) or (isinstance(raw, str) and raw.strip().isdigit()):
        n = int(raw)
        return BOOK_NAMES[n - 1] if 1 <= n <= 66 else str(raw)
    name = str(raw).strip()
    name = re.sub(r"^III\s+", "3 ", name)
    name = re.sub(r"^II\s+", "2 ", name)
    name = re.sub(r"^I\s+", "1 ", name)
    fixes = {"Revelation of John": "Revelation", "Psalm": "Psalms", "Song of Songs": "Song of Solomon"}
    return fixes.get(name, name)


def _load_bible_file(path):
    """Supports: our own JSON, the scrollmapper JSON layout, and CSV (book,chapter,verse,text)."""
    base = os.path.splitext(os.path.basename(path))[0]
    if path.lower().endswith(".json"):
        with open(path, encoding="utf-8-sig") as f:
            d = json.load(f)
        books = []
        for i, b in enumerate(d.get("books", [])):
            chapters = []
            for c in b.get("chapters", []):
                if isinstance(c, dict):
                    chapters.append([re.sub(r"\s+", " ", str(v.get("text", ""))).strip()
                                     for v in c.get("verses", [])])
                else:
                    chapters.append([str(v) for v in c])
            books.append({"name": _book_name(b.get("name", i + 1), i), "chapters": chapters})
        bid = str(d.get("id") or base)
        name = str(d.get("name") or d.get("translation") or base)
        return {"id": bid, "name": name, "copyright": str(d.get("copyright") or ""),
                "editable": bool(d.get("editable")), "books": books}

    # CSV / TSV: book, chapter, verse, text  (header row optional)
    with open(path, encoding="utf-8-sig", newline="") as f:
        sample = f.read(4096)
        f.seek(0)
        delim = "\t" if sample.count("\t") > sample.count(",") else ","
        order, data = [], {}
        for row in csv.reader(f, delimiter=delim):
            if len(row) < 4 or not row[1].strip().isdigit():
                continue
            book = _book_name(row[0], 0)
            ch, vs = int(row[1]), int(row[2])
            text = delim.join(row[3:]).strip()
            if book not in data:
                data[book] = {}
                order.append(book)
            data[book].setdefault(ch, {})[vs] = text
    books = []
    for book in order:
        chs = data[book]
        chapters = []
        for c in range(1, max(chs) + 1):
            vv = chs.get(c, {})
            chapters.append([vv.get(v, "") for v in range(1, (max(vv) if vv else 0) + 1)])
        books.append({"name": book, "chapters": chapters})
    return {"id": base, "name": base, "copyright": "", "books": books}


BIBLES = {}       # id -> {"id","name","copyright","books"}
BIBLE_JSON = {}   # id -> encoded bytes, ready to send
# the order Bibles appear in the list (others follow, A-Z)
BIBLE_ORDER = ["KJV", "WEB", "BSB", "LSV", "FBV", "BBE", "ASV", "YLT", "DBY", "WBT", "BM", "YOR"]
BIBLE_PATHS = {}  # id -> file it was loaded from (so verse corrections can be saved back)


MY_BIBLES_SEEN = {}      # file -> (size, time), to notice files added while the app is open
MY_BIBLES_LOCK = threading.Lock()


def my_bible_files():
    out = {}
    for e in os.scandir(MY_BIBLE_DIR) if os.path.isdir(MY_BIBLE_DIR) else ():
        if e.is_file():
            out[e.name] = (e.stat().st_size, e.stat().st_mtime)
    return out


def check_my_bibles():
    """A Bible was put in "my bibles" while the app is open: load it now, no restart needed."""
    with MY_BIBLES_LOCK:
        if my_bible_files() != MY_BIBLES_SEEN:
            load_bibles((MY_BIBLE_DIR,))


def load_bibles(folders=(BIBLE_DIR, MY_BIBLE_DIR)):
    global BIBLES
    os.makedirs(MY_BIBLE_DIR, exist_ok=True)
    MY_BIBLES_SEEN.clear()
    MY_BIBLES_SEEN.update(my_bible_files())
    for folder in folders:
        for fn in sorted(os.listdir(folder)):
            if not fn.lower().endswith((".json", ".csv", ".tsv", ".txt")) or fn.lower().endswith(".about.txt"):
                continue
            path = os.path.join(folder, fn)
            try:
                b = _load_bible_file(path)
                if not b["books"]:
                    raise ValueError("no verses found")
                # owner / copyright note kept behind the scenes (never projected).
                # For your own files: put it in "<same name>.about.txt" next to the Bible file.
                about = os.path.splitext(path)[0] + ".about.txt"
                if os.path.isfile(about):
                    with open(about, encoding="utf-8-sig", errors="replace") as f:
                        b["copyright"] = f.read().strip()
                    first = b["copyright"].splitlines()[0].strip() if b["copyright"] else ""
                    if first.lower().startswith("name:"):   # optional first line "Name: New International Version (NIV)"
                        b["name"] = first[5:].strip() or b["name"]
                BIBLES = {**BIBLES, b["id"]: b}
                BIBLE_PATHS[b["id"]] = path
                BIBLE_JSON[b["id"]] = json.dumps(b, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
                print(f"  Bible loaded: {b['name']}")
            except Exception as e:
                print(f"  ! Could not read Bible file {fn}: {e}")
    ordered = sorted(BIBLES, key=lambda k: (BIBLE_ORDER.index(k) if k in BIBLE_ORDER else 99, BIBLES[k]["name"].lower()))
    BIBLES = {k: BIBLES[k] for k in ordered}   # in the wanted order


# --------------------------------------------------------------------------- songs
def safe_title(title):
    t = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "", title).strip().strip(".")
    return t[:120] or "Untitled"


def _read_text(path):
    try:
        with open(path, encoding="utf-8-sig") as f:
            return f.read()
    except UnicodeDecodeError:
        with open(path, encoding="cp1252") as f:
            return f.read()


def list_songs():
    """Songs are .txt files. Loose files in 'songs' are your own songs; each sub-folder is a hymn book,
    with files named '23 - To God be the glory.txt' (23 = hymn number). '_about.txt' in a book = its owner note."""
    os.makedirs(SONG_DIR, exist_ok=True)
    songs, books = [], []
    for fn in sorted(os.listdir(SONG_DIR), key=str.lower):
        path = os.path.join(SONG_DIR, fn)
        if fn.lower().endswith(".txt") and os.path.isfile(path):
            songs.append({"id": fn[:-4], "title": fn[:-4], "book": "", "number": None, "lyrics": _read_text(path)})
        elif os.path.isdir(path):
            about = os.path.join(path, "_about.txt")
            books.append({"name": fn, "about": _read_text(about).strip() if os.path.isfile(about) else ""})
            for sub in os.listdir(path):
                if not sub.lower().endswith(".txt") or sub.startswith("_"):
                    continue
                m = re.match(r"^(\d{1,5})\s*-\s*(.*)$", sub[:-4])
                songs.append({"id": f"{fn}/{sub[:-4]}", "title": m.group(2) if m else sub[:-4], "book": fn,
                              "number": int(m.group(1)) if m else None, "lyrics": _read_text(os.path.join(path, sub))})
    songs.sort(key=lambda s: (s["book"] != "", s["book"].lower(), s["number"] or 0, s["title"].lower()))
    return {"songs": songs, "books": books}


def song_path(song_id):
    """Where a song id ('Title' or 'Book/12 - Title') lives on disk - always inside the songs folder."""
    parts = [safe_title(p) for p in str(song_id).replace("\\", "/").split("/") if p.strip()][:2]
    if not parts:
        return None
    return os.path.join(SONG_DIR, *parts) + ".txt"


def song_id_for(title, book="", number=None):
    name = (f"{int(number)} - " if number not in (None, "") else "") + safe_title(title)
    return f"{safe_title(book)}/{name}" if book else name


# --------------------------------------------------------------------------- live state + push
# What is on screen. kind: bible | song | text | template | media | countdown | clear
# extra fields: template {id, layout, lettering, words, bg}, media {file, loop, sound, fit}, bg (background spec)
STATE = {"kind": "clear", "text": "", "reference": "", "version": 0}
STATE_LOCK = threading.Lock()
LISTENERS = {}          # queue -> role ("control", "output", "remote")
LISTENERS_LOCK = threading.Lock()
SCREENS = {}            # queue -> "stream" or "projector": the real output pages that are open (not the small pictures)
SCREENS_SAID = {"last": None}
LIVE_FIELDS = ("kind", "text", "reference", "template", "media", "bg", "label", "cursor", "look")


def broadcast(message, roles=None):
    data = ("data: " + json.dumps(message, ensure_ascii=False) + "\n\n").encode("utf-8")
    with LISTENERS_LOCK:
        for q, role in list(LISTENERS.items()):
            if roles and role not in roles:
                continue
            try:
                q.put_nowait(data)
            except queue.Full:
                pass


def screen_of(search):
    """Which real screen an output page is, from its address: "stream", "projector" or "" (a small picture)."""
    q = urllib.parse.parse_qs(search or "")
    get = lambda k: (q.get(k) or [""])[0]
    if get("preview") == "1" or get("phone") == "1" or get("fade") == "0":       # fade=0: the NDI sender's own page
        return ""
    return "stream" if get("layout") in ("lower", "stream") else "projector"


def screens_message():
    """What is receiving our picture now, so the control window's small pictures show the right one."""
    with LISTENERS_LOCK:
        kinds = set(SCREENS.values())
    ndi = NDI["status"]
    on = ndi.get("state") == "on"
    return {"type": "screens", "stream": "stream" in kinds or (on and bool(ndi.get("receivers"))),
            "projector": "projector" in kinds, "ndi": on}


def screens_changed():
    m = screens_message()
    if m != SCREENS_SAID["last"]:
        SCREENS_SAID["last"] = m
        broadcast(m, roles={"control"})


def set_live(kind, text, reference, extra=None):
    with STATE_LOCK:
        for k in LIVE_FIELDS:
            STATE.pop(k, None)
        STATE.update(kind=kind, text=text, reference=reference, version=STATE["version"] + 1)
        for k, v in (extra or {}).items():
            if k in LIVE_FIELDS and k not in ("kind", "text", "reference"):
                STATE[k] = v
        msg = {"type": "live", **STATE}
    broadcast(msg)
    if SETTINGS["vmix"].get("enabled"):
        # pictures, videos, backgrounds and the countdown are not words: take the vMix title off air
        VMIX_QUEUE.put((kind if kind in ("bible", "song", "text", "template") else "clear", text, reference))
    return msg


# --------------------------------------------------------------------------- timers
TIMER = {
    "countdown": {"state": "stopped", "ends": 0, "remaining": 300, "message": "SERVICE STARTS IN",
                  "sub": "Find a seat · Silence your phone", "to_first": True},
    "sermon": {"state": "stopped", "started": 0, "elapsed": 0, "planned": 40,
               "show_projector": False, "show_stream": False},
    "clock": {"show_projector": False, "show_stream": False},
}
TIMER_LOCK = threading.Lock()


def timer_message():
    with TIMER_LOCK:
        return {"type": "timer", "timer": json.loads(json.dumps(TIMER)), "now": time.time()}


def timer_action(body):
    """Start / pause / reset the countdown or sermon timer, or change what shows where."""
    a = str(body.get("action", ""))
    now = time.time()
    with TIMER_LOCK:
        cd, sm = TIMER["countdown"], TIMER["sermon"]
        if a == "countdown_start":
            if body.get("until"):          # "HH:MM" today
                hh, mm = [int(x) for x in str(body["until"]).split(":")[:2]]
                t = time.localtime(now)
                target = time.mktime((t.tm_year, t.tm_mon, t.tm_mday, hh, mm, 0, 0, 0, -1))
                if target <= now:
                    target += 86400
                cd["ends"] = target
            else:
                cd["ends"] = now + max(1, float(body.get("minutes", 5))) * 60
            cd["state"] = "running"
        elif a == "countdown_pause" and cd["state"] == "running":
            cd["remaining"] = max(0, cd["ends"] - now)
            cd["state"] = "paused"
        elif a == "countdown_resume" and cd["state"] == "paused":
            cd["ends"] = now + cd["remaining"]
            cd["state"] = "running"
        elif a == "countdown_reset":
            cd["state"] = "stopped"
        elif a == "sermon_start":
            if sm["state"] == "paused":
                sm["started"] = now - sm["elapsed"]
            elif sm["state"] != "running":
                sm["started"] = now
            sm["state"] = "running"
        elif a == "sermon_pause" and sm["state"] == "running":
            sm["elapsed"] = now - sm["started"]
            sm["state"] = "paused"
        elif a == "sermon_reset":
            sm.update(state="stopped", elapsed=0, started=0)
        elif a == "set":
            for part in ("countdown", "sermon", "clock"):
                for k, v in (body.get(part) or {}).items():
                    if k in TIMER[part] and k not in ("state", "ends", "started", "elapsed"):
                        TIMER[part][k] = v
    msg = timer_message()
    broadcast(msg)
    return msg


# --------------------------------------------------------------------------- order of service plans
SERVICE_DIR = os.path.join(DATA_DIR, "services")
CURRENT_NEXT = {"now": None, "on": False, "next": None, "item": "", "song": None}     # what the Next button will show (phone remote)
CURRENT_PLAN = {"name": "", "items": [], "current": -1, "services": [], "bible": ""}


def service_path(name):
    n = safe_title(str(name))
    return os.path.join(SERVICE_DIR, n + ".json"), n


def list_services():
    os.makedirs(SERVICE_DIR, exist_ok=True)
    out = []
    for fn in os.listdir(SERVICE_DIR):
        if fn.endswith(".json"):
            p = os.path.join(SERVICE_DIR, fn)
            out.append({"name": fn[:-5], "updated": os.path.getmtime(p)})
    out.sort(key=lambda s: -s["updated"])
    return out


# --------------------------------------------------------------------------- phone remote
def remote_ok(handler):
    """Phones must send the PIN shown in Settings > Phone remote."""
    r = SETTINGS.get("remote", {})
    if handler.client_address[0] in ("127.0.0.1", "::1"):
        return True
    # the live feed (/api/events) cannot send headers, so there the PIN is in the address
    query = urllib.parse.parse_qs(urllib.parse.urlparse(handler.path).query or "")
    pin = handler.headers.get("X-PIN") or (query.get("pin") or [""])[0]
    return bool(r.get("enabled")) and pin == str(r.get("pin", ""))


# --------------------------------------------------------------------------- version and updates
def app_version():
    try:
        with open(os.path.join(APP_DIR, "version.txt"), encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return "0.0.0"


def version_tuple(v):
    return tuple(int(x) for x in re.findall(r"\d+", str(v))[:3]) or (0,)


UPDATE = {"checked": 0, "latest": None}


def check_for_update(force=False):
    """Ask GitHub for the newest release of this app. Returns info, or an error message."""
    repo = str(SETTINGS.get("update_repo") or "").strip()
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
        return {"ok": False, "error": "No update address set."}
    if not force and UPDATE["latest"] and time.time() - UPDATE["checked"] < 3600:
        return UPDATE["latest"]
    req = urllib.request.Request(f"https://api.github.com/repos/{repo}/releases/latest",
                                 headers={"Accept": "application/vnd.github+json", "User-Agent": "ChurchPresenter"})
    try:
        with urllib.request.urlopen(req, timeout=8) as r:
            rel = json.load(r)
    except urllib.error.HTTPError as e:
        return {"ok": False, "error": "No published version found yet." if e.code == 404 else f"GitHub answered {e.code}."}
    except Exception:
        return {"ok": False, "error": "Could not reach GitHub (no internet?)."}
    tag = str(rel.get("tag_name", "")).lstrip("vV")
    asset = next((a for a in rel.get("assets", []) if str(a.get("name", "")).lower().endswith(".exe")), None)
    info = {"ok": True, "current": app_version(), "latest": tag, "newer": version_tuple(tag) > version_tuple(app_version()),
            "notes": str(rel.get("body") or "")[:2000], "asset": asset.get("browser_download_url") if asset else None,
            "size": asset.get("size") if asset else 0}
    UPDATE.update(checked=time.time(), latest=info)
    return info


def install_update():
    """Download the new Setup.exe from GitHub and run it quietly; it closes this app and starts the new one."""
    info = check_for_update(force=True)
    if not info.get("ok") or not info.get("newer") or not info.get("asset"):
        return {"ok": False, "error": info.get("error") or "No newer version to install."}
    repo = SETTINGS["update_repo"]
    url = info["asset"]
    if not url.startswith(f"https://github.com/{repo}/releases/download/"):
        return {"ok": False, "error": "The update is not from the expected place, so it was not installed."}
    dest = os.path.join(os.environ.get("TEMP", DATA_DIR), f"ChurchPresenterSetup-{info['latest']}.exe")
    req = urllib.request.Request(url, headers={"User-Agent": "ChurchPresenter"})
    with urllib.request.urlopen(req, timeout=60) as r, open(dest, "wb") as f:
        while True:
            chunk = r.read(1024 * 1024)
            if not chunk:
                break
            f.write(chunk)
    if info.get("size") and os.path.getsize(dest) != info["size"]:
        return {"ok": False, "error": "The download was incomplete. Please try again."}
    subprocess.Popen([dest, "/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/CLOSEAPPLICATIONS", "/UPDATE=1"],
                     close_fds=True, creationflags=getattr(subprocess, "DETACHED_PROCESS", 0))
    threading.Timer(1.0, lambda: HTTPD and HTTPD.shutdown()).start()
    return {"ok": True, "version": info["latest"]}


def display_message():
    return {"type": "display", "display": SETTINGS["display"]}


# --------------------------------------------------------------------------- vMix
def vmix_base():
    v = SETTINGS["vmix"]
    return f"http://{v.get('host') or '127.0.0.1'}:{int(v.get('port') or 8088)}/api/"


def vmix_call(**params):
    url = vmix_base() + "?" + urllib.parse.urlencode(params)
    with urllib.request.urlopen(url, timeout=1.5) as r:
        return r.read()


VMIX_QUEUE = queue.Queue()


def vmix_worker():
    """Sends to vMix one at a time, always skipping to the newest text if several clicks queued up."""
    while True:
        item = VMIX_QUEUE.get()
        while True:
            try:
                item = VMIX_QUEUE.get_nowait()
            except queue.Empty:
                break
        send_to_vmix(*item)


def send_to_vmix(kind, text, reference):
    v = SETTINGS["vmix"]
    title = v.get("title_input")
    if not title:
        return
    try:
        ov = int(v.get("overlay") or 0)
        if kind == "clear" and 1 <= ov <= 4:
            # just take the title off air; keep its words so it fades out nicely
            vmix_call(Function=f"OverlayInput{ov}Out", Input=title)
            return
        if v.get("text_field"):
            vmix_call(Function="SetText", Input=title, SelectedName=v["text_field"], Value=text)
        if v.get("reference_field"):
            vmix_call(Function="SetText", Input=title, SelectedName=v["reference_field"], Value=reference)
        if 1 <= ov <= 4:
            # "In" (not "toggle") so it stays on air while you step through verses
            vmix_call(Function=f"OverlayInput{ov}In", Input=title)
    except Exception as e:
        print(f"  ! vMix did not answer ({e}). Is vMix open and is its Web Controller turned on?")


def vmix_inputs():
    """Ask vMix which inputs it has, and the text fields inside each title."""
    xml = vmix_call()
    root = ET.fromstring(xml)
    out = []
    for inp in root.iter("input"):
        fields = [t.get("name") for t in inp.findall("text") if t.get("name")]
        out.append({"title": inp.get("title") or "", "number": inp.get("number"),
                    "type": inp.get("type"), "fields": fields})
    version = (root.findtext("version") or "").strip()
    return {"ok": True, "version": version, "inputs": out}


# --------------------------------------------------------------------------- NDI video output (app/ndi.py)
NDI = {"proc": None, "status": {"state": "off"}, "pic": 0, "shot": 0, "jpeg": b""}      # pic = number of the picture on air
NDI_LOCK = threading.Lock()
NDI_SHOT = threading.Condition()


def ndi_new_picture(n):
    """Tells the phones that the picture on air changed (0 = NDI is off, then they draw it themselves)."""
    NDI["pic"] = n
    broadcast({"type": "pic", "n": n}, roles={"remote"})


def ndi_shot():
    """The picture NDI is sending right now, as a small JPEG. Several phones share one."""
    want, proc = NDI["pic"], NDI["proc"]
    if not want or not proc:
        return None
    with NDI_SHOT:
        if NDI["shot"] < want:
            try:
                proc.stdin.write("shot\n")
                proc.stdin.flush()
            except (OSError, ValueError):
                return None
            NDI_SHOT.wait_for(lambda: NDI["shot"] >= want, timeout=3)
        return NDI["jpeg"]


def ndi_apply():
    """Start or stop the NDI sender so it matches the setting."""
    with NDI_LOCK:
        want, proc = bool(SETTINGS["ndi"].get("enabled")), NDI["proc"]
        if want and proc is None:
            edge = find_edge()
            if not edge:
                NDI["status"] = {"state": "error", "note": "Microsoft Edge was not found on this computer."}
                return
            NDI["status"] = {"state": "starting"}
            NDI["shot"] = 0
            url = f"http://127.0.0.1:{PORT}/output?layout=lower&bg=transparent&fade=0"
            NDI["proc"] = proc = subprocess.Popen(
                [sys.executable, os.path.join(APP_DIR, "ndi.py"), edge, os.path.join(DATA_DIR, "edge-ndi"), url],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8",
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            threading.Thread(target=ndi_watch, args=(proc,), daemon=True).start()
        elif not want:
            NDI["status"] = {"state": "off"}
            if proc:
                NDI["proc"] = None
                proc.kill()
                ndi_new_picture(0)
    screens_changed()


def ndi_watch(proc):
    """Reads the sender's status lines; if it ever stops by itself, starts it again."""
    last = {}
    for line in proc.stdout:
        try:
            m = json.loads(line)
        except ValueError:
            continue
        if NDI["proc"] is not proc:
            continue
        if "pic" in m:
            ndi_new_picture(m["pic"])
            continue
        if "shot" in m:
            with NDI_SHOT:
                NDI["shot"], NDI["jpeg"] = m["shot"], base64.b64decode(m["jpeg"])
                NDI_SHOT.notify_all()
            continue
        last = m
        with NDI_LOCK:
            if NDI["proc"] is proc:
                NDI["status"] = last
        screens_changed()
    proc.wait()
    with NDI_LOCK:
        if NDI["proc"] is not proc:
            return                              # switched off on purpose
        NDI["proc"] = None
        if NDI["status"].get("state") == "on":
            NDI["status"] = {"state": "starting"}
    screens_changed()
    NDI["shot"] = 0
    ndi_new_picture(0)
    if last.get("state") in ("no-library", "error"):
        return                                  # trying again will not help
    print("  ! The NDI output stopped by itself. Starting it again.")
    time.sleep(3)
    ndi_apply()


# --------------------------------------------------------------------------- local windows
def find_edge():
    for p in (r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
              r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
              r"C:\Program Files\Google\Chrome\Application\chrome.exe",
              r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"):
        if os.path.exists(p):
            return p
    return None


def monitors():
    """List screens as (left, top, right, bottom, is_primary)."""
    result = []
    try:
        user32 = ctypes.windll.user32
        try:
            user32.SetProcessDPIAware()
        except Exception:
            pass

        class RECT(ctypes.Structure):
            _fields_ = [("l", ctypes.c_long), ("t", ctypes.c_long), ("r", ctypes.c_long), ("b", ctypes.c_long)]

        class MONITORINFO(ctypes.Structure):
            _fields_ = [("cbSize", ctypes.c_ulong), ("rcMonitor", RECT), ("rcWork", RECT), ("dwFlags", ctypes.c_ulong)]

        def cb(hmon, hdc, rect, data):
            mi = MONITORINFO()
            mi.cbSize = ctypes.sizeof(MONITORINFO)
            user32.GetMonitorInfoW(hmon, ctypes.byref(mi))
            r = mi.rcMonitor
            result.append((r.l, r.t, r.r, r.b, bool(mi.dwFlags & 1)))
            return 1

        PROC = ctypes.WINFUNCTYPE(ctypes.c_int, ctypes.c_void_p, ctypes.c_void_p, ctypes.POINTER(RECT), ctypes.c_double)
        user32.EnumDisplayMonitors(None, None, PROC(cb), 0)
    except Exception:
        pass
    return result


def open_window(url, profile, size=None, screen=None, fullscreen=False):
    edge = find_edge()
    if not edge:
        webbrowser.open(url)
        return
    args = [edge, f"--app={url}", f"--user-data-dir={os.path.join(DATA_DIR, profile)}",
            "--no-first-run", "--no-default-browser-check", "--disable-features=Translate"]
    if size:
        args.append(f"--window-size={size[0]},{size[1]}")
    if screen:
        args.append(f"--window-position={screen[0]},{screen[1]}")
    if fullscreen:
        args.append("--start-fullscreen")
    subprocess.Popen(args, close_fds=True)


def open_projector():
    mons = monitors()
    second = next((m for m in mons if not m[4]), None)
    url = f"http://127.0.0.1:{PORT}/output?layout=full"
    if second:
        open_window(url, "edge-projector", screen=(second[0] + 50, second[1] + 50), fullscreen=True)
        return "Projector window opened full screen on your second screen. Click it and press F11 to leave full screen."
    open_window(url, "edge-projector", size=(960, 560))
    return "Only one screen found, so the output opened as a normal window. Drag it to the projector and press F11."


# --------------------------------------------------------------------------- HTTP
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml",
        ".ico": "image/x-icon", ".json": "application/json", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
        ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
        ".webp": "image/webp", ".gif": "image/gif", ".bmp": "image/bmp",
        ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/mp4", ".webm": "video/webm", ".ogv": "video/ogg"}


def list_backgrounds():
    os.makedirs(BG_DIR, exist_ok=True)
    return sorted((f for f in os.listdir(BG_DIR) if f.lower().endswith(BACKGROUND_TYPES)), key=str.lower)


def bg_path(name):
    """Full path of a picture or video in the backgrounds folder (never outside it)."""
    name = os.path.basename(str(name))
    path = os.path.join(BG_DIR, name)
    return path if name and name.lower().endswith(BACKGROUND_TYPES) else None


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    disable_nagle_algorithm = True      # send small answers at once (Wi-Fi phones otherwise wait for them)
    server_version = "ChurchPresenter/1.0"

    def log_message(self, *a):
        pass

    # helpers
    def send_bytes(self, body, ctype, status=200, cache=False):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "max-age=3600" if cache else "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def send_media(self, path):
        """Send a picture or video in pieces. Supports 'Range' so videos can loop and jump smoothly."""
        size = os.path.getsize(path)
        start, end, status = 0, size - 1, 200
        m = re.match(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if m and size:
            if m.group(1):
                start = int(m.group(1))
                end = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
            elif m.group(2):  # last N bytes
                start = max(0, size - int(m.group(2)))
            if start > end or start >= size:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            status = 206
        self.send_response(status)
        self.send_header("Content-Type", MIME.get(os.path.splitext(path)[1].lower(), "application/octet-stream"))
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Accept-Ranges", "bytes")
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Cache-Control", "max-age=3600")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        try:
            with open(path, "rb") as f:
                f.seek(start)
                left = end - start + 1
                while left > 0:
                    chunk = f.read(min(256 * 1024, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            self.close_connection = True

    def send_json(self, obj, status=200):
        self.send_bytes(json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json", status)

    def read_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(n) if n else b"{}"
        return json.loads(raw.decode("utf-8") or "{}")

    def local_only(self):
        """Only this computer may control the app; other PCs may only view the output."""
        if self.client_address[0] in ("127.0.0.1", "::1"):
            return True
        self.send_json({"error": "Control is only allowed from this computer."}, 403)
        return False

    def serve_file(self, name):
        path = os.path.normpath(os.path.join(WEB_DIR, name))
        if not path.startswith(WEB_DIR) or not os.path.isfile(path):
            return self.send_json({"error": "not found"}, 404)
        with open(path, "rb") as f:
            body = f.read()
        ext = os.path.splitext(path)[1].lower()
        self.send_bytes(body, MIME.get(ext, "application/octet-stream"), cache=ext in (".jpg", ".woff2", ".png", ".ico"))

    # routes
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        p = u.path
        if p == "/":
            return self.serve_file("control.html")
        if p == "/output":
            return self.serve_file("output.html")
        if p == "/remote":
            return self.serve_file("remote.html")
        if p == "/api/events":
            return self.events()
        if p == "/api/version":
            return self.send_json({"version": app_version(), "repo": SETTINGS.get("update_repo", "")})
        if p == "/api/timer":
            return self.send_json(timer_message())
        if p == "/api/plan":
            if not remote_ok(self):
                return self.send_json({"error": "Wrong PIN"}, 403)
            return self.send_json(CURRENT_PLAN)
        if p == "/api/remote/lists":              # what a phone can choose from when it edits the Order of Service
            if not remote_ok(self):
                return self.send_json({"error": "Wrong PIN"}, 403)
            return self.send_json({
                "songs": [{k: s[k] for k in ("id", "title", "book", "number")} for s in list_songs()["songs"]],
                "media": list_backgrounds(),
                "bibles": [{"id": b["id"], "name": b["name"]} for b in BIBLES.values()]})
        if p == "/api/remote/screen":             # exactly what NDI is sending now
            if not remote_ok(self):
                return self.send_json({"error": "Wrong PIN"}, 403)
            jpg = ndi_shot()
            return self.send_bytes(jpg, "image/jpeg") if jpg else self.send_json({"error": "NDI is off"}, 404)
        if p == "/api/remote/song":               # the words of one song: ?id=
            if not remote_ok(self):
                return self.send_json({"error": "Wrong PIN"}, 403)
            path = song_path(urllib.parse.parse_qs(u.query).get("id", [""])[0])
            if not path or not os.path.isfile(path):
                return self.send_json({"error": "not found"}, 404)
            return self.send_json({"lyrics": _read_text(path)})
        if p == "/api/remote/find":               # songs with these words in them: ?q=
            if not remote_ok(self):
                return self.send_json({"error": "Wrong PIN"}, 403)
            q = " ".join(urllib.parse.parse_qs(u.query).get("q", [""])[0].lower().split())
            return self.send_json([s["id"] for s in list_songs()["songs"]
                                   if q and q in " ".join(s["lyrics"].lower().split())][:100])
        if p == "/api/remote/check":
            return self.send_json({"ok": remote_ok(self)}, 200 if remote_ok(self) else 403)
        if p == "/api/update/check":
            if not self.local_only():
                return
            force = "force=1" in (u.query or "")
            return self.send_json(check_for_update(force))
        if p == "/api/services":
            if not self.local_only():
                return
            return self.send_json(list_services())
        if p.startswith("/api/services/"):
            if not self.local_only():
                return
            path, _ = service_path(urllib.parse.unquote(p[len("/api/services/"):]))
            if not os.path.isfile(path):
                return self.send_json({"error": "not found"}, 404)
            with open(path, encoding="utf-8") as f:
                return self.send_json(json.load(f))
        if p == "/api/state":
            with STATE_LOCK:
                return self.send_json({"live": dict(STATE), "display": SETTINGS["display"]})
        if p == "/api/bibles":
            check_my_bibles()
            return self.send_json([{"id": b["id"], "name": b["name"], "copyright": b.get("copyright", ""),
                                    "editable": b.get("editable", False)}
                                   for b in BIBLES.values()])
        if p.startswith("/api/bible/"):
            bid = urllib.parse.unquote(p[len("/api/bible/"):])
            if bid in BIBLE_JSON:
                return self.send_bytes(BIBLE_JSON[bid], "application/json; charset=utf-8",
                                       cache=not BIBLES[bid].get("editable"))
            return self.send_json({"error": "unknown bible"}, 404)
        if p == "/api/songs":
            return self.send_json(list_songs())
        if p == "/api/settings":
            return self.send_json(SETTINGS)
        if p == "/api/network":
            if not self.local_only():
                return
            return self.send_json({"allow": bool(SETTINGS.get("allow_other_computers")), "port": PORT,
                                   "addresses": lan_addresses(), "computer": socket.gethostname(),
                                   "firewall": firewall_allows()})
        if p == "/api/ndi":
            if not self.local_only():
                return
            return self.send_json(NDI["status"])
        if p == "/api/vmix/inputs":
            if not self.local_only():
                return
            try:
                return self.send_json(vmix_inputs())
            except Exception as e:
                return self.send_json({"ok": False, "error": str(e)})
        if p.startswith("/web/"):
            return self.serve_file(p[5:])
        if p == "/api/backgrounds":
            return self.send_json(list_backgrounds())
        if p.startswith("/backgrounds/"):
            path = bg_path(urllib.parse.unquote(p[len("/backgrounds/"):]))
            if not path or not os.path.isfile(path):
                return self.send_json({"error": "not found"}, 404)
            return self.send_media(path)
        return self.send_json({"error": "not found"}, 404)

    def remote_post(self, p):
        """Commands from the phone remote (PIN checked). The control screen does the work."""
        if not remote_ok(self):
            return self.send_json({"ok": False, "error": "Wrong PIN"}, 403)
        try:
            body = self.read_json()
        except Exception:
            return self.send_json({"error": "bad request"}, 400)
        if p == "/api/remote/command":
            cmd = str(body.get("cmd", ""))
            if cmd not in ("next", "prev", "query", "plan", "clear", "nextitem", "look", "bible", "song", "planedit", "words"):
                return self.send_json({"ok": False}, 400)
            if cmd != "clear" and CONTROLS["open"] <= 0:
                return self.send_json({"ok": False, "error": "Church Presenter is not open on the computer."})
            if cmd == "clear":
                set_live("clear", "", "")
                broadcast({"type": "command", "cmd": "clear"}, roles={"control"})     # so Next brings the same verse back
            elif cmd in ("look", "bible", "song", "planedit", "words"):
                data = body.get("data")
                if not isinstance(data, dict) or len(json.dumps(data)) > 50000:
                    return self.send_json({"ok": False, "error": "That is too long."}, 400)
                broadcast({"type": "command", "cmd": cmd, "data": data}, roles={"control"})
            else:
                broadcast({"type": "command", "cmd": cmd, "q": str(body.get("q", ""))[:120],
                           "index": int(body.get("index", -1))}, roles={"control"})
            return self.send_json({"ok": True})
        if p == "/api/remote/song/save":          # a new song typed on a phone, or its words corrected
            title, lyrics = str(body.get("title", "")).strip(), str(body.get("lyrics", "")).replace("\r\n", "\n").strip()
            old = str(body.get("id") or "")
            if not lyrics or len(lyrics) > 50000 or (not old and not safe_title(title).strip("_ ")) or not title and not old:
                return self.send_json({"ok": False, "error": "Type the title and the words first."})
            path = song_path(old or song_id_for(title))
            if old and ("/" in old or "\\" in old or not os.path.isfile(path)):
                return self.send_json({"ok": False, "error": "This song can only be changed on the computer."})
            if not old and os.path.exists(path):
                return self.send_json({"ok": False, "error": "There is already a song with this title. Give it another title."})
            os.makedirs(SONG_DIR, exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write(lyrics + "\n")
            broadcast({"type": "command", "cmd": "songs"}, roles={"control"})      # the computer's list shows it at once
            return self.send_json({"ok": True, "id": old or song_id_for(title)})
        if p == "/api/remote/timer":
            if str(body.get("action", "")) in ("countdown_start", "countdown_pause", "countdown_resume", "countdown_reset",
                                               "sermon_start", "sermon_pause", "sermon_reset"):
                return self.send_json(timer_action(body))
            return self.send_json({"ok": False}, 400)
        return self.send_json({"error": "not found"}, 404)

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        p = u.path
        if p.startswith("/api/remote/"):
            return self.remote_post(p)
        if not self.local_only():
            return
        if p == "/api/backgrounds/upload":
            # the file's bytes are the body; its name is in the address (?name=...)
            name = urllib.parse.parse_qs(u.query).get("name", [""])[0]
            path = bg_path(re.sub(r'[<>:"/\\|?*\x00-\x1f]', "", name).strip())
            n = int(self.headers.get("Content-Length") or 0)
            is_video = bool(path) and path.lower().endswith(VIDEO_TYPES)
            limit = (4 * 1024 if is_video else 60) * 1024 * 1024   # videos up to 4 GB, pictures up to 60 MB
            if not path or n <= 0 or n > limit:
                self.close_connection = True
                return self.send_json({"ok": False, "error":
                    "Please choose a picture (JPG, PNG) under 60 MB or a video (MP4, WebM) under 4 GB."}, 400)
            os.makedirs(BG_DIR, exist_ok=True)
            tmp = path + ".part"
            try:
                with open(tmp, "wb") as f:   # write in pieces so big videos don't fill the memory
                    left = n
                    while left > 0:
                        chunk = self.rfile.read(min(1024 * 1024, left))
                        if not chunk:
                            raise IOError("upload stopped")
                        f.write(chunk)
                        left -= len(chunk)
                os.replace(tmp, path)
            except Exception:
                try:
                    os.remove(tmp)
                except OSError:
                    pass
                self.close_connection = True
                return self.send_json({"ok": False, "error": "The file could not be saved."}, 500)
            return self.send_json({"ok": True, "name": os.path.basename(path)})
        try:
            body = self.read_json()
        except Exception:
            return self.send_json({"error": "bad request"}, 400)
        if p == "/api/show":
            extra = {k: body[k] for k in ("template", "media", "bg", "label", "cursor", "look") if k in body}
            msg = set_live(str(body.get("kind", "bible")), str(body.get("text", "")), str(body.get("reference", "")), extra)
            return self.send_json({"ok": True, "version": msg["version"]})
        if p == "/api/timer":
            return self.send_json(timer_action(body))
        if p == "/api/services/save":
            path, name = service_path(body.get("name") or "Service")
            os.makedirs(SERVICE_DIR, exist_ok=True)
            data = {"name": name, "style": str(body.get("style", "")), "items": body.get("items", [])}
            tmp = path + ".part"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
            os.replace(tmp, path)
            return self.send_json({"ok": True, "name": name})
        if p == "/api/services/delete":
            path, _ = service_path(body.get("name", ""))
            try:
                os.remove(path)
            except OSError:
                pass
            return self.send_json({"ok": True})
        if p == "/api/plan/current":
            CURRENT_PLAN.update(name=str(body.get("name", "")), items=body.get("items", [])[:200],
                                current=int(body.get("current", -1)),
                                services=body.get("services", [])[:200], bible=str(body.get("bible", "")))
            broadcast({"type": "plan", "plan": CURRENT_PLAN}, roles={"remote"})
            return self.send_json({"ok": True})
        if p == "/api/plan/next":
            CURRENT_NEXT.update({k: body.get(k) for k in CURRENT_NEXT})
            broadcast({"type": "next", **CURRENT_NEXT}, roles={"remote"})
            return self.send_json({"ok": True})
        if p == "/api/update/install":
            try:
                return self.send_json(install_update())
            except Exception as e:
                return self.send_json({"ok": False, "error": f"Update failed: {e}"})
        if p == "/api/open-url":
            url = str(body.get("url", ""))
            if not url.startswith("https://"):
                return self.send_json({"ok": False}, 400)
            webbrowser.open(url)
            return self.send_json({"ok": True})
        if p == "/api/clear":
            set_live("clear", "", "")
            return self.send_json({"ok": True})
        if p == "/api/settings":
            global SETTINGS
            SETTINGS = deep_merge(SETTINGS, body)
            save_settings(SETTINGS)
            broadcast(display_message())
            if "ndi" in body:
                ndi_apply()
            return self.send_json(SETTINGS)
        if p == "/api/songs/save":
            number = body.get("number")
            number = int(number) if str(number or "").strip().isdigit() else None
            new_id = song_id_for(str(body.get("title", "")), str(body.get("book") or ""), number)
            path = song_path(new_id)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write(str(body.get("lyrics", "")).replace("\r\n", "\n"))
            old = body.get("old_id")
            old_path = song_path(old) if old else None
            if old_path and os.path.normcase(old_path) != os.path.normcase(path):
                try:
                    os.remove(old_path)
                except OSError:
                    pass
            return self.send_json({"ok": True, "id": new_id})
        if p == "/api/songs/delete":
            path = song_path(body.get("id", ""))
            try:
                if path:
                    os.remove(path)
            except OSError:
                pass
            return self.send_json({"ok": True})
        if p == "/api/bible/edit":
            # correct one verse of an editable Bible (e.g. the scanned 1900 Yoruba) and save it to its file
            bid = str(body.get("bible", ""))
            b = BIBLES.get(bid)
            if not b or not b.get("editable") or not BIBLE_PATHS.get(bid, "").lower().endswith(".json"):
                return self.send_json({"ok": False, "error": "This Bible cannot be edited."}, 400)
            try:
                bi, ci, vi = int(body["book"]), int(body["chapter"]), int(body["verse"])
                b["books"][bi]["chapters"][ci][vi - 1] = re.sub(r"\s+", " ", str(body.get("text", ""))).strip()
            except (KeyError, ValueError, IndexError):
                return self.send_json({"ok": False, "error": "Unknown verse."}, 400)
            BIBLE_JSON[bid] = json.dumps(b, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            with open(BIBLE_PATHS[bid], encoding="utf-8") as f:
                stored = json.load(f)
            stored["books"][bi]["chapters"][ci][vi - 1] = b["books"][bi]["chapters"][ci][vi - 1]
            tmp = BIBLE_PATHS[bid] + ".part"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(stored, f, ensure_ascii=False, separators=(",", ":"))
            os.replace(tmp, BIBLE_PATHS[bid])
            return self.send_json({"ok": True})
        if p == "/api/backgrounds/delete":
            path = bg_path(body.get("name", ""))
            if path and os.path.isfile(path):
                os.remove(path)
            return self.send_json({"ok": True})
        if p == "/api/network":
            want = bool(body.get("allow"))
            if want != bool(SETTINGS.get("allow_other_computers")):
                SETTINGS["allow_other_computers"] = want
                save_settings(SETTINGS)
                self.send_json({"ok": True, "restarting": True})
                restart_app()
                return
            return self.send_json({"ok": True, "restarting": False})
        if p == "/api/firewall":
            try:
                shown = ask_firewall_permission()
            except Exception as e:
                return self.send_json({"ok": False, "error": str(e)})
            return self.send_json({"ok": shown})
        if p == "/api/projector":
            return self.send_json({"ok": True, "message": open_projector()})
        if p == "/api/open-folder":
            folder = {"songs": SONG_DIR, "bibles": MY_BIBLE_DIR, "backgrounds": BG_DIR}.get(body.get("which"), ROOT_DIR)
            os.makedirs(folder, exist_ok=True)
            os.startfile(folder)
            return self.send_json({"ok": True})
        return self.send_json({"error": "not found"}, 404)

    def events(self):
        # the control window says role=control; when the last one closes, the app can quit by itself
        query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query or "")
        role = (query.get("role") or ["output"])[0]
        if role == "remote" and not remote_ok(self):      # e.g. a phone that still has another laptop's PIN
            return self.send_json({"error": "Wrong PIN"}, 403)
        if role not in ("control", "output", "remote"):
            role = "output"
        is_control = role == "control"
        screen = ""
        if role == "output":        # the page says its own address; an older page still open in vMix: the browser says it
            screen = screen_of(query["page"][0] if "page" in query
                               else urllib.parse.urlparse(self.headers.get("Referer") or "?preview=1").query)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "keep-alive")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        q = queue.Queue(maxsize=200)
        with STATE_LOCK:
            first = {"type": "live", **STATE}
        try:
            self.wfile.write(b"retry: 500\n\n")
            first_msgs = [display_message(), first, timer_message()]
            if role == "remote":
                # first of all: which computer this is, so a phone notices that it now talks to another one
                first_msgs.insert(0, {"type": "hello", "computer": COMPUTER, "version": app_version()})
                first_msgs.append({"type": "plan", "plan": CURRENT_PLAN})
                first_msgs.append({"type": "next", **CURRENT_NEXT})
                first_msgs.append({"type": "pic", "n": NDI["pic"]})
            if is_control:
                first_msgs.append(screens_message())
            for m in first_msgs:
                self.wfile.write(("data: " + json.dumps(m, ensure_ascii=False) + "\n\n").encode("utf-8"))
            self.wfile.flush()
            with LISTENERS_LOCK:
                LISTENERS[q] = role
                if screen:
                    SCREENS[q] = screen
                if is_control:
                    CONTROLS["open"] += 1
                    CONTROLS["seen"] = True
            if screen:
                screens_changed()
            while True:
                try:
                    data = q.get(timeout=3)              # short: notice a closed window quickly
                except queue.Empty:
                    # phones must see it, to notice when this computer is gone
                    data = b'data: {"type": "alive"}\n\n' if role == "remote" else b": ping\n\n"
                self.wfile.write(data)
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass
        finally:
            with LISTENERS_LOCK:
                LISTENERS.pop(q, None)
                SCREENS.pop(q, None)
                if is_control:
                    CONTROLS["open"] -= 1
                    CONTROLS["left_at"] = time.time()
            if screen:
                screens_changed()
            self.close_connection = True


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 64             # a phone opens several connections at once; the usual 5 turns some away
    allow_reuse_address = False

    def handle_error(self, request, client_address):
        # a window closing mid-request is normal - don't fill the log with it
        if isinstance(sys.exc_info()[1], (ConnectionResetError, ConnectionAbortedError, BrokenPipeError)):
            return
        super().handle_error(request, client_address)


# ---- vMix on another computer: network address, firewall, restart
HTTPD = None
FIREWALL_RULE = "Church Presenter"


def lan_addresses():
    """This computer's addresses on the church network (e.g. 192.168.1.25). Nothing is sent anywhere."""
    found = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))          # picks the network card used for the local network; sends nothing
        found.append(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    try:
        for ip in socket.gethostbyname_ex(socket.gethostname())[2]:
            if ip not in found:
                found.append(ip)
    except OSError:
        pass
    return [ip for ip in found if not ip.startswith(("127.", "169.254.", "0."))]


def firewall_allows():
    """True / False if we can tell whether Windows Firewall lets other computers in; None if unknown."""
    try:
        out = subprocess.run(["netsh", "advfirewall", "firewall", "show", "rule", f"name={FIREWALL_RULE}"],
                             capture_output=True, text=True, timeout=8,
                             creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return out.returncode == 0 and str(PORT) in out.stdout
    except Exception:
        return None


def ask_firewall_permission():
    """Ask Windows (with its 'Do you want to allow...' box) to let other computers reach Church Presenter on the
    church network. Only for Private/Domain networks, only this one port."""
    cmd = (f'/c netsh advfirewall firewall delete rule name="{FIREWALL_RULE}" & '
           f'netsh advfirewall firewall add rule name="{FIREWALL_RULE}" dir=in action=allow protocol=TCP '
           f'localport={PORT} profile=private,domain')
    r = ctypes.windll.shell32.ShellExecuteW(None, "runas", "cmd.exe", cmd, None, 0)
    return r > 32          # > 32 means Windows showed the question; the user decides


def restart_app():
    """Start a fresh copy (so the new network setting takes effect) and stop this one. The open windows reconnect."""
    exe = sys.executable
    pyw = os.path.join(os.path.dirname(exe), "pythonw.exe")
    if BACKGROUND and os.path.isfile(pyw):
        exe = pyw
    args = [exe, os.path.join(APP_DIR, "server.py"), "--no-window", "--restarting"]
    subprocess.Popen(args, cwd=APP_DIR, close_fds=True,
                     creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0) | getattr(subprocess, "DETACHED_PROCESS", 0))
    threading.Timer(0.4, lambda: HTTPD and HTTPD.shutdown()).start()


# ---- running like normal software (no black window)
CONTROLS = {"open": 0, "seen": False, "left_at": 0.0}
BACKGROUND = sys.stdout is None or os.path.basename(sys.executable).lower() == "pythonw.exe"
QUIT_WHEN_CLOSED = BACKGROUND or "--quit-when-closed" in sys.argv


def log_to_file():
    """With no black window, messages go to data/church-presenter.log instead (kept small)."""
    os.makedirs(DATA_DIR, exist_ok=True)
    path = os.path.join(DATA_DIR, "church-presenter.log")
    try:
        if os.path.getsize(path) > 1_000_000:
            os.replace(path, path + ".old")
    except OSError:
        pass
    f = open(path, "a", encoding="utf-8", buffering=1)
    sys.stdout = sys.stderr = f
    print("\n---- started", time.strftime("%Y-%m-%d %H:%M:%S"))


def quit_when_window_closed(httpd):
    """Quit a few seconds after the last control window is closed (a quick reload does not count)."""
    while True:
        time.sleep(1)
        with LISTENERS_LOCK:
            idle = CONTROLS["seen"] and CONTROLS["open"] <= 0 and time.time() - CONTROLS["left_at"] > 6
        if idle:
            print("Control window closed - Church Presenter is quitting.", time.strftime("%H:%M:%S"))
            httpd.shutdown()
            return


def main():
    if BACKGROUND:
        log_to_file()
    print("=" * 60)
    print("  CHURCH PRESENTER")
    print("=" * 60)
    if not os.path.exists(SETTINGS_FILE):
        save_settings(SETTINGS)  # so the file is there to edit in Notepad
    load_bibles()
    threading.Thread(target=vmix_worker, daemon=True).start()
    if not BIBLES:
        print("No Bibles found. The app/bibles folder may be missing.")
    host = "0.0.0.0" if SETTINGS.get("allow_other_computers") else "127.0.0.1"
    httpd = None
    # after a restart (network switch changed) the old copy needs a moment to let go of the port
    tries = 30 if "--restarting" in sys.argv else 1
    for attempt in range(tries):
        try:
            httpd = Server((host, PORT), Handler)
            break
        except OSError:
            if attempt + 1 < tries:
                time.sleep(0.5)
    if httpd is None:
        print("\nChurch Presenter is already running - opening its window again.")
        if "--no-window" not in sys.argv:
            open_window(f"http://127.0.0.1:{PORT}/", "edge-control", size=(1440, 900))
            time.sleep(2)
        return
    print(f"\n  Control screen : http://127.0.0.1:{PORT}/")
    print(f"  vMix / OBS     : http://127.0.0.1:{PORT}/output?layout=lower&bg=transparent")
    print(f"  Projector      : http://127.0.0.1:{PORT}/output?layout=full")
    print("\n  Keep this window open while you use the app.")
    print("  Close it to quit Church Presenter.\n")
    if "--no-window" not in sys.argv:
        threading.Timer(0.3, open_window, args=(f"http://127.0.0.1:{PORT}/", "edge-control", (1440, 900))).start()
    threading.Thread(target=ndi_apply, daemon=True).start()
    if QUIT_WHEN_CLOSED:
        threading.Thread(target=quit_when_window_closed, args=(httpd,), daemon=True).start()
    global HTTPD
    HTTPD = httpd
    if "--restarting" in sys.argv:
        # the control window will reconnect; if it does not within ~20 s, quit as if it had been closed
        CONTROLS["seen"], CONTROLS["left_at"] = True, time.time() + 15
    print("  Other computers (vMix):", "allowed" if host == "0.0.0.0" else "not allowed (this computer only)")
    try:
        httpd.serve_forever(poll_interval=0.25)
    except KeyboardInterrupt:
        pass
    httpd.server_close()


if __name__ == "__main__":
    main()
