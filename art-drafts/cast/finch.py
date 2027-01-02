"""Finch by day and by night: one drawing, two lights. Run: python finch.py"""
from px import *


def man(p, c):
    """Finch before any light: shifty eyes, a good hat and a very bad map."""
    M = {}
    # the map, rolled up behind the shoulder
    M['map'] = m = p.fill([(2, 44), (7, 41), (11, 43), (18, 62), (12, 66), (8, 64)], c['map']); p.fill([(2, 44), (5, 43), (12, 62), (12, 66), (8, 64)], c['map0'], clip=m); p.stamp(2, 41, '..aaaa..\n.abbbba.\nabaaaaba\n.abbbaa.\n..aaa...', {'a': c['map1'], 'b': c['map0']}); p.stamp(9, 50, 'r.r\n.r.\nr.r', {'r': c['scarf']})
    M['coat'] = p.fill([(0, 72), (1, 65), (8, 59), (22, 54), (52, 55), (64, 59), (70, 65), (71, 72)], c['coat'])
    M['neck'] = p.fill([(27, 42), (40, 52), (46, 56), (46, 64), (28, 62)], c['skin0'])
    M['tail'] = t = p.fill([(18, 38), (24, 42), (24, 50), (21, 58), (17, 65), (14, 67), (15, 59), (13, 52), (14, 44)], c['hair']); p.line([(19, 42), (18, 50), (19, 57), (16, 64)], c['hair0'], True, t); p.line([(16, 45), (15, 51), (17, 57)], c['hair1'], True, t)
    M['face'] = p.fill([(26, 20), (51, 20), (52, 28), (51, 31), (53, 35), (52, 42), (49, 48), (46, 54), (42, 55), (35, 50), (28, 42), (26, 34)], c['skin']); F = M['face']
    p.fill([(26, 20), (53, 20), (53, 25), (45, 26), (34, 27), (30, 30), (29, 38), (28, 43), (25, 38)], c['skin0'], clip=F); p.fill([(26, 38), (29, 40), (32, 45), (37, 50), (43, 53), (43, 56), (35, 51), (27, 43)], c['skin0'], clip=F)
    p.stamp(31, 36, '...ccccc\n..cccccc\n.ccccc..\n..cc....', {'c': c['skin1']})
    M['nose'] = p.fill([(43, 29), (46, 29), (48, 33), (51, 38), (50, 40), (46, 41), (42, 41), (41, 39), (43, 35)], c['skin1']); p.fill([(43, 29), (44, 29), (44, 35), (43, 38), (45, 41), (41, 42), (40, 39), (42, 34)], c['skin0'], clip=M['nose']); p.dots(c['dark'], (43, 41), (44, 41), (48, 41))
    # level eyes under heavy lids, glancing a little to one side
    k = {'k': c['dark'], 'w': c['white'], 'i': c['iris'], 'g': c['glint'], 'l': c['skin1'], 's': c['skin0'], 'b': c['hair0']}
    p.stamp(31, 24, """
...bbbb...
.bbbbbbbb.
bb.....bb.
..lllllll.
.lllllllll
.kkkkkkkkk
k.wkgiwwk.
..wkkiww..
...sssss..
""", k)
    p.stamp(46, 24, """
.......
.bbbbb.
bbb..bb
.llll..
.llll..
kkkkkk.
.kgwk..
.kiwk..
..ss...
""", k)
    # a wide, pleasant smile, long on the near cheek and short where the face turns away: one clean row of teeth, one of them gold
    p.stamp(38, 42, """
c............
cc...........
.kaa...aa.a..
.kwwaaaaaaaak
..kwwgwwwwwwk
...kwgtwwtwk.
....kkwwwwk..
......bbbbb..
.......bbb...
.............
.......sss...
""", {'k': c['dark'], 'c': c['crease'], 'a': c['lip0'], 'b': c['lip'], 'w': c['teeth'], 't': c['teeth0'], 'g': c['gold'], 's': c['skin0']})
    p.line([(38, 38), (36, 41), (36, 44)], c['skin0']); p.line([(37, 42), (37, 43)], c['skin1'])
    M['hair'] = p.fill([(20, 20), (29, 20), (30, 27), (28, 34), (28, 41), (25, 46), (20, 45), (17, 38), (18, 28)], c['hair']); H = M['hair']; p.fill([(18, 34), (22, 36), (26, 42), (25, 47), (20, 45)], c['hair0'], clip=H); p.line([(21, 24), (20, 32), (22, 39)], c['hair1'], clip=H); p.line([(26, 24), (26, 32), (25, 38)], c['hair1'], clip=H); p.line([(29, 27), (30, 33), (29, 37)], c['hair'])
    p.stamp(22, 46, '.g.\n.g.\ng.g\ng.g\n.g.', {'g': c['gold']})
    # scarf, wound twice
    M['scarf'] = S = p.fill([(23, 53), (29, 50), (35, 55), (43, 58), (49, 54), (53, 53), (55, 59), (51, 66), (42, 69), (31, 67), (23, 61)], c['scarf']); p.line([(24, 57), (32, 62), (42, 64), (52, 59)], c['scarf0'], True, S); p.line([(24, 58), (32, 63), (42, 65), (52, 60)], c['scarf0'], True, S); p.fill([(23, 62), (32, 66), (42, 68), (50, 65), (48, 70), (30, 69)], c['scarf0'], clip=S); p.line([(27, 53), (34, 58), (42, 60)], c['scarf1'], True, S); p.line([(27, 62), (34, 65)], c['scarf1'], clip=S)
    M['end'] = e = p.fill([(36, 66), (44, 66), (46, 72), (35, 72)], c['scarf']); p.line([(37, 67), (36, 72)], c['scarf0'], clip=e); p.line([(35, 70), (46, 70)], c['map1'], clip=e)
    M['colL'] = p.fill([(14, 51), (20, 49), (25, 58), (34, 70), (34, 72), (20, 72), (13, 63)], c['coat0']); p.line([(20, 50), (25, 59), (34, 71)], c['coat1']); M['colR'] = p.fill([(56, 54), (60, 51), (63, 59), (58, 68), (52, 72), (47, 72), (51, 66)], c['coat0'])
    # hat and feather
    M['crown'] = C = p.fill([(20, 17), (20, 8), (24, 3), (31, 4), (37, 2), (45, 2), (50, 7), (52, 16)], c['hat'], smooth=False); p.fill([(20, 17), (20, 9), (25, 12), (36, 12), (45, 9), (52, 10), (52, 17)], c['hat0'], clip=C); p.line([(28, 5), (33, 8), (40, 7), (44, 4)], c['hat0'], True, C)
    p.fill([(20, 13), (36, 15), (51, 12), (52, 16), (36, 18), (20, 17)], c['band'], clip=C)
    M['brim'] = B = p.fill([(5, 20, 1), (12, 16), (22, 16), (36, 17), (50, 14), (61, 9), (68, 10, 1), (65, 15), (54, 19), (40, 22), (24, 23), (11, 23)], c['hat'], smooth=True); p.fill([(8, 22), (24, 21), (40, 20), (54, 17), (66, 12), (66, 16), (54, 20), (40, 23), (22, 24), (8, 24)], c['hat0'], clip=B)
    M['feather'] = f = p.fill([(25, 17), (18, 14), (10, 8), (4, 1), (3, 5), (6, 11), (13, 16), (21, 19)], c['fea']); p.fill([(4, 1), (10, 8), (18, 14), (24, 17), (16, 17), (8, 12), (4, 7)], c['fea0'], clip=f); p.line([(24, 17), (15, 12), (5, 3)], c['dark'], clip=f); p.fill([(3, 0), (7, 4), (6, 8), (3, 7)], c['dark'], clip=f)
    for l in ([(11, 9), (9, 13)], [(16, 13), (14, 17)]): p.line(l, c['dark'], clip=f)
    return M


