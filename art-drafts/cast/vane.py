"""Harbormaster Vane by day and by night: one drawing, two lights. Run: python vane.py"""
from px import *


def union(a, b):
    m = a.copy(); m.paste(1, mask=b); return m


def man(p, c):
    """Vane before any light reaches him: everything about him is pressed, buttoned and raised an inch too high."""
    M = {}
    M['coat'] = p.fill([(0, 72), (1, 64), (7, 58), (24, 55), (52, 57), (65, 59), (71, 64), (72, 72)], c['coat'])
    M['neck'] = p.fill([(26, 42), (40, 52), (42, 62), (27, 60)], c['skin0'])
    M['hair'] = p.fill([(20, 20), (27, 20), (28, 27), (26, 35), (24, 40), (21, 39), (18, 32), (18, 25)], c['hair']); p.line([(20, 24), (20, 33)], c['hair0']); p.line([(25, 22), (26, 27), (25, 33)], c['hair1'])
    M['face'] = p.fill([(26, 20), (52, 20), (52, 28), (51, 31), (52, 36), (51, 43), (51, 49), (49, 54), (45, 57), (40, 56), (33, 51), (27, 43), (25, 36), (27, 28)], c['skin'])
    F = M['face']
    p.fill([(26, 20), (53, 20), (53, 26), (45, 27), (42, 29), (36, 26), (27, 27)], c['skin0'], clip=F)                       # shadow of the peak
    p.fill([(25, 36), (28, 38), (34, 46), (38, 52), (43, 56), (38, 56), (31, 50), (26, 43)], c['skin0'], clip=F)               # under the jaw
    p.fill([(31, 40), (36, 43), (37, 48), (34, 47), (31, 43)], c['skin0'], clip=F)                                            # hollow cheek
    p.line([(30, 38), (36, 41)], c['skin1']); p.line([(39, 43), (37, 46)], c['skin0']); p.line([(43, 53), (47, 53)], c['skin0']); p.line([(44, 55), (46, 55)], c['skin1'])
    p.fill([(45, 29), (52, 29), (51, 33), (46, 33)], c['skin0'], clip=F)
    M['ear'] = p.fill([(20, 29), (23, 28), (25, 31), (25, 37), (23, 40), (20, 36)], c['skin1']); p.line([(22, 31), (23, 35)], c['skin0'])
    # long nose, tipped up
    M['nose'] = p.fill([(42, 27), (45, 27), (47, 32), (50, 36), (54, 39), (53, 41), (48, 42), (41, 42), (40, 39), (42, 35)], c['skin1'])
    p.fill([(42, 27), (43, 27), (44, 34), (42, 39), (45, 41), (41, 43), (39, 39), (41, 34)], c['skin0'], clip=M['nose']); p.line([(42, 42), (43, 42)], c['dark']); p.line([(49, 42), (50, 42)], c['dark'])
    # small sour mouth under a waxed moustache
    p.line([(40, 50), (42, 49), (48, 49), (50, 50)], c['dark']); p.line([(43, 51), (47, 51)], c['skin1'])
    M['tash'] = p.fill([(45, 44), (41, 44), (36, 46), (35, 48), (42, 47), (46, 46), (50, 47), (52, 46), (50, 45)], c['tash']); p.line([(37, 47), (33, 47), (31, 45), (31, 43), (32, 42)], c['tash']); p.line([(51, 46), (54, 45), (55, 43), (54, 42)], c['tash']); M['tash'] = union(M['tash'], p.mask([(50, 42), (56, 42), (56, 47), (50, 47)]))
    # eyes: the far one is narrowed, the near one peers through the monocle
    p.stamp(46, 27, """
.bbbbbb
bbb....
.kkkkk.
..kWik.
...mm..
""", {'b': c['hair'], 'k': c['dark'], 'W': c['glint'], 'i': c['iris'], 'm': c['skin1']})
    p.stamp(27, 24, """
...bbbbbb....
.bbbbbbbbbb..
bb.......bbb.
.............
..kkkkkkkkk..
..kkkWiikkk..
....m...m....
.....mmm.....
""", {'b': c['hair'], 'k': c['dark'], 'W': c['glint'], 'i': c['iris'], 'm': c['skin1']})
    M['ring'] = ring = p.mask([(30, 25), (36, 25), (39, 28), (39, 33), (36, 36), (30, 36), (27, 33), (27, 28)]); M['lens'] = p.mask([(31, 26), (35, 26), (38, 29), (38, 32), (35, 35), (31, 35), (28, 32), (28, 29)])
    k = ring.copy(); k.paste(0, mask=M['lens']); M['ring'] = k; p.im.paste(c['brass'], mask=k)
    for i, (x, y) in enumerate(((27, 35), (26, 37), (25, 39), (25, 41), (25, 43), (25, 45), (25, 47), (26, 49), (26, 51), (27, 53), (27, 55))): p.dots(c['brass'] if i % 2 else c['brass0'], (x, y), (x, y + 1))
    # the collar keeps his chin up
    M['collar'] = p.fill([(25, 50), (28, 47), (35, 54), (43, 59), (50, 54), (52, 57), (50, 64), (44, 66), (34, 64), (26, 59)], c['white']); p.fill([(25, 53), (34, 60), (44, 63), (50, 60), (50, 65), (44, 67), (33, 65), (25, 60)], c['white0'], clip=M['collar']); p.line([(43, 60), (44, 65)], c['dark'])
    M['tie'] = p.fill([(41, 63), (47, 63), (49, 67), (48, 72), (40, 72), (39, 67)], c['red']); p.line([(41, 66), (41, 72)], c['red0']); p.line([(45, 66), (44, 72)], c['red0'])
    # lapels, board-stiff epaulettes, and medals he awarded himself
    M['lapL'] = p.fill([(24, 55), (28, 58), (36, 66), (39, 72), (29, 72), (23, 65), (26, 62), (22, 60)], c['coat0']); p.line([(28, 59), (36, 67), (38, 72)], c['coat1'])
    M['lapR'] = p.fill([(53, 56), (56, 60), (53, 62), (56, 65), (51, 72), (48, 72), (49, 66), (51, 62)], c['coat0'])
    M['epL'] = p.fill([(1, 62), (6, 57), (19, 55), (22, 57), (20, 60), (9, 62), (2, 66)], c['brass']); p.fill([(2, 64), (8, 61), (20, 58), (20, 61), (9, 63), (2, 67)], c['brass0'], clip=M['epL'])
    for x in range(1, 13, 2): p.line([(x, 65 - x // 4), (x, 70 - x // 4)], c['brass0'])
    M['epR'] = p.fill([(57, 59), (66, 58), (71, 62), (71, 66), (66, 62), (58, 62)], c['brass'])
    for x in range(63, 72, 2): p.line([(x, 63 + (x - 63) // 3), (x, 67 + (x - 63) // 3)], c['brass0'])
    for x, a, b in ((14, 'red', 'white'), (18, 'white0', 'red'), (22, 'coat1', 'brass')): p.stamp(x, 64, "aba\naba\n.y.\nyyy\n.y.", {'a': c[a], 'b': c[b], 'y': c['brass']})
    # cap: tall, stiff, freshly brushed
    M['cap'] = p.fill([(14, 13), (17, 9), (28, 6), (40, 2), (50, 1), (58, 4), (62, 9), (60, 13), (53, 16), (20, 18)], c['cap'])
    p.fill([(14, 13), (26, 14), (40, 11), (52, 10), (62, 9), (60, 14), (53, 17), (20, 19)], c['coat0'], clip=M['cap'])
    M['band'] = p.fill([(20, 16), (36, 16), (53, 13), (53, 20), (37, 22), (21, 21)], c['red']); p.line([(20, 20), (37, 21), (53, 19)], c['red0']); p.line([(20, 16), (36, 16), (53, 13)], c['red0'])
    M['peak'] = p.fill([(32, 22), (44, 21), (54, 19), (60, 23), (59, 25), (49, 23), (40, 25), (32, 25)], c['dark']); p.line([(21, 21), (36, 22), (53, 20)], c['brass'])
    p.stamp(39, 5, "...a...\n..a.a..\n...a...\n.aaaaa.\n...a...\na..a..a\naa.a.aa\n.aaaaa.\n...a...", {'a': c['brass']})
    return M


def day():
    """Low morning sun from the right."""
    p = Px(72, 72); o, y, h, d = '#c4644c', '#f4b070', '#ffecc0', '#8c4048'
    M = man(p, dict(coat='#1c2c44', coat0='#111a2c', coat1='#34506c', cap='#263c58', hair='#3a3c50', hair0='#26283a', hair1='#646880', skin='#7c5c70', skin0='#4c3850', skin1='#9c7480', tash='#1c1c2c', dark='#0c101c', glint='#f4f4e8', iris='#6cb0cc', brass='#b8782c', brass0='#744420', white='#a4a4b8', white0='#6c6c88', red='#842c3c', red0='#541c30'))
    F, N, T = M['face'], M['nose'], M['tash']
    p.fill([(48, 33), (53, 31), (53, 42), (48, 42)], o, clip=F); p.line([(51, 33), (51, 38)], y, clip=F); p.line([(51, 25), (51, 28)], o, clip=F)
    p.fill([(44, 28), (46, 28), (48, 33), (54, 39), (53, 42), (46, 41), (47, 38), (45, 35)], y, clip=N); p.line([(45, 28), (46, 32), (49, 36), (52, 39)], h); p.dots('#fffaf0', (51, 38), (52, 38)); p.line([(45, 41), (48, 41)], o); p.line([(43, 30), (44, 35), (43, 38)], o); p.line([(48, 33), (51, 36)], d)
    p.fill([(49, 47), (52, 46), (51, 51), (49, 55), (45, 58), (46, 54), (48, 52)], o, clip=F); p.line([(50, 50), (49, 53), (46, 56)], y, clip=F); p.line([(48, 43), (51, 43)], o); p.line([(46, 51), (47, 51)], o); p.line([(32, 39), (36, 40)], d)
    p.line([(46, 44), (50, 45)], d, clip=T); p.dots(o, (53, 45), (54, 45), (55, 44), (55, 43), (54, 42))
    # brass and glass
    edge(p, M['ring'], 1, 0, h, 33, 44, 24, 31); edge(p, M['ring'], 0, -1, y, 30, 38, 0, 27); p.line([(36, 34), (38, 32)], '#d8e8e8'); p.line([(35, 34), (37, 32)], '#9ca0b4')
    p.fill([(47, 1), (58, 4), (62, 9), (60, 13), (57, 11), (53, 5)], o, clip=M['cap']); p.fill([(54, 3), (58, 4), (62, 9), (60, 12), (58, 8)], y, clip=M['cap']); edge(p, M['cap'], 0, -1, '#4c6888', 14, 46); edge(p, M['cap'], 1, 0, h, 57, 63)
    p.fill([(45, 15), (53, 13), (53, 18), (47, 19)], '#c8443c', clip=M['band']); p.fill([(50, 14), (53, 13), (53, 18), (51, 18)], '#f07c50', clip=M['band'])
    p.line([(44, 21), (53, 20)], h); p.line([(52, 20), (55, 20), (59, 23)], y)
    p.stamp(39, 5, "...y...\n....h..\n...y...\n...yhh.\n...y...\n...y..h\n...y.hh\n...yhh.\n...y...", {'y': y, 'h': h})
    p.fill([(45, 60), (50, 54), (53, 56), (50, 64), (45, 66)], '#ecd4bc', clip=M['collar']); p.fill([(48, 58), (52, 55), (51, 62), (49, 63)], '#fffaf0', clip=M['collar'])
    p.fill([(46, 63), (47, 63), (49, 67), (48, 72), (46, 72)], '#c8443c', clip=M['tie']); p.dots(h, (44, 67), (45, 67)); p.dots(y, (44, 68), (45, 68))
    p.fill([(57, 59), (66, 58), (71, 61), (71, 63), (65, 60), (58, 61)], h, clip=M['epR']); p.line([(59, 62), (65, 62), (70, 65)], y, clip=M['epR'])
    for x in range(63, 72, 2): p.line([(x, 64 + (x - 63) // 3), (x, 66 + (x - 63) // 3)], y)
    edge(p, M['lapR'], 1, 0, o, 50, 60); edge(p, M['epL'], 0, -1, '#e0a850', 3, 22); edge(p, M['hair'], -1, 0, '#646880', 0, 22)
    for yy in (68,): p.stamp(57, yy, "oy\nao", {'o': o, 'y': h, 'a': '#744420'})
    return p


def night():
    """Cold moon behind him, one sealing candle in front. The flame fills the monocle and hides the eye."""
    p = Px(72, 72); o, y, h, t, T2 = '#a83c2c', '#f08038', '#ffe090', '#3c7c8c', '#a0d8d0'
    M = man(p, dict(coat='#101a2c', coat0='#0a0e1a', coat1='#24384e', cap='#18263c', hair='#26344a', hair0='#182436', hair1='#3c5068', skin='#463446', skin0='#2a2034', skin1='#684450', tash='#0c0e18', dark='#06080e', glint='#c8f0e4', iris='#4c94a8', brass='#54606c', brass0='#303c4c', white='#566a84', white0='#34465e', red='#4c1c30', red0='#301426'))
    F, N, T = M['face'], M['nose'], M['tash']
    edge(p, M['cap'], 0, -1, t, 10, 58); edge(p, M['cap'], 0, -1, T2, 10, 44); edge(p, M['cap'], -1, 0, T2, 0, 30); edge(p, M['hair'], -1, 0, T2, 0, 22, 22); edge(p, M['ear'], -1, 0, t); edge(p, M['band'], -1, 0, t, 0, 24)
    edge(p, M['epL'], 0, -1, T2, 0, 23); edge(p, M['collar'], -1, 0, T2, 0, 29); p.line([(25, 41), (28, 46)], t)
    # candlelight from below and in front
    p.fill([(48, 36), (53, 34), (53, 43), (47, 43)], o, clip=F); p.line([(51, 36), (51, 42)], y, clip=F)
    p.fill([(45, 36), (49, 35), (54, 39), (53, 42), (44, 42), (46, 39)], o, clip=N); p.line([(46, 41), (52, 41)], y); p.line([(50, 38), (53, 40)], y); p.dots(h, (52, 40), (53, 40), (51, 41)); p.dots('#06080e', (49, 42), (50, 42)); p.line([(48, 33), (50, 36)], '#5c2430')
    p.fill([(41, 52), (46, 51), (51, 47), (52, 50), (49, 55), (45, 58), (40, 56)], o, clip=F); p.fill([(45, 54), (50, 50), (49, 55), (45, 57)], y, clip=F); p.line([(46, 56), (48, 54)], h, clip=F); p.line([(43, 53), (46, 53)], '#5c2430'); p.line([(43, 51), (47, 51)], y)
    p.fill([(33, 39), (38, 40), (40, 43), (37, 43)], '#7c3c40', clip=F); p.line([(37, 43), (40, 43)], o, clip=F)
    p.line([(37, 48), (42, 47), (46, 47), (51, 47)], o); p.line([(44, 47), (50, 47)], y); p.line([(32, 47), (35, 48)], o); p.dots(o, (53, 45), (54, 45), (55, 44), (55, 43), (54, 42)); p.dots(y, (55, 44), (55, 43))
    p.line([(47, 29), (51, 29)], o); p.line([(42, 24), (49, 23), (59, 25)], o, clip=M['peak']); p.line([(50, 23), (58, 25)], y, clip=M['peak'])
    # dark glass with the candle standing in it, back to front and bent by the curve
    p.im.paste('#0e1a28', mask=M['lens']); p.fill([(28, 29), (31, 26), (33, 26), (29, 32)], '#1c3c50', clip=M['lens'])
    p.stamp(31, 27, "...y..\n..yh..\n..hWy.\n..yhy.\n...k..\n..RRr.\n..Rrr.\n..rrr.\n..rrr.", {'y': y, 'h': h, 'W': '#ffffff', 'r': '#6c2430', 'R': o, 'k': '#2c1420'})
    p.im.paste('#7c5030', mask=M['ring']); edge(p, M['ring'], -1, 0, t, 26, 31); edge(p, M['ring'], 1, 0, y, 36, 42); edge(p, M['ring'], 0, 1, o, 29, 38, 33); p.dots(h, (39, 30), (39, 31), (39, 32)); p.dots(T2, (30, 25), (31, 25), (29, 26))
    p.fill([(44, 60), (50, 54), (53, 56), (50, 64), (45, 66)], o, clip=M['collar']); p.fill([(47, 59), (52, 55), (51, 62), (48, 64)], y, clip=M['collar']); p.line([(51, 57), (50, 61)], h)
    p.fill([(45, 63), (48, 64), (49, 67), (48, 72), (46, 72)], o, clip=M['tie']); p.dots(h, (44, 67), (45, 67)); edge(p, M['lapR'], 1, 0, y, 50, 60); p.line([(57, 60), (61, 60)], y); p.line([(58, 62), (61, 62)], o)
    # the candle in his white-gloved fist: wax that glows at the top and falls away into the dark
    dk, md, g0, g1, g2 = '#3c1828', '#6c2430', '#2a3a52', '#4c6078', '#182436'
    p.fill([(55, 72), (57, 62), (61, 58), (71, 60), (71, 72)], '#0a0e1a')
    p.fill([(59, 48), (64, 48), (64, 60), (59, 60)], dk); p.fill([(59, 48), (63, 48), (63, 56), (61, 58), (59, 57)], md); p.fill([(59, 48), (63, 48), (63, 50), (61, 53), (59, 51)], o); p.line([(59, 48), (63, 48)], y); p.line([(59, 49), (59, 52)], y); p.dots(o, (64, 48), (64, 49), (62, 51), (62, 52), (62, 53), (62, 54)); p.dots(h, (61, 48), (62, 48))
    p.stamp(59, 38, "..y...\n..y...\n..yy..\n.yhy..\n.yhhy.\n.hWWy.\n.hWWy.\n.yhhy.\n..yy..\n..d...", {'y': y, 'h': h, 'W': '#ffffff', 'd': dk})
    # four fingers wrapped round it, the thumb laid across the top, every upper edge facing the flame
    p.stamp(55, 56, """
....yyyyyyy...
...yooooooyo..
..oabbbbbbbao.
..abbbbbbbbba.
...kkkbbbbaab.
.yyyyyykbbaac.
oabbbbbokaaac.
.aaaaaaakaacc.
.kooooookaacc.
.abbbbbaakacc.
.aaaaaaakaacc.
..koooookaccc.
..abbbaakaccc.
..aaaaaakcccc.
...kkkkkcccc..
...nnnnnnnnnn.
""", {'y': y, 'o': o, 'b': '#6c8098', 'a': g1, 'c': g0, 'k': g2, 'n': '#7c5030'})
    return p


if __name__ == '__main__':
    save('vane', day(), night())
