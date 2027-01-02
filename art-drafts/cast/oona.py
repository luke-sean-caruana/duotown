"""Sister Oona by day and by night, solemn or singing: one figure, two faces, two lights. Run: python oona.py"""
from px import *


def solemn(p, c):
    """Her usual face: calm, level and a little too sure of something."""
    k = {'k': c['dark'], 'b': c['brow'], 'l': c['skin1'], 's': c['skin0'], 'w': c['white'], 'i': c['iris'], 'g': c['glint']}
    p.fill([(32, 36), (35, 34), (39, 35), (40, 37), (36, 40), (33, 39)], c['skin1'])
    p.stamp(31, 23, """
....bbbbb.
.bbbbbbbbb
bb........
..llllllll
.lllllllll
.kkkkkkkkk
k.wwkgiw..
..wwkkiw..
...sssss..
..........
..sssss...
""", k)
    p.stamp(47, 23, """
.bbbb.
bbbbbb
......
.llll.
.llll.
kkkkkk
.wkgw.
.wkkw.
..ss..
......
..sss.
""", k)
    p.line([(39, 40), (37, 43), (37, 45)], c['skin0'])
    p.stamp(40, 44, """
...aa.aa..
.aaaaaaaa.
kkkkkkkkkk
..bbbbbb..
...bbbb...
..........
...ssss...
""", {'k': c['dark'], 'a': c['lip0'], 'b': c['lip'], 's': c['skin0']})


def singing(p, c):
    """The face for hymns, jokes and good news: cheeks up, eyes shut, halfway through a high note."""
    # cheeks pushed right up by the smile
    p.fill([(31, 36), (34, 33), (39, 33), (41, 36), (40, 40), (36, 42), (32, 40)], c['skin1']); p.fill([(33, 37), (36, 35), (39, 37), (37, 40), (34, 40)], c['rose'])
    k = {'k': c['dark'], 'b': c['brow'], 'l': c['skin1'], 's': c['skin0']}
    p.stamp(31, 22, """
...bbbbb..
.bbb...bb.
bb........
...llll...
..llllll..
...kkkk...
.kkkkkkkk.
kkk....kkk
k........k
..ssssss..
""", k)
    p.stamp(47, 22, """
.bbbb.
bb..bb
......
..ll..
.llll.
..kk..
.kkkk.
kk..kk
k....k
..ss..
""", k)
    p.dots(c['skin0'], (29, 29), (28, 31), (30, 33))
    # wide open on the note: top teeth, a dark throat, and the tongue low down
    p.stamp(38, 41, """
.s...........
s.aaaa.aaaa..
.kkkkkkkkkkkk
.kwwwwwwwwwwk
..kwwwwwwwwk.
..kddddddddk.
..kddddddddk.
...kdttttdk..
...kttttttk..
....kkkkkk...
....bbbbbb...
.....bbbb....
""", {'k': c['dark'], 'a': c['lip0'], 'b': c['lip'], 'w': c['teeth'], 'd': c['throat'], 't': c['tongue'], 's': c['skin0']})


