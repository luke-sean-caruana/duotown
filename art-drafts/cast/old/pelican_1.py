"""The pelican by day and by night: one drawing, two lights. Run: python pelican.py"""
from px import *


def man(p, c):
    """The pelican before any light: an old bird with excellent credit and no sense of humour."""
    M = {}
    M['body'] = B = p.fill([(0, 72), (1, 62), (7, 54), (16, 49), (44, 52), (58, 55), (67, 62), (71, 72)], c['wing'])
    for x, y in ((3, 62), (10, 59), (6, 67), (14, 66), (50, 57), (57, 60), (52, 64), (60, 66), (66, 67), (46, 69), (55, 70)):
        p.stamp(x, y, 'a...a\n.a.a.\n..a..', {'a': c['wing1']}); p.stamp(x, y - 1, '.b.b.\n..b..', {'b': c['wing0']})
    # a few feathers that will not lie down
    for q in ([(24, 7), (16, 5), (20, 9), (13, 11), (20, 13), (14, 17), (23, 18)],): M['crest'] = p.fill(q, c['nape'])
    M['neck'] = N = p.fill([(22, 14), (25, 7), (31, 4), (37, 6), (41, 12), (41, 19), (37, 26), (35, 34), (37, 43), (42, 50), (40, 57), (18, 56), (12, 50), (11, 42), (15, 33), (20, 25)], c['head'], smooth=True)
    p.fill([(21, 8), (25, 7), (26, 14), (25, 22), (21, 30), (18, 38), (18, 47), (22, 60), (8, 62), (8, 44), (14, 32), (19, 22)], c['nape'], clip=N); p.line([(23, 12), (23, 20), (17, 31), (13, 42), (14, 54)], c['nape1'], True, N)
    p.fill([(26, 20), (31, 23), (35, 25), (33, 36), (36, 46), (30, 50), (25, 46), (24, 36), (28, 27)], c['head0'], clip=N)
    p.fill([(27, 6), (32, 3), (38, 6), (40, 9), (33, 8), (28, 10)], c['crown'], clip=N)
    for l in ([(29, 30), (27, 36)], [(31, 34), (29, 41)], [(22, 40), (22, 46)], [(26, 42), (28, 48)]): p.line(l, c['head1'], clip=N)
    # bare skin round the eye, and the eye itself, unimpressed
    M['skin'] = p.fill([(29, 12), (32, 9), (38, 9), (42, 12), (43, 19), (39, 21), (34, 19), (30, 16)], c['skin'])
    p.stamp(30, 9, """
..sssss...
.sllllls..
sllllllls.
.kkkkkkkk.
k.wkkgik..
..ikkkik..
...iiii...
....ss....
""", {'s': c['skin0'], 'l': c['lid'], 'k': c['dark'], 'w': c['iris'], 'i': c['iris'], 'g': c['glint']})
    # napkin, tied on properly
    M['bib'] = K = p.fill([(10, 47), (18, 53), (28, 55), (38, 53), (43, 49), (47, 56), (42, 61), (38, 72), (26, 72), (20, 64), (10, 57)], c['cloth'])
    a = K.load()
    for y in range(72):
        for x in range(72):
            u, v = x // 3 % 2, (y + abs(x - 30) // 6) // 3 % 2       # checks that sag in the middle
            if a[x, y] and (u or v): p.dots(c['red0'] if u and v else c['red'], (x, y))
    p.line([(12, 54), (20, 59), (30, 61), (41, 58)], c['fold'], True, K); p.line([(24, 62), (28, 71)], c['fold'], clip=K)
    # the pouch, then the long bill resting over it
    M['pouch'] = P = p.fill([(38, 19), (48, 25), (58, 32), (66, 38), (65, 43), (60, 49), (52, 53), (44, 51), (38, 44), (35, 34), (35, 25)], c['pouch'], smooth=True)
    p.fill([(35, 22), (38, 30), (41, 40), (48, 48), (58, 49), (52, 56), (38, 50), (33, 36)], c['pouch0'], clip=P)
    for l in ([(41, 25), (44, 35), (51, 44)], [(46, 28), (50, 36), (56, 42)], [(38, 30), (40, 40), (46, 47)]): p.line(l, c['pouch0'], True, P)
    M['bill'] = L = p.fill([(39, 11), (46, 15), (56, 23), (65, 31), (69, 36), (69, 42), (67, 42), (65, 38), (58, 33), (48, 26), (38, 20)], c['bill'])
    p.fill([(38, 18), (48, 24), (58, 31), (66, 38), (64, 40), (47, 28), (37, 22)], c['bill0'], clip=L); p.line([(39, 21), (48, 27), (58, 34), (65, 39)], c['dark'])
    p.fill([(66, 33), (70, 36), (70, 43), (66, 42), (66, 38)], c['hook'], clip=L); p.line([(44, 17), (47, 19)], c['bill0']); p.line([(37, 19), (36, 22), (38, 23)], c['dark'])
    return M


