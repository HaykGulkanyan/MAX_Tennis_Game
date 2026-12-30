/**
 * Application shell: owns the match lifecycle and the network wiring.
 *
 * Everything stateful and long-lived (the engine, the input controller, the
 * peer connection) lives in refs rather than React state, because none of it
 * should trigger a re-render. React here is only responsible for which screen
 * is showing.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';

import { GameScene, initialCameraPosition, CAMERA_FOV } from './scene/GameScene';
import {
  Hud,
  LobbyScreen,
  MatchOverScreen,
  ProfileScreen,
  UnsupportedScreen,
} from './ui/Screens';
import { Engine } from './game/engine';
import { createAi } from './game/ai';
import { createInputController } from './game/input';
import type { InputController } from './game/input';
import {
  initAudio,
  playBounce,
  playHit,
  playNet,
  playScore,
  playUiClick,
  playHeartbeat,
  setVolumes,
  playWin,
  playLose,
  playCrowdCheer,
  startCrowdMurmur,
  stopCrowdMurmur,
} from './audio/sfx';
import {
  announceFault,
  announceGame,
  announceLet,
  announceMatch,
  announcePoint,
  announceSet,
  hushUmpire,
  setUmpireVoice,
} from './audio/umpire';
import type { CallReason } from './audio/umpire';
import { setMusic } from './audio/music';
import { setVoiceVolume } from './audio/voices';
import { emitFx, reducedMotion } from './scene/fx';
import { walkOn } from './scene/director';
import { Opening } from './ui/cinema/Opening';
import { Entrance } from './ui/cinema/Entrance';
import { MatchLoading } from './ui/cinema/MatchLoading';
import { ReadySignal } from './scene/ReadySignal';
import type { EntranceInfo } from './ui/cinema/Entrance';
import './ui/cinema/cinema.css';
import './ui/saves.css';
import { PauseMenu } from './ui/PauseMenu';
import { careerKey, useMatchSaves } from './state/matchSave';
import type { SavedKind } from './state/matchSave';
import { defaultConfig, FORMATS, SURFACE_INFO, VENUE_SURFACE } from './game/rules';
import type { MatchConfig } from './game/rules';
import { PERFECT_QUALITY, skipReview, startReview } from './game/simulation';
import { MATCH } from './game/constants';
import { cheer, resetCrowd } from './scene/crowdMood';
import { COMPUTER_AVATAR, WALL_AVATAR, sanitizeProfile } from './game/avatar';
import { isVenue, settleVote, VENUE_INFO } from './game/venues';
import type { Venue } from './game/venues';
import { VoteScreen } from './ui/VoteScreen';
import { LandingScreen } from './ui/LandingScreen';
import {
  inviteUrlFor,
  joinRoom,
  roomCodeFromUrl,
  startHost,
} from './net/peer';
import type { GuestHandle, HostHandle } from './net/peer';
import { connectDirectory } from './net/directory';
import type { DirectoryHandle } from './net/directory';
import { useStore } from './state/store';
import type { UiScreen } from './state/store';
import { CustomizeScreen } from './ui/CustomizeScreen';
import { CreatorScreen } from './ui/career/CreatorScreen';
import { CareerHub } from './ui/career/CareerHub';
import { RewardsScreen } from './ui/career/RewardsScreen';
import { PortraitStudio } from './ui/portraits';
import { Cutscene } from './ui/story/Cutscene';
import { StoryScreen } from './ui/story/StoryScreen';
import './ui/career/career.css';
import './ui/story/story.css';
import './ui/world/world.css';
import './ui/tour/tour.css';
import { mission as storyMission } from './story/missions';
import { activeRound } from './story/story';
import { activeEvent, rankings, roundLabel, worldRank } from './tour/tour';
import { NATIONALITIES } from './career/catalog';
import type { Effects } from './story/types';
import { useCareer } from './career/useCareer';
import { displayName as careerName, effectiveAttributes } from './career/career';
import type { Career, MatchResult } from './career/career';
import { aiDifficulty, fullName, rosterPlayer } from './career/roster';
import type { RosterPlayer } from './career/roster';
import type { Attributes } from './game/rules';
import { DEFAULT_ATTRIBUTES } from './game/rules';
import type {
  GameEvent,
  GameSnapshot,
  PlayerSide,
  PlayerInput,
  PlayerProfile,
} from './game/types';
import { EMPTY_INPUT } from './game/types';

/** The name the umpire uses for a side; falls back when a name was left blank. */
function calledName(profile: PlayerProfile, side: PlayerSide): string {
  return profile.name.trim() || (side === 0 ? 'Player One' : 'Player Two');
}

/** How long an online venue vote stays open. */
const VOTE_SECONDS = 15;
/** How long the winning venue is shown before the match starts. */
const RESULT_PAUSE_MS = 2200;
/** The same pause for a solo pick: long enough to see it, short enough not to drag. */
const SOLO_PAUSE_MS = 900;

/** Point-ending callouts, shown briefly over the court. */
const CALLOUTS: Record<string, string> = {
  out: 'OUT!',
  net: 'NET!',
  'double-bounce': 'POINT!',
  winner: 'WINNER!',
  fault: 'FAULT',
  'double-fault': 'DOUBLE FAULT',
  let: 'LET',
  perfect: 'PERFECT!',
};

/**
 * The rules for a quick match or a hosted room: the chosen format, on the
 * venue's surface. Attributes stay equal, so online play is always fair.
 */
function quickMatchConfig(attributes?: [Attributes, Attributes]): MatchConfig {
  const { format, venue } = useStore.getState();
  return defaultConfig({
    format: { ...FORMATS[format].format },
    surface: VENUE_SURFACE[venue],
    ...(attributes ? { attributes } : {}),
  });
}

/**
 * A career match: on the venue's surface, with real attributes. One short set,
 * or best of three for story finals; full-length sets if Settings says so.
 */
function careerMatchConfig(attributes: [Attributes, Attributes], length: 'short' | 'short3' = 'short'): MatchConfig {
  const { storyLength, venue } = useStore.getState();
  const full = storyLength === 'full';
  const format =
    length === 'short3' ? (full ? FORMATS.full3.format : FORMATS.short3.format) : full ? FORMATS.full.format : FORMATS.short.format;
  return defaultConfig({ format: { ...format }, surface: VENUE_SURFACE[venue], attributes });
}

/*
 * Development builds only: the two stores on window, so browser tests can
 * reach states (a finished match, a levelled career) without playing to them.
 * Stripped from production builds by Vite.
 */
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__maxtennis = { store: useStore, career: useCareer };
}