def man(p, c, happy):
    """Oona before any light: round and soft, veil and linen, with one of her two faces."""
    M = {}
    M['habit'] = p.fill([(0, 72), (2, 66), (10, 59), (24, 55), (52, 56), (64, 60), (70, 65), (71, 72)], c['habit'])
    # the veil: a soft dome that falls on to both shoulders
    M['veil'] = V = p.fill([(16, 30), (17, 20), (22, 10), (30, 4), (39, 2), (48, 4), (55, 10), (58, 18), (59, 30), (58, 42), (60, 52), (62, 60), (54, 64), (20, 66), (5, 68), (4, 64), (9, 56), (13, 46)], c['veil'], smooth=True)
    p.fill([(24, 12), (22, 22), (22, 40), (20, 54), (16, 67), (30, 68), (30, 12)], c['veil0'], clip=V); p.fill([(54, 14), (56, 30), (55, 46), (58, 60), (52, 64), (50, 14)], c['veil0'], clip=V)
    for l in ([(19, 24), (17, 38), (14, 52), (9, 64)], [(21, 42), (18, 56), (14, 66)]): p.line(l, c['veil0'], True, V)
    p.line([(26, 9), (21, 18), (19, 30), (18, 40)], c['veil1'], True, V); p.line([(30, 6), (38, 4), (45, 5)], c['veil1'], True, V)
    # white linen framing the face and covering the throat
    M['linen'] = L = p.fill([(23, 30), (24, 20), (30, 12), (39, 9), (48, 11), (54, 17), (57, 28), (57, 42), (54, 52), (56, 60), (52, 68), (43, 71), (31, 69), (23, 62), (25, 52), (23, 42)], c['linen'], smooth=True)
    p.fill([(23, 30), (26, 30), (27, 44), (33, 53), (42, 58), (50, 56), (54, 50), (56, 58), (46, 62), (34, 60), (26, 54), (23, 44)], c['linen0'], clip=L)
    for l in ([(28, 57), (33, 64), (41, 69)], [(34, 61), (40, 65), (48, 66)], [(25, 58), (29, 66)]): p.line(l, c['linen0'], True, L)
    p.line([(29, 15), (38, 11), (47, 13)], c['linen1'], True, L)
    M['face'] = F = p.fill([(27, 24), (31, 17), (39, 14), (48, 16), (53, 22), (54, 29), (55, 36), (54, 44), (51, 51), (46, 55), (40, 55), (33, 51), (28, 44), (26, 34)], c['skin'], smooth=True)
    p.fill([(25, 36), (26, 22), (31, 15), (40, 12), (50, 15), (54, 22), (47, 18), (39, 18), (33, 21), (30, 27), (30, 36), (32, 44), (37, 50), (43, 54), (38, 57), (30, 50)], c['skin0'], clip=F)
    # one grey curl that got away
    p.stamp(33, 15, '.gggg..\ngG..gg.\n.....gg\n..g...g\n..gg.gg\n...ggg.', {'g': c['grey'], 'G': c['grey1']})
    M['nose'] = N = p.fill([(44, 28), (47, 28), (48, 32), (50, 35), (50, 38), (47, 40), (43, 39), (42, 37), (44, 33)], c['skin1']); p.fill([(43, 28), (44, 28), (44, 34), (43, 37), (45, 40), (42, 40), (41, 37)], c['skin0'], clip=N); p.dots(c['dark'], (44, 39), (48, 39))
    (singing if happy else solemn)(p, c)
    # a tuning fork where you would expect something holier
    p.line([(29, 56), (35, 59), (42, 60)], c['cord']); p.line([(52, 56), (48, 59), (43, 60)], c['cord'])
    p.stamp(39, 59, '...FF...\n...fF.s.\n...fF.s.\n.ffFFFF.\nffFFFFFF\nfF.ssfFs\nfF.s.fFs\nfF.s.fFs\nfF.s.fFs\nfF.s.fFs\nfF.s.fFs\n.ss...ss', {'f': c['fork0'], 'F': c['fork'], 's': c['linen0']})
    return M


