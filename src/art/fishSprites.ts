import type { FishSpeciesId } from '../types/game';
import { brush, type Matrix } from './palette.ts';

// All swimmers face left. Move the tail roots independently of the faces.
function paint(frame: 0 | 1): Record<FishSpeciesId, Matrix> {
  const wag = frame ? 2 : 0;
  function fish(
    draw: (b: ReturnType<typeof brush>, eye: (x: number, y: number, iris?: string) => void) => void,
  ) {
    const b = brush(24);
    draw(b, (x, y, iris = 'c') => {
      b.oval(iris, x, y, 2);
      b.poly('k', x - 1, y - 1, x + 1, y - 1, x + 1, y + 1, x - 1, y + 1);
      b.dot(iris, x + 1, y + 1);
      b.dot('w', x - 1, y - 1);
    });
    return b.finish();
  }
  function fork(b: ReturnType<typeof brush>, color: string, light: string, top = 6, bottom = 18) {
    const tip = 22 - frame;
    b.poly(color, 15, 12, tip, top + wag, 20 - frame, 12 + frame, tip, bottom + wag, 16, 14);
    b.line(light, 17, 12, tip, top + wag);
    b.line(light, 18, 14, tip - 1, bottom - 1 + wag);
  }
  return {
    bass: fish((b, eye) => {
      fork(b, 'G', 'j', 7, 16);
      b.poly('G', 7, 8, 9, 4, 10, 6, 13, 4, 16, 9, 17, 7, 18, 11);
      b.poly('g', 1, 12, 6, 8, 12, 7, 18, 11, 18, 14, 10, 17, 4, 16, 2, 15);
      b.poly('j', 2, 12, 7, 9, 13, 9, 16, 11, 9, 13);
      b.line('G', 7, 12, 10, 12, 11, 13, 17, 12);
      b.poly('c', 3, 15, 8, 14, 16, 14, 10, 17, 5, 16);
      b.poly('T', 8, 13, 13, 14 + frame, 11, 16 + frame, 9, 15);
      b.line('k', 1, 13, 4, 14, 5, 13);
      b.dot('J', 8, 9, 10, 8, 12, 10, 14, 10);
      eye(5, 11);
    }),
    emerald_perch: fish((b, eye) => {
      fork(b, 'o', 'Y');
      b.poly('g', 6, 8, 7, 3, 9, 6, 11, 2, 12, 6, 15, 4, 17, 10);
      b.line('J', 8, 7, 11, 3, 11, 7);
      b.oval('G', 10, 12, 8, 5);
      b.oval('j', 9, 11, 7, 4);
      b.poly('J', 3, 14, 9, 13, 16, 13, 12, 16, 5, 16);
      for (const x of [8, 11, 14]) b.poly('G', x, 8, x + 1, 9, x, 12 - (x % 2));
      b.poly('o', 9, 14, 14, 15 + frame, 11, 19 + frame);
      b.line('y', 10, 15, 12, 17 + frame);
      b.line('G', 2, 13, 4, 13);
      eye(5, 11, 'Y');
    }),
    crimson_koi: fish((b, eye) => {
      b.poly('r', 14, 10, 16, 6, 21, 3 + wag, 19, 7 + wag, 22, 10 + wag, 16, 13);
      b.line('Y', 16, 9, 19, 5 + wag);
      b.poly('o', 6, 11, 9, 6, 15, 4, 12, 8);
      b.poly('p', 2, 14, 6, 9, 12, 7, 18, 9, 16, 14, 10, 18, 4, 18);
      b.oval('c', 9, 12, 6, 4);
      b.oval('r', 6, 12, 4, 2);
      b.oval('r', 12, 10, 2, 3);
      b.poly('r', 8, 15, 13, 14, 18, 17 + frame, 14, 17, 12, 20 + frame);
      b.line('Y', 10, 15, 14, 16 + frame);
      b.line('d', 3, 16, 1, 19, 3, 20);
      b.dot('w', 6, 10, 7, 10, 9, 9, 14, 9, 8, 14);
      eye(5, 13, 'y');
    }),
    sunfish: fish((b, eye) => {
      b.poly('B', 10, 8, 14, 1, 16, 3, 16, 12, 15, 21, 12, 22, 10, 16);
      b.poly('o', 14, 9, 20, 8 + wag, 19, 12, 20, 16 + wag, 14, 15);
      b.oval('t', 10, 12, 7, 6);
      b.oval('e', 9, 11, 6, 5);
      b.oval('y', 9, 14, 5, 3);
      b.oval('o', 10, 15, 3, 2);
      b.oval('n', 10, 10, 1, 2);
      b.line('C', 5, 8, 8, 7, 11, 7);
      b.poly('u', 11, 12, 15, 11 + frame, 14, 14 + frame);
      eye(6, 11);
    }),
    harbor_carp: fish((b, eye) => {
      fork(b, 'd', 'o', 8, 17);
      b.poly('d', 5, 10, 9, 5, 17, 9, 18, 12);
      b.oval('d', 10, 13, 8, 5);
      b.oval('h', 10, 12, 7, 4);
      b.poly('y', 3, 14, 8, 9, 14, 10, 16, 13, 9, 16);
      for (const x of [9, 12, 15]) b.line('d', x - 1, 11, x, 12, x + 1, 11);
      b.line('c', 7, 9, 10, 9);
      b.line('b', 2, 15, 1, 18, 3, 19);
      b.line('b', 5, 15, 6, 19, 8, 20);
      b.poly('R', 9, 14, 14, 14, 12, 18 + frame);
      eye(5, 12);
    }),
    silver_trout: fish((b, eye) => {
      fork(b, 's', 'C', 8, 15);
      b.poly('i', 8, 10, 11, 6, 14, 10);
      b.poly('s', 1, 12, 6, 9, 13, 9, 18, 11, 18, 14, 7, 16, 2, 14);
      b.poly('a', 2, 12, 9, 10, 17, 12, 14, 14, 6, 15);
      b.line('P', 6, 13, 16, 12);
      b.line('w', 4, 14, 9, 15, 15, 14);
      b.dot('n', 7, 10, 9, 11, 11, 10, 13, 11, 15, 10, 12, 13, 19, 11);
      b.line('i', 8, 14, 11, 17 + frame, 11, 15);
      eye(4, 12);
    }),
    striped_reef_bass: fish((b, eye) => {
      fork(b, 'R', 'o', 5, 17);
      b.poly('o', 6, 9, 10, 3, 11, 6, 15, 4, 17, 10);
      b.oval('T', 10, 12, 8, 5);
      b.oval('e', 10, 11, 7, 4);
      for (const x of [8, 12, 16]) {
        b.poly('o', x, 8, x + 1, 9, x, 14, x - 2, 13);
        b.line('Y', x, 8, x - 1, 11);
      }
      b.line('C', 4, 15, 9, 16, 14, 15);
      b.poly('B', 8, 13, 14, 14 + frame, 11, 17 + frame);
      b.line('A', 9, 14, 12, 15 + frame);
      b.line('n', 2, 13, 4, 14);
      eye(5, 11, 'Y');
    }),
    clown_tang: fish((b, eye) => {
      fork(b, 'y', 'c', 9, 15);
      b.oval('R', 10, 12, 7, 7);
      b.oval('o', 10, 12, 7, 6);
      for (const x of [7, 12]) {
        b.poly('k', x, 6, x + 2, 6, x + 1, 12, x + 2, 17, x, 17, x - 2, 12);
        b.line('w', x + 1, 6, x - 1, 12, x + 1, 17);
        b.line('c', x, 7, x - 1, 11, x, 16);
      }
      b.poly('r', 9, 12, 13, 13 + frame, 10, 15);
      b.dot('Y', 5, 9, 11, 7, 15, 10);
      eye(4, 12);
    }),
    lionfish: fish((b, eye) => {
      fork(b, 'r', 'p', 6, 16);
      for (let i = 0; i < 5; i++) {
        b.line('R', 6 + i * 2, 10, 5 + i * 3, 2 + (i % 2) * 2);
        b.dot('c', 5 + i * 3, 2 + (i % 2) * 2);
      }
      b.oval('o', 10, 12, 7, 4);
      for (let x = 7; x <= 15; x += 3) b.line('c', x, 9, x - 2, 13, x, 15);
      b.poly('R', 8, 12, 20, 16, 16, 16, 18, 20, 13, 18, 12, 21, 10, 17, 7, 19 + frame);
      b.line('p', 9, 13, 16, 18);
      b.line('c', 9, 14, 11, 19);
      b.line('o', 11, 13, 18, 15);
      b.line('r', 4, 10, 2, 6);
      eye(4, 12, 'Y');
    }),
    parrotfish: fish((b, eye) => {
      fork(b, 'v', 'P', 7, 16);
      b.poly('P', 5, 9, 9, 5, 15, 6, 18, 11);
      b.oval('B', 10, 12, 8, 5);
      b.oval('e', 10, 11, 7, 4);
      b.oval('j', 6, 12, 4, 3);
      b.poly('c', 1, 12, 3, 11, 4, 13, 2, 15);
      b.line('k', 1, 13, 3, 13);
      for (const x of [10, 13, 16]) b.line('u', x - 1, 9, x, 11, x + 1, 10);
      b.poly('P', 8, 13, 14, 12 + frame, 12, 15 + frame);
      b.line('l', 6, 16, 11, 16);
      eye(6, 10, 'p');
    }),
    volt_eel: fish((b, eye) => {
      b.poly(
        'B',
        2,
        9,
        6,
        6,
        10,
        7,
        15,
        15,
        18,
        15,
        20,
        8,
        22,
        6 + wag,
        21,
        16,
        17,
        19,
        13,
        18,
        7,
        11,
        2,
        12,
      );
      b.line('U', 3, 8, 8, 7, 15, 16, 18, 16, 21, 9 + wag);
      b.line('Y', 6, 10, 10, 10, 9, 12, 13, 13, 12, 15, 16, 18, 19, 17);
      b.line('Y', 14, 2, 12, 5, 15, 5, 13, 8);
      eye(4, 9, 'Y');
    }),
    tiger_shrimp: fish((b, eye) => {
      b.line('o', 6, 9, 3, 5, 2, 2, 9, 3, 12, 5);
      b.line('p', 6, 9, 1, 6);
      b.poly('R', 14, 16, 10, 15 + frame, 7, 18 + wag, 11, 18, 10, 21, 16, 19);
      b.poly('r', 2, 9, 11, 5, 17, 6, 21, 10, 20, 15, 16, 19, 13, 16, 16, 13, 13, 10, 6, 13);
      b.line('o', 4, 9, 12, 6, 17, 7, 20, 11, 19, 14, 16, 17);
      b.line('Y', 6, 8, 12, 6, 16, 7);
      for (const x of [7, 10, 13]) b.line('p', x, 11, x - 2, 14 + frame);
      b.line('b', 11, 6, 12, 10);
      b.line('b', 16, 7, 14, 10);
      b.line('b', 20, 10, 16, 12);
      b.line('b', 19, 15, 16, 14);
      b.dot('w', 9, 7, 10, 7, 18, 9, 19, 12, 16, 16);
      eye(6, 10);
    }),
    king_crab: fish((b, eye) => {
      for (const side of [-1, 1]) {
        const x = (v: number) => (side === 1 ? v : 23 - v);
        for (let j = 0; j < 3; j++)
          b.line('R', x(8), 13 + j, x(3 + j), 12 + j * 2, x(1 + j), 16 + j * 2 + frame);
        b.line('o', x(7), 13, x(4), 9);
        b.poly('r', x(2), 3 + frame, x(4), 7, x(7), 5 + frame, x(7), 9, x(4), 11, x(1), 9, x(1), 5);
        b.line('p', x(2), 5 + frame, x(2), 8, x(4), 9);
      }
      b.oval('R', 11, 14, 6, 4);
      b.oval('r', 11, 13, 6, 3);
      b.line('o', 6, 13, 9, 11, 14, 11, 17, 13);
      b.line('k', 10, 14, 11, 15, 13, 14);
      b.dot('c', 7, 13, 15, 13);
      eye(9, 10);
      eye(14, 10);
    }),
    opal_lobster: fish((b, eye) => {
      b.line('l', 7, 11, 5, 4, 1, 2);
      b.line('U', 8, 11, 10, 4, 15, 2);
      b.poly('v', 15, 13, 21, 10 + wag, 20, 14, 22, 17 + wag, 17, 17);
      b.oval('B', 12, 13, 6, 3);
      for (const x of [11, 14, 17]) b.line('A', x - 1, 10, x, 13, x - 1, 16);
      for (const x of [8, 11, 14]) b.line('v', x, 15, x - 1, 18 + frame, x + 1, 20);
      b.oval('u', 8, 12, 3, 3);
      for (const y of [7, 16]) {
        b.poly('v', 1, y, 4, y + 1, 6, y - 1, 7, y + 2, 4, y + 4, 1, y + 3);
        b.line('l', 2, y + 1, 3, y + 3, 6, y + 2);
        b.dot('w', 2, y + 2);
      }
      eye(7, 10, 'A');
    }),
    mantis_prawn: fish((b, eye) => {
      b.poly('g', 5, 10, 9, 5, 15, 6, 19, 10, 18, 17, 21, 18 + wag, 17, 21, 13, 18, 15, 14, 12, 10, 8, 14);
      for (let i = 0; i < 4; i++) b.line(['J', 'o', 'A', 'P'][i], 10 + 3 * i, 6 + i * 2, 11 + i, 10 + i * 2);
      b.line('C', 5, 10, 3, 5);
      b.line('A', 8, 10, 9, 4);
      eye(3, 5, 'P');
      eye(9, 4, 'U');
      b.line('e', 9, 12, 9, 17, 4, 16);
      b.oval('R', 4, 15 - frame, 2, 3);
      b.oval('o', 4, 14 - frame, 2);
      b.dot('Y', 3, 13 - frame, 4, 13 - frame);
      b.line('j', 13, 13, 10, 19, 7, 20);
    }),
    abyssal_nautilus: fish((b, eye) => {
      b.oval('m', 14, 10, 7, 7);
      b.oval('p', 14, 10, 6, 6);
      b.line(
        'R',
        8,
        10,
        10,
        6,
        14,
        4,
        18,
        6,
        20,
        10,
        18,
        14,
        14,
        15,
        11,
        13,
        10,
        10,
        13,
        7,
        16,
        7,
        18,
        10,
        16,
        12,
        14,
        12,
        13,
        10,
        15,
        9,
      );
      b.line('c', 10, 8, 13, 5, 16, 6);
      b.line('w', 13, 8, 16, 8);
      b.oval('v', 7, 15, 4, 3);
      for (let i = 0; i < 3; i++)
        b.line('l', 7 + i * 2, 16, 3 + i * 3, 18 + i, 1 + i * 3, 16 + i * 2 + frame);
      eye(6, 14, 'A');
    }),
    lantern_angler: fish((b, eye) => {
      fork(b, 'V', 'v', 9, 17);
      b.line('t', 11, 10, 12, 5, 9, 2, 5, 2, 3, 5);
      b.oval('A', 3, 6, 2);
      b.oval('w', 3, 6, 1);
      b.oval('V', 11, 14, 7, 6);
      b.oval('i', 10, 13, 6, 5);
      b.poly('k', 2, 12, 8, 13, 11, 17, 7, 19, 1, 19, 5, 17);
      b.line('P', 2, 12, 8, 13, 11, 17, 8, 20, 1, 19);
      for (const x of [4, 6, 8]) b.line('c', x, 18, x + 1, 16 + (x % 3));
      b.dot('w', 5, 13, 6, 14, 8, 14);
      b.poly('v', 13, 14, 17, 13 + frame, 16, 17 + frame);
      eye(9, 11, 'Y');
    }),
    swordfish: fish((b) => {
      fork(b, 'B', 'U', 4, 18);
      b.poly('B', 10, 11, 14, 4, 15, 9, 18, 12);
      b.poly('u', 6, 12, 11, 9, 18, 12, 13, 15, 8, 14);
      b.line('C', 1, 11, 9, 12, 14, 10, 17, 12);
      b.line('a', 6, 13, 12, 14, 17, 13);
      b.poly('B', 11, 13, 16, 18 + frame, 14, 14);
      b.dot('k', 9, 11, 10, 11);
      b.dot('w', 9, 10, 12, 10);
    }),
    coelacanth: fish((b, eye) => {
      b.poly('i', 15, 10, 20, 7 + wag, 20, 11, 22, 12 + frame, 20, 14, 20, 17 + wag, 15, 14);
      b.poly('B', 6, 9, 8, 4, 11, 5, 12, 9, 16, 6, 17, 11);
      b.oval('n', 9, 12, 8, 5);
      b.oval('B', 9, 11, 7, 3);
      for (const x of [8, 11, 14]) {
        b.dot('U', x, 10, x + 1, 12, x - 1, 13);
        b.line('i', x, 15, x + 2, 18 + frame, x, 19 + frame, x - 1, 17);
      }
      b.line('s', 1, 14, 5, 15, 6, 13);
      b.line('s', 17, 12, 21, 12 + frame);
      eye(4, 11, 'U');
    }),
    oarfish: fish((b, eye) => {
      for (let x = 3; x <= 8; x += 2) b.line('r', x, 8, x + 1, 4, x + 4, 2);
      for (let i = 0; i < 4; i++)
        b.line(
          ['r', 'w', 'a', 's'][i],
          2,
          8 + i,
          7,
          7 + i,
          12,
          14 + i,
          16,
          16 + i,
          20,
          14 + i,
          22,
          7 + i + wag,
        );
      b.line('r', 6, 10, 4, 15, 6, 19 + frame);
      b.dot('i', 9, 12, 11, 14, 13, 16, 16, 18, 19, 16);
      eye(4, 9);
    }),
    ghost_shark: fish((b, eye) => {
      b.poly('s', 15, 12, 22, 4 + wag, 20, 12, 22, 17 + wag, 17, 14);
      b.poly('s', 6, 10, 12, 3, 13, 9, 18, 12, 16, 15, 6, 17, 1, 14, 3, 11);
      b.line('C', 2, 13, 7, 10, 11, 9, 17, 12);
      b.poly('a', 2, 14, 11, 13, 16, 14, 7, 16);
      b.poly('T', 9, 13, 14, 20 + frame, 13, 14);
      b.line('n', 2, 15, 5, 14, 6, 15);
      b.dot('w', 4, 15, 6, 16);
      b.line('i', 8, 11, 8, 13);
      b.line('i', 10, 11, 10, 12);
      eye(5, 12, 'A');
    }),
    choogfish: fish((b, eye) => {
      fork(b, 'v', 'l', 8, 17);
      b.poly('v', 6, 8, 6, 3, 9, 5, 12, 1, 13, 5, 16, 4, 15, 9);
      b.line('l', 8, 6, 12, 2, 12, 5);
      b.oval('V', 10, 13, 8, 7);
      b.oval('t', 10, 12, 8, 6);
      b.oval('e', 9, 11, 7, 5);
      b.oval('A', 8, 14, 6, 4);
      b.oval('v', 15, 10, 2);
      b.dot('V', 12, 8, 14, 12, 16, 14, 12, 14, 17, 11);
      b.oval('y', 8, 7, 1);
      b.dot('w', 8, 6, 5, 7, 11, 7);
      eye(5, 10);
      eye(10, 10);
      b.oval('m', 7, 15, 4, 2);
      b.oval('k', 7, 14, 3, 2);
      b.line('P', 6, 16, 8, 15, 9, 16);
      b.dot('w', 6, 13, 9, 13);
      b.poly('G', 3, 17, 9, 19, 15, 16, 18, 18, 22, 16 + wag, 20, 20, 22, 22, 15, 20, 11, 21, 6, 20);
      b.line('j', 4, 17, 9, 19, 15, 17, 18, 19, 21, 17 + wag);
      b.oval('g', 15, 18, 2);
      b.dot('J', 14, 17, 15, 17);
    }),
    mudskipper: fish((b, eye) => {
      b.poly('h', 7, 11, 10, 4, 14, 10, 16, 7, 18, 13);
      b.poly('d', 2, 12, 6, 9, 18, 13, 22, 10 + wag, 21, 15 + wag, 12, 16, 5, 16);
      b.line('p', 2, 14, 6, 16, 17, 15);
      b.oval('h', 6, 12, 4, 2);
      b.line('b', 2, 13, 5, 14, 8, 13);
      b.line('o', 9, 14, 12, 18 + frame, 9, 19 + frame);
      b.dot('A', 11, 11, 13, 13, 16, 13, 18, 14, 10, 13);
      eye(4, 9);
      eye(8, 8);
    }),
    frogfish: fish((b, eye) => {
      b.line('h', 9, 7, 6, 3, 3, 4);
      b.oval('r', 3, 5, 1);
      b.poly('o', 14, 10, 21, 8 + wag, 20, 16 + wag, 14, 14);
      b.oval('o', 10, 13, 7, 6);
      b.oval('y', 9, 12, 6, 5);
      b.oval('R', 13, 10, 1);
      b.oval('r', 11, 14, 1);
      b.line('b', 2, 15, 4, 13, 7, 14);
      b.line('c', 2, 16, 5, 15, 7, 16);
      for (const x of [6, 14]) b.line('h', x, 16, x + 1, 20 - frame, x - 2, 20 - frame);
      b.dot('c', 9, 9, 10, 10, 14, 13, 15, 15);
      eye(6, 10, 'j');
    }),
    glass_catfish: fish((b, eye) => {
      fork(b, 't', 'A', 8, 16);
      b.poly('T', 3, 12, 7, 9, 16, 11, 18, 13, 10, 16, 5, 15);
      b.line('C', 4, 11, 8, 9, 16, 11);
      for (let x = 8; x < 16; x += 2) b.line('U', x, 11, x + 1, 14);
      b.line('w', 6, 12, 17, 12);
      b.line('A', 4, 13, 1, 16, 2, 20 + frame);
      b.line('U', 5, 14, 6, 17, 10, 19 + frame);
      eye(4, 12, 'C');
    }),
    barreleye: fish((b) => {
      fork(b, 'n', 't', 9, 16);
      b.oval('n', 10, 14, 8, 4);
      b.oval('t', 8, 10, 6, 5);
      b.oval('T', 8, 11, 5, 4);
      b.line('C', 3, 9, 6, 6, 10, 6, 13, 9);
      for (const x of [6, 10]) {
        b.oval('g', x, 11, 1, 3);
        b.oval('J', x, 9, 1);
        b.dot('k', x, 8);
      }
      b.line('n', 2, 14, 11, 14, 14, 12);
      b.dot('w', 3, 13, 5, 7);
      b.line('e', 11, 15, 15, 17 + frame);
    }),
    sun_koi: fish((b, eye) => {
      b.oval('o', 12, 10, 8);
      b.oval('Y', 12, 10, 7);
      b.oval('.', 12, 10, 6);
      b.poly('r', 13, 13, 18, 8, 20, 2 + wag, 22, 7 + wag, 20, 13, 22, 16 + wag, 16, 15);
      b.line('y', 16, 13, 20, 9, 21, 5 + wag);
      b.poly('o', 2, 14, 8, 8, 11, 5, 11, 9, 16, 7, 15, 10, 18, 12, 13, 17, 5, 18);
      b.oval('Y', 9, 13, 6, 3);
      b.oval('c', 7, 14, 4, 3);
      b.oval('r', 7, 11, 2, 1);
      b.poly('r', 9, 14, 14, 14, 19, 19 + frame, 13, 18, 11, 21);
      b.line('Y', 10, 15, 16, 18 + frame);
      b.line('y', 3, 15, 1, 19, 4, 21);
      b.dot('w', 8, 12, 12, 11, 14, 12);
      eye(5, 13, 'y');
    }),
    void_whale: fish((b, eye) => {
      b.poly('V', 13, 12, 18, 10, 17, 5 + wag, 20, 7 + wag, 22, 4 + wag, 21, 11, 16, 16);
      b.oval('n', 9, 13, 8, 6);
      b.oval('V', 8, 12, 7, 4);
      b.poly('v', 1, 14, 6, 16, 15, 15, 12, 18, 5, 18);
      b.line('l', 2, 15, 7, 17, 13, 16);
      b.poly('i', 10, 14, 17, 18 + frame, 13, 19 + frame);
      b.line('P', 5, 6, 7, 4, 9, 6, 12, 3);
      b.dot('w', 5, 10, 11, 10, 12, 11, 13, 10, 12, 9, 15, 12, 17, 11, 9, 8);
      eye(5, 13, 'P');
    }),
    prismatic_kraken: fish((b, eye) => {
      for (let i = 0; i < 6; i++) {
        const x = 2 + i * 4,
          dy = ((i + frame) % 2) * 3;
        b.line('V', 9 + i, 12, x, 16 + dy, x - 1, 21 - dy, x - 2, 19 - dy);
        b.line(['P', 'u', 'A', 'y', 'v', 'P'][i], 8 + i, 12, x - 1, 16 + dy, x - 2, 20 - dy);
      }
      b.oval('V', 11, 9, 7, 6);
      b.poly('v', 4, 8, 9, 2, 14, 2, 18, 9, 12, 13);
      b.line('l', 6, 7, 10, 3, 14, 3);
      b.line('P', 11, 3, 8, 7, 11, 9, 14, 7, 11, 3);
      b.oval('A', 11, 6, 1);
      eye(7, 10, 'Y');
      eye(15, 10, 'Y');
      b.line('k', 5, 8, 9, 10);
      b.line('k', 17, 8, 13, 10);
      b.poly('o', 10, 12, 12, 12, 11, 15);
    }),
    astral_sturgeon: fish((b, eye) => {
      fork(b, 'V', 'l', 3, 15);
      b.poly('B', 1, 14, 7, 10, 13, 8, 16, 4, 16, 10, 19, 12, 11, 16, 5, 16);
      b.line('U', 2, 14, 9, 11, 16, 10);
      b.line('l', 4, 15, 10, 15, 17, 13);
      for (const x of [7, 10, 13, 16]) {
        const y = 12 - Math.floor(x / 4);
        b.poly('y', x - 1, y, x, y - 2, x + 1, y);
        b.dot('w', x, y - 1);
      }
      b.line('y', 4, 16, 3, 19);
      b.line('y', 6, 16, 5, 18);
      b.poly('v', 10, 14, 15, 19 + frame, 14, 14);
      b.dot('w', 12, 12, 14, 13, 16, 12, 6, 5, 5, 6, 7, 6, 6, 7);
      eye(6, 13, 'l');
    }),
  };
}
const still = paint(0),
  swimming = paint(1);
export const fishSprites = Object.fromEntries(
  (Object.keys(still) as FishSpeciesId[]).map((id) => [id, [still[id], swimming[id]]]),
) as Record<FishSpeciesId, [Matrix, Matrix]>;