/** The walk-on's words for a career match: the event, and a card for each player. */
function careerEntrance(career: Career, opponent: RosterPlayer, kind: string, venue: Venue): EntranceInfo {
  const story = kind === 'story' ? activeRound(career) : null;
  const tour = kind === 'tour' ? activeEvent(career) : null;
  const rank = rankings(career).find((r) => r.id === opponent.id)?.rank;
  const mine = worldRank(career);
  const country = (code: string) => NATIONALITIES.find((n) => n.code === code)?.name ?? '';
  return {
    event: tour?.event.name ?? story?.mission.title ?? (kind === 'showdown' ? 'Sunday Showdown' : 'Career match'),
    round: tour ? roundLabel(tour.event, tour.round) : story?.round.label || `${SURFACE_INFO[VENUE_SURFACE[venue]].label} court`,
    venue: VENUE_INFO[venue].name,
    you: {
      name: careerName(career),
      color: career.color,
      lines: [country(career.identity.nationality), [mine ? `World number ${mine}` : '', `${career.record.wins} wins, ${career.record.losses} losses`].filter(Boolean).join(' · ')].filter(Boolean),
    },
    rival: {
      name: fullName(opponent),
      color: opponent.color,
      lines: [country(opponent.nationality), [rank ? `World number ${rank}` : '', opponent.strengths[0] ? `Watch out for: ${opponent.strengths[0].toLowerCase()}` : ''].filter(Boolean).join(' · ')].filter(Boolean),
    },
  };
}