def relight(p, pts, swap):
    """Repaints only the named colours inside a shape, so a beam crosses skin without washing over the eyes."""
    m, q = p.mask(pts).load(), p.im.load(); f = lambda c: tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) + (255,); k = {f(a): f(b) for a, b in swap.items()}
    for y in range(p.h):
        for x in range(p.w):
            if m[x, y] and q[x, y] in k: q[x, y] = k[q[x, y]]


def day():
    """Low morning sun from the right."""
    p = Px(72, 72); o, y, h, d = '#cc6c48', '#f4b070', '#ffe8b8', '#94483c'
    M = man(p, dict(coat='#383c38', coat0='#242a2c', coat1='#545a50', hat='#4c3c38', hat0='#302830', band='#245460', fea='#c8902c', fea0='#8c6028', map='#a8987c', map0='#786858', map1='#c8b894', skin='#8c5844', skin0='#54343c', skin1='#b0704c', hair='#1c3844', hair0='#122430', hair1='#346070', scarf='#9c4428', scarf0='#642830', scarf1='#c05c30', white='#d0a890', lip='#a45c50', lip0='#6c3438', crease='#54343c', teeth='#f4e4cc', teeth0='#c8a898', gold='#f0b030', glint='#ffe8b8', iris='#4c8c60', dark='#141018'))
    F, N, S, B, C = M['face'], M['nose'], M['scarf'], M['brim'], M['crown']
    p.fill([(49, 33), (54, 32), (54, 42), (50, 43), (50, 40), (51, 38)], o, clip=F); p.line([(52, 34), (52, 41)], y, clip=F); p.line([(52, 24), (51, 28)], o, clip=F)
    p.fill([(44, 29), (46, 29), (48, 33), (51, 38), (50, 40), (46, 40), (47, 37), (45, 34)], y, clip=N); p.line([(45, 29), (47, 34), (49, 37)], h, clip=N); p.dots('#fff6dc', (49, 38), (50, 38)); p.line([(45, 40), (49, 40)], o); p.line([(44, 30), (44, 35)], o)
    p.fill([(51, 43), (52, 42), (49, 49), (46, 55), (43, 55), (46, 51), (49, 47)], o, clip=F); p.line([(50, 45), (48, 50), (45, 54)], y, clip=F)
    p.fill([(42, 2), (46, 2), (51, 7), (52, 15), (47, 13), (46, 7)], '#9c5840', clip=C); p.fill([(47, 3), (51, 7), (52, 12), (49, 11)], y, clip=C); p.fill([(44, 14), (52, 12), (52, 16), (44, 17)], '#4c8c80', clip=C)
    p.fill([(48, 15), (61, 9), (68, 10), (64, 14), (54, 18)], '#b4684c', clip=B); p.fill([(56, 12), (62, 9), (68, 10), (65, 13)], y, clip=B); edge(p, B, 0, -1, h, 56, 69); edge(p, B, 0, -1, '#6c5850', 4, 40); edge(p, C, 0, -1, '#6c5850', 20, 42); edge(p, M['feather'], 0, -1, '#ecb848', 3, 26)
    p.fill([(44, 58), (49, 54), (54, 53), (55, 59), (51, 65), (45, 67)], '#dc7438', clip=S); p.fill([(49, 55), (53, 54), (54, 58), (50, 60)], '#fcb868', clip=S); p.line([(45, 62), (51, 60), (54, 57)], '#9c4428', clip=S); p.line([(50, 63), (52, 61)], '#fcb868'); p.fill([(42, 68), (45, 67), (46, 72), (42, 72)], '#dc7438', clip=M['end'])
    edge(p, M['colR'], 1, 0, y, 50, 65); edge(p, M['colR'], 0, -1, h, 55, 62); p.line([(60, 54), (61, 59), (56, 67)], o); edge(p, M['coat'], 0, -1, o, 62); edge(p, M['coat'], 0, -1, y, 66); edge(p, M['coat'], 0, -1, '#545a50', 0, 14); edge(p, M['tail'], -1, 0, '#346070', 0, 30, 0, 51); p.dots(h, (24, 48), (24, 49))
    return p


