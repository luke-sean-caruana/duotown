"""A younger member of the town, not named yet, by day and by night. Run: python youngster.py"""
from px import *


def man(p, c):
    """Before any light: hopeful, freckled, and already hooked once today."""
    M = {}
    M['coat'] = p.fill([(0, 72), (1, 64), (8, 57), (22, 52), (52, 54), (64, 58), (71, 64), (71, 72)], c['coat']); p.line([(8, 63), (11, 72)], c['coat0'])
    M['neck'] = p.fill([(28, 40), (36, 50), (46, 54), (47, 66), (28, 64)], c['skin0']); p.line([(35, 53), (39, 61)], c['skin'])
    M['face'] = F = p.fill([(27, 16), (51, 16), (53, 25), (52, 30), (54, 35), (53, 41), (51, 46), (48, 51), (44, 54), (40, 53), (33, 49), (28, 42), (26, 32)], c['skin'])
    p.fill([(26, 16), (53, 16), (53, 21), (46, 20), (38, 22), (33, 25), (30, 31), (30, 40), (34, 46), (41, 51), (44, 55), (38, 54), (29, 46), (25, 34)], c['skin0'], clip=F)
    p.fill([(32, 36), (35, 33), (39, 34), (40, 37), (37, 40), (33, 39)], c['skin1'])
    M['ear'] = e = p.fill([(23, 30), (26, 29), (28, 32), (28, 37), (26, 40), (23, 37)], c['skin1']); p.line([(25, 32), (26, 36)], c['skin0'], clip=e)
    M['nose'] = N = p.fill([(44, 27), (46, 27), (48, 32), (51, 36), (50, 39), (46, 40), (42, 39), (41, 37), (43, 33)], c['skin1']); p.fill([(43, 27), (44, 27), (44, 33), (43, 37), (45, 40), (41, 40), (41, 36)], c['skin0'], clip=N); p.dots(c['dark'], (43, 40), (44, 40), (48, 40))
    # wide, level eyes, one brow up
    k = {'k': c['dark'], 'w': c['white'], 'i': c['iris'], 'g': c['glint'], 'l': c['skin1'], 's': c['skin0'], 'b': c['hair0']}
    p.stamp(31, 22, """
....bbbb..
.bbbbbbbb.
bbb.....bb
..........
..lllllll.
.kkkkkkkk.
kwwkgiwwkk
.wwkkiww..
..wkiiw...
...ssss...
""", k)
    p.stamp(46, 23, """
..bbbb.
bbbbbbb
.......
.lllll.
.kkkkk.
kwkgiwk
.wkkiw.
..kii..
..sss..
""", k)
    p.dots(c['skin0'], (34, 35), (37, 36), (35, 38), (39, 38), (38, 34))      # freckles
    # a sticking plaster where he caught himself
    p.stamp(30, 40, '.pp....\npppp...\n.pqqp..\n..pqqp.\n...pppp\n....pp.', {'p': c['plaster'], 'q': c['plaster0']})
    # half a smile, up on the near side
    p.stamp(39, 43, """
.k..........
..k..aa.aa..
..kkaaaaaa.k
....kkkkkkk.
.....bbbbb..
......bbb...
............
.....ssss...
""", {'k': c['dark'], 'a': c['lip0'], 'b': c['lip'], 's': c['skin0']})
    # hair that has been slept on
    M['hair'] = H = p.fill([(21, 31), (18, 26), (20, 23), (15, 19), (19, 16), (17, 10), (23, 11), (24, 5), (30, 7), (34, 2), (39, 5), (46, 2), (48, 6), (55, 6), (53, 10), (58, 14), (54, 17), (55, 23), (51, 20), (49, 16), (46, 21), (43, 17), (39, 20), (36, 18), (33, 22), (31, 21), (29, 31), (27, 30), (25, 29), (23, 33)], c['hair'])
    for q in ([(19, 24), (24, 21), (29, 24), (29, 31), (22, 32)], [(33, 19), (36, 15), (39, 22), (36, 19), (33, 26), (30, 24)], [(44, 14), (47, 20), (43, 17), (39, 23), (40, 17)]): p.fill(q, c['hair0'], clip=H)
    for l in ([(20, 18), (27, 14), (34, 13)], [(25, 9), (31, 11), (38, 10)], [(36, 6), (42, 9), (49, 10)], [(24, 24), (27, 19)]): p.line(l, c['hair1'], True, H)
    for l in ([(22, 14), (29, 12), (33, 16)], [(40, 7), (46, 12), (52, 14)], [(30, 17), (28, 23)]): p.line(l, c['hair0'], True, H)
    # striped jersey, and a navy coat a size too big
    M['top'] = J = p.fill([(27, 54), (33, 58), (40, 61), (47, 58), (52, 56), (50, 72), (30, 72)], c['cream'])
    for d in (0, 4, 8, 12): p.line([(26, 58 + d), (33, 62 + d), (41, 64 + d), (52, 60 + d)], c['stripe'], clip=J)
    p.line([(28, 55), (34, 59), (40, 61), (47, 58)], c['cream0'], clip=J)
    M['colL'] = l = p.fill([(12, 52), (14, 45), (20, 42), (24, 51), (31, 61), (35, 72), (20, 72), (13, 62)], c['coat0']); p.line([(20, 43), (24, 52), (31, 62), (34, 71)], c['coat1']); p.line([(16, 48), (20, 59), (27, 69)], c['coat'], clip=l)
    M['colR'] = r = p.fill([(51, 54), (56, 48), (60, 46), (64, 54), (59, 64), (53, 72), (46, 72), (50, 63)], c['coat']); p.line([(56, 49), (55, 58), (49, 70)], c['coat0'], clip=r)
    p.stamp(14, 64, '.bb.\nbbab\nbaab\n.bb.', {'b': c['brass'], 'a': c['brass0']})
    return M


