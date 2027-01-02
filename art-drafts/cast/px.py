"""A tiny pixel canvas: flat shapes, one-pixel lines and hand-typed stamps. No shading is worked out for you."""
from PIL import Image, ImageDraw


def curve(pts, closed=True, steps=10):
    """A smooth line through the points. A point with a third value is a sharp corner."""
    n, out = len(pts), []
    for i in range(n if closed else n - 1):
        g = lambda k: pts[k % n] if closed else pts[max(0, min(n - 1, k))]
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        m1 = (0, 0) if len(b) > 2 else ((c[0] - a[0]) / 2, (c[1] - a[1]) / 2)
        m2 = (0, 0) if len(c) > 2 else ((d[0] - b[0]) / 2, (d[1] - b[1]) / 2)
        for s in range(steps):
            t = s / steps; h = (2*t**3 - 3*t*t + 1, t**3 - 2*t*t + t, -2*t**3 + 3*t*t, t**3 - t*t)
            out.append(tuple(h[0]*b[k] + h[1]*m1[k] + h[2]*c[k] + h[3]*m2[k] for k in (0, 1)))
    return out if closed else out + [tuple(pts[-1][:2])]


class Px:
    def __init__(self, w, h):
        self.w, self.h = w, h; self.im = Image.new('RGBA', (w, h))

    def mask(self, pts, smooth=False):
        m = Image.new('1', (self.w, self.h)); q = [(round(x), round(y)) for x, y, *_ in (curve(pts) if smooth else pts)]
        ImageDraw.Draw(m).polygon(q, fill=1, outline=1); a = m.load()
        for _ in range(2):       # single pixels sticking out of an edge are trimmed
            for x, y in [(x, y) for y in range(self.h) for x in range(self.w) if a[x, y] and sum(not (0 <= x + i < self.w and 0 <= y + j < self.h) or bool(a[x + i, y + j]) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))) < 2]: a[x, y] = 0
        return m

    def fill(self, pts, color, line=None, smooth=False, clip=None):
        """A flat shape, kept inside `clip` if given, with an optional outline. Returns its mask."""
        m = self.mask(pts, smooth)
        if clip is not None:
            k = Image.new('1', m.size); k.paste(m, mask=clip); m = k
        self.im.paste(color, mask=m)
        if line: self.outline(m, line)
        return m

    def outline(self, m, color):
        a, p = m.load(), self.im.load(); c = tuple(int(color[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
        for y in range(self.h):
            for x in range(self.w):
                if a[x, y] and any(0 <= x + i < self.w and 0 <= y + j < self.h and not a[x + i, y + j] for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))): p[x, y] = c

    def line(self, pts, color, smooth=False, clip=None):
        m = Image.new('1', (self.w, self.h)); q = [(round(x), round(y)) for x, y, *_ in (curve(pts, False) if smooth else pts)]
        ImageDraw.Draw(m).line(q, fill=1)
        if clip is not None:
            k = Image.new('1', m.size); k.paste(m, mask=clip); m = k
        self.im.paste(color, mask=m)

    def dots(self, color, *pts):
        for x, y in pts: self.im.putpixel((x, y), tuple(int(color[i:i + 2], 16) for i in (1, 3, 5)) + (255,))

    def stamp(self, x, y, art, key):
        for j, r in enumerate(art.strip('\n').split('\n')):
            for i, k in enumerate(r):
                if k not in '. ' and 0 <= x + i < self.w and 0 <= y + j < self.h: self.dots(key[k], (x + i, y + j))

    def rim(self, color):
        """A black line round the finished figure, outside its edge."""
        a = self.im.getchannel('A').load(); q = []
        for y in range(self.h):
            for x in range(self.w):
                if not a[x, y] and any(0 <= x + i < self.w and 0 <= y + j < self.h and a[x + i, y + j] for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))): q.append((x, y))
        self.dots(color, *q)


def edge(p, m, dx, dy, color, x0=0, x1=99, y0=0, y1=99):
    """Colours the pixels of a part that have nothing beside them in one direction."""
    a = m.load()
    p.dots(color, *[(x, y) for y in range(max(y0, 1), min(y1, p.h - 1)) for x in range(max(x0, 1), min(x1, p.w - 1)) if a[x, y] and not a[x + dx, y + dy]])


def save(name, day, night, k=10):
    """Writes both portraits and a large side-by-side sheet into the character's folder."""
    sheet = Image.new('RGB', (2 * 72 * k + 60, 72 * k + 40), '#05070c')
    for i, (n, p, bg) in enumerate((('day', day, '#7c8c96'), ('night', night, '#1c3448'))):
        p.im.save(f'{name}/{n}.png'); t = Image.new('RGBA', p.im.size, bg); t.alpha_composite(p.im)
        sheet.paste(t.convert('RGB').resize((72 * k, 72 * k), 0), (20 + i * (72 * k + 20), 20))
    sheet.save(f'{name}/pair.png')
