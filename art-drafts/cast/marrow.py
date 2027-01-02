"""Old Marrow by day and by night: one drawing, two lights. Run: python marrow.py"""
from px import *


def man(p, c):
    """Marrow before any light: all bone, one good eye, and everything he wears is for sale."""
    M = {}
    M['coat'] = p.fill([(0, 72), (1, 66), (8, 60), (21, 54), (52, 56), (62, 60), (69, 65), (71, 72)], c['coat'])
    M['patch'] = q = p.fill([(5, 64), (14, 62), (16, 71), (7, 72)], c['cloth']); p.dots(c['coat1'], (4, 66), (5, 69), (8, 62), (12, 61), (16, 65), (17, 68))
    M['neck'] = p.fill([(27, 44), (36, 50), (46, 56), (46, 64), (26, 62)], c['skin0'])
    # wisps of hair under the back of the hat
    M['hair'] = H = p.fill([(19, 24), (27, 22), (28, 36), (24, 41), (21, 46), (20, 41), (16, 44), (17, 38), (13, 38), (17, 31)], c['hair0']); p.line([(22, 28), (20, 36), (18, 41)], c['hair'], clip=H); p.line([(25, 28), (24, 36), (22, 42)], c['hair'], clip=H)
    M['face'] = F = p.fill([(26, 20), (52, 20), (53, 28), (51, 31), (53, 35), (51, 41), (50, 46), (49, 53), (44, 56), (37, 52), (30, 45), (26, 36)], c['skin'])
    p.fill([(26, 20), (53, 20), (53, 24), (44, 25), (33, 26), (30, 30), (29, 40), (26, 40)], c['skin0'], clip=F)
    p.fill([(30, 38), (34, 39), (38, 43), (39, 50), (34, 48), (29, 42)], c['skin0'], clip=F)                                  # the hollow of his cheek
    p.stamp(31, 34, '...ccccc.\n.ccccccc.\ncccccc...\n.cc......', {'c': c['skin1']})
    M['ear'] = e = p.fill([(23, 29), (27, 28), (29, 31), (28, 37), (26, 40), (24, 38), (22, 33)], c['skin1']); p.line([(25, 31), (26, 35)], c['skin0'], clip=e)
    # a chin beard and no moustache, so nothing hides the mouth
    M['beard'] = B = p.fill([(26, 38), (28, 38), (31, 44), (35, 48), (40, 51), (46, 52), (50, 50), (51, 47), (52, 50), (53, 54), (53, 57), (49, 58), (49, 63), (45, 61), (42, 66), (39, 61), (35, 62), (34, 57), (29, 56), (29, 50), (26, 47)], c['hair'])
    for s in ([(27, 42), (31, 49), (33, 55), (29, 53), (27, 47)], [(36, 53), (39, 57), (39, 62), (35, 60)], [(43, 56), (45, 58), (43, 64), (41, 61)]): p.fill(s, c['hair0'], clip=B)
    for l in ([(30, 46), (35, 52), (37, 57)], [(39, 53), (41, 58), (41, 62)], [(46, 54), (47, 59)], [(28, 41), (29, 45)]): p.line(l, c['hair1'], clip=B)
    # long nose, broken once and hooked at the end
    M['nose'] = N = p.fill([(43, 27), (46, 27), (49, 31), (50, 34), (53, 38), (53, 42), (51, 43), (49, 41), (45, 42), (42, 41), (41, 39), (43, 35)], c['skin1']); p.fill([(43, 27), (44, 27), (44, 35), (43, 38), (45, 41), (41, 42), (40, 39), (42, 34)], c['skin0'], clip=N); p.dots(c['dark'], (44, 42), (45, 42), (49, 42))
    p.line([(30, 22), (40, 24), (46, 27)], c['dark'], clip=F)
    # the good eye, narrowed at a customer
    k = {'k': c['dark'], 'w': c['white'], 'i': c['iris'], 'g': c['glint'], 'l': c['skin1'], 's': c['skin0'], 'b': c['hair'], 'a': c['hair1'], 'n': c['hair0']}
    p.stamp(30, 23, """
....aaab...
..bbbbbbbb.
.bbbbnnbbbb
bb.......nb
..llllllll.
..kkkkkkkkk
.k.wwkgiw.k
...wwkkiw..
..s.sssss..
...s....s..
""", k)
    # the patch, and its cord over the brow
    M['eye'] = E = p.fill([(46, 27), (53, 27), (53, 31), (51, 34), (48, 34), (46, 31)], c['dark']); p.line([(47, 28), (51, 28)], c['cord'], clip=E)
    p.stamp(46, 24, '..bbbb\nbbbabb\nb.....', k)
    p.line([(40, 41), (38, 43), (38, 46)], c['skin0'])
    # a mouth that has never once said yes
    p.stamp(39, 45, """
....aa.aa..
..kkkkkkkk.
.k.bbbbbb.k
k...bbbb...
...........
....sssss..
""", {'k': c['dark'], 'a': c['lip0'], 'b': c['lip'], 's': c['skin0']})
    # jumper and collar
    M['roll'] = R = p.fill([(23, 53), (30, 56), (36, 61), (44, 64), (50, 60), (53, 62), (50, 69), (43, 72), (32, 70), (24, 62)], c['wool'])
    M['beard2'] = b = p.fill([(29, 48), (36, 52), (46, 53), (53, 51), (54, 57), (50, 60), (48, 65), (45, 63), (42, 68), (38, 63), (34, 64), (33, 59), (29, 58), (28, 52)], c['hair'])
    for q in ([(30, 51), (34, 57), (34, 62), (29, 57)], [(36, 55), (40, 59), (41, 66), (38, 62)], [(44, 57), (47, 60), (47, 64), (44, 62)]): p.fill(q, c['hair0'], clip=b)
    for l in ([(31, 48), (36, 55), (37, 61)], [(40, 54), (42, 60), (42, 66)], [(47, 55), (48, 61)]): p.line(l, c['hair1'], clip=b)
    for l in ([(27, 57), (27, 64)], [(31, 59), (32, 68)], [(36, 64), (37, 70)], [(42, 68), (42, 71)], [(47, 65), (47, 69)]): p.line(l, c['wool0'], clip=R)
    M['colL'] = p.fill([(13, 54), (20, 51), (25, 60), (35, 70), (35, 72), (18, 72), (12, 64)], c['coat0']); p.line([(20, 52), (25, 61), (35, 71)], c['coat1'])
    M['colR'] = p.fill([(54, 57), (59, 54), (63, 61), (58, 69), (53, 72), (47, 72), (52, 66)], c['coat0'])
    # a yellow oilskin hat, long at the back to keep the rain off his neck
    M['crown'] = C = p.fill([(20, 18), (21, 10), (26, 4), (34, 1), (43, 1), (50, 5), (53, 11), (54, 18)], c['hat']); p.fill([(20, 18), (21, 11), (27, 13), (38, 14), (48, 11), (54, 12), (54, 19)], c['hat0'], clip=C)
    p.line([(34, 1), (30, 6), (29, 12)], c['hat0'], clip=C); p.line([(43, 1), (45, 6), (45, 11)], c['hat0'], clip=C); p.line([(25, 8), (28, 5)], c['hat1'], clip=C); p.line([(35, 4), (40, 4)], c['hat1'], clip=C)
    M['brim'] = W = p.fill([(20, 14), (36, 17), (53, 14), (61, 15), (64, 19), (62, 21), (54, 21), (40, 23), (29, 23), (23, 28), (15, 34), (6, 37), (3, 34), (8, 25)], c['hat']); p.fill([(4, 36), (14, 31), (22, 24), (30, 20), (42, 20), (55, 18), (64, 19), (62, 22), (40, 24), (29, 24), (15, 36), (5, 38)], c['hat0'], clip=W); p.line([(10, 28), (17, 21), (22, 18)], c['hat1'], clip=W)
    # stock: a float, a spoon and a fly, hooked in where customers can see them
    p.stamp(24, 8, '..k..\n.rrr.\nrrrrr\nwwwww\n.www.\n..k..', {'k': c['dark'], 'r': c['red'], 'w': c['bone']})
    p.stamp(33, 6, '.m.\nmnm\nmmm\nmmm\n.m.\n..d\nd.d\n.d.', {'m': c['tin'], 'n': c['bone'], 'd': c['dark']})
    p.stamp(40, 8, 'g...g\n.gbg.\n.bbb.\n..d..\nd.d..\n.d...', {'g': c['fly'], 'b': c['red'], 'd': c['dark']})
    # and the price tag he never took off
    p.line([(7, 36), (9, 39), (8, 42)], c['bone'])
    M['tag'] = T = p.fill([(7, 41), (10, 41), (13, 44), (13, 54), (4, 54), (4, 44)], c['bone']); p.fill([(4, 52), (13, 52), (13, 54), (4, 54)], c['bone0'], clip=T); p.dots(c['dark'], (8, 43))
    p.stamp(6, 45, '..r..\n.rrrr\nr.r..\n.rrr.\n..r.r\nrrrr.\n..r..', {'r': c['ink']})
    return M