def day(happy=False):
    """Low morning sun from the right."""
    p = Px(72, 72); o, y, h = '#c8644a', '#f4b070', '#ffe8b8'
    M = man(p, dict(habit='#3c2c4c', veil='#5c4070', veil0='#3c2850', veil1='#7c5c8c', linen='#b0a8b8', linen0='#787088', linen1='#ccc4c8', skin='#885040', skin0='#543038', skin1='#ac6c50', rose='#b85c50', grey='#a8a0a8', grey1='#d0c8c4', brow='#8c8490', dark='#1c1020', white='#d8b8a0', iris='#7c6434', glint='#ffe8b8', lip='#b05450', lip0='#703038', teeth='#f0e0cc', throat='#401828', tongue='#a84448', cord='#2c1c34', fork0='#946028', fork='#d89c40'), happy)
    F, N, L, V = M['face'], M['nose'], M['linen'], M['veil']
    p.fill([(51, 32), (56, 30), (56, 42), (53, 42), (50, 38), (51, 35)], o, clip=F); p.fill([(53, 33), (55, 32), (55, 39), (53, 40)], y, clip=F); p.line([(51, 20), (53, 25)], o, clip=F)
    p.fill([(51, 43), (55, 41), (52, 51), (47, 56), (44, 56), (49, 52)], o, clip=F); p.line([(53, 44), (51, 50), (47, 54)], y, clip=F)
    p.fill([(45, 28), (47, 28), (48, 32), (50, 35), (50, 38), (46, 39), (47, 36), (45, 33)], y, clip=N); p.line([(46, 29), (47, 33), (48, 35)], h, clip=N); p.dots('#fff6dc', (48, 35), (49, 35), (49, 36)); p.line([(45, 29), (45, 33)], o)
    if happy: p.line([(46, 51), (47, 51)], '#dc7c68'); p.dots(y, (46, 52)); p.dots('#fff6dc', (46, 44), (47, 44), (48, 44))
    else: p.line([(45, 47), (47, 47)], '#dc7c68'); p.dots(y, (46, 48)); p.line([(46, 45), (48, 45)], o)
    p.fill([(47, 9), (52, 12), (58, 26), (58, 42), (55, 52), (57, 60), (52, 68), (47, 70), (50, 62), (52, 53), (56, 42), (55, 26), (51, 16)], '#f0c8a0', clip=L)
    p.fill([(49, 11), (55, 17), (58, 28), (58, 42), (55, 50), (57, 42), (56, 27), (52, 17)], '#fff0cc', clip=L); p.fill([(53, 56), (56, 58), (53, 66), (49, 69), (52, 62)], '#fff0cc', clip=L)
    # sunlit face sits in front of the linen again
    p.fill([(48, 4), (55, 9), (59, 18), (60, 30), (59, 42), (62, 54), (63, 60), (58, 62), (57, 44), (58, 28), (55, 16)], '#b8687c', clip=V); edge(p, V, 1, 0, y, 54, 66, 8, 60); edge(p, V, 0, -1, y, 49, 66, 0, 60); edge(p, V, 0, -1, '#7c5c8c', 14, 48); edge(p, V, -1, 0, '#7c5c8c', 0, 20, 8, 62)
    edge(p, M['habit'], 0, -1, o, 62); edge(p, M['habit'], 0, -1, y, 66); p.line([(45, 62), (46, 63)], h); p.line([(45, 64), (45, 69)], h); p.dots(h, (43, 59), (43, 60))
    return p


