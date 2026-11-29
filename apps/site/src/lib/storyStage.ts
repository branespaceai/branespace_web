/** Geometry for the "modular intelligence" story on the home page. Twelve tiles (six pieces of everyday software,
 *  six parts of the AI stack) take a new arrangement in each chapter: scattered in two worlds, joined in one space,
 *  lined up as a replaceable stack, then composed into an interface.
 *  Units are percentages of the stage's width, for x and y alike, so one set of numbers scales with the container.
 *  Pure math with no imports: the component and the tests read the same numbers. */

export type StoryChapter = 'worlds' | 'space' | 'modular' | 'compose';
export type TileWorld = 'software' | 'ai';
/** How a tile presents itself: a labelled brick, a wide slot with its current choice, an icon, or a live component. */
export type TileMode = 'brick' | 'slot' | 'mini' | 'widget';

export const STORY_CHAPTERS: readonly StoryChapter[] = ['worlds', 'space', 'modular', 'compose'];
export const SOFTWARE_TILES = ['saas', 'crm', 'apps', 'databases', 'erp', 'email'] as const;
export const AI_TILES = ['models', 'agents', 'memory', 'compute', 'tools', 'mcps'] as const;
export type TileId = typeof SOFTWARE_TILES[number] | typeof AI_TILES[number];
export const TILE_IDS: readonly TileId[] = [...SOFTWARE_TILES, ...AI_TILES];

export const tileWorld = (id: TileId): TileWorld =>
  (SOFTWARE_TILES as readonly string[]).includes(id) ? 'software' : 'ai';

export interface Box { x: number; y: number; w: number; h: number; }
export interface TileBox extends Box { /** Degrees. */ r: number; mode: TileMode; }
export interface StageLayout {
  /** Stage height in the same units as its width of 100. */
  height: number;
  tiles: Record<TileId, TileBox>;
  /** The one operating space that holds the tiles from the second chapter on. */
  space: Box;
  /** The kernel line between the stack and what stays; a horizontal rule. */
  kernel: Box;
  prompt: Box;
  profiles: Box;
  captions: { software: Box; ai: Box; space: Box };
}

type Placement = Partial<Record<TileId, TileBox>>;

/** Rows of equal cells, filled left to right. */
function grid(ids: readonly TileId[], columns: number, x: number, y: number, w: number, h: number, gap: number, mode: TileMode): Placement {
  const placed: Placement = {};
  ids.forEach((id, index) => {
    placed[id] = { x: x + (index % columns) * (w + gap), y: y + Math.floor(index / columns) * (h + gap), w, h, r: 0, mode };
  });
  return placed;
}

function scattered(w: number, h: number, spots: Record<TileId, readonly [number, number, number]>): Placement {
  const placed: Placement = {};
  for (const id of TILE_IDS) {
    const [x, y, r] = spots[id];
    placed[id] = { x, y, w, h, r, mode: 'brick' };
  }
  return placed;
}

const widget = (x: number, y: number, w: number, h: number): TileBox => ({ x, y, w, h, r: 0, mode: 'widget' });

/** The two worlds interleave in the shared space: neighbours always come from the other side. */
const JOINED: readonly TileId[] = ['saas', 'models', 'crm', 'agents', 'memory', 'apps', 'tools', 'databases', 'erp', 'compute', 'email', 'mcps'];
/** The four applications that contribute a component to the composed interface. */
export const WIDGET_TILES: readonly TileId[] = ['crm', 'databases', 'email', 'agents'];
const DOCKED: readonly TileId[] = TILE_IDS.filter((id) => !WIDGET_TILES.includes(id));

interface Frame {
  height: number;
  chapters: Record<StoryChapter, { tiles: Placement; space: Box }>;
  kernel: Box;
  prompt: Box;
  profiles: Box;
  captions: StageLayout['captions'];
}

