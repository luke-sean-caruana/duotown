"""Mags by day and by night: one drawing, two lights. Run: python mags.py"""
from px import *


def man(p, c):
    """Mags before any light reaches her: tired, dry and kinder than she lets on."""
    M = {}
    M['bun'] = p.fill([(16, 24), (10, 24), (6, 28), (5, 34), (8, 39), (14, 41), (20, 38), (22, 30)], c['hair']); B = M['bun']
    p.fill([(6, 34), (12, 37), (20, 34), (20, 40), (8, 41)], c['hair0'], clip=B); p.line([(9, 29), (14, 27), (18, 29)], c['hair1'], clip=B); p.line([(8, 33), (13, 31), (19, 33)], c['hair0'], clip=B); p.line([(10, 37), (15, 36)], c['hair1'], clip=B)
    p.line([(8, 39), (5, 42), (6, 45)], c['hair'])
    M['neck'] = p.fill([(28, 41), (40, 51), (45, 54), (46, 64), (38, 68), (26, 60)], c['skin0']); p.line([(33, 52), (38, 62)], c['skin']); p.line([(41, 56), (41, 62)], c['skin'])
    M['face'] = p.fill([(26, 16), (51, 16), (52, 24), (51, 28), (53, 33), (53, 39), (51, 45), (48, 50), (44, 53), (39, 52), (32, 47), (27, 40)], c['skin']); F = M['face']
    p.fill([(26, 16), (52, 16), (52, 20), (44, 19), (36, 20), (31, 24), (29, 32), (27, 40)], c['skin0'], clip=F); p.fill([(27, 40), (30, 42), (35, 47), (40, 50), (45, 52), (44, 54), (38, 53), (31, 47)], c['skin0'], clip=F)
    p.stamp(31, 34, '..ccccc.\n.ccccccc\ncccccccc\n.cccccc.\n...ccc..', {'c': c['skin1']})      # a round cheek
    M['nose'] = p.fill([(43, 27), (46, 27), (47, 31), (49, 34), (49, 37), (46, 38), (42, 38), (41, 36), (43, 33)], c['skin1']); p.fill([(43, 27), (43, 33), (41, 36), (42, 38), (44, 38), (43, 36), (44, 33), (44, 27)], c['skin0'], clip=M['nose']); p.dots(c['dark'], (43, 38), (47, 38))
    # level eyes, the near one only wider because it is nearer
    k = {'k': c['dark'], 'w': c['white'], 'i': c['iris'], 'p': c['dark'], 'g': c['glint'], 'l': c['skin1'], 's': c['skin0'], 'b': c['brow']}
    p.stamp(31, 22, """
...bbbbb..
.bbb...bb.
bb........
..lllllll.
.kkkkkkkkk
k.wwpgiwk.
..wwppiw..
...sssss..
""", k)
    p.stamp(46, 22, """
.bbbb.
bb..bb
......
.llll.
kkkkkk
.wpgk.
.wppk.
..ss..
""", k)
    # her age: tired under the eyes, a laugh line beside the mouth, two at the corner of the eye
    p.line([(33, 30), (35, 31), (38, 31)], c['skin0']); p.line([(47, 30), (49, 30)], c['skin0']); p.line([(38, 40), (37, 42), (37, 44)], c['skin0']); p.dots(c['skin0'], (29, 29), (30, 30), (29, 31))
    # a small closed smile, straight under the nose
    p.stamp(40, 43, """
...aa.aa..
k.aaaaaa.k
.kkkkkkkk.
..bbbbbb..
...bbbb...
..........
...ssss...
""", {'a': c['lip0'], 'b': c['lip'], 'k': c['dark'], 's': c['skin0']})
    # hair swept back from a side parting, the grey coming through in one thick lock
    M['hair'] = p.fill([(20, 18), (30, 11), (46, 10), (53, 15), (53, 21), (50, 17), (44, 16), (37, 17), (31, 21), (28, 28), (28, 38), (26, 44), (21, 41), (18, 34), (17, 25)], c['hair']); H = M['hair']
    p.fill([(18, 32), (24, 34), (28, 40), (25, 45), (20, 41)], c['hair0'], clip=H); p.fill([(42, 13), (35, 15), (28, 20), (25, 28), (25, 37), (27, 37), (28, 27), (32, 20), (38, 16), (43, 15)], c['grey'], clip=H); p.line([(40, 16), (32, 19), (28, 26)], c['grey0'], clip=H)
    for l in ([(30, 17), (24, 25), (22, 36)], [(26, 18), (21, 26), (20, 34)]): p.line(l, c['hair0'], clip=H)
    p.line([(27, 21), (24, 29), (24, 36)], c['hair1'], clip=H); p.line([(28, 41), (28, 46), (30, 49)], c['hair']); p.line([(53, 20), (55, 24), (54, 28)], c['hair'])
    p.line([(23, 42), (21, 44), (21, 47), (23, 48), (25, 46)], c['brass'])
    # bandanna, knotted on top
    M['scarf'] = p.fill([(16, 25), (17, 16), (22, 9), (30, 5), (41, 4), (50, 7), (55, 13), (55, 17), (47, 13), (37, 13), (28, 16), (22, 22), (20, 28)], c['scarf']); S = M['scarf']
    p.fill([(16, 25), (20, 18), (27, 13), (37, 10), (48, 10), (55, 15), (55, 18), (47, 14), (37, 14), (28, 17), (20, 28)], c['scarf0'], clip=S); p.line([(24, 11), (33, 8), (43, 8)], c['scarf1'], clip=S); p.line([(40, 12), (45, 8)], c['scarf0'])
    for x, y in ((20, 15), (27, 9), (34, 6), (41, 10), (32, 12), (24, 17), (19, 22)): p.dots(c['dot'], (x, y), (x + 1, y))
    M['knotL'] = p.fill([(48, 8), (43, 6), (40, 3), (42, 1), (46, 2), (50, 5)], c['scarf']); M['knotR'] = p.fill([(51, 6), (55, 2), (60, 1), (62, 4), (60, 8), (54, 9)], c['scarf'])
    p.line([(43, 4), (47, 6)], c['scarf0']); p.line([(54, 6), (59, 4)], c['scarf0']); M['knot'] = p.fill([(48, 5), (51, 4), (53, 6), (52, 9), (49, 9)], c['scarf1']); p.line([(49, 9), (52, 9)], c['scarf0'])
    return M