def night(happy=False):
    """Cold moon behind, a choir candle below her chin."""
    p = Px(72, 72); o, y, h, t, T2 = '#a83c2c', '#f08038', '#ffe090', '#3c7c8c', '#a0d8d0'
    M = man(p, dict(habit='#161424', veil='#261f38', veil0='#181428', veil1='#3a3250', linen='#4c6078', linen0='#2c3c54', linen1='#64809a', skin='#3e2830', skin0='#261a2a', skin1='#58363a', rose='#6c3438', grey='#5c7088', grey1='#84a0ac', brow='#3c4c60', dark='#08080f', white='#8c7468', iris='#b87434', glint='#ffe090', lip='#6c3038', lip0='#3c1c28', teeth='#a88c78', throat='#08080f', tongue='#5c2028', cord='#0c0a14', fork0='#5c4c48', fork='#a86430'), happy)
    F, N, L, V = M['face'], M['nose'], M['linen'], M['veil']
    edge(p, V, 0, -1, t, 12, 58, 0, 56); edge(p, V, 0, -1, T2, 12, 44, 0, 56); edge(p, V, -1, 0, T2, 0, 24, 6, 62); edge(p, V, 0, -1, T2, 0, 12)
    # candlelight climbs the face from underneath
    p.fill([(52, 34), (55, 33), (56, 44), (53, 43), (51, 39)], o, clip=F); p.fill([(54, 35), (56, 34), (56, 42), (54, 42)], y, clip=F)
    p.fill([(40, 54), (47, 53), (51, 47), (51, 43), (55, 42), (52, 51), (47, 56), (42, 56)], o, clip=F); p.line([(54, 43), (52, 49), (47, 54), (44, 55)], y, clip=F); p.line([(53, 46), (51, 50)], h, clip=F)
    p.fill([(46, 34), (48, 34), (50, 36), (50, 39), (44, 40), (46, 37)], o, clip=N); p.line([(45, 38), (49, 38)], y, clip=N); p.dots(h, (49, 37), (50, 37)); p.dots('#08080f', (48, 39))
    if happy:
        p.fill([(33, 39), (37, 38), (40, 36), (40, 40), (36, 42)], '#8c3c34'); p.line([(36, 41), (39, 40)], o)
    else: p.line([(34, 39), (37, 39)], '#84403c'); p.line([(36, 38), (39, 37)], '#84403c')
    if happy:
        p.line([(33, 26), (37, 26)], '#6c3438'); p.line([(48, 26), (51, 26)], o); p.line([(49, 25), (50, 25)], '#84403c'); p.line([(48, 22), (51, 22)], '#84503c')
        p.dots('#f0cc98', (45, 44), (46, 44), (47, 44), (48, 44), (46, 45), (47, 45), (48, 45)); p.line([(43, 51), (47, 51)], o); p.line([(45, 52), (46, 52)], y); p.line([(44, 49), (46, 49)], '#a83c2c')
    else:
        p.line([(33, 26), (39, 26)], '#6c3438'); p.line([(48, 26), (51, 26)], o); p.line([(48, 27), (51, 27)], '#84403c'); p.line([(48, 24), (52, 24)], '#84503c')
        p.line([(43, 47), (47, 47)], o); p.line([(45, 48), (46, 48)], y); p.line([(46, 45), (48, 45)], '#84403c'); p.line([(43, 50), (46, 50)], '#84403c')
    p.fill([(54, 42), (58, 40), (55, 52), (57, 60), (52, 68), (46, 70), (49, 63), (46, 60), (52, 55)], o, clip=L); p.fill([(55, 48), (57, 44), (55, 52), (56, 58), (52, 65), (50, 63), (53, 57)], y, clip=L); p.line([(55, 54), (55, 58), (53, 62)], h, clip=L); p.line([(56, 35), (56, 40)], o, clip=L)
    p.line([(59, 40), (60, 50), (62, 58)], o, clip=V); p.line([(45, 62), (46, 63)], y); p.line([(45, 64), (45, 69)], y); p.dots(h, (46, 63), (45, 64), (45, 65))
    # the candle, in a paper cup that glows through
    p.fill([(57, 72), (59, 65), (70, 65), (71, 72)], '#161424'); p.line([(59, 66), (58, 71)], '#3a3250')
    p.stamp(55, 31, """
.......y........
.......y........
......yyo.......
......yhy.......
.....oyhyo......
.....yhWhy......
.....yhWhy......
.....yhWhy......
......yhy.......
.......k........
.....hhhhc......
.....hyyyc......
.....yyyoc......
.....yyyoc......
.....yyyoc......
..hhhhhhyyyyyo..
..yhhhyyyyyooo..
...yhhyyyyooor..
...oyyyyyooorr..
....oyyyoooor...
....ooyooorr....
.....ooaaaao....
...oooaabbbaao..
..obbbbakbbbaao.
..oaaaaakabbaac.
...oooookaaaacc.
..oabbbakaaaacc.
..aaaaaakaaaccc.
...ooookaaaaccc.
...oaaakkaacccc.
....aaakkaacccc.
.....aakkaccccc.
....wwwwwwwwwww.
....vvvvvvvvvvvv
""", {'y': y, 'o': o, 'h': h, 'W': '#ffffff', 'k': '#1c121c', 'b': '#7c4834', 'a': '#543034', 'c': '#2e1c28', 'r': '#6c2828', 'w': '#4c6078', 'v': '#2c3c54'})
    return p


if __name__ == '__main__':
    save('oona', day(), night()); save('oona/happy', day(True), night(True))