def day():
    """Low morning sun from the right."""
    p = Px(72, 72); o, y, h = '#c8644a', '#f4b070', '#ffe8b8'
    M = man(p, dict(wing='#54505c', wing0='#38364a', wing1='#746c74', nape='#5c3438', nape1='#84504a', head='#c8beb8', head0='#8c8490', head1='#a89ca0', crown='#d8b474', skin='#b08484', skin0='#84606c', lid='#c89c90', dark='#1c1824', iris='#d4c8a0', glint='#fff6dc', cloth='#d0c4bc', red='#b05c58', red0='#8c3440', fold='#6c3040', pouch='#a8604c', pouch0='#7c4044', bill='#b89c84', bill0='#846c68', hook='#a85434'))
    N, P, L, K = M['neck'], M['pouch'], M['bill'], M['bib']
    p.fill([(46, 15), (56, 23), (66, 31), (70, 37), (64, 34), (54, 26), (44, 18)], y, clip=L); p.line([(42, 12), (47, 15), (57, 23), (66, 31), (69, 35)], h, clip=L); p.fill([(67, 33), (70, 36), (70, 41), (68, 40)], '#f08850', clip=L)
    p.fill([(56, 35), (67, 39), (66, 44), (60, 50), (54, 53), (57, 46), (59, 41)], '#d4784c', clip=P); edge(p, P, 1, 0, y, 50, 70, 36, 54); edge(p, P, 0, 1, o, 42, 62); p.line([(63, 41), (62, 45), (58, 49)], y, clip=P)
    p.line([(50, 32), (54, 38)], '#c87454'); p.line([(44, 31), (47, 37)], '#c87454')
    p.fill([(34, 4), (39, 7), (42, 12), (39, 10), (35, 7)], h, clip=N); p.line([(38, 9), (41, 11)], y); p.line([(39, 13), (40, 16)], y)
    edge(p, N, 0, -1, '#e0d4c4', 24, 34, 0, 12); edge(p, N, -1, 0, '#84504a', 8, 24); edge(p, M['crest'], 0, -1, '#84504a', 10, 24)
    p.fill([(40, 52), (44, 49), (48, 56), (43, 62), (39, 72), (37, 72), (40, 60)], '#f0c8a0', clip=K); p.line([(42, 53), (41, 58)], '#d4604c', clip=K); p.line([(45, 54), (44, 59)], '#d4604c', clip=K); p.line([(39, 64), (38, 71)], '#d4604c', clip=K)
    edge(p, M['body'], 0, -1, o, 52); edge(p, M['body'], 0, -1, y, 59); edge(p, M['body'], 0, -1, '#746c74', 0, 14)
    for x, yy in ((57, 60), (60, 66), (66, 67), (52, 64)): p.stamp(x, yy, '...oo\n..oo.', {'o': '#a46454'})
    return p