def clothes(p, c):
    """White blouse, wine-red waistcoat and the pub key round her neck."""
    M = {}
    M['neck'] = p.fill([(33, 56), (48, 55), (48, 66), (44, 72), (38, 72), (34, 64)], c['skin0'])
    M['blouse'] = b = p.fill([(0, 72), (2, 66), (9, 59), (16, 57), (26, 53), (31, 56), (36, 64), (39, 72)], c['bl']); p.fill([(0, 72), (3, 65), (8, 62), (10, 72)], c['bl0'], clip=b); p.line([(14, 60), (13, 72)], c['bl0'], clip=b); p.line([(6, 64), (8, 72)], c['bl1'], clip=b)
    M['right'] = q = p.fill([(44, 72), (47, 62), (48, 54), (60, 58), (68, 63), (71, 72)], c['br']); p.fill([(60, 58), (68, 63), (71, 72), (65, 72), (63, 64)], c['br1'], clip=q)
    M['wl'] = w = p.fill([(17, 57), (25, 54), (29, 62), (38, 72), (18, 72), (19, 64)], c['wc']); p.fill([(17, 57), (20, 56), (22, 72), (18, 72)], c['wc0'], clip=w); p.line([(25, 55), (29, 63), (37, 72)], c['wc1'], clip=w); p.line([(27, 64), (28, 72)], c['wc0'], clip=w)
    M['wr'] = v = p.fill([(52, 55), (58, 58), (57, 65), (58, 72), (46, 72), (50, 64)], c['wr']); p.fill([(54, 56), (58, 58), (57, 65), (58, 72), (54, 72), (53, 64)], c['wr1'], clip=v); edge(p, v, 1, 0, c['h'], 55, 60); p.line([(52, 56), (50, 64), (47, 71)], c['wc'], clip=v)
    M['colL'] = l = p.fill([(24, 53), (29, 50), (33, 58), (38, 66), (36, 71), (30, 66), (25, 60)], c['bl1']); edge(p, l, 0, 1, c['bl0'], 23, 36)
    M['colR'] = k = p.fill([(47, 56), (50, 52), (54, 59), (51, 66), (47, 70), (47, 62)], c['cr']); p.line([(50, 54), (52, 59), (49, 65)], c['cr1'], clip=k)
    p.line([(31, 53), (36, 59), (40, 62)], c['cord']); p.line([(47, 57), (45, 61), (43, 62)], c['cord'])
    p.stamp(39, 61, '.yyyh\nyy.yh\ny...h\nyy.yh\n.yyh.\n..y..\n..yhh\n..y..\n..yhh\n..y..', {'y': c['key'], 'h': c['h']})
    return M


