/**
 * The single React-facing store.
 *
 * This is the contract every other module builds against, so it is defined up
 * front and deliberately kept small. The simulation stays the source of truth
 * for *rules*; this holds only what React needs to render and what the network
 * layer needs to coordinate.
 *
 * Deliberately NOT in here: the live snapshot. React re-rendering at 60Hz on
 * ball position would be miserable, so the render loop reads the snapshot from
 * `engineRef` via `useFrame` and mutates THREE objects directly. Only
 * low-frequency state (score, phase, connection) lives in the store and drives
 * re-renders.
 */

import type { EntranceInfo } from '../ui/cinema/Entrance';
import type { Pressure } from '../game/pressure';
import { create } from 'zustand';
import type {
  LineCall,
  CameraMode,
  ConnectionStatus,
  Difficulty,
  GameMode,
  PlayerProfile,
  PlayerSide,
  RallyPhase,
} from '../game/types';
import { SHIRT_COLORS } from '../game/constants';
import { DEFAULT_AVATAR, sanitizeProfile } from '../game/avatar';
import type { Avatar } from '../game/avatar';
import type { DirectoryStatus, RoomInfo } from '../net/directory';
import type { Venue } from '../game/venues';
import { EMPTY_STATS } from '../game/types';
import type { SideStats } from '../game/types';
import { isFormatId } from '../game/rules';
import type { FormatId, ShotType, Surface } from '../game/rules';

/**
 * The parts of the match the HUD and end screen show beyond the basic score.
 * Mirrored from the snapshot a few times a second, like `syncMatch`.
 */
export type MatchDetail = {
  /** What the next point can decide, for the badge and the camera. */
  pressure: Pressure | null;
  sets: [number, number];
  setScores: [number, number][];
  tiebreak: boolean;
  serveNumber: 1 | 2;
  /** Per side, 0..1, rounded so small changes do not re-render. */
  stamina: [number, number];
  stats: [SideStats, SideStats];
  surface: Surface;
  setsToWin: number;
  /** Where the shot that ended the point landed, while it can be checked. */
  call: LineCall | null;
  /** The bird's-eye check is on screen. */
  review: boolean;
};

export const EMPTY_DETAIL: MatchDetail = {
  pressure: null,
  sets: [0, 0],
  setScores: [],
  tiebreak: false,
  serveNumber: 1,
  stamina: [1, 1],
  stats: [{ ...EMPTY_STATS }, { ...EMPTY_STATS }],
  surface: 'hard',
  setsToWin: 1,
  call: null,
  review: false,
};

export type UiScreen =
  | 'menu'
  | 'profile'
  | 'customize'
  | 'vote'
  | 'lobby'
  | 'playing'
  | 'match-over'
  /** Career mode: character creator, hub, and the rewards after a match. */
  | 'creator'
  | 'career'
  | 'rewards'
  /** Story mode: the chapter screen, and a cutscene playing. */
  | 'story'
  | 'scene';

/**
 * The pages of the main menu, which is a small site of its own. They switch in
 * place rather than through the address bar: the page URL doubles as the
 * invite link (?r=CODE), so it is kept clean.
 */
export type MenuPage = 'home' | 'play' | 'players' | 'venues' | 'guide' | 'settings';

/** Career match length: short sets (the default) or full-length ones. */
export type StoryLength = 'short' | 'full';

/** How cutscenes play: spoken voices, subtitle speed, and advancing by themselves. */
export type CutsceneSettings = {
  voices: boolean;
  textSpeed: 'slow' | 'normal' | 'fast' | 'instant';
  auto: boolean;
};
export const DEFAULT_CUTSCENE: CutsceneSettings = { voices: true, textSpeed: 'normal', auto: false };

/** Volumes, 0..1. */
export type SoundSettings = { music: number; effects: number; voices: number };
export const DEFAULT_SOUND: SoundSettings = { music: 0.6, effects: 1, voices: 1 };

