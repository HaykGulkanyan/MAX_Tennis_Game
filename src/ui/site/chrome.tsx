/**
 * Pieces every menu page shares: the top bar, the footer, the icons and the
 * court lines drawn behind each page's header band.
 */

import type React from 'react';

import type { MenuPage } from '../../state/store';
import { useStore } from '../../state/store';
import { fullName, rosterPlayer } from '../../career/roster';
import { useCareer } from '../../career/useCareer';
import { PlayerArt } from './art';
import { guest } from './guests';

/** What every page can do: move to another page, and start things. */
export type SiteActions = {
  go: (page: MenuPage) => void;
  onPlayAi: () => void;
  onHost: () => void;
  onPractice: () => void;
  onCustomize: () => void;
  onJoinRoom: (code: string) => void;
  /** Career: build a new player, or go back to the saved one. */
  onNewCareer: () => void;
  onContinueCareer: () => void;
  onResumeMatch: (kind: 'ai' | 'career') => void;
};

const PAGES: { id: MenuPage; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'play', label: 'Play' },
  { id: 'players', label: 'Players' },
  { id: 'venues', label: 'Venues' },
  { id: 'guide', label: 'How to play' },
  { id: 'settings', label: 'Settings' },
];

export function BallLogo({ size = 32 }: { size?: number }): React.ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <circle cx="15" cy="15" r="13" fill="#d8f224" />
      <path d="M5 8 Q15 15 5 22 M25 8 Q15 15 25 22" fill="none" stroke="#070d1a" strokeWidth="2" />
    </svg>
  );
}

export function PlayIcon(): React.ReactElement {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M5 3 L17 10 L5 17 Z" fill="currentColor" />
    </svg>
  );
}

/** A court seen from behind the baseline, drawn in faint lines. */
export function CourtLines({ variant = 'right' }: { variant?: 'right' | 'left' | 'flat' }): React.ReactElement {
  if (variant === 'flat') {
    return (
      <svg className="st-lines" viewBox="0 0 1100 340" preserveAspectRatio="none" aria-hidden="true">
        <g fill="none" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="3">
          <rect x="30" y="30" width="1040" height="280" />
          <line x1="550" y1="30" x2="550" y2="310" />
          <line x1="300" y1="100" x2="800" y2="100" />
          <line x1="300" y1="240" x2="800" y2="240" />
          <line x1="300" y1="100" x2="300" y2="240" />
          <line x1="800" y1="100" x2="800" y2="240" />
        </g>
      </svg>
    );
  }
  const flip = variant === 'left' ? 'translate(1440 0) scale(-1 1)' : undefined;
  return (
    <svg className="st-lines" viewBox="0 0 1440 720" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g transform={flip}>
        <polygon points="560,720 1440,720 1260,250 820,250" fill="#13235a" />
        <g fill="none" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="2">
          <polygon points="600,720 1400,720 1240,260 840,260" />
          <line x1="1040" y1="260" x2="1000" y2="720" />
          <line x1="700" y1="560" x2="1330" y2="560" />
          <line x1="790" y1="390" x2="1280" y2="390" />
        </g>
        <line x1="760" y1="470" x2="1310" y2="470" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="4" />
      </g>
    </svg>
  );
}

export function SiteNav(props: { page: MenuPage; actions: SiteActions }): React.ReactElement {
  const profile = useStore((s) => s.profile);
  const name = profile.name.trim();
  const quickAs = useStore((s) => s.quickAs);
  const hasCareer = useCareer((s) => s.career !== null);
  const character = profile.avatar.character;
  // Who you play as in quick matches: a collection player, Max, or your own.
  const as = quickAs ? rosterPlayer(quickAs) : undefined;
  const faceId = as ? as.id : character !== 'custom' ? character : null;
  const faceName = as ? fullName(as) : character !== 'custom' ? (guest(character)?.name ?? 'Max') : name || 'Player';
  return (
    <header className="st-topbar">
      <nav className="st-nav st-wrap" aria-label="Main">
        <button type="button" className="st-logo" onClick={() => props.actions.go('home')}>
          <BallLogo />
          <span>MAX TENNIS</span>
        </button>
        <ul className="st-navlinks">
          {PAGES.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="st-navlink"
                aria-current={props.page === p.id ? 'page' : undefined}
                onClick={() => props.actions.go(p.id)}
              >
                {p.label}
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="st-btn st-btn-lime st-nav-career"
          onClick={hasCareer ? props.actions.onContinueCareer : props.actions.onNewCareer}
        >
          {hasCareer ? 'Career' : 'New career'}
        </button>
        <button type="button" className="st-me" onClick={() => props.actions.go('players')}>
          {faceId ? (
            <PlayerArt id={faceId} framing="bust" className="st-me-face" />
          ) : (
            <span className="st-me-dot" style={{ backgroundColor: profile.color }} aria-hidden="true">
              {(name || 'P').charAt(0).toUpperCase()}
            </span>
          )}
          {/* Who you play as: the character's name, or yours for your own player. */}
          <span>{faceName}</span>
        </button>
      </nav>
    </header>
  );
}

export function SiteFooter(props: { actions: SiteActions }): React.ReactElement {
  return (
    <footer className="st-footer">
      <div className="st-wrap st-footer-row">
        <span>MAX Tennis · arcade tennis in your browser · desktop, keyboard and mouse</span>
        <ul className="st-footer-links">
          {PAGES.filter((p) => p.id !== 'home').map((p) => (
            <li key={p.id}>
              <button type="button" className="st-textlink" onClick={() => props.actions.go(p.id)}>
                {p.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}

/** A page's title, focusable so moving between pages can put focus on it. */
export function PageTitle(props: { id: string; children: React.ReactNode; className?: string }): React.ReactElement {
  return (
    <h1 id={props.id} tabIndex={-1} className={`st-display st-h1 ${props.className ?? ''}`}>
      {props.children}
    </h1>
  );
}
