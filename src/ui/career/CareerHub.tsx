/**
 * The career's home screen: who you are across the top, the story, and the
 * city map. Walking into a place on the map opens it here; the phone is
 * always in reach.
 */

import { useState } from 'react';
import type React from 'react';

import { displayName, effectiveAttributes, xpToNext } from '../../career/career';
import type { Career } from '../../career/career';
import { PLAYSTYLE_INFO, nationality } from '../../career/catalog';
import { useCareer } from '../../career/useCareer';
import { chapterInfo, mission } from '../../story/missions';
import { currentMainMission, isStoryComplete, openSideMissions } from '../../story/story';
import { unreadCount } from '../../world/world';
import { playUiClick } from '../../audio/sfx';
import { Portrait } from '../portraits';
import { CityMap } from '../world/CityMap';
import { Phone } from '../world/Phone';
import { Place } from '../world/Place';
import { ResumeMatch } from '../ResumeMatch';
import { SaveGames } from './SaveGames';
import { XpBar } from './controls';

function StoryBanner(props: { career: Career; onStory: () => void }): React.ReactElement {
  const { career } = props;
  const complete = isStoryComplete(career);
  const chapter = chapterInfo(Math.min(career.story.chapter, 6));
  const next = currentMainMission(career);
  const active = career.story.active ? mission(career.story.active.missionId) : undefined;
  const sides = openSideMissions(career).length;
  return (
    <button type="button" className={`hub-story venue-${chapter?.venue ?? 'beach'}`} onClick={props.onStory}>
      <span className="hub-story-kicker">{complete ? 'Story complete' : `Story · Chapter ${career.story.chapter}`}</span>
      <span className="hub-story-title">{complete ? 'The Road to Legend' : chapter?.title}</span>
      <span className="hub-story-next">
        {complete
          ? 'Replay scenes, finish side stories, retry missions.'
          : active
            ? `In progress: ${active.title}`
            : next
              ? `Next: ${next.title}`
              : ''}
        {sides > 0 && ` · ${sides} side ${sides === 1 ? 'story' : 'stories'} open`}
      </span>
      <span className="hub-story-cta">{complete ? 'Open story' : 'Continue story ▸'}</span>
    </button>
  );
}

export function CareerHub(props: {
  onPlay: (opponentId: string, kind: 'free' | 'showdown' | 'tour') => void;
  onMission: (id: string) => void;
  onStory: () => void;
  onCollection: () => void;
  onMenu: () => void;
  onNewCareer: () => void;
  onResumeMatch: (kind: 'ai' | 'career') => void;
}): React.ReactElement | null {
  const career = useCareer((s) => s.career);
  const saved = useCareer((s) => s.saved);
  const loadStatus = useCareer((s) => s.loadStatus);
  const remove = useCareer((s) => s.remove);
  const place = useCareer((s) => s.place);
  const setPlace = useCareer((s) => s.setPlace);
  const [phone, setPhone] = useState(false);
  const [saves, setSaves] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!career) return null;

  const nation = nationality(career.identity.nationality);
  const need = xpToNext(career.level);
  const eff = effectiveAttributes(career);
  const unread = unreadCount(career);

  return (
    <div className="hub-screen">
      <header className="hub-top">
        <button type="button" className="cr-back" onClick={props.onMenu}>
          ← Main menu
        </button>
        <div className="hub-id">
          <Portrait color={career.color} avatar={career.avatar} alt="" className="hub-me" />
          <div>
            <h1 className="hub-name">{displayName(career)}</h1>
            <p className="cr-muted cr-small">
              {career.identity.nickname && <>&ldquo;{career.identity.nickname}&rdquo; · </>}
              {nation.flag} {nation.name} · {PLAYSTYLE_INFO[career.playstyle].label}
            </p>
          </div>
        </div>
        <XpBar level={career.level} xp={career.xp} need={need} className="hub-xp" />
        <dl className="hub-figures">
          <div>
            <dt>Record</dt>
            <dd>
              {career.record.wins}–{career.record.losses}
            </dd>
          </div>
          <div>
            <dt>Credits</dt>
            <dd>{career.money.toLocaleString()}</dd>
          </div>
          <div>
            <dt>Dev points</dt>
            <dd className={career.devPoints > 0 ? 'cr-lime' : ''}>{career.devPoints}</dd>
          </div>
          <div>
            <dt>OVR</dt>
            <dd>{Math.round(Object.values(eff).reduce((s, v) => s + v, 0) / 10)}</dd>
          </div>
        </dl>
      </header>

      {loadStatus === 'recovered' && (
        <p className="cr-warning hub-banner" role="status">
          Your last save could not be read, so the backup from just before it was loaded.
        </p>
      )}
      {!saved && (
        <p className="cr-warning hub-banner" role="alert">
          This browser refused to save. Progress from now on may be lost when you close the page.
        </p>
      )}

      {place ? (
        <Place
          place={place}
          career={career}
          onLeave={() => {
            playUiClick();
            setPlace(null);
          }}
          onPlay={props.onPlay}
          onMission={props.onMission}
          onCollection={props.onCollection}
        />
      ) : (
        <>
          <ResumeMatch kind="career" onResume={props.onResumeMatch} />
          <StoryBanner career={career} onStory={props.onStory} />
          <CityMap
            career={career}
            onEnter={(to) => {
              playUiClick();
              setPlace(to);
            }}
          />
          <div className="wd-foot">
            {confirmDelete ? (
              <span className="hub-confirm" role="alert">
                Delete this career for good?
                <button
                  type="button"
                  className="cr-btn cr-btn-danger"
                  onClick={() => {
                    remove();
                    props.onMenu();
                  }}
                >
                  Delete
                </button>
                <button type="button" className="cr-btn cr-btn-ghost" onClick={() => setConfirmDelete(false)}>
                  Keep
                </button>
              </span>
            ) : (
              <>
                <button type="button" className="hub-tab" onClick={() => setSaves(true)}>
                  Save / load game
                </button>
                <button type="button" className="hub-tab hub-tab-quiet" onClick={props.onNewCareer}>
                  New career
                </button>
                <button type="button" className="hub-tab hub-tab-quiet" onClick={() => setConfirmDelete(true)}>
                  Delete career
                </button>
              </>
            )}
          </div>
        </>
      )}

      <button
        type="button"
        className="wd-phone-btn"
        aria-label={unread > 0 ? `Phone, ${unread} unread` : 'Phone'}
        onClick={() => {
          playUiClick();
          setPhone(true);
        }}
      >
        <span className="wd-phone-glyph" aria-hidden="true" />
        Phone
        {unread > 0 && <span className="hub-dot">{unread}</span>}
      </button>
      {saves && (
        <div className="pm" role="dialog" aria-modal="true" aria-labelledby="sg-title">
          <div className="pm-card pm-wide">
            <h2 id="sg-title" className="pm-title">Save games</h2>
            <SaveGames />
            <button type="button" className="pm-btn" onClick={() => setSaves(false)}>
              Close
            </button>
          </div>
        </div>
      )}
      {phone && <Phone career={career} onClose={() => setPhone(false)} />}
    </div>
  );
}
