r"""Sends the stream picture out as an NDI video source called "Church Presenter" (the way Holyrics does it).

vMix, OBS (with its NDI plugin) and other video programs then receive ready-made video, see-through background
included, so their own built-in browser - and its age - no longer matters.

server.py starts this as a separate little program, so a problem here can never stop the main app:
  a hidden Edge window draws /output  ->  we read each new picture  ->  the NDI library sends it.
It writes one JSON line at a time to stdout (its state; "pic" = the picture changed), and stops when its stdin closes
(= the main app has gone). A line "shot" on stdin asks for the picture being sent, as a small JPEG for the phone remote.

The NDI library is not part of Church Presenter. We use the one that vMix or the free "NDI Tools" installed.
"""
import base64
import ctypes
import glob
import json
import os
import socket
import struct
import subprocess
import sys
import threading
import time
import urllib.request
from ctypes import wintypes

WIDTH, HEIGHT, FPS = 1920, 1080, 30
NAME = os.environ.get("CP_NDI_NAME", "Church Presenter")


SAY_LOCK = threading.Lock()


def say(**status):
    try:
        with SAY_LOCK:
            sys.stdout.write(json.dumps(status) + "\n")
            sys.stdout.flush()
    except (OSError, ValueError):
        os._exit(0)


# --------------------------------------------------------------------------- the NDI library
def find_ndi():
    found = []
    for v in ("V6", "V5", "V4", "V3"):
        d = os.environ.get("NDI_RUNTIME_DIR_" + v)
        if d:
            found.append(os.path.join(d, "Processing.NDI.Lib.x64.dll"))
    for base in (os.environ.get("ProgramFiles", r"C:\Program Files"),
                 os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")):
        found += sorted(glob.glob(os.path.join(base, "NDI", "*", "Runtime", "Processing.NDI.Lib.x64.dll")), reverse=True)
        found += [os.path.join(base, "vMix", "ndi", "x64", "Processing.NDI.Lib.dll"),
                  os.path.join(base, "vMix", "ndi", "x64", "Processing.NDI.Lib.x64.dll"),
                  os.path.join(base, "vMix", "Processing.NDI.Lib.x64.dll")]
    return [p for p in found if os.path.isfile(p)]


class SendCreate(ctypes.Structure):
    _fields_ = [("name", ctypes.c_char_p), ("groups", ctypes.c_char_p),
                ("clock_video", ctypes.c_bool), ("clock_audio", ctypes.c_bool)]


class VideoFrame(ctypes.Structure):
    _fields_ = [("xres", ctypes.c_int), ("yres", ctypes.c_int), ("fourcc", ctypes.c_uint32),
                ("rate_n", ctypes.c_int), ("rate_d", ctypes.c_int), ("aspect", ctypes.c_float),
                ("format_type", ctypes.c_int), ("timecode", ctypes.c_int64), ("data", ctypes.c_void_p),
                ("stride", ctypes.c_int), ("metadata", ctypes.c_char_p), ("timestamp", ctypes.c_int64)]


def load_ndi():
    for path in find_ndi():
        try:
            lib = ctypes.CDLL(path)
            lib.NDIlib_initialize.restype = ctypes.c_bool
            lib.NDIlib_send_create.restype = ctypes.c_void_p
            lib.NDIlib_send_create.argtypes = [ctypes.POINTER(SendCreate)]
            lib.NDIlib_send_send_video_v2.argtypes = [ctypes.c_void_p, ctypes.POINTER(VideoFrame)]
            lib.NDIlib_send_send_video_v2.restype = None
            lib.NDIlib_send_get_no_connections.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
            lib.NDIlib_send_get_no_connections.restype = ctypes.c_int
            if lib.NDIlib_initialize():
                return lib, path
        except (OSError, AttributeError):
            continue
    return None, None


# --------------------------------------------------------------------------- PNG -> raw picture (Windows does the work)
class Rect(ctypes.Structure):
    _fields_ = [("x", ctypes.c_int), ("y", ctypes.c_int), ("w", ctypes.c_int), ("h", ctypes.c_int)]


class BitmapData(ctypes.Structure):
    _fields_ = [("w", ctypes.c_uint), ("h", ctypes.c_uint), ("stride", ctypes.c_int), ("fmt", ctypes.c_int),
                ("scan0", ctypes.c_void_p), ("reserved", ctypes.c_void_p)]


class GdiStartup(ctypes.Structure):
    _fields_ = [("version", ctypes.c_uint32), ("cb", ctypes.c_void_p), ("a", wintypes.BOOL), ("b", wintypes.BOOL)]


class Decoder:
    ARGB = 0x26200A                    # 32 bits, see-through part kept separate - what NDI calls BGRA

    def __init__(self):
        self.gdi = ctypes.WinDLL("gdiplus")
        self.shl = ctypes.WinDLL("shlwapi")
        self.shl.SHCreateMemStream.restype = ctypes.c_void_p
        self.shl.SHCreateMemStream.argtypes = [ctypes.c_char_p, ctypes.c_uint]
        self.gdi.GdipCreateBitmapFromStream.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_void_p)]
        self.gdi.GdipBitmapLockBits.argtypes = [ctypes.c_void_p, ctypes.POINTER(Rect), ctypes.c_uint, ctypes.c_int,
                                                ctypes.POINTER(BitmapData)]
        self.gdi.GdipBitmapUnlockBits.argtypes = [ctypes.c_void_p, ctypes.POINTER(BitmapData)]
        self.gdi.GdipDisposeImage.argtypes = [ctypes.c_void_p]
        token = ctypes.c_size_t()
        self.gdi.GdiplusStartup(ctypes.byref(token), ctypes.byref(GdiStartup(1, None, False, False)), None)

    def __call__(self, png):
        """Returns the picture as WIDTH x HEIGHT BGRA, or None if it is another size or unreadable."""
        stream = self.shl.SHCreateMemStream(png, len(png))
        if not stream:
            return None
        bmp, out = ctypes.c_void_p(), None
        try:
            if self.gdi.GdipCreateBitmapFromStream(stream, ctypes.byref(bmp)) == 0:
                w, h = struct.unpack(">II", png[16:24])
                if (w, h) == (WIDTH, HEIGHT):
                    buf = ctypes.create_string_buffer(WIDTH * HEIGHT * 4)
                    bd = BitmapData(w, h, w * 4, self.ARGB, ctypes.cast(buf, ctypes.c_void_p), None)
                    # 1 = read, 4 = straight into our own memory
                    if self.gdi.GdipBitmapLockBits(bmp, ctypes.byref(Rect(0, 0, w, h)), 1 | 4, self.ARGB, ctypes.byref(bd)) == 0:
                        self.gdi.GdipBitmapUnlockBits(bmp, ctypes.byref(bd))
                        out = buf
                self.gdi.GdipDisposeImage(bmp)
        finally:
            vtable = ctypes.cast(stream, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
            ctypes.WINFUNCTYPE(ctypes.c_ulong, ctypes.c_void_p)(vtable[2])(stream)      # IUnknown.Release
        return out

    def jpeg(self, pic, w=960, h=540, behind=0xFF47565D):
        """The picture made smaller, with grey where the camera would be, as JPEG bytes."""
        gdi, vp, ref = self.gdi, ctypes.c_void_p, ctypes.byref
        src, dst, g, stream = vp(), vp(), vp(), None
        try:
            gdi.GdipCreateBitmapFromScan0(WIDTH, HEIGHT, WIDTH * 4, self.ARGB, ctypes.cast(pic, vp), ref(src))
            gdi.GdipCreateBitmapFromScan0(w, h, 0, 0x21808, None, ref(dst))         # 24 bits
            gdi.GdipGetImageGraphicsContext(dst, ref(g))
            gdi.GdipGraphicsClear(g, ctypes.c_uint32(behind))
            gdi.GdipSetInterpolationMode(g, 6)                                       # smooth
            gdi.GdipDrawImageRectI(g, src, 0, 0, w, h)
            stream = self.shl.SHCreateMemStream(None, 0)
            kind = (ctypes.c_ubyte * 16).from_buffer_copy(bytes.fromhex("01f47c55041ad3119a730000f81ef32e"))   # JPEG
            if not stream or gdi.GdipSaveImageToStream(dst, vp(stream), ref(kind), None):
                return None
            vtable = ctypes.cast(stream, ctypes.POINTER(ctypes.POINTER(vp))).contents
            seek = ctypes.WINFUNCTYPE(ctypes.c_long, vp, ctypes.c_int64, ctypes.c_uint32, ctypes.POINTER(ctypes.c_uint64))(vtable[5])
            read = ctypes.WINFUNCTYPE(ctypes.c_long, vp, vp, ctypes.c_uint32, ctypes.POINTER(ctypes.c_uint32))(vtable[3])
            size, got = ctypes.c_uint64(), ctypes.c_uint32()
            seek(stream, 0, 2, ref(size))
            seek(stream, 0, 0, None)
            buf = ctypes.create_string_buffer(size.value)
            read(stream, buf, size.value, ref(got))
            return buf.raw[:got.value]
        finally:
            if g:
                gdi.GdipDeleteGraphics(g)
            for b in (src, dst):
                if b:
                    gdi.GdipDisposeImage(b)
            if stream:
                vtable = ctypes.cast(stream, ctypes.POINTER(ctypes.POINTER(vp))).contents
                ctypes.WINFUNCTYPE(ctypes.c_ulong, vp)(vtable[2])(stream)


# --------------------------------------------------------------------------- the hidden Edge window
class DevTools:
    """Just enough of a WebSocket client to talk to our own hidden Edge."""

    def __init__(self, url):
        host, path = url[len("ws://"):].split("/", 1)
        name, port = host.split(":")
        self.sock = socket.create_connection((name, int(port)), timeout=20)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((f"GET /{path} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                           f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        self.f = self.sock.makefile("rb")
        if b"101" not in self.f.readline():
            raise ConnectionError("Edge refused the connection")
        while self.f.readline() not in (b"\r\n", b""):
            pass
        self.n = 0

    def _frame(self, opcode, data):
        mask = os.urandom(4)
        n = len(data)
        head = struct.pack("!BB", 0x80 | opcode, 0x80 | n) if n < 126 else struct.pack("!BBH", 0x80 | opcode, 0x80 | 126, n)
        self.sock.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def send(self, method, **params):
        self.n += 1
        self._frame(1, json.dumps({"id": self.n, "method": method, "params": params}).encode())
        return self.n

    def _read(self, n):
        data = self.f.read(n)
        if len(data) != n:
            raise ConnectionError("Edge closed")
        return data

    def recv(self):
        parts = []
        while True:
            a, b = self._read(2)
            n = b & 127
            if n == 126:
                n = struct.unpack("!H", self._read(2))[0]
            elif n == 127:
                n = struct.unpack("!Q", self._read(8))[0]
            data = self._read(n)
            op = a & 15
            if op == 8:
                raise ConnectionError("Edge closed")
            if op == 9:
                self._frame(10, data)
            elif op in (0, 1):
                parts.append(data)
                if a & 0x80:
                    return json.loads(b"".join(parts))


def tie_to_us(proc):
    """Windows closes the hidden Edge together with this program, however it ends."""
    k = ctypes.WinDLL("kernel32")
    k.CreateJobObjectW.restype = wintypes.HANDLE
    k.SetInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    k.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
    job = k.CreateJobObjectW(None, None)
    info = ctypes.create_string_buffer(144)                 # JOBOBJECT_EXTENDED_LIMIT_INFORMATION (64-bit)
    struct.pack_into("<I", info, 16, 0x2000)                # KILL_ON_JOB_CLOSE
    k.SetInformationJobObject(job, 9, info, 144)
    k.AssignProcessToJobObject(job, int(proc._handle))
    return job


def start_edge(edge, profile):
    port_file = os.path.join(profile, "DevToolsActivePort")
    try:
        os.remove(port_file)
    except OSError:
        pass
    proc = subprocess.Popen([edge, "--headless=new", "--remote-debugging-port=0", f"--user-data-dir={profile}",
                             f"--window-size={WIDTH},{HEIGHT}", "--hide-scrollbars", "--mute-audio", "--no-first-run",
                             "--no-default-browser-check", "--disable-extensions", "--disable-sync",
                             "--disable-background-networking", "--autoplay-policy=no-user-gesture-required",
                             "about:blank"], close_fds=True, stdin=subprocess.DEVNULL,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    job = tie_to_us(proc)
    end = time.time() + 30
    while time.time() < end:
        try:
            with open(port_file) as f:
                port = int(f.readline())
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list", timeout=5) as r:
                for t in json.load(r):
                    if t.get("type") == "page":
                        return proc, job, t["webSocketDebuggerUrl"]
        except (OSError, ValueError):
            pass
        time.sleep(0.2)
    raise RuntimeError("Microsoft Edge did not start in the background.")


# --------------------------------------------------------------------------- main
class Picture:
    now = None
    count = 0
    changed = threading.Event()        # tells the phones (a few times a second at most)
    fresh = threading.Event()          # set the moment a new picture is ready, so it is sent without waiting


def draw(edge, profile, url):
    """Keeps Picture.now equal to what the output page shows. Edge only sends a picture when something changed."""
    decode = Decoder()
    proc, job, ws = start_edge(edge, profile)
    try:
        tab = DevTools(ws)
        tab.send("Page.enable")
        tab.send("Emulation.setDeviceMetricsOverride", width=WIDTH, height=HEIGHT, deviceScaleFactor=1, mobile=False)
        tab.send("Emulation.setDefaultBackgroundColorOverride", color={"r": 0, "g": 0, "b": 0, "a": 0})
        tab.send("Page.navigate", url=url)
        tab.send("Page.startScreencast", format="png", maxWidth=WIDTH, maxHeight=HEIGHT, everyNthFrame=1)
        tab.sock.settimeout(None)
        while True:
            m = tab.recv()
            if m.get("method") == "Page.screencastFrame":
                tab.send("Page.screencastFrameAck", sessionId=m["params"]["sessionId"])
                pic = decode(base64.b64decode(m["params"]["data"]))
                if pic:
                    Picture.now = pic
                    Picture.count += 1
                    Picture.fresh.set()
                    Picture.changed.set()
    finally:
        proc.kill()
        ctypes.WinDLL("kernel32").CloseHandle(wintypes.HANDLE(job))


def tell_changes():
    while True:
        Picture.changed.wait()
        Picture.changed.clear()
        say(pic=Picture.count)
        time.sleep(0.35)


def listen():
    """Commands from the main app; when it has gone, so are we."""
    decode = Decoder()
    for line in sys.stdin.buffer:
        if line.strip() == b"shot":
            n, pic = Picture.count, Picture.now
            data = decode.jpeg(pic) if pic else None
            say(shot=n, jpeg=base64.b64encode(data).decode() if data else "")
    os._exit(0)


def keep_drawing(edge, profile, url):
    while True:
        try:
            draw(edge, profile, url)
        except Exception as e:
            say(state="starting", note=str(e))
        time.sleep(2)


def main():
    edge, profile, url = sys.argv[1:4]
    os.makedirs(profile, exist_ok=True)
    threading.Thread(target=listen, daemon=True).start()
    threading.Thread(target=tell_changes, daemon=True).start()
    lib, path = load_ndi()
    if not lib:
        say(state="no-library")
        return
    say(state="starting")
    sender = lib.NDIlib_send_create(ctypes.byref(SendCreate(NAME.encode(), None, False, False)))
    if not sender:
        say(state="error", note="The NDI library could not start.")
        return
    threading.Thread(target=keep_drawing, args=(edge, profile, url), daemon=True).start()
    frame = VideoFrame(WIDTH, HEIGHT, int.from_bytes(b"BGRA", "little"), FPS * 1000, 1000, WIDTH / HEIGHT, 1,
                       2 ** 63 - 1, None, WIDTH * 4, None, 0)
    last = None
    while True:
        Picture.fresh.wait(1 / FPS)                                     # the same picture again, or a new one at once
        Picture.fresh.clear()
        pic = Picture.now
        if pic is None:
            time.sleep(0.05)
            continue
        watching = lib.NDIlib_send_get_no_connections(sender, 0)
        if watching != last:
            last = watching
            say(state="on", receivers=watching, library=path)
        frame.data = ctypes.cast(pic, ctypes.c_void_p)
        lib.NDIlib_send_send_video_v2(sender, ctypes.byref(frame))


if __name__ == "__main__":
    main()