def day():
    """Low morning sun from the right."""
    p = Px(72, 72); o, y, h = '#cc6c4c', '#f8bc80', '#fff0c8'
    M = man(p, dict(coat='#26314e', coat0='#161e34', coat1='#46567c', skin='#b47c64', skin0='#784c50', skin1='#d09a7c', hair='#7c4030', hair0='#4c2830', hair1='#a8603c', lip='#bc6860', lip0='#84444c', white='#ecd8c4', iris='#4ca0a0', glint='#fff6dc', dark='#1c1420', plaster='#ecd0a4', plaster0='#c09c80', cream='#c0b8b8', cream0='#84809a', stripe='#8c3440', brass='#c08438', brass0='#6c4428'))
    F, N, H = M['face'], M['nose'], M['hair']
    p.fill([(50, 32), (55, 31), (55, 41), (52, 42), (50, 39), (51, 36)], o, clip=F); p.line([(53, 33), (53, 40)], y, clip=F); p.line([(52, 21), (52, 26)], o, clip=F)
    p.fill([(44, 27), (46, 27), (48, 32), (51, 36), (50, 39), (46, 39), (47, 36), (45, 32)], y, clip=N); p.line([(46, 28), (47, 32), (49, 35)], h, clip=N); p.dots('#fff6dc', (49, 36), (50, 36)); p.line([(45, 39), (48, 39)], o); p.line([(44, 29), (44, 33)], o)
    p.fill([(51, 43), (54, 40), (51, 47), (48, 52), (44, 55), (46, 51), (49, 47)], o, clip=F); p.line([(51, 45), (48, 50), (45, 53)], y, clip=F)
    p.line([(46, 47), (48, 47)], '#e08c74'); p.dots('#f8bc80', (47, 48)); p.line([(47, 45), (48, 45)], o)
    p.fill([(45, 2), (49, 5), (55, 5), (54, 10), (58, 14), (55, 17), (55, 23), (52, 19), (50, 14), (46, 8)], '#cc743c', clip=H); edge(p, H, 1, 0, h, 53, 60); edge(p, H, 0, -1, y, 44, 60); p.line([(50, 9), (53, 13), (53, 18)], y, clip=H); edge(p, H, 0, -1, '#a8603c', 14, 44)
    p.fill([(45, 59), (52, 55), (51, 72), (46, 72)], '#f4d8b0', clip=M['top'])
    for d in (0, 4, 8, 12): p.line([(41, 64 + d), (52, 60 + d)], '#cc5448', clip=M['top'])
    p.fill([(44, 56), (47, 54), (47, 58), (44, 60)], o, clip=M['neck'])
    edge(p, M['colR'], 1, 0, y, 52, 66); edge(p, M['colR'], 0, -1, h, 53, 64); p.line([(60, 50), (61, 55), (56, 65)], o, clip=M['colR']); edge(p, M['coat'], 0, -1, o, 60); edge(p, M['coat'], 0, -1, y, 65)
    edge(p, M['coat'], 0, -1, '#46567c', 0, 14); edge(p, M['colL'], -1, 0, '#34405c', 0, 20, 0, 58); p.dots(h, (16, 65))
    return p


