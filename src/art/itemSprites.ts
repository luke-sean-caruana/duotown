import type { LureId, BaitId, UiSpriteId } from '../types/game';
import { brush, type Matrix } from './palette.ts';

// Compact paths for the 16px grid. Each hex pair is one (x,y) point.
// A filled polygon is the default. / strokes, . stipples, @ draws a disc.
function icon(...layers: string[]) {
  const b = brush(16);
  for (const layer of layers)
    for (const path of layer.trim().split(/\s+/)) {
      const [color, ...data] = path;
      const op = data[0];
      if ('/.@'.includes(op)) data.shift();
      const points = data.map((v) => parseInt(v, 16));
      const [x, y, r] = points;
      if (op === '@') b.oval(color, x, y, r);
      else if (op === '/') b.line(color, ...points);
      else if (op === '.') b.dot(color, ...points);
      else b.poly(color, ...points);
    }
  return b.finish();
}
const hook = 's@531 k.53 i/545b7dadcbd8 a/646b7cacbbba a/a9d6db w/5459 w.527b9c';
const gold = 'h@531 k.53 h/544a6daccbc8 y/645a6c9cbbba y/b9d6db Y/6459 w.52bcac';
const bucket = 's/374388c7 n37c7bd4d e@873';
const pail = 's/374382c7 i37c7bd4d d37c7ad5d h48b89c5c y/48b8 c.5869';
const gem = 'm3582c5948d R35c5988d r3582c585 p357585 w.465574';
const star = 'y7186e6a9bd7b3d49261766 Y7186771766 c.677556';
const scale = 'T7282d7aD5d27 e7282c77737 A7282a657 C.566576';
const pearl = 'V@886 v@875 l@774 f@652 w.547476 l.abb9';
const reel = 'n@884 s@883 i@882 y@881 k.88 s/89bcda y@da1';
const magnet = 'V2272799abdD4e9dccd69a656 P22555a8bbac5d5cb9d5c3a a22552626 aB3e4d8b7 w.2334c5';
const shell = 'V@884 l@873 v@882 f/5685a67887';
const coin = 'd@885 y@875 Y@864 h@873 y/8699 c/355374 w.4463 Y.aabb';
const clover = 'G/889b7e g@553 g@a53 g@5a3 g@aa3 j@452 j@942 j@492 j@992 J.344393a34999 Y@881';
const sonar = 'T@886 e@885 G@884 A/8873 A/4888c8 A.8c67a9b6 w@881';
const trophy = 'h/5434283959 h/b4d4d8c9a9 h43b3a98a69 y43a3988868 Y53657888 h/898c h5cbcbd5d y/5cbc w.546475';

export const lureSprites: Record<LureId, Matrix> = {
  rusty_spoon: icon('s/b3d2e4c7b6 h@884 d@893 h@772 p/566586 R.7a989659 s/5b3d1c1a4b'),
  ruby_bobber: icon('h/81a3 y@8b2 s/8bccdeec', gem),
  heavy_lead: icon('s@832 k@831 n6575b9bd4d49 i5575a9ab4b49 s/675959 w.5667 a.9a8b'),
  combo_spinner: icon('s/2db2 y@b21 u@4a2 U@491 P@853 p@752 w.668444 s/c7cc9d8b'),
  greedy_crab_pot: icon('d4764b4e9cc3c19 h/2976d9 y/3aCa h/547c h/b49c r@882 r/782456 r/98d5a6 w.7797'),
  golden_hook: icon(gold, 'Y/91d5 Y/d195 w.b3'),
  prism_feather: icon('V2d4793d2c78b P4773d2a657 u58c68869 e59a96c J/2dC3 w.6584'),
  chum_bucket: icon(pail, 'R@572 r@751 p@a62 r@971 s/37c7 w.4767'),
  last_cast_hero: icon('R3472b3dd986e r3563976b3d Y@764 y@773 k/567898 c.5685 w.5868'),
  choog_idol: icon(
    'h343687b2d5ac3c y43755693c5aa4a e@874 A@773 k@661 k@961 k@892 P.8999 g/3b7cbbdc J.4b5b y.73',
  ),
  gamblers_dice: icon('V2792d5db6e2b P2792d577 f2777bc6d2b l77d5db6d k.4769674b6c9683a8bb'),
  lucky_clover: icon(clover),
  trophy_scale: icon(scale, 'y/3582c5 y/277aC7 y/497cba Y.6686 c.5574'),
  snap_insurance: icon('B2472d4cb8e3b u3472c49a8d4a U/457394 w/5679b5 y.4757'),
  aquarium_whisperer: icon('s/44b4 B4559aaccdaB564 e35c5d94ccD4c U/3978c9 o@892 y/688a69 w.4675a7b4'),
  blueprint_jig: icon('B3261d3cc3e u3362c4bb4d U/547c U/96aA U/38c6 w/659587996a w.b55b'),
  abyssal_bell: icon('y@8c2 V3582b5baDc2c49 v5583a6a99b4b l/66585a y/3bcb w.6685'),
  schooling_net: icon('h/2d78 t/3892d6ae5b39 A/4994b77a4a U/68ab U/599b y/2e79 w.7595'),
  power_reel: icon(reel, 'y8367876a9979ab Y.7466 w.6384'),
  pearl_diver: icon('d@876 h@865 y/2472c4 T@874 e@873 A@762 w.6675 c/4bbb b.3a6c9cca'),
  coral_crown: icon('R287ac8bd4d r2287b4d3b94a P/36467783 P/b7c6e6 o/287bc8 y/4bbb A@891 w.3456'),
  depth_charge: icon('h/8482c2 r@c22 Y@c21 n@895 i@884 s/456486 R/397aac y.79a9 w.5565'),
  bait_hoarder: icon('d27c7cd2d h3363a3d637 y/38b8 b/4a4c b/abab s@892 k.89 r/346385a3d4'),
  tax_collector: icon('b2371c4bb6e3d d3382b4bb6d4c c44c5b948 R/5696', 'd@aa4 y@a93 Y@a82 h/a8aa c.9899'),
  mythic_magnet: icon(magnet, 'A/7194e2 Y/794885 w.8393'),
  gilded_scale: icon('h2872c4da8d5c y3873c5988b Y/4974a5 h/5688b6 c/58a4 w.5785 Y.4b9a'),
  oddity_lens: icon('h/98dd y/a8ed', shell, 'J@882 k/868a w.77'),
  echo_lure: icon('s/83b4c7b985 s/89ac8e6c v@773 A@772 k.77 P/5336375a U/b2d4e8cb w.6586'),
};
export const baitSprites: Record<BaitId, Matrix> = {
  bloodworm: icon('R/342647a77baDdc r/432546a6889ccbdb p.4366979c k.34'),
  prism_scale: icon(scale, 'P/387bb8 l/497cba Y/5689a6 w.5574'),
  lead_sinker: icon('a@832 k@831 i7484b9ab7d4b48 s748496884a a/7659 w.7759'),
  echo_sonar: icon(sonar),
  midas_hook: icon(gold, 'P@571 Y.d4d5c5e5'),
  clone_jar: icon('h5292a453 a5494c8ccad4d38 t38c8bb5c e49b9ac5c A@691 A@aa1 w.4779b6'),
  lucky_chum: icon(pail, 'G@762 j@551 j@951 j@581 j@981 J.457696 y/49b9'),
  tide_pearl: icon(pearl, 'U/2a699bd4d C.4b7b9c'),
  turbo_reel: icon('o/267386 P/497594 y/2b7b', reel, 'r@882 Y@881'),
  leviathan_scent: icon('y63939464 V6494c7cbad4d3b37 m49c9baad5c P/4978b9 l.465686a9 w.569b A/6182b1'),
};

