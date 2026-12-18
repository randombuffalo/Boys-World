import type { EnemyKind, TowerKind } from './consts';

// Map legend (30 x 16):
//  .  grass  (walkable, buildable)
//  ,  dirt   (walkable, not buildable)
//  #  rock   (blocked)       T tree (blocked)      ~ water (blocked)
//  =  bridge (walkable, not buildable)
//  S  viking spawn (land)    B longboat landing    G goblin camp (goal)
//  F  campfire (blocked, gives light at night)

export interface Group { e: EnemyKind; n: number; gap: number; at: number; s: number }
export interface LevelDef {
  name: string;
  tip: string;
  gold: number;
  hpMult: number;
  night?: boolean;
  /** Towers you can build on this level. The last new one is announced in the intro. */
  towers: TowerKind[];
  newTower?: TowerKind;
  map: string[];
  waves: Group[][];
}

const g = (e: EnemyKind, n: number, gap: number, at = 0, s = -1): Group => ({ e, n, gap, at, s });

export const LEVELS: LevelDef[] = [
  {
    name: 'Mossy Hollow',
    tip: 'Vikings walk around anything you build. Use Junk Walls to make them take the long way past your towers!',
    gold: 150,
    hpMult: 1,
    towers: ['wall', 'spear'],
    map: [
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
      'TTTTTTT....TTTTTTTT....TTTTTTT',
      'TTTT.........TTTT.........TTTT',
      'TT.............#...........TTT',
      'TT....##.....................T',
      'T.....##..........##.........T',
      ',,,...............##.........T',
      'S,,.........................GG',
      'S,,.........................GG',
      ',,,...............##.........T',
      'T.....##..........##.........T',
      'TT....##.....................T',
      'TT.............#...........TTT',
      'TTTT.........TTTT.........TTTT',
      'TTTTTTT....TTTTTTTT....TTTTTTT',
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
    ],
    waves: [
      [g('raider', 6, 1.6)],
      [g('raider', 10, 1.2)],
      [g('raider', 8, 1.1), g('scout', 6, 0.8, 6)],
      [g('shield', 4, 2.6), g('raider', 12, 0.9, 2)],
      [g('scout', 12, 0.55), g('raider', 10, 1, 4), g('shield', 4, 2.5, 8)],
      [g('raider', 18, 0.7), g('shield', 6, 2, 4), g('scout', 8, 0.5, 12)],
    ],
  },
  {
    name: 'Forked Creek',
    tip: 'Two raiding parties, two bridges. Wall off one bridge to funnel everyone into a single killing zone... if you dare.',
    gold: 160,
    hpMult: 1.1,
    towers: ['wall', 'spear', 'rock'],
    newTower: 'rock',
    map: [
      'TTTTTTTTTTTTT~~TTTTTTTTTTTTTTT',
      'S,,......TT..~~....TTT.......T',
      'S,,..........~~..............T',
      'TT....##.....==.......##.....T',
      'TT....##.....~~.......##.....T',
      'T............~~..............T',
      'T.....T......~~.....#........T',
      'TT...........~~.............GG',
      'TT...........~~.............GG',
      'T.....T......~~.....#........T',
      'T............~~..............T',
      'TT....##.....~~.......##.....T',
      'TT....##.....==.......##.....T',
      'S,,..........~~..............T',
      'S,,......TT..~~....TTT.......T',
      'TTTTTTTTTTTTT~~TTTTTTTTTTTTTTT',
    ],
    waves: [
      [g('raider', 10, 1.1)],
      [g('scout', 12, 0.7), g('raider', 6, 1.2, 3)],
      [g('shield', 6, 2), g('raider', 10, 0.9, 1)],
      [g('berserker', 3, 3), g('raider', 12, 0.8, 2)],
      [g('berserker', 2, 4), g('shield', 6, 1.8, 1), g('raider', 10, 0.8, 4)],
      [g('scout', 20, 0.4), g('berserker', 4, 2.5, 5)],
      [g('shield', 10, 1.4), g('berserker', 3, 3, 2), g('raider', 14, 0.7, 3)],
      [g('raider', 20, 0.5), g('berserker', 6, 1.8, 6), g('shield', 6, 2, 10)],
    ],
  },
  {
    name: 'Foggy Night',
    tip: 'It is dark! Towers see less far unless they are near a campfire. Build close to the light.',
    gold: 180,
    hpMult: 1.3,
    night: true,
    towers: ['wall', 'spear', 'rock', 'fire'],
    newTower: 'fire',
    map: [
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
      'S,,....TTTT......TTTT.....TTTT',
      'S,,.......#...F.....#.......TT',
      'TT.......###........##.......T',
      'TT........#.....TT...........T',
      'TTT.............TT.....F.....T',
      'TT.....F.....##.........###..T',
      'T............##..........#...T',
      'T....###.....................T',
      'T.....#..........F......##...T',
      'TT..........TTT..........#...T',
      'TTT....##...TTT.......F......T',
      'TT.....##.............#......T',
      'TTTT.........F.....###......GG',
      'TTTTTTT.......TTTT..........GG',
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
    ],
    waves: [
      [g('raider', 12, 1)],
      [g('scout', 14, 0.6), g('raider', 8, 1, 4)],
      [g('shield', 8, 1.6), g('mead', 2, 5, 3)],
      [g('berserker', 6, 2), g('raider', 12, 0.8, 2)],
      [g('scout', 16, 0.45), g('shield', 6, 1.8, 4)],
      [g('mead', 4, 3), g('berserker', 6, 1.6, 2), g('raider', 14, 0.6, 4)],
      [g('shield', 12, 1.2), g('scout', 14, 0.5, 6)],
      [g('raider', 24, 0.45), g('berserker', 8, 1.4, 4), g('mead', 4, 3, 8), g('shield', 8, 1.5, 10)],
    ],
  },
  {
    name: 'The Fjord Shore',
    tip: 'Longboats! Vikings will land on the beach and come at you from behind. Watch the shoreline.',
    gold: 220,
    hpMult: 1.45,
    towers: ['wall', 'spear', 'rock', 'fire', 'shaman'],
    newTower: 'shaman',
    map: [
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
      'TTTT.......TTT.........TT...GG',
      'S,,.........#.......#.......GG',
      'S,,....##........##..........T',
      'TT.....##........##.....TT...T',
      'TT...........................T',
      'T......T.........T...........T',
      'T.....TT...##...TT.....##....T',
      'T...........................TT',
      'TT.......#..........#.......TT',
      'T............................T',
      'T..........BB...........BB...T',
      '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    waves: [
      [g('raider', 12, 1, 0, 0)],
      [g('raider', 8, 1, 0, 0), g('raider', 6, 0.6, 6, 1)],
      [g('scout', 12, 0.6, 0, 0), g('shield', 4, 1.2, 4, 2)],
      [g('shield', 8, 1.6, 0, 0), g('berserker', 4, 0.8, 8, 1)],
      [g('raider', 14, 0.7, 0, 0), g('mead', 2, 2, 4, 2), g('raider', 8, 0.5, 6, 2)],
      [g('berserker', 6, 1.5, 0, 0), g('scout', 10, 0.4, 5, 1), g('scout', 10, 0.4, 9, 2)],
      [g('shield', 12, 1.2, 0, 0), g('mead', 3, 3, 2, 0), g('raider', 10, 0.5, 8, 1)],
      [g('raider', 20, 0.5, 0, 0), g('berserker', 5, 0.8, 6, 1), g('berserker', 5, 0.8, 10, 2)],
      [g('shield', 10, 1, 0, 0), g('mead', 4, 2, 3, 0), g('scout', 16, 0.35, 6, 1), g('raider', 14, 0.5, 10, 2), g('berserker', 6, 1.2, 12, 0)],
    ],
  },
  {
    name: "The Jarl's Grudge",
    tip: 'Jarl Bjornbelly is coming for his "rightful" shinies. Knock him off his shield and he gets... grumpy.',
    gold: 260,
    hpMult: 1.55,
    towers: ['wall', 'spear', 'rock', 'fire', 'shaman', 'den'],
    newTower: 'den',
    map: [
      'TTTTTTTTTTTTSSTTTTTTTTTTTTTTTT',
      'TTTTT.......,,.......TTTTTTTTT',
      'TTT.....##..........##....TTTT',
      'TT......##....#.....##......TT',
      'S,......................#....T',
      'S,...T.....###...............T',
      'TT...TT.....#.........###....T',
      'T.....................#.....GG',
      'T.........##................GG',
      'TT........##.....#...........T',
      'T....##..........#.....##....T',
      'T....##......T.........##...TT',
      'TT..........TTT..............T',
      'TTT.....#..........##.......TT',
      'TTTTT...........TT......TTTTTT',
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
    ],
    waves: [
      [g('raider', 16, 0.8)],
      [g('scout', 16, 0.5), g('shield', 6, 1.6, 4)],
      [g('berserker', 8, 1.4), g('mead', 3, 3, 4)],
      [g('shield', 12, 1.1), g('raider', 16, 0.6, 3)],
      [g('scout', 24, 0.35), g('berserker', 6, 1.5, 6)],
      [g('mead', 5, 2.5), g('shield', 12, 1.0, 2), g('raider', 14, 0.6, 6)],
      [g('berserker', 12, 1.0), g('scout', 16, 0.4, 8)],
      [g('shield', 16, 0.9), g('mead', 5, 2, 4), g('berserker', 8, 1.2, 10)],
      [g('raider', 30, 0.35), g('scout', 20, 0.3, 8), g('shield', 10, 1, 12)],
      [g('raider', 10, 0.8), g('jarl', 1, 1, 8, 1), g('shield', 8, 1.4, 10), g('berserker', 8, 1.2, 16)],
    ],
  },
];