def night():
    """Cold moon behind, and a flip lighter."""
    p = Px(72, 72); o, y, h, t, T2 = '#a83c2c', '#f08038', '#ffe090', '#3c7c8c', '#a0d8d0'
    M = man(p, dict(coat='#121a2c', coat0='#0b101c', coat1='#22304a', skin='#54384a', skin0='#32223a', skin1='#704854', hair='#34202c', hair0='#1e1624', hair1='#4c303a', lip='#84404a', lip0='#50283a', white='#8c8088', iris='#3c8c90', glint='#ffe090', dark='#08080f', plaster='#7c6c74', plaster0='#5c4c5c', cream='#4c6078', cream0='#2c3c54', stripe='#3c2438', brass='#4c5058', brass0='#242c3c'))
    F, N, H = M['face'], M['nose'], M['hair']
    edge(p, H, 0, -1, t, 13, 58); edge(p, H, 0, -1, T2, 13, 40); edge(p, H, -1, 0, T2, 13, 24); p.line([(23, 32), (23, 37)], t); edge(p, M['colL'], -1, 0, T2, 10, 18, 0, 60); edge(p, M['colL'], 0, -1, T2, 11, 21); edge(p, M['coat'], 0, -1, T2, 0, 13)
    p.fill([(50, 33), (55, 32), (55, 42), (51, 42), (50, 38)], o, clip=F); p.fill([(52, 35), (54, 33), (54, 41), (52, 41)], y, clip=F); p.line([(53, 36), (53, 39)], h, clip=F)
    p.fill([(46, 33), (48, 32), (51, 36), (50, 39), (44, 39), (46, 36)], o, clip=N); p.line([(45, 39), (49, 39)], y, clip=N); p.dots(h, (49, 37), (50, 37)); p.dots('#08080f', (48, 40)); p.line([(47, 28), (47, 31)], '#8c4440')
    p.fill([(40, 53), (46, 51), (50, 45), (54, 40), (51, 47), (48, 52), (44, 55)], o, clip=F); p.line([(52, 43), (49, 49), (45, 53)], y, clip=F); p.line([(50, 46), (48, 50)], h, clip=F)
    p.line([(44, 47), (48, 47)], o); p.line([(46, 48), (47, 48)], y); p.line([(46, 50), (47, 50)], o); p.line([(47, 45), (48, 45)], '#8c4440')
    p.stamp(33, 35, '...rrr.\n..rrrrr\n.rrrrr.\n..rr...', {'r': '#84484c'}); p.line([(33, 26), (39, 26)], '#8c4440'); p.line([(47, 26), (51, 26)], o); p.line([(33, 44), (35, 45)], '#b48464'); p.dots('#32223a', (35, 38), (37, 36))
    p.line([(50, 18), (54, 22)], '#84403c', clip=H); p.line([(54, 17), (55, 22)], o, clip=H)
    p.fill([(43, 60), (52, 55), (51, 72), (42, 72)], o, clip=M['top']); p.line([(50, 57), (49, 71)], y, clip=M['top'])
    for d in (0, 4, 8, 12): p.line([(41, 64 + d), (52, 60 + d)], '#5c1c28', clip=M['top'])
    p.fill([(43, 56), (47, 54), (47, 58), (43, 60)], o, clip=M['neck']); p.line([(56, 49), (55, 57), (50, 68)], o, clip=M['colR'])
    # a brass flip lighter, lid thrown back, held up in a fist
    p.fill([(57, 72), (59, 64), (70, 64), (71, 72)], '#121a2c'); p.line([(59, 65), (58, 71)], '#22304a')
    p.stamp(54, 31, """
........y........
........y........
.......yyo.......
.......yhyo......
......oyhyo......
......yhWhy......
......yhWhy......
......yhWhy......
.......yhy.......
......ttttt......
......tktkt.eee..
......ttttt.emmd.
......tktkt.emmd.
.....heeeeeeymmd.
.....hemmmmmdmdd.
.....yemmmmmdd...
.....yemmmmmd....
.....yemmmmmd....
....oooemmmmd....
...oabbbommdooo..
...oaaaaaoobbbao.
....ooooakbbbaac.
...oabbbakbaaaac.
...oaaaaakaaaacc.
....ooookaaaaacc.
...oabbbakaaaccc.
....aaaaakaaaccc.
....ooookaaacccc.
.....aaaakaacccc.
.....wwwwwwwwwwww
.....vvvvvvvvvvvv
""", {'y': y, 'o': o, 'h': h, 'W': '#ffffff', 'k': '#1c121c', 't': '#c87c48', 'e': '#e0a050', 'm': '#a86834', 'd': '#5c3428', 'a': '#5c3c48', 'b': '#8c5448', 'c': '#34222e', 'w': '#4c6078', 'v': '#22304a'})
    return p


if __name__ == '__main__':
    save('youngster', day(), night())
