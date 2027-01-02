"""The pelican by day and by night: one drawing, two lights. Run: python pelican.py"""
from px import *


def feathers(p, c, clip):
    """Short rounded feathers near the neck, longer ones further down the wing."""
    for row, (x0, y0, n) in enumerate(((19, 54, 4), (23, 59, 5), (25, 64, 6), (26, 69, 6))):
        for i in range(n):
            x, y = x0 - i * 6, y0 + i * 2
            p.line([(x + 2, y - 2), (x + 2, y), (x, y + 2), (x - 3, y + 2)], c['wing1'], clip=clip); p.line([(x + 1, y - 1), (x - 1, y + 1)], c['wing0'], clip=clip)


def man(p, c):
    """The pelican before any light: side on, an old bird with excellent credit and no sense of humour."""
    M = {}
    # breast and back in one sloping line, as a bird has: no shoulders
    M['body'] = B = p.fill([(0, 61), (7, 55), (14, 48), (22, 42), (30, 43), (38, 49), (44, 56), (47, 64), (46, 72), (0, 72)], c['breast'])
    for l in ([(36, 54), (38, 59)], [(41, 58), (42, 63)], [(34, 60), (36, 66)], [(39, 66), (40, 70)], [(31, 55), (32, 59)], [(44, 65), (44, 69)]): p.line(l, c['breast0'], clip=B)
    M['wing'] = W = p.fill([(0, 61), (7, 55), (14, 50), (20, 51), (27, 57), (30, 64), (29, 72), (0, 72)], c['wing']); feathers(p, c, W)
    p.line([(20, 51), (27, 57), (30, 64), (29, 71)], c['wing0'], clip=W)
    M['crest'] = p.fill([(24, 7), (17, 7), (20, 10), (15, 13), (20, 14), (16, 19), (23, 18)], c['nape'])
    # head and neck: one long S
    M['neck'] = N = p.fill([(23, 11), (26, 6), (31, 4), (36, 6), (39, 11), (38, 17), (34, 22), (30, 27), (28, 33), (30, 40), (35, 46), (39, 53), (36, 58), (27, 57), (19, 52), (14, 46), (12, 38), (13, 30), (17, 23), (21, 17)], c['head'], smooth=True)
    p.fill([(22, 8), (26, 7), (26, 15), (23, 22), (19, 30), (18, 38), (21, 46), (27, 55), (18, 55), (10, 46), (10, 32), (17, 20)], c['nape'], clip=N); p.line([(23, 13), (19, 22), (15, 31), (15, 40), (19, 48)], c['nape1'], True, N)
    p.fill([(32, 23), (28, 29), (27, 35), (29, 41), (35, 48), (38, 55), (32, 56), (27, 48), (23, 40), (23, 32), (27, 24)], c['head0'], clip=N)
    for l in ([(26, 30), (25, 36)], [(27, 39), (30, 45)], [(31, 48), (33, 53)]): p.line(l, c['head1'], clip=N)
    # the white runs out into the breast in loose tufts
    for q, k in (([(18, 52), (26, 53), (25, 62), (22, 57), (20, 58)], 'nape'), ([(24, 54), (31, 54), (30, 64), (27, 59), (25, 61)], 'head'), ([(29, 54), (36, 53), (36, 62), (33, 58), (31, 61)], 'head0'), ([(34, 52), (40, 52), (41, 59), (38, 57), (36, 59)], 'head')): p.fill(q, c[k])
    p.fill([(25, 7), (30, 3), (36, 5), (38, 8), (32, 7), (27, 10)], c['crown'], clip=N)
    M['skin'] = p.fill([(28, 9), (31, 7), (37, 7), (40, 10), (40, 17), (36, 18), (31, 17), (28, 13)], c['skin'])
    # the pouch hangs slack under a long, nearly level bill
    M['pouch'] = P = p.fill([(34, 16), (46, 18), (57, 19), (66, 20), (61, 24), (55, 28), (47, 30), (40, 28), (35, 23)], c['pouch'], smooth=True)
    p.fill([(33, 16), (37, 18), (40, 24), (47, 27), (55, 26), (52, 31), (40, 31), (33, 24)], c['pouch0'], clip=P)
    for l in ([(40, 19), (43, 24), (48, 27)], [(46, 20), (49, 24), (54, 25)]): p.line(l, c['pouch0'], True, P)
    M['bill'] = L = p.fill([(36, 9), (45, 11), (57, 14), (66, 16), (69, 18), (70, 23), (68, 23), (66, 21), (57, 20), (46, 18), (37, 17)], c['bill'])
    p.fill([(37, 14), (46, 15), (57, 17), (67, 19), (67, 21), (37, 18)], c['bill0'], clip=L); p.line([(36, 18), (46, 18), (56, 19), (65, 21)], c['dark']); p.fill([(66, 16), (70, 18), (70, 24), (67, 23), (66, 19)], c['hook'], clip=L)
    p.line([(41, 13), (44, 13)], c['bill0']); p.line([(35, 17), (34, 19)], c['dark'])
    p.stamp(28, 7, """
..sssss..
.sllllls.
sllllllls
.kkkkkkkk
k.wkkgwk.
..wkkwwk.
...www...
...sss...
""", {'s': c['skin0'], 'l': c['lid'], 'k': c['dark'], 'w': c['iris'], 'g': c['glint']})
    return M