export default function App() {
  const screen = useStore((s) => s.screen);
  const setScreen = useStore((s) => s.setScreen);
  const setMode = useStore((s) => s.setMode);
  const side = useStore((s) => s.side);
  const setSide = useStore((s) => s.setSide);
  const difficulty = useStore((s) => s.difficulty);
  const profile = useStore((s) => s.profile);
  const setProfiles = useStore((s) => s.setProfiles);
  const setConnection = useStore((s) => s.setConnection);
  const setRoomCode = useStore((s) => s.setRoomCode);
  const setLatency = useStore((s) => s.setLatency);
  const setCallout = useStore((s) => s.setCallout);
  const syncMatch = useStore((s) => s.syncMatch);
  const setUnsupported = useStore((s) => s.setUnsupported);
  const unsupported = useStore((s) => s.unsupported);
  const storeWinner = useStore((s) => s.winner);

  const engineRef = useRef<Engine | null>(null);
  const inputRef = useRef<InputController | null>(null);
  const hostRef = useRef<HostHandle | null>(null);
  const guestRef = useRef<GuestHandle | null>(null);
  /** True from the Join click until the connection settles. */
  const joiningRef = useRef(false);
  const calloutTimer = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  /** The vote's closing timer, or the pause before the match after it. */
  const voteTimerRef = useRef<number | null>(null);
  /** Held so a rematch can clear the AI's carried-over state. */
  const aiRef = useRef<ReturnType<typeof createAi> | null>(null);

  /** Stable reader for the HUD's power meter; follows the current controller. */
  const readCharge = useCallback(() => inputRef.current?.getCharge() ?? 0, []);

  /** Where Customize returns to: the menu, or the name screen when joining. */
  const customizeReturn = useRef<UiScreen>('menu');
  const openCustomize = useCallback(() => {
    playUiClick();
    customizeReturn.current = useStore.getState().screen;
    setScreen('customize');
  }, [setScreen]);

  /*
   * The public room list. Connected for the whole visit, not just on the
   * menu: this browser may be the one holding the list for everyone else,
   * and must keep doing so while its player is in a match.
   */
  const directoryRef = useRef<DirectoryHandle | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handle = connectDirectory({
      onRooms: (rooms, online) => useStore.getState().setDirectory(rooms, online),
      onStatus: (status) => useStore.getState().setDirectoryStatus(status),
    });
    directoryRef.current = handle;
    // Leave promptly on close, so our room (and the list, if we hold it)
    // moves on at once instead of waiting for a timeout.
    const leave = () => handle.close();
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      handle.close();
      directoryRef.current = null;
    };
  }, []);

  /*
   * List our room while we are in the lobby waiting for an opponent. It comes
   * down as soon as someone joins, the match starts, or we cancel, so the list
   * only ever shows rooms that can actually be joined.
   */
  const listedCode = useStore((s) => s.roomCode);
  const hostStatus = useStore((s) => s.connection);
  const gameMode = useStore((s) => s.mode);
  const lineCheckOn = useStore((s) => s.lineCheck);
  const roomPublic = useStore((s) => s.roomPublic);
  useEffect(() => {
    const waiting = hostStatus === 'hosting' || hostStatus === 'waiting-for-rejoin';
    const open =
      gameMode === 'host' && screen === 'lobby' && listedCode !== null && roomPublic && waiting;
    directoryRef.current?.publish(
      open && listedCode
        ? { code: listedCode, name: profile.name.trim() || 'Host', color: profile.color }
        : null,
    );
  }, [gameMode, screen, listedCode, roomPublic, hostStatus, profile.name, profile.color]);

  const setJoinError = useStore((s) => s.setJoinError);

  /** Set when the page was opened from an invite link. */
  const [joiningCode, setJoiningCode] = useState<string | null>(null);
  /** Bumped to force the Canvas to remount cleanly between matches. */
  const [sceneKey, setSceneKey] = useState(0);
  /** The last scene that finished loading; any other is still behind the loading screen. */
  const [readyKey, setReadyKey] = useState(-1);
  const loading = readyKey !== sceneKey;
  const [menuOpen, setMenuOpen] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  /** The cutscene playing, and what happens after it. */
  const [cutscene, setCutscene] = useState<{ id: string; replay: boolean; n: number } | null>(null);
  const afterScene = useRef<(() => void) | null>(null);

  // Detect a device that cannot play: the controls need a real pointer and a
  // keyboard. Menus still render on a phone (the link gets shared around), but
  // we say plainly that playing needs a desktop.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    setUnsupported(coarse);
  }, [setUnsupported]);

  /*
   * C cycles the camera. Handled here rather than in the input controller
   * because it is a view preference, not gameplay input: it never reaches the
   * simulation and so must not travel to the host.
   */
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.code !== 'KeyC' && event.code !== 'KeyV') || event.repeat) return;
      // Ignore it while the player is typing their name.
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const store = useStore.getState();
      if (event.code === 'KeyV') store.setUmpireVoice(!store.umpireVoice);
      else store.cycleCameraMode();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const umpireVoice = useStore((s) => s.umpireVoice);
  useEffect(() => setUmpireVoice(umpireVoice), [umpireVoice]);

  const sound = useStore((s) => s.sound);
  useEffect(() => {
    setVolumes(sound.effects, sound.music);
    setVoiceVolume(sound.voices);
  }, [sound]);

  // Browsers allow sound after the first click or key, wherever it lands.
  useEffect(() => {
    const wake = () => initAudio();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  const opening = useStore((s) => s.opening);
  const entrance = useStore((s) => s.entrance);

  // The soundtrack follows the screen. Points are played without music: the
  // ball, the crowd and the umpire carry a match.
  useEffect(() => {
    if (screen === 'playing') setMusic(entrance ? 'entrance' : null);
    else if (screen === 'match-over') setMusic(storeWinner === side ? 'victory' : 'defeat');
    else if (screen === 'scene') setMusic('scene');
    else if (screen === 'career' || screen === 'story' || screen === 'rewards') setMusic('career');
    else setMusic('title');
  }, [screen, entrance, storeWinner, side]);

  // A heartbeat when the next point can take a set or the match.
  const pressure = useStore((s) => (s.screen === 'playing' ? s.detail.pressure : null));
  const stakes = pressure && pressure.kind !== 'break' ? `${pressure.kind}${pressure.side}` : null;
  useEffect(() => {
    if (stakes) playHeartbeat();
  }, [stakes]);

  /** Hold a match for its walk-on. Only against the computer: online starts at once. */
  const openEntrance = useCallback((info: EntranceInfo) => {
    if (!useStore.getState().cinematics || reducedMotion()) return;
    walkOn.t = 0;
    engineRef.current?.setPaused(true);
    useStore.getState().setEntrance(info);
    cheer(1);
    playCrowdCheer(0.8);
  }, []);
  const closeEntrance = useCallback(() => {
    if (!useStore.getState().entrance) return;
    useStore.getState().setEntrance(null);
    const engine = engineRef.current;
    // A moment's grace, so the click that skips is not also the first serve.
    window.setTimeout(() => engine?.setPaused(false), 200);
  }, []);
  /** Pixels per point in a match, up to 1.5; lowered for good when frames run late. */
  const [sharpness, setSharpness] = useState(() => (typeof window === 'undefined' ? 1 : Math.min(1.5, window.devicePixelRatio || 1)));
  const lowerSharpness = useCallback(() => setSharpness((s) => Math.max(0.75, s - 0.25)), []);
  const endOpening = useCallback(() => useStore.getState().setOpening(false), []);
  const readWalkOn = useCallback(() => walkOn.t, []);

  // The crowd murmurs through a match and its end screen, and falls quiet in
  // the menus.
  useEffect(() => {
    if (screen === 'playing' || screen === 'match-over') startCrowdMurmur();
    else stopCrowdMurmur();
  }, [screen]);

  // An invite link lands here: capture the code and go straight to the name
  // prompt, so joining is one step.
  useEffect(() => {
    const code = roomCodeFromUrl();
    if (code) {
      setJoiningCode(code);
      setScreen('profile');
    }
  }, [setScreen]);

  const showCallout = useCallback(
    (text: string) => {
      setCallout(text);
      if (calloutTimer.current) window.clearTimeout(calloutTimer.current);
      calloutTimer.current = window.setTimeout(() => setCallout(null), 1400);
    },
    [setCallout],
  );

  /**
   * Turn simulation events into sound and on-screen callouts.
   *
   * Reads the side from the store rather than closing over it, because the
   * engine keeps whichever callback instance it was built with: a guest is
   * told its side only after the engine exists, so a captured `side` would be
   * stale and the win and lose sounds would be swapped.
   */
  /**
   * Why the current point is ending, so the umpire can open with "Out!" or
   * "Net!". Set by those events and cleared by the next hit, because the call
   * only belongs to the point it ended.
   */
  const pointReason = useRef<CallReason>(null);

  /** Keep the match against the computer as it stands, between points. */
  const saveMatch = useCallback((snapshot: GameSnapshot): boolean => {
    const { mode, venue, difficulty: level, profiles, quickVs } = useStore.getState();
    if (mode !== 'ai' && mode !== 'career') return false;
    const { career, opponentId, matchKind } = useCareer.getState();
    return useMatchSaves.getState().put({
      version: 1,
      kind: mode,
      savedAt: new Date().toISOString(),
      venue,
      difficulty: level,
      profiles,
      opponentId: mode === 'career' ? opponentId : quickVs,
      careerKey: mode === 'career' && career ? careerKey(career) : null,
      matchKind,
      snapshot: structuredClone(snapshot),
    });
  }, []);
  /** The match as it was after the last point, for leaving in the middle of one. */
  const lastPoint = useRef<GameSnapshot | null>(null);

  const handleEvents = useCallback(
    (events: GameEvent[]) => {
      const { side: mySide, profiles } = useStore.getState();
      const names: [string, string] = [
        calledName(profiles[0], 0),
        calledName(profiles[1], 1),
      ];
      // A point that wins a game arrives with a 'game' event, and the last one
      // with 'match-over' too. The umpire makes one call per point: the match,
      // else the game, else the score in the game.
      const matchEnds = events.some((e) => e.type === 'match-over');
      const setEnds = events.some((e) => e.type === 'set');
      const gameEnds = events.some((e) => e.type === 'game');
      const setScore = useStore.getState().setScore;
      for (const event of events) {
        switch (event.type) {
          case 'hit':
            playHit(event.power);
            if (engineRef.current) {
              const at = engineRef.current.snapshot.ball.position;
              emitFx({ kind: 'hit', x: at.x, y: at.y, z: at.z, power: event.power, perfect: event.shot !== 'serve' && (event.quality ?? 0) >= PERFECT_QUALITY });
            }
            // Our own hit spends the charge, so holding right click all match
            // cannot power every shot. On a guest this arrives one network
            // delay after the hit, well before the next ball comes back.
            if (event.side === mySide) {
              inputRef.current?.spendCharge();
              // Reward a perfectly timed strike where you can see it.
              if (event.shot !== 'serve' && (event.quality ?? 0) >= PERFECT_QUALITY) {
                showCallout(CALLOUTS.perfect);
              }
            }
            pointReason.current = null;
            break;
          case 'fault':
            if (event.second) {
              showCallout(CALLOUTS['double-fault']);
              pointReason.current = 'double-fault';
            } else {
              showCallout(CALLOUTS.fault);
              announceFault();
              pointReason.current = null;
            }
            break;
          case 'let': {
            showCallout(CALLOUTS.let);
            const second = engineRef.current?.snapshot.match.serveNumber === 2;
            announceLet(second);
            pointReason.current = null;
            break;
          }
          case 'bounce':
            playBounce(VENUE_SURFACE[useStore.getState().venue]);
            emitFx({ kind: 'bounce', x: event.position.x, z: event.position.z });
            break;
          case 'net':
            playNet();
            showCallout(CALLOUTS.net);
            pointReason.current = 'net';
            break;
          case 'out':
            showCallout(CALLOUTS.out);
            pointReason.current = 'out';
            break;
          case 'score':
            playScore();
            if (!gameEnds) {
              setScore(event.scores);
              cheer(1);
              playCrowdCheer(1);
              announcePoint(event.scores, event.server, names, pointReason.current, !!event.tiebreak);
              pointReason.current = null;
            }
            break;
          case 'game':
            // The board shows the new games score and a fresh game at once.
            setScore([0, 0], event.games);
            if (!matchEnds && !setEnds) {
              cheer(1.2);
              playCrowdCheer(1.2);
              announceGame(event.winner, event.games, names, pointReason.current);
            }
            pointReason.current = null;
            break;
          case 'set':
            // A new set starts at love-all in games.
            setScore([0, 0], [0, 0]);
            if (!matchEnds) {
              cheer(1.4);
              playCrowdCheer(1.4);
              announceSet(event.winner, event.sets[0] + event.sets[1], event.setScore, names, pointReason.current);
            }
            pointReason.current = null;
            break;
          case 'match-over':
            if (event.winner === mySide) playWin();
            else playLose();
            cheer(1.5);
            playCrowdCheer(1.5);
            announceMatch(event.winner, names);
            pointReason.current = null;
            break;
        }
      }
      const snapshot = engineRef.current?.snapshot;
      const { mode, lineCheck } = useStore.getState();
      const solo = mode === 'ai' || mode === 'career' || mode === 'practice';
      if (snapshot && solo) {
        // Line checks are switched off: keep the usual short pause.
        if (snapshot.review && !lineCheck) {
          snapshot.review = false;
          snapshot.match.resetTimer = snapshot.match.replay ? MATCH.replayDelay : MATCH.pointResetDelay;
        }
        if (mode !== 'practice' && events.some((e) => e.type === 'score')) {
          if (matchEnds) useMatchSaves.getState().drop(mode);
          else {
            lastPoint.current = structuredClone(snapshot);
            saveMatch(snapshot);
          }
        }
      }
    },
    [showCallout, saveMatch],
  );

  const teardown = useCallback(() => {
    if (voteTimerRef.current !== null) {
      window.clearTimeout(voteTimerRef.current);
      voteTimerRef.current = null;
    }
    inputRef.current?.detach();
    inputRef.current = null;
    engineRef.current = null;
    hostRef.current?.close();
    hostRef.current = null;
    guestRef.current?.close();
    guestRef.current = null;
    joiningRef.current = false;
    if (pingTimerRef.current !== null) {
      window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
    if (calloutTimer.current !== null) {
      window.clearTimeout(calloutTimer.current);
      calloutTimer.current = null;
    }
  }, []);

  useEffect(() => teardown, [teardown]);

  /** Build the engine and input controller shared by every mode. */
  const buildEngine = useCallback(
    (
      role: 'authority' | 'guest' | 'spectator',
      mySide: PlayerSide,
      opponentInput?: (snapshot: GameSnapshot, side: PlayerSide) => PlayerInput,
      onSnapshot?: (snapshot: GameSnapshot) => void,
      onLocalInput?: (input: PlayerInput) => void,
      config?: MatchConfig,
    ) => {
      // Replace any controller from a previous match, so an old one cannot
      // keep consuming clicks in the background.
      inputRef.current?.detach();
      const input = createInputController();
      input.attach(window);
      inputRef.current = input;

      const engine = new Engine({
        role,
        side: mySide,
        localInput: (snapshot, s) => input.sample(snapshot, s),
        remoteInput: opponentInput,
        onEvents: (events) => {
          handleEvents(events);
          // The guest has no simulation of its own, so the host has to forward
          // the events or the joiner's match is completely silent.
          hostRef.current?.broadcast({ kind: 'events', events });
        },
        onSnapshot,
        onLocalInput,
        config,
      });
      engineRef.current = engine;
      lastPoint.current = structuredClone(engine.snapshot);
      setMenuOpen(false);
      setSaveFailed(false);
      if (import.meta.env.DEV) Object.assign((window as unknown as Record<string, object>).__maxtennis, { engine });
      setSceneKey((k) => k + 1);
      return engine;
    },
    [handleEvents],
  );

  const startAiMatch = useCallback(() => {
    initAudio();
    playUiClick();
    // The line-up picked in the collection: a roster player on either side
    // brings their look, and their attributes and style, into the match.
    const { quickAs, quickVs } = useStore.getState();
    const as = quickAs ? rosterPlayer(quickAs) : undefined;
    const vs = quickVs ? rosterPlayer(quickVs) : undefined;
    const ai = createAi(difficulty, 1, vs?.style);
    aiRef.current = ai;
    setSide(0);
    setProfiles([
      as ? { name: fullName(as), color: as.color, avatar: as.avatar } : { ...profile, name: profile.name || 'You' },
      vs ? { name: fullName(vs), color: vs.color, avatar: vs.avatar } : { name: 'Computer', color: '#e8503a', avatar: COMPUTER_AVATAR },
    ]);
    const attributes: [Attributes, Attributes] = [
      as ? { ...as.attributes } : { ...DEFAULT_ATTRIBUTES },
      vs ? { ...vs.attributes } : { ...DEFAULT_ATTRIBUTES },
    ];
    buildEngine('authority', 0, (snapshot, s) => ai(snapshot, s), undefined, undefined, quickMatchConfig(attributes));
    setMode('ai');
    setScreen('playing');
    const venue = useStore.getState().venue;
    const surface = `${SURFACE_INFO[VENUE_SURFACE[venue]].label} court`;
    openEntrance({
      event: 'Quick match',
      round: surface,
      venue: VENUE_INFO[venue].name,
      you: { name: as ? fullName(as) : profile.name || 'You', color: as?.color ?? profile.color, lines: [as ? `Playing as ${as.firstName}` : 'Your player'] },
      rival: { name: vs ? fullName(vs) : 'Computer', color: vs?.color ?? '#e8503a', lines: [`${difficulty[0].toUpperCase()}${difficulty.slice(1)} difficulty`] },
    });
  }, [buildEngine, difficulty, openEntrance, profile, setMode, setProfiles, setScreen, setSide]);

  const startPractice = useCallback(() => {
    initAudio();
    playUiClick();
    setSide(0);
    setProfiles([
      { ...profile, name: profile.name || 'You' },
      { name: 'Wall', color: '#6b7280', avatar: WALL_AVATAR },
    ]);
    // Practice has no opponent: the far side never moves or swings, so the
    // player can rally against their own returns and learn the controls.
    //
    // It must still "serve" though. The serve rotates to whoever lost the last
    // point, so once the wall takes a point the serve passes to a side that
    // never clicks, and without this the match would sit in `serving` forever.
    // No faults or scoring sets in practice: just endless rallying on the
    // venue's surface.
    const practice = defaultConfig({
      format: { ...FORMATS.classic.format, serveRules: false, gamesPerSet: 6, winByTwo: true, tiebreak: false },
      surface: VENUE_SURFACE[useStore.getState().venue],
    });
    buildEngine('authority', 0, () => ({ ...EMPTY_INPUT, shoot: true }), undefined, undefined, practice);
    setMode('practice');
    setScreen('playing');
  }, [buildEngine, profile, setMode, setProfiles, setScreen, setSide]);

  /** Set when a career match has been written to the career, so it is only recorded once. */
  const careerRecorded = useRef(false);

  const startCareerMatch = useCallback(() => {
    const { career, opponentId, matchKind } = useCareer.getState();
    // A story match plays the active mission's next round; a free match the picked opponent.
    const story = matchKind === 'story' && career ? activeRound(career) : null;
    const opponent = story ? rosterPlayer(story.round.opponent) : opponentId ? rosterPlayer(opponentId) : undefined;
    if (!career || !opponent) {
      setScreen(career ? (matchKind === 'story' ? 'story' : 'career') : 'menu');
      return;
    }
    if (story) {
      useStore.getState().setVenue(story.round.venue);
      // The result is recorded against this id when the match ends.
      useCareer.getState().setOpponent(story.round.opponent);
    }
    initAudio();
    playUiClick();
    careerRecorded.current = false;
    const ai = createAi(aiDifficulty(opponent.tier), 1, opponent.style);
    aiRef.current = ai;
    setSide(0);
    setProfiles([
      { name: career.identity.nickname || careerName(career), color: career.color, avatar: career.avatar },
      { name: fullName(opponent), color: opponent.color, avatar: opponent.avatar },
    ]);
    const config = careerMatchConfig([effectiveAttributes(career), { ...opponent.attributes }], story?.round.format ?? (matchKind === 'tour' ? activeEvent(career)?.format : undefined));
    buildEngine('authority', 0, (snapshot, s) => ai(snapshot, s), undefined, undefined, config);
    setMode('career');
    setScreen('playing');
    openEntrance(careerEntrance(career, opponent, matchKind, useStore.getState().venue));
  }, [buildEngine, openEntrance, setMode, setProfiles, setScreen, setSide]);

  /** Go back into a saved match, at the score it was left with. */
  const resumeMatch = useCallback(
    (kind: SavedKind) => {
      const saved = useMatchSaves.getState()[kind];
      const career = useCareer.getState().career;
      if (!saved) return;
      if (kind === 'career' && (!career || saved.careerKey !== careerKey(career))) return;
      const opponent = saved.opponentId ? rosterPlayer(saved.opponentId) : undefined;
      if (kind === 'career' && !opponent) return;
      initAudio();
      playUiClick();
      useStore.getState().setVenue(saved.venue);
      if (kind === 'career') {
        useCareer.getState().setOpponent(saved.opponentId);
        useCareer.getState().setMatchKind(saved.matchKind);
        careerRecorded.current = false;
      }
      const level = kind === 'career' && opponent ? aiDifficulty(opponent.tier) : saved.difficulty;
      const ai = createAi(level, 1, opponent?.style);
      aiRef.current = ai;
      setSide(0);
      setProfiles(saved.profiles);
      const engine = buildEngine('authority', 0, (snapshot, s) => ai(snapshot, s), undefined, undefined, saved.snapshot.config);
      engine.snapshot = structuredClone(saved.snapshot);
      lastPoint.current = structuredClone(saved.snapshot);
      const m = saved.snapshot.match;
      syncMatch({ scores: m.scores, games: m.games, phase: m.phase, server: m.server, winner: null });
      setMode(kind);
      setScreen('playing');
    },
    [buildEngine, setMode, setProfiles, setScreen, setSide, syncMatch],
  );

  // --- Venue vote --------------------------------------------------------

  const clearVoteTimer = useCallback(() => {
    if (voteTimerRef.current !== null) {
      window.clearTimeout(voteTimerRef.current);
      voteTimerRef.current = null;
    }
  }, []);

  /**
   * Host: start the match at the settled venue. A rematch restarts the same
   * engine rather than building a new one: the guest only accepts snapshots
   * whose tick moves forward, and a fresh engine would start again from zero.
   */
  const launchHostedMatch = useCallback(() => {
    if (engineRef.current && useStore.getState().mode === 'host') {
      engineRef.current.restart(quickMatchConfig());
    } else {
      buildEngine(
        'authority',
        0,
        undefined,
        (snapshot) => {
          hostRef.current?.broadcast({ kind: 'snapshot', snapshot });
        },
        undefined,
        quickMatchConfig(),
      );
    }
    // The host does not ping: `peer.ts` answers the guest's pings inline, and
    // the guest reports the measured round trip back in its input stream.
    syncMatch({ scores: [0, 0], games: [0, 0], phase: 'serving', server: 0, winner: null });
    hostRef.current?.broadcast({ kind: 'start' });
    setScreen('playing');
  }, [buildEngine, setScreen, syncMatch]);

  /** Host: settle the vote, show the result to both players, then play. */
  const hostSettleVote = useCallback(() => {
    const { vote, setVote, setVenue } = useStore.getState();
    if (vote.result) return;
    clearVoteTimer();
    const venue = settleVote(vote.votes);
    setVenue(venue);
    setVote({ result: venue });
    hostRef.current?.broadcast({ kind: 'venue', venue });
    voteTimerRef.current = window.setTimeout(() => {
      voteTimerRef.current = null;
      launchHostedMatch();
    }, RESULT_PAUSE_MS);
  }, [clearVoteTimer, launchHostedMatch]);

  /** Host: record a vote from either side; settle once both are in. */
  const hostCastVote = useCallback(
    (side: PlayerSide, venue: Venue) => {
      const { vote, screen: current, setVote } = useStore.getState();
      if (vote.result || current !== 'vote') return;
      const votes: [Venue | null, Venue | null] = [vote.votes[0], vote.votes[1]];
      votes[side] = venue;
      setVote({ votes });
      hostRef.current?.broadcast({ kind: 'votes', votes });
      if (votes[0] && votes[1]) hostSettleVote();
    },
    [hostSettleVote],
  );

  /** Host: open a vote for both players. Before every match, rematches too. */
  const hostOpenVote = useCallback(() => {
    clearVoteTimer();
    useStore.getState().setVote({
      mode: 'online',
      solo: null,
      votes: [null, null],
      result: null,
      deadline: Date.now() + VOTE_SECONDS * 1000,
    });
    setScreen('vote');
    hostRef.current?.broadcast({ kind: 'vote-start', seconds: VOTE_SECONDS });
    // Nobody is kept waiting by a player who does not vote: when time is up,
    // the votes cast so far decide (or a random venue, if there are none).
    voteTimerRef.current = window.setTimeout(() => {
      voteTimerRef.current = null;
      hostSettleVote();
    }, VOTE_SECONDS * 1000);
  }, [clearVoteTimer, hostSettleVote, setScreen]);

  /*
   * The network callbacks are created once, when hosting starts, so they reach
   * the vote functions through this ref and always call the current ones.
   */
  const hostVote = useRef({ cast: hostCastVote, open: hostOpenVote });
  hostVote.current = { cast: hostCastVote, open: hostOpenVote };

  /** Solo games (vs the computer, practice): a vote of one, picked here. */
  const openSoloVote = useCallback(
    (kind: 'ai' | 'practice' | 'career') => {
      initAudio();
      playUiClick();
      clearVoteTimer();
      useStore.getState().setVote({
        mode: 'solo',
        solo: kind,
        votes: [null, null],
        result: null,
        deadline: null,
      });
      setScreen('vote');
    },
    [clearVoteTimer, setScreen],
  );

  /** This player picks a venue on the vote screen. */
  const castVote = useCallback(
    (venue: Venue) => {
      const { vote, mode: currentMode, setVote, setVenue } = useStore.getState();
      if (vote.result) return;
      playUiClick();
      if (vote.mode === 'solo') {
        setVote({ votes: [venue, null], result: venue });
        setVenue(venue);
        voteTimerRef.current = window.setTimeout(() => {
          voteTimerRef.current = null;
          if (vote.solo === 'practice') startPractice();
          else if (vote.solo === 'career') startCareerMatch();
          else startAiMatch();
        }, SOLO_PAUSE_MS);
        return;
      }
      if (currentMode === 'host') {
        hostCastVote(0, venue);
        return;
      }
      // Guest: show our pick at once, and tell the host, who settles it.
      setVote({ votes: [vote.votes[0], venue] });
      guestRef.current?.send({ kind: 'vote', venue });
    },
    [hostCastVote, startAiMatch, startCareerMatch, startPractice],
  );

  const startHosting = useCallback(async () => {
    // A second click would open a second broker peer, orphaning the first and
    // showing a room code nobody is listening on.
    if (hostRef.current) return;
    initAudio();
    playUiClick();
    setMode('host');
    setSide(0);
    setConnection('hosting');
    setScreen('lobby');

    try {
      const host = await startHost({
        onStatus: setConnection,
        onPeerJoined: (role, peerProfile) => {
          if (role !== 'player') return;
          const pair: [PlayerProfile, PlayerProfile] = [
            { ...profile, name: profile.name || 'Host' },
            peerProfile,
          ];
          setProfiles(pair);
          // Send them on, or the guest shows two blank default players.
          hostRef.current?.broadcast({ kind: 'profiles', profiles: pair });

          // Joining a match already under way (a rejoin after a drop or a
          // refresh). The guest waits on the name screen for 'start', which
          // only goes out when the match begins, so without this they would
          // sit there forever.
          const engine = engineRef.current;
          if (engine) {
            engine.resetRemoteInput();
            hostRef.current?.broadcast({ kind: 'venue', venue: useStore.getState().venue });
            hostRef.current?.broadcast({ kind: 'start' });
          }
        },
        onPeerLeft: (role) => {
          if (role !== 'player') return;
          // Freeze rather than end: the same link lets them resume the point.
          engineRef.current?.setPaused(true);
          setConnection('waiting-for-rejoin');
        },
        onClientMessage: (message) => {
          if (message.kind === 'vote') {
            if (isVenue(message.venue)) hostVote.current.cast(1, message.venue);
            return;
          }
          if (message.kind === 'rematch') {
            // Either player can ask; the next match is voted on like the first.
            if (useStore.getState().screen !== 'vote') hostVote.current.open();
            return;
          }
          const engine = engineRef.current;
          if (!engine) return;
          if (message.kind === 'input') {
            engine.setRemoteInput(message.input);
            // Any input proves the guest is back, so lift a rejoin pause.
            engine.setPaused(false);
          } else if (message.kind === 'latency') {
            // The guest measured it; the host is the one that has to act on it.
            engine.setLatency(message.rttMs);
            setLatency(message.rttMs);
          }
        },
        onError: (error) => {
          setConnection('error');
          showCallout(error);
        },
      });
      hostRef.current = host;
      setRoomCode(host.roomCode);
    } catch {
      setConnection('error');
    }
  }, [
    profile,
    setConnection,
    setMode,
    setProfiles,
    setRoomCode,
    setScreen,
    setSide,
    showCallout,
  ]);

  /** Host: begin the match and start broadcasting. */
  /** Host: "Start match" in the lobby opens the venue vote. */
  const beginHostedMatch = useCallback(() => {
    playUiClick();
    hostOpenVote();
  }, [hostOpenVote]);

  const joinAsGuest = useCallback(async () => {
    if (!joiningCode) return;
    // A second connection would be seated as a spectator, whose engine never
    // ticks, so the player would appear frozen with no explanation. The guard
    // has to be set before the await: `guestRef` is only filled once the
    // connection opens, and a second click on "Join match" while it was still
    // connecting used to slip through and seat the joiner as a spectator.
    if (guestRef.current || joiningRef.current) return;
    joiningRef.current = true;
    initAudio();
    playUiClick();
    setMode('guest');
    setConnection('connecting');

    try {
      const guest = await joinRoom(joiningCode, 'player', profile, {
        onStatus: setConnection,
        onHostMessage: (message) => {
          switch (message.kind) {
            case 'welcome': {
              setSide(message.side);
              const spectating = message.role === 'spectator';
              buildEngine(
                spectating ? 'spectator' : 'guest',
                message.side,
                undefined,
                undefined,
                // Forward exactly the input the engine predicted with. A
                // spectator sends nothing, so its inputs can never nudge the
                // match even if the host failed to filter them.
                spectating
                  ? undefined
                  : (input) => guestRef.current?.send({ kind: 'input', input }),
              );
              break;
            }
            case 'snapshot':
              engineRef.current?.applySnapshot(message.snapshot);
              break;
            case 'events':
              handleEvents(message.events);
              break;
            case 'profiles':
              // From the host, so untrusted like any network data.
              setProfiles([
                sanitizeProfile(message.profiles?.[0], 'Host'),
                sanitizeProfile(message.profiles?.[1], 'Player'),
              ]);
              break;
            case 'start':
              // Also sent on a rematch, so clear the stale winner or the
              // match-over effect fires again immediately.
              syncMatch({
                scores: [0, 0],
                games: [0, 0],
                phase: 'serving',
                server: 0,
                winner: null,
              });
              setScreen('playing');
              break;
            case 'vote-start': {
              const seconds = Math.min(60, Math.max(1, Number(message.seconds) || VOTE_SECONDS));
              useStore.getState().setVote({
                mode: 'online',
                solo: null,
                votes: [null, null],
                result: null,
                deadline: Date.now() + seconds * 1000,
              });
              setScreen('vote');
              break;
            }
            case 'votes': {
              const [a, b] = Array.isArray(message.votes) ? message.votes : [null, null];
              useStore.getState().setVote({ votes: [isVenue(a) ? a : null, isVenue(b) ? b : null] });
              break;
            }
            case 'venue':
              if (isVenue(message.venue)) {
                useStore.getState().setVenue(message.venue);
                useStore.getState().setVote({ result: message.venue });
              }
              break;
            case 'full': {
              // Someone else got the seat first (the list can lag by a moment).
              if (pingTimerRef.current !== null) {
                window.clearInterval(pingTimerRef.current);
                pingTimerRef.current = null;
              }
              guestRef.current?.close();
              guestRef.current = null;
              joiningRef.current = false;
              setConnection('error');
              setJoinError('That room is already full. Pick another room.');
              break;
            }
            case 'pong': {
              const rtt = Math.round(performance.now() - message.sent);
              setLatency(rtt);
              // Report it back: only the host can apply the fairness delay.
              guestRef.current?.send({ kind: 'latency', rttMs: rtt });
              break;
            }
          }
        },
        onError: (error) => {
          setConnection('error');
          showCallout(error);
          setJoinError(error);
        },
      });
      guestRef.current = guest;

      // Input reaches the host through the engine's onLocalInput hook, set up
      // in the 'welcome' handler above. Do not add a sampling loop here: see
      // the note on `onLocalInput` in engine.ts.

      // Measure the round trip so the HUD can show it and the host can even
      // out its own reaction-time advantage.
      const pingTimer = window.setInterval(() => {
        guest.send({ kind: 'ping', sent: performance.now() });
      }, 2000);
      pingTimerRef.current = pingTimer;
    } catch (error) {
      setConnection('error');
      setJoinError(error instanceof Error ? error.message : 'Could not join that room.');
      // Let them press Join again; nothing is connected to be duplicated.
      joiningRef.current = false;
    }
  }, [
    buildEngine,
    handleEvents,
    joiningCode,
    profile,
    setConnection,
    setLatency,
    setMode,
    setProfiles,
    setScreen,
    setSide,
    showCallout,
  ]);

  /** Join a room picked from the public list: same path as an invite link. */
  const joinListedRoom = useCallback(
    (code: string) => {
      playUiClick();
      setJoinError(null);
      setJoiningCode(code);
      setScreen('profile');
    },
    [setJoinError, setScreen],
  );

  const confirmProfile = useCallback(() => {
    if (joiningCode) void joinAsGuest();
    else setScreen('menu');
  }, [joinAsGuest, joiningCode, setScreen]);

  const exitToMenu = useCallback(() => {
    playUiClick();
    // Leaving a career match (or its venue pick) goes back to the career hub.
    // An unfinished match is simply not recorded: no penalty for quitting.
    const { mode, vote, screen: current } = useStore.getState();
    const backToCareer = mode === 'career' || (current === 'vote' && vote.solo === 'career');
    teardown();
    // Do not let a cheer or a call carry over into the menu.
    resetCrowd();
    hushUmpire();
    useStore.getState().reset();
    if (backToCareer && useCareer.getState().career) {
      setScreen(useCareer.getState().matchKind === 'story' ? 'story' : 'career');
    }
  }, [setScreen, teardown]);

  /** Rematch: every match starts with a venue vote, rematches included. */
  const rematch = useCallback(() => {
    const currentMode = useStore.getState().mode;
    if (currentMode === 'career') {
      playUiClick();
      teardown();
      resetCrowd();
      hushUmpire();
      useStore.getState().reset();
      const { lastRewards, matchKind } = useCareer.getState();
      setScreen(lastRewards ? 'rewards' : matchKind === 'story' ? 'story' : 'career');
      return;
    }
    if (currentMode === 'ai' || currentMode === 'practice') {
      openSoloVote(currentMode);
      return;
    }
    playUiClick();
    if (currentMode === 'host') {
      hostOpenVote();
      return;
    }
    // Guest: ask the host, who opens the vote for both of us.
    guestRef.current?.send({ kind: 'rematch' });
  }, [hostOpenVote, openSoloVote, setScreen, teardown]);

  // --- Pause menu, saving and line checks ----------------------------------

  const online = gameMode === 'host' || gameMode === 'guest' || gameMode === 'spectator';
  const openMenu = useCallback(() => {
    const { mode, entrance: walkingOn, screen: current } = useStore.getState();
    if (current !== 'playing' || walkingOn) return;
    if (mode === 'ai' || mode === 'career' || mode === 'practice') engineRef.current?.setPaused(true);
    setMenuOpen(true);
  }, []);
  const closeMenu = useCallback(() => {
    const { mode } = useStore.getState();
    setMenuOpen(false);
    // Online, a pause belongs to a dropped opponent, not to this menu.
    if (mode === 'ai' || mode === 'career' || mode === 'practice') engineRef.current?.setPaused(false);
  }, []);
  const saveAndLeave = useCallback(() => {
    if (!lastPoint.current || !saveMatch(lastPoint.current)) {
      setSaveFailed(true);
      return;
    }
    const career = useStore.getState().mode === 'career';
    setMenuOpen(false);
    exitToMenu();
    // The way back in is on the career's home screen.
    if (career) setScreen('career');
  }, [exitToMenu, saveMatch, setScreen]);
  const leaveUnsaved = useCallback(() => {
    const { mode } = useStore.getState();
    if (mode === 'ai' || mode === 'career') useMatchSaves.getState().drop(mode);
    setMenuOpen(false);
    exitToMenu();
  }, [exitToMenu]);

  /** The bird's-eye check of any ball, asked for by the player. */
  const checkLine = useCallback(() => {
    if (engineRef.current && useStore.getState().lineCheck) startReview(engineRef.current.snapshot);
  }, []);
  const skipCheck = useCallback(() => {
    if (engineRef.current) skipReview(engineRef.current.snapshot);
  }, []);

  useEffect(() => {
    if (screen !== 'playing' || loading) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'Escape') {
        if (menuOpen) closeMenu();
        else openMenu();
      } else if (event.code === 'KeyB' && !online && !menuOpen) {
        if (engineRef.current?.snapshot.review) skipCheck();
        else checkLine();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, loading, menuOpen, online, openMenu, closeMenu, checkLine, skipCheck]);

  // Move to the end screen when the match is decided. A career match is
  // recorded right here, once, so the result is saved even if the player
  // closes the page on the end screen.
  useEffect(() => {
    if (storeWinner === null || screen !== 'playing') return;
    if (useStore.getState().mode === 'career' && !careerRecorded.current) {
      careerRecorded.current = true;
      const snapshot = engineRef.current?.snapshot;
      const opponentId = useCareer.getState().opponentId;
      if (snapshot && opponentId) {
        const mine = snapshot.stats[0];
        const result: MatchResult = {
          opponentId,
          won: storeWinner === 0,
          sets: snapshot.match.setScores.map(([a, b]) => [a, b] as [number, number]),
          surface: snapshot.config.surface,
          aces: mine.aces,
          doubleFaults: mine.doubleFaults,
          perfectShots: mine.perfectShots,
          winners: mine.winners,
        };
        useCareer.getState().recordMatch(result);
      }
    }
    setScreen('match-over');
  }, [screen, setScreen, storeWinner]);

  // --- Career navigation ---------------------------------------------------

  const openCreator = useCallback(() => {
    playUiClick();
    setScreen('creator');
  }, [setScreen]);

  const openCareer = useCallback(() => {
    playUiClick();
    if (useCareer.getState().career) setScreen('career');
    else setScreen('creator');
  }, [setScreen]);

  const openCollection = useCallback(() => {
    playUiClick();
    useStore.getState().setMenuPage('players');
    setScreen('menu');
  }, [setScreen]);

  // --- Story mode ------------------------------------------------------------

  const openStory = useCallback(() => {
    playUiClick();
    setScreen(useCareer.getState().career ? 'story' : 'menu');
  }, [setScreen]);

  /** Play a scene, then carry on. No scene: carry on at once. */
  const playScene = useCallback(
    (sceneId: string | undefined, then: () => void, replay = false) => {
      if (!sceneId) {
        then();
        return;
      }
      afterScene.current = then;
      setCutscene({ id: sceneId, replay, n: Date.now() });
      setScreen('scene');
    },
    [setScreen],
  );

  const sceneFinished = useCallback(
    (effects: Effects[]) => {
      const current = cutscene;
      if (current && !current.replay) useCareer.getState().sceneWatched(current.id, effects);
      const then = afterScene.current;
      afterScene.current = null;
      setCutscene(null);
      if (then) then();
      else setScreen('story');
    },
    [cutscene, setScreen],
  );

  /** The active mission's next match: straight to court, at the mission's venue. */
  const startStoryMatch = useCallback(() => {
    useCareer.getState().setMatchKind('story');
    startCareerMatch();
  }, [startCareerMatch]);

  const playMission = useCallback(
    (id: string) => {
      const m = storyMission(id);
      const store = useCareer.getState();
      if (!m || !store.beginMission(id)) return;
      initAudio();
      playUiClick();
      if (m.scene) {
        playScene(m.scene, () => {
          useCareer.getState().finishSceneMission(id);
          setScreen('rewards');
        });
        return;
      }
      const career = useCareer.getState().career;
      const active = career ? activeRound(career) : null;
      if (!active) return;
      // A tournament picked up again replays the scene of the round it stopped at.
      playScene(active.index === 0 ? m.intro : active.round.scene, startStoryMatch);
    },
    [playScene, setScreen, startStoryMatch],
  );

  /** After the rewards screen: the next round, the mission's last scene, or back where we came from. */
  const continueFromRewards = useCallback(() => {
    const { storyStep, lastMission, clearRewards, clearStoryStep } = useCareer.getState();
    clearRewards();
    if (!lastMission) {
      setScreen('career');
      return;
    }
    if (lastMission.missionId.startsWith('tour:')) {
      setScreen('career');
      return;
    }
    clearStoryStep();
    if (storyStep?.kind === 'round') playScene(storyStep.scene, startStoryMatch);
    else playScene(storyStep?.scene, () => setScreen('story'));
  }, [playScene, setScreen, startStoryMatch]);

  if (unsupported && screen !== 'menu') return <UnsupportedScreen />;

  const showCanvas =
    (screen === 'playing' || screen === 'match-over') && engineRef.current;

  return (
    <div className="app">
      {showCanvas && engineRef.current && inputRef.current && (
        <Canvas
          key={sceneKey}
          shadows
          dpr={sharpness}
          /*
           * r3f defaults to ACES filmic tone mapping, which is built for
           * photographic HDR content and noticeably crushes flat saturated
           * colours toward black; it was the main reason the court rendered
           * murky. These are stylized solid colours, so neutral tone mapping
           * reproduces them as authored.
           */
          gl={{ toneMapping: THREE.NoToneMapping, antialias: true }}
          camera={{ fov: CAMERA_FOV, position: initialCameraPosition(side), near: 0.1, far: 700 }}
        >
          {/* Slow graphics: draw fewer pixels rather than fewer frames. */}
          {!loading && <PerformanceMonitor bounds={() => [45, 58]} flipflops={2} onDecline={lowerSharpness} />}
          <ReadySignal onReady={() => setReadyKey(sceneKey)} />
          <GameScene
            engine={engineRef.current}
            input={inputRef.current}
            side={side}
            loading={loading}
            hold={loading && gameMode !== 'host' && gameMode !== 'guest'}
          />
        </Canvas>
      )}

      {screen === 'playing' && loading && <MatchLoading />}
      {screen === 'playing' && !loading && !entrance && (
        <Hud
          getCharge={readCharge}
          onPause={openMenu}
          onCheck={online || !lineCheckOn ? undefined : checkLine}
          onSkipCheck={online ? undefined : skipCheck}
        />
      )}
      {screen === 'playing' && !loading && menuOpen && (
        <PauseMenu
          online={online}
          canSave={gameMode === 'ai' || gameMode === 'career'}
          failed={saveFailed}
          onResume={closeMenu}
          onSave={saveAndLeave}
          onLeave={leaveUnsaved}
        />
      )}
      {screen === 'playing' && !loading && entrance && <Entrance info={entrance} clock={readWalkOn} onDone={closeEntrance} />}
      {screen === 'menu' && opening && <Opening onDone={endOpening} />}
      {screen === 'menu' && !opening && (
        <LandingScreen
          onPlayAi={() => openSoloVote('ai')}
          onCustomize={openCustomize}
          onJoinRoom={joinListedRoom}
          onHost={() => void startHosting()}
          onPractice={() => openSoloVote('practice')}
          onNewCareer={openCreator}
          onContinueCareer={openCareer}
          onResumeMatch={resumeMatch}
        />
      )}
      {screen === 'vote' && <VoteScreen onVote={castVote} onLeave={exitToMenu} />}
      {screen === 'customize' && (
        <CustomizeScreen
          onDone={() => {
            playUiClick();
            setScreen(customizeReturn.current);
          }}
        />
      )}
      {screen === 'profile' && (
        <ProfileScreen
          joiningCode={joiningCode}
          onConfirm={confirmProfile}
          onCustomize={openCustomize}
          onBack={() => {
            // Also hangs up a join still in progress, so it cannot finish
            // behind the menu and seat us in a room we walked away from.
            setJoiningCode(null);
            exitToMenu();
          }}
        />
      )}
      {screen === 'lobby' && (
        <LobbyScreen onStart={beginHostedMatch} onCancel={exitToMenu} />
      )}
      {screen === 'match-over' && (
        <MatchOverScreen onRematch={rematch} onExit={exitToMenu} career={gameMode === 'career'} />
      )}
      {screen === 'creator' && (
        <CreatorScreen
          replacing={useCareer.getState().career !== null}
          onCancel={() => {
            playUiClick();
            setScreen('menu');
          }}
          onCreate={(result) => {
            useCareer.getState().create(result);
            // A new career opens on the story: the chapter 1 card, then the first scene.
            setScreen('story');
          }}
        />
      )}
      {screen === 'career' && (
        <CareerHub
          onPlay={(opponentId, kind) => {
            const store = useCareer.getState();
            if (!store.career) return;
            initAudio();
            store.setOpponent(opponentId);
            store.setMatchKind(kind);
            // Played in the city you are in.
            useStore.getState().setVenue(store.career.world.city);
            startCareerMatch();
          }}
          onMission={playMission}
          onStory={openStory}
          onCollection={openCollection}
          onMenu={() => {
            playUiClick();
            setScreen('menu');
          }}
          onNewCareer={openCreator}
          onResumeMatch={resumeMatch}
        />
      )}
      {screen === 'rewards' && (
        <RewardsScreen
          onContinue={continueFromRewards}
          onCollection={() => {
            useCareer.getState().clearRewards();
            openCollection();
          }}
        />
      )}
      {screen === 'story' && (
        <StoryScreen
          onPlay={playMission}
          onReplay={(id) => playScene(id, () => setScreen('story'), true)}
          onBack={() => {
            playUiClick();
            setScreen('career');
          }}
        />
      )}
      {screen === 'scene' && cutscene && (
        <Cutscene key={cutscene.n} sceneId={cutscene.id} replay={cutscene.replay} onDone={sceneFinished} />
      )}
      <PortraitStudio />
      {/* Each new screen opens out of a short fade; the match runs straight into its end screen. */}
      <div key={screen === 'match-over' ? 'playing' : screen} className="screen-fade" aria-hidden="true" />
    </div>
  );
}

export { inviteUrlFor };