def day():
    """Low morning sun from the right."""
    p = Px(72, 72); o, y, h = '#c8644a', '#f4b070', '#ffe8b8'
    M = man(p, dict(coat='#4c4438', coat0='#302c2c', coat1='#6c6048', cloth='#5c6c68', hat='#a87c34', hat0='#6c4c2c', hat1='#c89c48', skin='#946c5c', skin0='#5c4048', skin1='#b48470', hair='#a8a4a8', hair0='#74707c', hair1='#ccc4bc', wool='#3c4c58', wool0='#2c3844', white='#dcc0a8', lip='#a0605c', lip0='#70404c', cord='#3c3440', iris='#6c9ca8', glint='#fff6dc', dark='#18141c', red='#b43c34', bone='#e0d0b0', bone0='#a8947c', tin='#98a4a8', fly='#4c8c80', ink='#a4342c'))
    F, N, B, C, W = M['face'], M['nose'], M['beard'], M['crown'], M['brim']
    p.fill([(50, 35), (54, 32), (54, 45), (50, 47), (51, 43)], o, clip=F); p.line([(53, 34), (51, 41), (50, 47)], y, clip=F); p.line([(52, 21), (52, 24)], o, clip=F)
    p.fill([(44, 27), (46, 27), (49, 31), (50, 34), (53, 38), (53, 42), (51, 42), (50, 40), (46, 41), (47, 37), (45, 33)], y, clip=N); p.line([(45, 27), (47, 32), (49, 35), (52, 39)], h, clip=N); p.dots('#fff6dc', (51, 38), (51, 39), (52, 39)); p.line([(45, 41), (49, 40)], o, clip=N); p.line([(44, 29), (44, 34)], o, clip=N); p.line([(50, 32), (51, 34), (52, 35)], '#94424a', clip=F); p.line([(53, 29), (53, 31)], o, clip=M['eye'])
    p.line([(46, 47), (48, 47)], '#d07c68'); p.dots(o, (47, 45), (48, 45))
    for m in (B, M['beard2']):
        p.fill([(50, 50), (53, 45), (54, 58), (50, 60), (48, 65), (46, 63), (48, 57)], '#dc9c74', clip=m); p.line([(53, 46), (53, 57)], h, clip=m); p.line([(51, 52), (50, 58), (48, 63)], h, clip=m)
    p.line([(43, 64), (42, 67)], '#dc9c74', clip=M['beard2'])
    p.fill([(45, 1), (50, 5), (54, 11), (54, 17), (50, 13), (48, 7)], '#e0a044', clip=C); p.fill([(49, 4), (53, 10), (53, 14), (51, 11)], h, clip=C)
    p.fill([(48, 16), (54, 14), (61, 15), (64, 19), (54, 19)], '#e8ac50', clip=W); edge(p, W, 0, -1, h, 52, 65); p.fill([(58, 16), (62, 16), (64, 19), (60, 18)], h, clip=W); edge(p, W, 0, -1, '#c89c48', 2, 20); edge(p, C, 0, -1, '#c89c48', 20, 45)
    p.dots('#fff6dc', (28, 10), (34, 7)); p.dots('#e8604c', (27, 9), (28, 9)); edge(p, M['tag'], 1, 0, h, 8, 15)
    p.fill([(47, 62), (51, 60), (54, 62), (50, 69), (46, 71)], o, clip=M['roll']); p.line([(51, 61), (50, 66), (47, 70)], y, clip=M['roll'])
    edge(p, M['colR'], 1, 0, y, 50, 65); edge(p, M['colR'], 0, -1, h, 54, 62); p.line([(59, 57), (61, 61), (56, 69)], o); edge(p, M['coat'], 0, -1, o, 61); edge(p, M['coat'], 0, -1, y, 65); edge(p, M['coat'], 0, -1, '#6c6048', 0, 14)
    return p