def day():
    """Low morning sun from the right."""
    p = Px(72, 72); o, y, h, d = '#c8644a', '#f4b070', '#ffe8b8', '#94424a'
    M = man(p, dict(brow='#602a30', hair='#6c3034', hair0='#401f2a', hair1='#94483c', grey='#94909c', grey0='#686478', scarf='#245460', scarf0='#183844', scarf1='#3c7c84', dot='#a4b8a8', skin='#8e5a5a', skin0='#5e3a48', skin1='#b47466', lip='#a44c50', lip0='#74303c', white='#d0a898', dark='#1c1220', glint='#ffe8b8', iris='#b8803c', brass='#b8782c'))
    F, N, H, S = M['face'], M['nose'], M['hair'], M['scarf']
    p.fill([(49, 31), (54, 30), (54, 40), (51, 41), (49, 39), (50, 36)], o, clip=F); p.line([(52, 32), (53, 35), (52, 40)], y, clip=F); p.line([(51, 18), (51, 22)], o, clip=F)
    p.fill([(44, 27), (46, 27), (47, 31), (49, 34), (49, 37), (45, 37), (46, 35), (45, 32)], y, clip=N); p.line([(45, 27), (46, 31), (47, 34)], h, clip=N); p.dots('#fff6dc', (47, 35), (48, 35)); p.line([(45, 37), (47, 37)], o); p.line([(44, 29), (44, 33)], o)
    p.fill([(51, 41), (53, 39), (51, 46), (48, 51), (44, 54), (45, 51), (48, 48)], o, clip=F); p.line([(51, 43), (49, 48), (46, 51)], y, clip=F)
    p.line([(46, 46), (47, 46)], '#d87460'); p.dots('#e89880', (46, 47)); p.dots(o, (46, 44), (47, 44))
    p.fill([(47, 8), (55, 13), (55, 17), (50, 14), (47, 12)], '#5c8c80', clip=S); p.line([(51, 9), (54, 13), (54, 16)], h, clip=S); p.fill([(56, 2), (61, 2), (62, 5), (58, 8), (57, 5)], '#7ca088', clip=M['knotR']); edge(p, M['knotR'], 1, 0, h, 55, 64); edge(p, M['knotR'], 0, -1, y, 55, 64); edge(p, M['knotL'], 0, -1, '#5c8c80', 40, 50); p.line([(52, 6), (52, 8)], h)
    edge(p, S, 0, -1, '#3c7c84', 16, 46); edge(p, M['bun'], 0, -1, '#94483c', 4, 17)
    edge(p, M['bun'], -1, 0, '#94483c', 4, 12, 31)
    p.line([(47, 15), (52, 18), (53, 20)], o, clip=H); p.line([(53, 20), (55, 24), (54, 28)], y); p.fill([(36, 15), (41, 13), (42, 15), (37, 16)], '#d8c8b8', clip=H)
    p.dots(h, (25, 46), (23, 48))
    p.fill([(42, 59), (46, 57), (46, 62), (43, 64)], o, clip=M['neck']); p.line([(45, 59), (45, 61)], y, clip=M['neck'])
    K = clothes(p, dict(skin0='#5e3a48', bl='#a8a0b0', bl0='#6c6880', bl1='#b8b0bc', br='#e8bc98', br1='#fff0cc', wc='#642434', wc0='#3c1828', wc1='#944450', wr='#b4443c', wr1='#ec8450', cr='#f4d0a8', cr1='#fff6dc', cord='#2c1820', key='#d89838', h=h))
    p.fill([(44, 59), (47, 57), (47, 62), (45, 61)], o, clip=K['neck'])
    return p