function capsule(shadow: string, body: string, shine: string, mark: string) {
  return icon(
    'i@886 a@875 w@754',
    shadow + '28d8b58D5c',
    body + '38c8bb9d5b',
    shine + '/496b9c n/28d8 k@882 ' + shine + '@881 w.88',
    mark,
  );
}
function rod(base: string, wrap: string, tip: string) {
  return icon(
    'n/2ec3e5',
    base + '/1db2e4 ' + base + '/2dc3',
    wrap + '.3b4a687895b3 s/e4e9',
    tip,
    'n@793 ' + base + '@792 ' + wrap + '@791 k.79 s/79acbc ' + wrap + '@bc1',
  );
}
function chart(motif: string) {
  return icon('d2371c2dd9b6d2c h3372b3cd9b6c2b c3473b4bb9a6b3a y/735967 h/345466 h/b49a', motif);
}
export const uiSprites: Record<UiSpriteId, Matrix> = {
  ui_hook: icon(hook),
  ui_bobber: icon('R/8185 y.82 a@895 w@884 r4584b5c938 p/567496 w.5665 n.8e'),
  ui_coin: icon(coin),
  ui_pearl: icon(pearl),
  ui_star: icon(star),
  ui_trophy: icon(trophy),
  ui_chum: icon(bucket, 'h48b8ac5c r@562 p@861 R@a62 s/38c8 c.4969'),
  ui_capsule_std: capsule('R', 'r', 'p', 'r@651 o@a61'),
  ui_capsule_epic: capsule('V', 'v', 'l', 'P65939687 A.a5b5'),
  ui_capsule_gold: capsule('d', 'y', 'Y', 'o456692a6b59767 w.6584'),
  ui_capsule_mythic: capsule('m', 'P', 'A', 'v@853 A/5575a3 Y.95b6'),
  ui_rod_bamboo: rod('h', 'Y', 'r@ea1'),
  ui_rod_gacha: rod('v', 'P', 'A@ea1 l@b32'),
  ui_rod_carbon: rod('i', 'U', 'u/eaec U.9585'),
  ui_rod_gold: rod('y', 'r', 'Y@ea1 y/c1b3d2'),
  ui_chart_shoreline: chart('t/39689aA9 G/666986 g/45646585'),
  ui_chart_reef: chart('r/48588884 r/788699 r/88a8a6 o.5685'),
  ui_chart_crustacean: chart('R@782 r/774546 r/97a5b6 k.6787'),
  ui_chart_deepwater: chart('B/4978a9 u/576695a6 T.5989'),
  ui_chart_bog: chart('G@681 g@981 G/4979a8 j.577795'),
  ui_chart_leviathan: chart('V@772 v/4946789aa8 P.6787'),
};
export const itemSprites = { ...lureSprites, ...baitSprites, ...uiSprites };