def day():
    """Low morning sun from the right."""
    p = Px(72, 72); o, y, h = '#c8644a', '#f4b070', '#ffe8b8'
    M = man(p, dict(breast='#8c7c7c', breast0='#645866', wing='#585464', wing0='#38364a', wing1='#807c84', nape='#5c3438', nape1='#84504a', head='#c8beb8', head0='#8c8490', head1='#a89ca0', crown='#d8b474', skin='#b08484', skin0='#84606c', lid='#c89c90', dark='#1c1824', iris='#d4c8a0', glint='#fff6dc', pouch='#a8604c', pouch0='#7c4044', bill='#b89c84', bill0='#846c68', hook='#a85434'))
    N, P, L, B = M['neck'], M['pouch'], M['bill'], M['body']
    p.fill([(46, 11), (57, 14), (66, 16), (69, 19), (57, 16), (46, 14)], y, clip=L); edge(p, L, 0, -1, h, 42, 70); p.fill([(67, 17), (70, 18), (70, 22), (69, 22)], '#f08850', clip=L)
    p.fill([(56, 20), (67, 20), (61, 25), (54, 29), (48, 30), (54, 25)], '#d4784c', clip=P); edge(p, P, 0, 1, o, 42, 54); edge(p, P, 0, 1, y, 53, 68)
    p.fill([(33, 4), (37, 6), (39, 9), (36, 8)], h, clip=N)
    p.fill([(34, 23), (31, 27), (29, 33), (31, 40), (36, 46), (40, 53), (37, 54), (32, 47), (28, 41), (27, 33), (30, 26)], '#f0c8a0', clip=N); p.fill([(36, 52), (40, 52), (41, 58), (38, 56)], '#f0c8a0'); edge(p, N, 1, 0, h, 27, 42, 24, 54)
    p.fill([(38, 49), (44, 56), (47, 64), (46, 72), (41, 72), (42, 64), (40, 57)], '#d8986c', clip=B); edge(p, B, 1, 0, h, 38, 50); p.line([(43, 62), (43, 68)], '#b0705c', clip=B)
    edge(p, N, 0, -1, '#e0d4c4', 24, 33, 0, 12); edge(p, N, -1, 0, '#84504a', 8, 24); edge(p, M['crest'], 0, -1, '#84504a', 10, 24); edge(p, M['wing'], 0, -1, '#807c84', 0, 14)
    return p


def night():
    """Cold moon behind, and somebody's lantern hanging from his bill. He is not giving it back."""
    p = Px(72, 72); o, y, h, t, T2 = '#a83c2c', '#f08038', '#ffe090', '#3c7c8c', '#a0d8d0'
    M = man(p, dict(breast='#2c3448', breast0='#1c2436', wing='#1a2234', wing0='#101726', wing1='#2e3c52', nape='#241a2c', nape1='#3a2a3c', head='#4c6078', head0='#2c3c54', head1='#3c5068', crown='#5c6c74', skin='#44343f', skin0='#2c2030', lid='#54404a', dark='#08080f', iris='#b8904c', glint='#ffe090', pouch='#54282e', pouch0='#34182a', bill='#4c4450', bill0='#302a3a', hook='#5c3030'))
    N, P, L, B = M['neck'], M['pouch'], M['bill'], M['body']
    edge(p, N, 0, -1, t, 18, 42, 0, 14); edge(p, N, 0, -1, T2, 18, 35, 0, 14); edge(p, N, -1, 0, T2, 7, 26, 16, 48); edge(p, M['crest'], 0, -1, T2, 10, 24); edge(p, M['wing'], 0, -1, T2, 0, 16); edge(p, L, 0, -1, t, 40, 70)
    # the lantern lights him from in front and below
    p.fill([(44, 31), (49, 26), (56, 22), (67, 20), (60, 25), (54, 29), (47, 31)], o, clip=P); edge(p, P, 0, 1, y, 44, 66); p.line([(36, 18), (46, 18), (56, 19), (65, 21)], '#08080f'); p.line([(68, 21), (68, 22)], y)
    p.fill([(33, 24), (31, 27), (29, 33), (31, 40), (36, 46), (40, 54), (36, 54), (31, 46), (28, 40), (27, 33), (30, 26)], o, clip=N); p.fill([(36, 52), (40, 52), (41, 58), (38, 56)], o); edge(p, N, 1, 0, y, 27, 42, 28, 54)
    p.fill([(36, 47), (44, 56), (47, 64), (46, 72), (40, 72), (41, 63), (38, 55)], o, clip=B); edge(p, B, 1, 0, y, 38, 50); p.line([(41, 54), (45, 61)], h, clip=B); p.line([(43, 62), (43, 68)], '#6c2428', clip=B)
    p.line([(33, 16), (37, 17)], '#84403c')
    b, e, g = '#1c2634', '#3c5468', '#8c5430'
    p.stamp(52, 20, """
......e......
......e......
.....e.e.....
....e...e....
...e.....e...
...e.....e...
..e.......e..
..e.bbbbb.e..
..e.beeeb.e..
..ebbbbbbbe..
..eyyyyyyye..
.bbbbbbbbbbb.
..yooyyyook..
..yoyyhyyok..
..yoyhhhyok..
..yyyhWhyyk..
..yyhWWWhyk..
..yyhWWWhyk..
..yyhWWWhyk..
..yoyhWhyok..
..yoyykyyok..
..yooykyook..
.ggggggggggb.
..bbbbbbbbb..
.yyggggggbbb.
.bbbbbbbbbbb.
""", {'e': e, 'b': b, 'y': y, 'o': o, 'h': h, 'W': '#ffffff', 'k': b, 'g': g})
    p.dots(e, (58, 18), (58, 19))      # the handle, gripped in the bill
    return p


if __name__ == '__main__':
    save('pelican', day(), night())