def night():
    """Cold moon behind her, and the lamp she keeps lit for her brother."""
    p = Px(72, 72); o, y, h, t, T2 = '#a83c2c', '#f08038', '#ffe090', '#3c7c8c', '#a0d8d0'
    M = man(p, dict(brow='#1c1422', hair='#3a2434', hair0='#221a2a', hair1='#54343e', grey='#5c7088', grey0='#3c4c64', scarf='#173446', scarf0='#0f2232', scarf1='#26505e', dot='#4c7480', skin='#4a303c', skin0='#2c1e30', skin1='#6c4044', lip='#7c343c', lip0='#4c2030', white='#7c6468', dark='#08080f', glint='#ffe090', iris='#c87c34', brass='#6c5434'))
    F, N, H, S = M['face'], M['nose'], M['hair'], M['scarf']
    K = clothes(p, dict(skin0='#2c1e30', bl='#4c6078', bl0='#2c3c54', bl1='#5c7088', br='#5c3440', br1='#84403c', wc='#341a2c', wc0='#1c1020', wc1='#54283c', wr='#3c1828', wr1='#4c1e2c', cr=o, cr1=h, cord='#120c18', key='#a86430', h=y))
    edge(p, K['blouse'], 0, -1, T2, 0, 17); edge(p, K['wl'], 0, -1, t, 16, 25); edge(p, K['colL'], -1, 0, T2, 22, 30, 0, 56); p.fill([(49, 56), (51, 54), (53, 59), (50, 65), (49, 60)], y, clip=K['colR']); p.line([(51, 56), (51, 60), (50, 63)], h, clip=K['colR'])
    p.fill([(44, 58), (47, 56), (47, 63), (45, 62)], o, clip=K['neck'])
    edge(p, S, 0, -1, t, 14, 48); edge(p, S, 0, -1, T2, 14, 42); edge(p, S, -1, 0, T2, 14, 24); edge(p, M['knotL'], -1, 0, T2, 38, 43); edge(p, M['knotL'], 0, -1, T2, 38, 48); edge(p, M['knotR'], 0, -1, t, 54, 62); edge(p, M['bun'], 0, -1, T2, 4, 17)
    edge(p, M['bun'], 0, 1, t, 4, 14); edge(p, M['bun'], -1, 0, T2, 4, 12, 31); p.line([(6, 42), (6, 45)], t)
    # lamplight: softer than Vane's candle, so it reaches further round her face
    p.fill([(49, 32), (54, 31), (54, 41), (50, 41), (49, 38), (50, 35)], o, clip=F); p.fill([(51, 34), (54, 32), (53, 40), (51, 40)], y, clip=F); p.line([(52, 35), (52, 38)], h, clip=F)
    p.fill([(45, 33), (47, 32), (49, 35), (49, 38), (44, 38), (45, 36)], o, clip=N); p.line([(45, 37), (48, 37)], y); p.line([(47, 34), (48, 36)], y); p.dots(h, (48, 36), (48, 37)); p.dots('#08080f', (47, 38)); p.line([(46, 28), (46, 31)], '#84403c')
    p.fill([(41, 52), (46, 51), (50, 45), (53, 40), (51, 46), (48, 51), (44, 54)], o, clip=F); p.fill([(45, 52), (49, 47), (51, 43), (51, 46), (48, 51)], y, clip=F); p.line([(47, 50), (49, 47)], h, clip=F)
    p.line([(43, 46), (47, 46)], o); p.line([(44, 47), (46, 47)], o); p.dots(y, (46, 46), (47, 46)); p.line([(46, 44), (47, 44)], '#84403c')
    p.stamp(32, 35, '...rrrr\n..rrrrr\n.rrrooo\n...oo..', {'r': '#84403c', 'o': o}); p.line([(33, 25), (39, 25)], '#84403c'); p.line([(47, 25), (50, 25)], o)
    p.line([(53, 20), (55, 24), (54, 28)], o); p.dots(y, (55, 25), (54, 27)); p.line([(47, 16), (52, 19)], '#84403c', clip=H); p.line([(28, 43), (28, 46), (30, 49)], '#84403c'); p.dots(y, (25, 46), (23, 48), (24, 47)); edge(p, S, 0, 1, '#4c5c54', 46, 56)
    # an oil lamp, its glass drawn only by what it catches
    hi, br, bd = '#ffffff', '#8c5430', '#4c2c28'
    p.fill([(60, 72), (63, 60), (68, 62), (71, 66), (71, 72)], '#2c3c54'); p.line([(69, 64), (70, 72)], '#1c2a40')
    gl = p.fill([(60, 36), (64, 36), (64, 41), (67, 45), (67, 50), (65, 54), (59, 54), (57, 50), (57, 45), (60, 41)], '#4c2830')
    p.fill([(60, 42), (64, 42), (66, 46), (65, 51), (63, 53), (61, 53), (59, 51), (58, 46)], '#84402c', clip=gl)
    edge(p, gl, -1, 0, T2, 55, 62, 35, 49); edge(p, gl, 1, 0, y, 62, 70); edge(p, gl, 0, -1, t, 58, 66); p.dots(h, (67, 46), (67, 47), (67, 48))
    p.stamp(60, 42, "..y..\n..y..\n.yhy.\n.yhy.\nyhWhy\nyhWhy\nyhWhy\n.yhy.\n..k..\n.kkk.", {'y': y, 'h': h, 'W': hi, 'k': bd})
    p.fill([(58, 54), (66, 54), (66, 56), (58, 56)], br); p.line([(58, 54), (66, 54)], y); p.fill([(59, 57), (65, 57), (67, 60), (57, 60)], bd); p.line([(59, 57), (62, 57)], o)
    p.stamp(54, 58, """
.....ooooooo..
...ooabbbbbao.
..oabbbbbbbaa.
.yyyyyybbbaac.
oabbbbaokbaac.
.aaaaaackaacc.
.yyooooakaacc.
oabbbaackaacc.
.aaaaacckaccc.
.koooooakaccc.
..abaaackcccc.
..aaaacckcccc.
...wwwwwwwwww.
...vvvvvvvvvv.
""", {'y': y, 'o': o, 'b': '#a0583c', 'a': '#743c38', 'c': '#442838', 'k': '#201624', 'w': '#2c3450', 'v': '#161a30'})
    return p


if __name__ == '__main__':
    save('mags', day(), night())