def night():
    """Cold moon behind, and a shuttered lantern open by one slit: a single bar of light, straight across the eyes."""
    p = Px(72, 72); o, y, h, t, T2 = '#a83c2c', '#f08038', '#ffe090', '#3c7c8c', '#a0d8d0'
    M = man(p, dict(coat='#141c28', coat0='#0c121c', coat1='#26323e', hat='#1e2434', hat0='#121624', band='#173446', fea='#5c5c48', fea0='#3c4448', map='#3c5060', map0='#283c4c', map1='#54707c', skin='#3c2830', skin0='#26192a', skin1='#54343a', hair='#142c38', hair0='#0c1a26', hair1='#244858', scarf='#4c2028', scarf0='#2c1424', scarf1='#6c2c2c', white='#f0c890', lip='#5c3038', lip0='#341c28', crease='#08080f', teeth='#d4b48c', teeth0='#84645c', gold='#c87c34', glint='#fff6dc', iris='#8cb060', dark='#08080f'))
    F, N, B, C = M['face'], M['nose'], M['brim'], M['crown']
    edge(p, C, 0, -1, t, 18, 52); edge(p, C, 0, -1, T2, 18, 40); edge(p, C, -1, 0, T2, 18, 23); edge(p, B, 0, -1, T2, 4, 22); edge(p, B, -1, 0, T2, 4, 9); edge(p, B, 0, -1, t, 52, 69); edge(p, M['feather'], 0, -1, T2, 2, 26); edge(p, M['feather'], -1, 0, t, 2, 12)
    edge(p, M['hair'], -1, 0, t, 0, 22, 26); edge(p, M['tail'], -1, 0, T2, 0, 20, 0, 51); edge(p, M['map'], 0, -1, T2, 0, 12); edge(p, M['map'], -1, 0, t, 0, 14, 0, 59); edge(p, M['coat'], 0, -1, T2, 0, 14); edge(p, M['colL'], -1, 0, t, 0, 18, 0, 60)
    # the beam
    relight(p, [(54, 27), (54, 35), (26, 37), (26, 25)], {'#3c2830': '#843428', '#26192a': '#54222c', '#54343a': '#a8482c'})
    relight(p, [(54, 28), (54, 33), (30, 35), (30, 27)], {'#843428': '#dc6c34', '#54222c': '#a03c28', '#a8482c': '#f4a050'})
    for l in ([(28, 28), (28, 34)], [(25, 29), (25, 34)], [(21, 30), (21, 33)]): p.line(l, '#6c4838' if l[0][0] > 22 else '#4c4440')
    p.fill([(45, 29), (47, 29), (48, 33), (46, 33)], y, clip=N); p.line([(46, 29), (47, 32)], h, clip=N); p.line([(52, 29), (52, 32)], y, clip=F); p.line([(53, 29), (53, 32)], h, clip=F); p.line([(33, 28), (39, 28)], y); p.line([(47, 28), (50, 28)], y)
    p.line([(48, 35), (50, 38)], '#84342c'); p.line([(52, 36), (52, 39)], '#5c2430'); p.dots('#f08038', (43, 47)); p.dots('#ffe090', (43, 46)); p.dots('#f4d8a0', (46, 46), (47, 46), (48, 46), (49, 46), (48, 47)); p.line([(45, 49), (48, 49)], '#84342c')
    # the lantern, all shutters and one slit, held up by its base
    a, b, e, g = '#0c121c', '#1c2634', '#3c5468', '#141c28'
    p.fill([(56, 72), (58, 60), (69, 60), (71, 66), (71, 72)], g); p.line([(58, 61), (57, 70)], '#26323e')
    p.stamp(57, 18, """
....eeeee....
...e.....e...
...e.....e...
....bbbbb....
...byaybbb...
..bbbbbbbba..
.eeeeeeeeeea.
.bbbbbbbbbaa.
.Wbbebbbbbaa.
yWbbebbbbbaa.
yWbbebbobbaa.
yWbbebbobbaa.
yWbbebbobbaa.
yWbbebbobbaa.
yWbbebbobbaa.
.Wbbebbbbbaa.
.bbbbbbbbbaa.
.eeeeeeeeeea.
.bbbbbbbbbaa.
..bbbbbbbba..
.eeeeeeeeeea.
..aaaaaaaaa..
""", {'a': a, 'b': b, 'e': e, 'y': y, 'o': o, 'W': h})
    p.stamp(55, 40, """
....ccccccccc..
...cbbbbbbbbac.
..cbbbbbbbbbaa.
.ccccccbbbbaak.
cbbbbbakbbaakk.
.aaaaaakaaakk..
.kccccckaaakk..
.cbbbbakaakkk..
.aaaaaakaakkk..
..kccckkakkkk..
..cbbbakkkkkk..
..aaaaakkkkkk..
...kkkkkkkkk...
..dddddddddd...
..eeeeeeeeeee..
..eeeeeeeeeee..
..ddddddddddd..
...eeeeeeeeee..
...eeeeeeeeeee.
...eeeeeeeeeee.
""", {'c': '#84503c', 'b': '#54343a', 'a': '#3c2830', 'k': '#26192a', 'd': '#26323e', 'e': g})
    return p


if __name__ == '__main__':
    save('finch', day(), night())