const WIDE: Frame = {
  height: 64,
  chapters: {
    worlds: {
      tiles: scattered(15.5, 11, {
        saas: [4, 6, -7], crm: [24, 3, 5], apps: [12, 21.5, 3], databases: [29.5, 19, -5], erp: [3, 38, 6], email: [22, 40, -4],
        models: [60.5, 4, 6], agents: [80, 7, -5], memory: [55.5, 21, -4], tools: [73.5, 23, 4], compute: [61, 39.5, 5], mcps: [80.5, 38, -6],
      }),
      space: { x: 11.8, y: 7, w: 76.4, h: 45.6 },
    },
    space: {
      tiles: grid(JOINED, 4, 16.3, 11.5, 15.5, 11, 1.8, 'brick'),
      space: { x: 11.8, y: 7, w: 76.4, h: 45.6 },
    },
    modular: {
      tiles: { ...grid(AI_TILES, 3, 11.6, 15, 24.4, 11, 1.8, 'slot'), ...grid(SOFTWARE_TILES, 6, 21.6, 48.6, 8, 8, 1.8, 'mini') },
      space: { x: 7.6, y: 11, w: 84.8, h: 49.6 },
    },
    compose: {
      tiles: {
        crm: widget(10.2, 15.4, 38.7, 16.4), databases: widget(51.1, 15.4, 38.7, 16.4),
        email: widget(10.2, 34, 26, 14.6), agents: widget(38.4, 34, 51.4, 14.6),
        ...grid(DOCKED, 8, 18, 51.2, 6.6, 6.6, 1.6, 'mini'),
      },
      space: { x: 7.6, y: 12.6, w: 84.8, h: 48 },
    },
  },
  kernel: { x: 11.6, y: 43.3, w: 76.8, h: 0 },
  prompt: { x: 21, y: 2.6, w: 58, h: 7 },
  profiles: { x: 20, y: 2.2, w: 60, h: 6.6 },
  captions: { software: { x: 4, y: 55.5, w: 41, h: 4 }, ai: { x: 55, y: 55.5, w: 41, h: 4 }, space: { x: 20, y: 56, w: 60, h: 4 } },
};

/** Narrow containers stack the two worlds and use three columns, so labels stay readable on a phone. */
const COMPACT: Frame = {
  height: 114,
  chapters: {
    worlds: {
      tiles: scattered(29, 15.5, {
        saas: [2, 9, -5], crm: [35, 7.5, 4], apps: [68.5, 10, -3], databases: [5.5, 28.5, 4], erp: [37.5, 30, -4], email: [69.5, 28, 5],
        models: [3, 67, 4], agents: [36, 65.5, -4], memory: [68.5, 68, 3], compute: [5.5, 86.5, -4], tools: [38, 88, 3], mcps: [69.5, 86, -5],
      }),
      space: { x: 1, y: 16.5, w: 98, h: 76.5 },
    },
    space: {
      tiles: grid(JOINED, 3, 4, 20, 29, 15.5, 2.5, 'brick'),
      space: { x: 1, y: 16.5, w: 98, h: 76.5 },
    },
    modular: {
      tiles: { ...grid(AI_TILES, 2, 4, 20, 44.75, 15, 2.5, 'slot'), ...grid(SOFTWARE_TILES, 6, 4.5, 84, 13, 13, 2.6, 'mini') },
      space: { x: 1, y: 16.5, w: 98, h: 84 },
    },
    compose: {
      tiles: {
        crm: widget(4, 20, 92, 20), databases: widget(4, 42.5, 92, 20),
        email: widget(4, 65, 44.75, 17), agents: widget(51.25, 65, 44.75, 17),
        ...grid(DOCKED, 8, 4, 86.5, 10, 10, 1.7, 'mini'),
      },
      space: { x: 1, y: 16.5, w: 98, h: 84 },
    },
  },
  kernel: { x: 4, y: 76.5, w: 92, h: 0 },
  prompt: { x: 4, y: 2.5, w: 92, h: 10.5 },
  profiles: { x: 2, y: 2.5, w: 96, h: 10.5 },
  captions: { software: { x: 4, y: 0.5, w: 92, h: 6 }, ai: { x: 4, y: 105.5, w: 92, h: 6 }, space: { x: 4, y: 96, w: 92, h: 6 } },
};