export type StoreState = {
  sound: SoundSettings;
  setSound: (sound: Partial<SoundSettings>) => void;
  /** The opening film and the walk-on before matches. */
  cinematics: boolean;
  /** Show the bird's-eye line check after close calls. */
  lineCheck: boolean;
  setCinematics: (on: boolean) => void;
  /** The opening film is showing. */
  opening: boolean;
  setOpening: (on: boolean) => void;
  /** The walk-on under way before a match, or null. */
  entrance: EntranceInfo | null;
  setEntrance: (info: EntranceInfo | null) => void;
  screen: UiScreen;
  /** Which page of the main menu is showing. */
  menuPage: MenuPage;
  mode: GameMode;
  difficulty: Difficulty;
  /** View preference, local to this client only. */
  cameraMode: CameraMode;
  /** Whether the chair umpire calls the score. Remembered between visits. */
  umpireVoice: boolean;

  /** This client's own profile, and which side it controls. */
  profile: PlayerProfile;
  side: PlayerSide;
  /** Both players' profiles, indexed by side. */
  profiles: [PlayerProfile, PlayerProfile];

  connection: ConnectionStatus;
  /** Room code for the invite link, when hosting. */
  roomCode: string | null;
  /** Smoothed round-trip time in ms, for the fairness delay and the HUD. */
  latencyMs: number;

  // --- Low-frequency mirror of the match, for the HUD only. ---
  /** Points in the current game (0-3 = love-40; deuce/advantage beyond). */
  scores: [number, number];
  /** Games won. */
  games: [number, number];
  phase: RallyPhase;
  /** Which side is serving, so the HUD can say whose serve it is. */
  server: PlayerSide;
  /** Set when a point ends, cleared on the next serve; drives the callout. */
  callout: string | null;
  winner: PlayerSide | null;

  /** True when the browser cannot play (no pointer, e.g. a phone). */
  unsupported: boolean;

  // --- The public room list. Session-wide: kept across menu resets. ---
  rooms: RoomInfo[];
  onlineCount: number;
  directoryStatus: DirectoryStatus;
  /** Whether this host's room is shown in the public list. */
  roomPublic: boolean;
  /** Why joining a room failed, shown on the joining screen. */
  joinError: string | null;

  /** Where the current (or next) match is played. */
  venue: Venue;
  /** Match length for quick matches and hosted rooms. Remembered between visits. */
  format: FormatId;
  /** Sets, tie-break, serve number, stamina and stats of the current match. */
  detail: MatchDetail;
  /** The shot type this player's held keys select, for the HUD. */
  shot: ShotType;
  /** The venue vote before a match. */
  vote: VoteState;
  /**
   * Quick match line-up picked in the collection: roster ids, or null for
   * your own player and the generic computer. Session-wide.
   */
  quickAs: string | null;
  quickVs: string | null;
  /** Career match length. Remembered between visits. */
  storyLength: StoryLength;
  /** Cutscene preferences. Remembered between visits. */
  cutscene: CutsceneSettings;

  setScreen: (screen: UiScreen) => void;
  setMenuPage: (menuPage: MenuPage) => void;
  setMode: (mode: GameMode) => void;
  setDifficulty: (difficulty: Difficulty) => void;
  setCameraMode: (cameraMode: CameraMode) => void;
  cycleCameraMode: () => void;
  setUmpireVoice: (on: boolean) => void;
  setLineCheck: (on: boolean) => void;
  /** Update this client's profile; it is remembered between visits. */
  setProfile: (profile: Partial<PlayerProfile>) => void;
  /** Change part of this client's look. */
  setAvatar: (avatar: Partial<Avatar>) => void;
  setProfiles: (profiles: [PlayerProfile, PlayerProfile]) => void;
  setSide: (side: PlayerSide) => void;
  setConnection: (connection: ConnectionStatus) => void;
  setRoomCode: (roomCode: string | null) => void;
  setLatency: (latencyMs: number) => void;
  setCallout: (callout: string | null) => void;
  setUnsupported: (unsupported: boolean) => void;
  setDirectory: (rooms: RoomInfo[], onlineCount: number) => void;
  setDirectoryStatus: (status: DirectoryStatus) => void;
  setRoomPublic: (roomPublic: boolean) => void;
  setJoinError: (joinError: string | null) => void;
  setVenue: (venue: Venue) => void;
  setFormat: (format: FormatId) => void;
  syncDetail: (detail: MatchDetail) => void;
  setShot: (shot: ShotType) => void;
  setVote: (vote: Partial<VoteState>) => void;
  setQuickAs: (id: string | null) => void;
  setQuickVs: (id: string | null) => void;
  setStoryLength: (length: StoryLength) => void;
  setCutscene: (settings: Partial<CutsceneSettings>) => void;
  /** Mirror the parts of the match the HUD shows. Called at most a few Hz. */
  /**
   * Update the scoreboard the moment a point or game is won, rather than on
   * the next periodic mirror, so the board changes as the umpire calls it.
   */
  setScore: (scores: [number, number], games?: [number, number]) => void;
  syncMatch: (match: {
    scores: [number, number];
    games: [number, number];
    phase: RallyPhase;
    server: PlayerSide;
    winner: PlayerSide | null;
  }) => void;
  reset: () => void;
};