def night():
    """Cold moon behind him. He has swallowed somebody's lantern, and it is still lit."""
    p = Px(72, 72); o, y, h, t, T2 = '#a83c2c', '#f08038', '#ffe090', '#3c7c8c', '#a0d8d0'
    M = man(p, dict(wing='#1a2234', wing0='#101726', wing1='#2a384c', nape='#241a2c', nape1='#3a2a3c', head='#4c6078', head0='#2c3c54', head1='#3c5068', crown='#5c6c74', skin='#44343f', skin0='#2c2030', lid='#54404a', dark='#08080f', iris='#a8884c', glint='#ffe090', cloth='#4c6078', red='#3c3048', red0='#341c30', fold='#1a1426', pouch='#a83c2c', pouch0='#6c2428', bill='#3c3c4c', bill0='#282838', hook='#4c2c30'))
    N, P, L, K = M['neck'], M['pouch'], M['bill'], M['bib']
    edge(p, N, 0, -1, t, 18, 42, 0, 14); edge(p, N, 0, -1, T2, 18, 35, 0, 14); edge(p, N, -1, 0, T2, 7, 26, 16, 48); edge(p, M['crest'], 0, -1, T2, 10, 24); edge(p, M['body'], 0, -1, T2, 0, 12); edge(p, K, -1, 0, t, 8, 16); edge(p, L, 0, -1, t, 42, 70)
    # the glow comes through the skin of the pouch, brightest round the flame
    p.fill([(39, 24), (46, 27), (58, 35), (65, 40), (62, 46), (54, 51), (46, 49), (40, 42), (37, 32)], '#c8502c', clip=P, smooth=True)
    p.fill([(42, 28), (50, 30), (59, 37), (61, 42), (55, 48), (48, 47), (42, 40)], y, clip=P, smooth=True)
    p.fill([(46, 31), (52, 33), (57, 38), (56, 43), (51, 45), (46, 41), (44, 35)], '#fcb858', clip=P, smooth=True)
    for l in ([(39, 27), (40, 38), (45, 47)], [(60, 38), (60, 44), (56, 50)]): p.line(l, '#8c2c28', True, P)
    b = '#5c1c20'
    p.stamp(47, 29, """
...bbb...
..b...b..
..b...b..
..bbbbb..
.bbbbbbb.
.b..W..b.
.b.hWh.b.
.b.hWh.b.
.b.hWh.b.
.b..k..b.
.bbbbbbb.
..bbbbb..
""", {'b': b, 'W': '#ffffff', 'h': h, 'k': b})
    p.line([(39, 21), (48, 27), (58, 34), (65, 39)], h); p.line([(39, 20), (48, 26), (58, 33), (65, 38)], o, clip=L); p.dots(y, (66, 40), (67, 41)); edge(p, P, 0, 1, o, 38, 64)
    # and spills on to whatever is beside it
    p.fill([(35, 24), (37, 22), (35, 34), (37, 43), (43, 51), (38, 50), (33, 42), (32, 33)], o, clip=N); p.line([(35, 27), (34, 34), (36, 43), (40, 48)], y, True, N)
    p.fill([(36, 53), (43, 49), (48, 56), (43, 62), (38, 70), (36, 62)], o, clip=K); p.line([(43, 51), (46, 56), (42, 60)], y, clip=K); p.line([(39, 55), (39, 62)], '#5c1c24', clip=K); p.line([(37, 58), (43, 57)], '#5c1c24', clip=K)
    p.line([(33, 17), (37, 18)], '#84403c'); p.line([(38, 19), (41, 18)], o)
    for x, yy in ((50, 57), (57, 60), (52, 64)): p.stamp(x, yy, 'a...a\n.a.a.\n..a..', {'a': '#6c3030'})
    edge(p, M['body'], 0, -1, o, 47, 62)
    return p


if __name__ == '__main__':
    save('pelican', day(), night())