export function stageLayout(chapter: StoryChapter, compact = false): StageLayout {
  const frame = compact ? COMPACT : WIDE;
  const scene = frame.chapters[chapter];
  return {
    height: frame.height,
    tiles: scene.tiles as Record<TileId, TileBox>,
    space: scene.space,
    kernel: frame.kernel,
    prompt: frame.prompt,
    profiles: frame.profiles,
    captions: frame.captions,
  };
}

/** The point-to-point integrations people attempt between the two worlds today. Each pair is chosen to cross
 *  the others, so the picture reads as a tangle. */
const ATTEMPTS: readonly (readonly [TileId, TileId])[] = [
  ['saas', 'tools'], ['crm', 'compute'], ['apps', 'models'], ['databases', 'mcps'], ['erp', 'agents'], ['email', 'memory'],
];

const centre = (box: Box): [number, number] => [box.x + box.w / 2, box.y + box.h / 2];
const fixed = (value: number) => value.toFixed(1);

/** One SVG path per attempted integration, in stage units. Tiles are drawn above the paths and hide their ends. */
export function tanglePaths(compact = false): string[] {
  const tiles = stageLayout('worlds', compact).tiles;
  return ATTEMPTS.map(([from, to], index) => {
    const [ax, ay] = centre(tiles[from]), [bx, by] = centre(tiles[to]);
    // Alternate the sag so neighbouring curves bow in opposite directions.
    const sag = (index % 2 ? -1 : 1) * (compact ? 22 : 9);
    const c1x = compact ? ax + sag : ax + 20, c1y = compact ? ay + 22 : ay + sag;
    const c2x = compact ? bx - sag : bx - 20, c2y = compact ? by - 22 : by - sag;
    return `M${fixed(ax)} ${fixed(ay)}C${fixed(c1x)} ${fixed(c1y)} ${fixed(c2x)} ${fixed(c2y)} ${fixed(bx)} ${fixed(by)}`;
  });
}

export interface Link { x1: number; y1: number; x2: number; y2: number; }

/** Once joined, neighbours are linked along every row and column of the grid. Tiles cover the lines, so only the
 *  short stretch between two neighbours shows. */
export function spaceLinks(compact = false): Link[] {
  const centres = Object.values(stageLayout('space', compact).tiles).map(centre);
  const unique = (values: number[]) => [...new Set(values.map((value) => Number(value.toFixed(2))))].sort((a, b) => a - b);
  const xs = unique(centres.map(([x]) => x)), ys = unique(centres.map(([, y]) => y));
  const first = <T>(list: T[]) => list[0]!, last = <T>(list: T[]) => list[list.length - 1]!;
  return [
    ...ys.map((y) => ({ x1: first(xs), y1: y, x2: last(xs), y2: y })),
    ...xs.map((x) => ({ x1: x, y1: first(ys), x2: x, y2: last(ys) })),
  ];
}

export type RunsOn = 'local' | 'remote';
export type StoryProfile = 'local' | 'remote' | 'combined';
export const STORY_PROFILES: readonly StoryProfile[] = ['local', 'remote', 'combined'];

/** Where each part of the stack runs under a profile. The combined profile mixes both, part by part. */
const COMBINED: Record<typeof AI_TILES[number], RunsOn> = {
  models: 'remote', agents: 'local', memory: 'local', compute: 'remote', tools: 'local', mcps: 'remote',
};

export function runsOn(profile: StoryProfile, id: typeof AI_TILES[number]): RunsOn {
  return profile === 'combined' ? COMBINED[id] : profile;
}
