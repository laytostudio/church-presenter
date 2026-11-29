"""Draw the Church Presenter icon (a white cross on a warm rounded square) as .ico and .png, using only Python."""
import struct, sys, zlib

ACCENT = (201, 100, 66)      # warm clay, same as the app
DARK = (151, 70, 44)


def draw(size):
    ss = 4                                  # draw 4x bigger and shrink, for smooth edges
    n = size * ss
    r = n * 0.22                            # corner radius
    cw, ch = n * 0.13, n * 0.62             # cross bar thickness / height
    cx = n / 2
    top = n * 0.17
    arm_y = top + ch * 0.28
    arm_w = n * 0.46
    px = []
    for y in range(size):
        row = []
        for x in range(size):
            acc = [0.0, 0.0, 0.0, 0.0]
            for sy in range(ss):
                for sx in range(ss):
                    X, Y = x * ss + sx + 0.5, y * ss + sy + 0.5
                    # rounded square
                    dx = max(r - X, 0, X - (n - r))
                    dy = max(r - Y, 0, Y - (n - r))
                    if dx * dx + dy * dy > r * r:
                        continue
                    t = Y / n
                    col = tuple(int(ACCENT[i] * (1 - t * 0.35) + DARK[i] * t * 0.35) for i in range(3))
                    in_v = abs(X - cx) <= cw / 2 and top <= Y <= top + ch
                    in_h = abs(Y - arm_y) <= cw / 2 and abs(X - cx) <= arm_w / 2
                    if in_v or in_h:
                        col = (255, 255, 255)
                    acc[0] += col[0]; acc[1] += col[1]; acc[2] += col[2]; acc[3] += 255
            k = ss * ss
            a = acc[3] / k
            if a:
                row.append((int(acc[0] / (acc[3] / 255)), int(acc[1] / (acc[3] / 255)), int(acc[2] / (acc[3] / 255)), int(a)))
            else:
                row.append((0, 0, 0, 0))
        px.append(row)
    return px


def png(px):
    h, w = len(px), len(px[0])
    raw = b"".join(b"\x00" + bytes(c for p in row for c in p) for row in px)
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def main(ico_path, png_path):
    sizes = [16, 24, 32, 48, 64, 128, 256]
    images = [png(draw(s)) for s in sizes]
    header = struct.pack("<HHH", 0, 1, len(sizes))
    offset = 6 + 16 * len(sizes)
    entries, data = b"", b""
    for s, img in zip(sizes, images):
        entries += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(img), offset + len(data))
        data += img
    open(ico_path, "wb").write(header + entries + data)
    open(png_path, "wb").write(images[-2])          # 128 px for the app window
    print("icon written")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
