/**
 * The main menu: a small site of five pages (Home, Play, Players, Venues,
 * How to play) behind one top bar.
 *
 * Pages switch in place, through the store, never through the address bar:
 * the page URL doubles as the invite link, so it is kept clean. Moving to a
 * page scrolls back to the top and puts focus on the page's title, so keyboard
 * and screen-reader users land where sighted users look.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

import { playUiClick } from '../audio/sfx';
import type { MenuPage } from '../state/store';
import { useStore } from '../state/store';
import { SiteFooter, SiteNav } from './site/chrome';
import type { SiteActions } from './site/chrome';
import { GuidePage } from './site/GuidePage';
import { HomePage } from './site/HomePage';
import { PlayPage } from './site/PlayPage';
import { PlayersPage } from './site/PlayersPage';
import { VenuesPage } from './site/VenuesPage';
import { SettingsPage } from './site/SettingsPage';
import './site/site.css';

export function LandingScreen(props: {
  onPlayAi: () => void;
  onHost: () => void;
  onPractice: () => void;
  onCustomize: () => void;
  onJoinRoom: (code: string) => void;
  onNewCareer: () => void;
  onContinueCareer: () => void;
  onResumeMatch: (kind: 'ai' | 'career') => void;
}): React.ReactElement {
  const page = useStore((s) => s.menuPage);
  const setMenuPage = useStore((s) => s.setMenuPage);
  /** The player picked on Home, for the Players page to open on. */
  const [pickedPlayer, setPickedPlayer] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  const go = useCallback(
    (next: MenuPage) => {
      playUiClick();
      if (next !== 'players') setPickedPlayer(null);
      moved.current = true;
      setMenuPage(next);
      // Same page again: still go back to its top.
      scroller.current?.scrollTo({ top: 0 });
    },
    [setMenuPage],
  );

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
    // Only after a move, not on first load, where focus belongs to the page.
    if (moved.current) {
      scroller.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    }
  }, [page]);

  const actions: SiteActions = {
    go,
    onPlayAi: props.onPlayAi,
    onHost: props.onHost,
    onPractice: props.onPractice,
    onCustomize: props.onCustomize,
    onJoinRoom: props.onJoinRoom,
    onNewCareer: props.onNewCareer,
    onContinueCareer: props.onContinueCareer,
    onResumeMatch: props.onResumeMatch,
  };

  const pickPlayer = (id: string) => {
    setPickedPlayer(id);
    go('players');
  };

  return (
    <div className="site" ref={scroller}>
      <SiteNav page={page} actions={actions} />
      <main className="st-main">
        {page === 'home' && <HomePage actions={actions} onPickPlayer={pickPlayer} />}
        {page === 'play' && <PlayPage actions={actions} />}
        {page === 'players' && <PlayersPage key={pickedPlayer ?? ''} actions={actions} initial={pickedPlayer} />}
        {page === 'venues' && <VenuesPage actions={actions} />}
        {page === 'guide' && <GuidePage actions={actions} />}
        {page === 'settings' && <SettingsPage actions={actions} />}
      </main>
      <SiteFooter actions={actions} />
    </div>
  );
}