/**
 * A venue vote. `solo` games (vs the computer, practice) are a vote of one:
 * the pick wins at once. Online, each side votes and the host settles it.
 */
export type VoteState = {
  mode: 'solo' | 'online';
  /** What a solo vote leads into. */
  solo: 'ai' | 'practice' | 'career' | null;
  /** Votes by side: [host or solo player, guest]. */
  votes: [Venue | null, Venue | null];
  /** When voting closes (this browser's clock), or null for no time limit. */
  deadline: number | null;
  /** The winning venue, once settled. */
  result: Venue | null;
};

const PROFILE_KEY = 'maxtennis.profile';

/** A fresh profile: the saved one if there is one, otherwise the defaults. */
const defaultProfile = (): PlayerProfile => {
  try {
    const saved = window.localStorage.getItem(PROFILE_KEY);
    // Saved data is treated like network data: checked, never trusted.
    if (saved) return sanitizeProfile(JSON.parse(saved));
  } catch {
    // Unreadable or blocked storage: fall through to the defaults.
  }
  return { name: '', color: SHIRT_COLORS[0], avatar: { ...DEFAULT_AVATAR } };
};

function saveProfile(profile: PlayerProfile): void {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Not remembered, but still applies for this visit.
  }
}

const UMPIRE_VOICE_KEY = 'maxtennis.umpireVoice';
const FORMAT_KEY = 'maxtennis.format';

function loadFormat(): FormatId {
  try {
    const saved = window.localStorage.getItem(FORMAT_KEY);
    if (isFormatId(saved)) return saved;
  } catch {
    // Blocked storage: use the default.
  }
  return 'short';
}

/** Storage can be blocked (private mode, sandboxed frames); default to on. */
function loadUmpireVoice(): boolean {
  try {
    return window.localStorage.getItem(UMPIRE_VOICE_KEY) !== 'off';
  } catch {
    return true;
  }
}

const STORY_LENGTH_KEY = 'maxtennis.storyLength';
function loadStoryLength(): StoryLength {
  try {
    return window.localStorage.getItem(STORY_LENGTH_KEY) === 'full' ? 'full' : 'short';
  } catch {
    return 'short';
  }
}

const CUTSCENE_KEY = 'maxtennis.cutscene';
function loadCutscene(): CutsceneSettings {
  try {
    const raw = JSON.parse(window.localStorage.getItem(CUTSCENE_KEY) ?? '{}') as Partial<CutsceneSettings>;
    return {
      voices: typeof raw.voices === 'boolean' ? raw.voices : DEFAULT_CUTSCENE.voices,
      textSpeed: ['slow', 'normal', 'fast', 'instant'].includes(raw.textSpeed as string)
        ? (raw.textSpeed as CutsceneSettings['textSpeed'])
        : DEFAULT_CUTSCENE.textSpeed,
      auto: typeof raw.auto === 'boolean' ? raw.auto : DEFAULT_CUTSCENE.auto,
    };
  } catch {
    return { ...DEFAULT_CUTSCENE };
  }
}

const SOUND_KEY = 'maxtennis.sound';
function loadSound(): SoundSettings {
  try {
    const raw = JSON.parse(window.localStorage.getItem(SOUND_KEY) ?? '{}') as Partial<Record<string, unknown>>;
    const read = (key: keyof SoundSettings) => {
      const v = raw[key];
      return typeof v === 'number' && v >= 0 && v <= 1 ? v : DEFAULT_SOUND[key];
    };
    return { music: read('music'), effects: read('effects'), voices: read('voices') };
  } catch {
    return { ...DEFAULT_SOUND };
  }
}