def night():
    """Cold moon behind, and one match. He is too mean to buy a candle, and too mean to drop the match."""
    p = Px(72, 72); o, y, h, t, T2 = '#a83c2c', '#f08038', '#ffe090', '#3c7c8c', '#a0d8d0'
    M = man(p, dict(coat='#181e28', coat0='#0e131c', coat1='#2c3844', cloth='#243844', hat='#343c44', hat0='#1c242e', hat1='#4c5c60', skin='#44323c', skin0='#281c2e', skin1='#5c4044', hair='#4c6074', hair0='#2c3c50', hair1='#6c8494', wool='#1c2a3a', wool0='#131e2c', white='#8c7c74', lip='#64343c', lip0='#402030', cord='#1c1c28', iris='#c8843c', glint='#ffe090', dark='#08080f', red='#4c2430', bone='#6c8488', bone0='#4c606c', tin='#54707c', fly='#26505e', ink='#4c2434'))
    F, N, B, C, W = M['face'], M['nose'], M['beard'], M['crown'], M['brim']
    edge(p, C, 0, -1, t, 18, 54); edge(p, C, 0, -1, T2, 18, 42); edge(p, C, -1, 0, T2, 18, 24); edge(p, W, 0, -1, T2, 2, 21); edge(p, W, -1, 0, T2, 2, 12); edge(p, W, 0, -1, t, 53, 62)
    edge(p, M['tag'], -1, 0, T2, 2, 10); edge(p, M['hair'], -1, 0, t, 10, 24, 36); edge(p, M['coat'], 0, -1, T2, 0, 14); edge(p, M['colL'], -1, 0, t, 10, 16, 0, 62)
    # a match reaches almost nothing: the hook of the nose, the lips and the front of the beard
    p.fill([(51, 35), (54, 33), (54, 46), (50, 47), (51, 43)], o, clip=F); p.line([(52, 36), (51, 41), (50, 46)], y, clip=F)
    p.fill([(48, 34), (50, 34), (53, 38), (53, 42), (51, 43), (49, 41), (45, 41), (47, 38)], o, clip=N); p.line([(51, 37), (52, 39), (52, 42)], y, clip=N); p.line([(46, 41), (50, 41)], y, clip=N); p.dots(h, (51, 41), (52, 41), (52, 42)); p.dots('#08080f', (49, 42)); p.line([(51, 34), (52, 36)], '#5c2430', clip=F)
    p.line([(44, 47), (48, 47)], o); p.line([(44, 48), (46, 48)], '#84343a'); p.dots(y, (47, 47), (48, 47)); p.line([(43, 50), (48, 50)], '#84403c')
    for m in (B, M['beard2']):
        p.fill([(49, 51), (53, 44), (54, 58), (50, 60), (48, 65), (45, 62), (47, 56)], o, clip=m); p.line([(53, 46), (53, 57)], y, clip=m); p.line([(50, 52), (49, 58), (47, 63)], y, clip=m); p.line([(53, 47), (53, 51)], h, clip=m)
    p.line([(35, 35), (38, 35)], '#84403c'); p.line([(35, 36), (37, 36)], '#84403c'); p.line([(54, 21), (61, 21)], o, clip=W)
    p.fill([(49, 63), (53, 61), (51, 67), (48, 69)], o, clip=M['roll']); p.line([(59, 56), (61, 61), (57, 68)], o, clip=M['colR'])
    # the hand: finger and thumb pinching a match that has burnt down to the nails
    p.fill([(58, 72), (60, 64), (70, 64), (71, 72)], '#181e28'); p.line([(60, 65), (59, 71)], '#2c3844')
    p.stamp(55, 37, """
......y........
......y........
.....yyo.......
.....yhy.......
....oyhyo......
....yhWhy......
....yhWhy......
....yhWhy......
.....yhy.......
......k........
......k........
....yykyooo....
...oyykyyaaoo..
...oaakoabbbao.
....oakoaabbbao
.....oooakbbaac
...yyooooakbaac
..oaabbbaakaaac
...aaaaaakaaacc
...ooooookaaacc
..oaabbaakaaacc
...aaaaakaaaccc
...kooookaaaccc
...oaaakkaacccc
....aaakkaccccc
....wwwwwwwwwww
....vvvvvvvvvvv
""", {'y': y, 'o': o, 'h': h, 'W': '#ffffff', 'k': '#1c121c', 'b': '#84503c', 'a': '#5c343a', 'c': '#34222e', 'w': '#2c3c4c', 'v': '#1c2838'})
    return p


if __name__ == '__main__':
    save('marrow', day(), night())