const CINEMATICS_KEY = 'maxtennis.cinematics';
function loadCinematics(): boolean {
  try {
    return window.localStorage.getItem(CINEMATICS_KEY) !== 'off';
  } catch {
    return true;
  }
}

const LINE_CHECK_KEY = 'maxtennis.lineCheck';
function loadLineCheck(): boolean {
  try {
    return window.localStorage.getItem(LINE_CHECK_KEY) !== 'off';
  } catch {
    return true;
  }
}

const OPENING_KEY = 'maxtennis.openingSeen';
/** Once per visit, and never in the way of an invite link. */
function openingDue(): boolean {
  try {
    if (!loadCinematics() || window.sessionStorage.getItem(OPENING_KEY)) return false;
    if (new URLSearchParams(window.location.search).has('r')) return false;
    return !window.matchMedia('(pointer: coarse), (prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

const initial = {
  sound: typeof window === 'undefined' ? { ...DEFAULT_SOUND } : loadSound(),
  cinematics: typeof window === 'undefined' ? true : loadCinematics(),
  lineCheck: typeof window === 'undefined' ? true : loadLineCheck(),
  opening: typeof window === 'undefined' ? false : openingDue(),
  entrance: null as EntranceInfo | null,
  screen: 'menu' as UiScreen,
  menuPage: 'home' as MenuPage,
  mode: 'menu' as GameMode,
  difficulty: 'medium' as Difficulty,
  cameraMode: 'broadcast' as CameraMode,
  umpireVoice: typeof window === 'undefined' ? true : loadUmpireVoice(),
  profile: defaultProfile(),
  side: 0 as PlayerSide,
  profiles: [defaultProfile(), defaultProfile()] as [PlayerProfile, PlayerProfile],
  connection: 'idle' as ConnectionStatus,
  roomCode: null as string | null,
  latencyMs: 0,
  scores: [0, 0] as [number, number],
  games: [0, 0] as [number, number],
  phase: 'serving' as RallyPhase,
  server: 0 as PlayerSide,
  callout: null as string | null,
  winner: null as PlayerSide | null,
  unsupported: false,
  rooms: [] as RoomInfo[],
  onlineCount: 0,
  directoryStatus: 'connecting' as DirectoryStatus,
  roomPublic: true,
  joinError: null as string | null,
  venue: 'sydney' as Venue,
  format: (typeof window === 'undefined' ? 'short' : loadFormat()) as FormatId,
  detail: EMPTY_DETAIL,
  shot: 'topspin' as ShotType,
  vote: { mode: 'solo', solo: null, votes: [null, null], deadline: null, result: null } as VoteState,
  quickAs: null as string | null,
  quickVs: null as string | null,
  storyLength: (typeof window === 'undefined' ? 'short' : loadStoryLength()) as StoryLength,
  cutscene: typeof window === 'undefined' ? { ...DEFAULT_CUTSCENE } : loadCutscene(),
};

export const useStore = create<StoreState>((set) => ({
  ...initial,

  setSound: (change) =>
    set((s) => {
      const sound = { ...s.sound, ...change };
      try {
        window.localStorage.setItem(SOUND_KEY, JSON.stringify(sound));
      } catch {
        // Not remembered, but still applies for this visit.
      }
      return { sound };
    }),
  setLineCheck: (lineCheck) => {
    try {
      window.localStorage.setItem(LINE_CHECK_KEY, lineCheck ? 'on' : 'off');
    } catch {
      // Not remembered, but still applies for this visit.
    }
    set({ lineCheck });
  },
  setCinematics: (cinematics) => {
    try {
      window.localStorage.setItem(CINEMATICS_KEY, cinematics ? 'on' : 'off');
    } catch {
      // Not remembered, but still applies for this visit.
    }
    set({ cinematics });
  },
  setOpening: (opening) => {
    try {
      window.sessionStorage.setItem(OPENING_KEY, '1');
    } catch {
      // It may show again on the next load.
    }
    set({ opening });
  },
  setEntrance: (entrance) => set({ entrance }),
  setScreen: (screen) => set({ screen }),
  setMenuPage: (menuPage) => set({ menuPage }),
  setMode: (mode) => set({ mode }),
  setDifficulty: (difficulty) => set({ difficulty }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  cycleCameraMode: () =>
    set((s) => {
      const order: CameraMode[] = ['broadcast', 'third', 'first'];
      const next = order[(order.indexOf(s.cameraMode) + 1) % order.length];
      return { cameraMode: next };
    }),
  setUmpireVoice: (umpireVoice) => {
    try {
      window.localStorage.setItem(UMPIRE_VOICE_KEY, umpireVoice ? 'on' : 'off');
    } catch {
      // Not remembered, but still applies for this visit.
    }
    set({ umpireVoice });
  },
  setProfile: (profile) =>
    set((s) => {
      const next = { ...s.profile, ...profile };
      saveProfile(next);
      return { profile: next };
    }),
  setAvatar: (avatar) =>
    set((s) => {
      const next = { ...s.profile, avatar: { ...s.profile.avatar, ...avatar } };
      saveProfile(next);
      return { profile: next };
    }),
  setProfiles: (profiles) => set({ profiles }),
  setSide: (side) => set({ side }),
  setConnection: (connection) => set({ connection }),
  setRoomCode: (roomCode) => set({ roomCode }),
  setLatency: (latencyMs) => set({ latencyMs }),
  setCallout: (callout) => set({ callout }),
  setUnsupported: (unsupported) => set({ unsupported }),
  setDirectory: (rooms, onlineCount) => set({ rooms, onlineCount }),
  setDirectoryStatus: (directoryStatus) => set({ directoryStatus }),
  setRoomPublic: (roomPublic) => set({ roomPublic }),
  setJoinError: (joinError) => set({ joinError }),
  setVenue: (venue) => set({ venue }),
  setFormat: (format) => {
    try {
      window.localStorage.setItem(FORMAT_KEY, format);
    } catch {
      // Not remembered, but still applies for this visit.
    }
    set({ format });
  },
  syncDetail: (detail) =>
    set((s) => (JSON.stringify(s.detail) === JSON.stringify(detail) ? s : { detail })),
  setShot: (shot) => set((s) => (s.shot === shot ? s : { shot })),
  setVote: (vote) => set((s) => ({ vote: { ...s.vote, ...vote } })),
  setQuickAs: (quickAs) => set({ quickAs }),
  setQuickVs: (quickVs) => set({ quickVs }),
  setStoryLength: (storyLength) => {
    try {
      window.localStorage.setItem(STORY_LENGTH_KEY, storyLength);
    } catch {
      // Not remembered, but still applies for this visit.
    }
    set({ storyLength });
  },
  setCutscene: (settings) =>
    set((s) => {
      const cutscene = { ...s.cutscene, ...settings };
      try {
        window.localStorage.setItem(CUTSCENE_KEY, JSON.stringify(cutscene));
      } catch {
        // Not remembered, but still applies for this visit.
      }
      return { cutscene };
    }),
  setScore: (scores, games) =>
    set((s) => ({
      scores: [scores[0], scores[1]],
      games: games ? [games[0], games[1]] : s.games,
    })),
  syncMatch: ({ scores, games, phase, server, winner }) =>
    set((s) => {
      // Avoid pointless re-renders: only write when something actually moved.
      if (
        s.scores[0] === scores[0] &&
        s.scores[1] === scores[1] &&
        s.games[0] === games[0] &&
        s.games[1] === games[1] &&
        s.phase === phase &&
        s.server === server &&
        s.winner === winner
      ) {
        return s;
      }
      return {
        scores: [scores[0], scores[1]],
        games: [games[0], games[1]],
        phase,
        server,
        winner,
      };
    }),
  // Keep session-wide state: the chosen difficulty, the voice preference and
  // the live room list. Leaving a match is not a reason to forget any of them.
  reset: () =>
    set((s) => ({
      ...initial,
      profile: defaultProfile(),
      difficulty: s.difficulty,
      umpireVoice: s.umpireVoice,
      sound: s.sound,
      cinematics: s.cinematics,
      lineCheck: s.lineCheck,
      opening: s.opening,
      format: s.format,
      quickAs: s.quickAs,
      quickVs: s.quickVs,
      storyLength: s.storyLength,
      cutscene: s.cutscene,
      cameraMode: s.cameraMode,
      rooms: s.rooms,
      onlineCount: s.onlineCount,
      directoryStatus: s.directoryStatus,
    })),
}));
