/**
 * The city: an illustrated map with six places to walk into, the day and your
 * energy, and flights to the other cities the story has opened.
 */

import { memo, useState } from 'react';
import type React from 'react';

import type { Career } from '../../career/career';
import { useCareer } from '../../career/useCareer';
import { playUiClick } from '../../audio/sfx';
import { VENUES } from '../../game/venues';
import type { Venue } from '../../game/venues';
import type { Location } from '../../story/types';
import { CITY_CHAPTER, cityOpen, showdownOpen, weekOf, weekday } from '../../world/world';
import { eventsInWeek } from '../../tour/events';
import { entryState } from '../../tour/tour';
import { CITY_NAME, PLACES, PLACE_AT, PLACE_BLURB, PLACE_NAME, missionsAt } from './places';

type Look = { sky: [string, string]; far: string; ground: string; park: string; water: string; road: string; walls: string[]; roof: string; court: string };

const LOOK: Record<Venue, Look> = {
  beach: {
    sky: ['#ff9d6c', '#ffd9a0'], far: '#c97b5a', ground: '#e6c894', park: '#8fae5d', water: '#2f9db8', road: '#c9a56f',
    walls: ['#fff3df', '#f7dcc0', '#f2c6a0', '#e9e2d2'], roof: '#c8573a', court: '#c65f34',
  },
  paris: {
    sky: ['#8fb7e8', '#e8eefa'], far: '#9db0cc', ground: '#cfc6b2', park: '#6f9a52', water: '#5f8fb0', road: '#a89f8c',
    walls: ['#efe6d3', '#e4d8bf', '#dccfb4', '#f3ecdd'], roof: '#5c6b80', court: '#4f8a3a',
  },
  sydney: {
    sky: ['#3c86d8', '#bfe3f7'], far: '#6f93ab', ground: '#d3cdb8', park: '#5f9b5a', water: '#1f77b4', road: '#aaa598',
    walls: ['#eef3f7', '#d5e2ea', '#c1d3de', '#f6f1e6'], roof: '#6d8496', court: '#2f6fb5',
  },
};

/** The same town every time: a small seeded generator. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

type House = { x: number; y: number; w: number; h: number; wall: string; tree: boolean };

function town(city: Venue): House[] {
  const rnd = seeded({ beach: 77, paris: 1889, sydney: 1973 }[city]);
  const out: House[] = [];
  const tall = { beach: 30, paris: 44, sydney: 74 }[city];
  for (let row = 0; row < 9; row++) {
    for (let i = 0; i < 24; i++) {
      const x = 30 + i * 49 + (row % 2) * 22 + rnd() * 12;
      const y = 226 + row * 41 + rnd() * 8;
      const pick = rnd();
      const height = 16 + rnd() * tall * (row < 3 ? 1 : 0.55);
      // Leave the places, their labels and the roads clear.
      if (PLACES.some((p) => Math.abs(PLACE_AT[p][0] - x) < 108 && y - PLACE_AT[p][1] > -66 && y - PLACE_AT[p][1] < 78)) continue;
      if (ROADS.some(([a, b]) => nearRoad(x, y, PLACE_AT[a], PLACE_AT[b]))) continue;
      if (y > shore(x) - 14 || pick < 0.18) continue;
      out.push({ x, y, w: 26 + rnd() * 12, h: height, wall: LOOK[city].walls[Math.floor(rnd() * 4)], tree: pick < 0.45 });
    }
  }
  return out;
}

const ROADS: [Location, Location][] = [
  ['home', 'store'], ['home', 'academy'], ['store', 'center'], ['academy', 'center'], ['center', 'stadium'], ['center', 'training'], ['stadium', 'training'],
];

function nearRoad(x: number, y: number, [ax, ay]: [number, number], [bx, by]: [number, number]): boolean {
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(x - ax - t * (bx - ax), y - 6 - ay - t * (by - ay)) < 30;
}

/** The top of the drawing is only sky; this much of it is left out. */
const SKY_CUT = 60;

/** The waterline along the bottom of the map. */
const shore = (x: number) => 575 + 14 * Math.sin(x / 150) - 0.00004 * (x - 600) ** 2;
const SHORE_PATH = `M0 620 L${Array.from({ length: 41 }, (_, i) => `${i * 30} ${shore(i * 30).toFixed(1)}`).join(' L')} L1200 620 Z`;

function Landmark(props: { city: Venue; look: Look }): React.ReactElement {
  if (props.city === 'paris') {
    return (
      <g transform="translate(700 205)" fill="#7a6a58">
        <path d="M-38 0 Q-12 -40 -7 -100 L-3 -150 H3 L7 -100 Q12 -40 38 0 H22 Q0 -34 -22 0 Z" />
        <rect x="-24" y="-38" width="48" height="6" />
        <rect x="-13" y="-84" width="26" height="5" />
        <rect x="-1" y="-168" width="2" height="20" />
      </g>
    );
  }
  if (props.city === 'sydney') {
    return (
      <g transform="translate(640 208)">
        <path d="M-330 0 Q-190 -118 -50 0" fill="none" stroke="#4d5f6e" strokeWidth="9" />
        <path d="M-330 0 H-50" stroke="#4d5f6e" strokeWidth="6" />
        {Array.from({ length: 11 }, (_, i) => {
          const t = (i + 1) / 12;
          return <path key={i} d={`M${-330 + 280 * t} 0 V${-236 * t * (1 - t)}`} stroke="#4d5f6e" strokeWidth="2.5" />;
        })}
        <g fill="#fbfbf6" stroke="#cfd8dd" strokeWidth="1.5">
          <path d="M20 0 Q28 -58 84 -62 Q72 -26 76 0 Z" />
          <path d="M62 0 Q74 -76 136 -80 Q118 -34 122 0 Z" />
          <path d="M110 0 Q122 -52 172 -56 Q158 -24 162 0 Z" />
        </g>
        <rect x="8" y="-3" width="166" height="8" fill="#b9a58a" />
      </g>
    );
  }
  return (
    <g>
      <circle cx="760" cy="128" r="46" fill="#fff0c2" />
      <path d="M0 206 Q160 92 330 176 Q470 118 640 190 Q820 130 1000 182 Q1120 142 1200 176 V215 H0 Z" fill={props.look.far} opacity="0.75" />
    </g>
  );
}

function Building(props: { place: Location; look: Look }): React.ReactElement {
  const { look } = props;
  const court = (x: number, y: number, s = 1) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-34 14 L-20 -14 H34 L20 14 Z" fill={look.court} stroke="#fff" strokeWidth="2" />
      <path d="M-27 0 H27" stroke="#fff" strokeWidth="2.5" />
    </g>
  );
  switch (props.place) {
    case 'home':
      return (
        <g>
          <rect x="-34" y="-34" width="68" height="40" fill="#fff6e6" />
          <path d="M-44 -32 L0 -66 L44 -32 Z" fill={look.roof} />
          <rect x="-8" y="-18" width="16" height="24" fill="#7a4a2c" />
          <rect x="-27" y="-22" width="13" height="12" fill="#ffd76b" />
          <rect x="14" y="-22" width="13" height="12" fill="#ffd76b" />
        </g>
      );
    case 'store':
      return (
        <g>
          <rect x="-46" y="-46" width="92" height="52" fill="#f3f6fb" />
          <rect x="-46" y="-60" width="92" height="18" fill="#1f5fd6" />
          <rect x="-38" y="-24" width="50" height="24" fill="#9fd0f2" />
          <rect x="20" y="-24" width="17" height="30" fill="#3a4b66" />
          <path d="M-50 -42 h100 l6 13 h-112 Z" fill="#e8503a" />
          {[-38, -14, 10, 34].map((x) => (
            <path key={x} d={`M${x} -42 h12 l1 13 h-14 Z`} fill="#fff" />
          ))}
        </g>
      );
    case 'academy':
      return (
        <g>
          {court(-34, -4)}
          {court(38, -4)}
          <rect x="-26" y="-58" width="52" height="34" fill="#fff6e6" />
          <path d="M-32 -56 H32 L24 -70 H-24 Z" fill="#2d8f6f" />
          <rect x="-6" y="-42" width="12" height="18" fill="#2d8f6f" />
        </g>
      );
    case 'center':
      return (
        <g>
          <path d="M-46 6 V-52 Q0 -82 46 -52 V6 Z" fill="#dfe9f5" />
          {[-34, -17, 0, 17].map((x) => (
            <rect key={x} x={x} y="-46" width="13" height="42" fill="#6ea8ff" />
          ))}
          <path d="M-50 -50 Q0 -84 50 -50" fill="none" stroke="#16346b" strokeWidth="6" />
        </g>
      );
    case 'stadium':
      return (
        <g>
          <ellipse cx="0" cy="-10" rx="74" ry="36" fill="#22365f" />
          <ellipse cx="0" cy="-22" rx="74" ry="34" fill="#e9eef6" />
          <ellipse cx="0" cy="-20" rx="56" ry="24" fill="#f0893b" />
          <ellipse cx="0" cy="-17" rx="46" ry="18" fill="#22365f" />
          {court(0, -16, 0.95)}
          {[-66, 66].map((x) => (
            <g key={x}>
              <path d={`M${x} -26 V-80`} stroke="#dfe6f0" strokeWidth="4" />
              <rect x={x - 11} y="-90" width="22" height="11" fill="#fff6c8" />
            </g>
          ))}
        </g>
      );
    default:
      return (
        <g>
          {court(-38, -22, 0.9)}
          {court(36, -22, 0.9)}
          {court(-2, 6, 0.9)}
          <path d="M-74 -44 V8 M74 -44 V8" stroke="#dfe6f0" strokeWidth="3" />
        </g>
      );
  }
}

/** The drawing never changes within a city, so it is drawn once. */
const Drawing = memo(function Drawing(props: { city: Venue }): React.ReactElement {
  const look = LOOK[props.city];
  return (
    <svg viewBox={`0 ${SKY_CUT} 1200 ${620 - SKY_CUT}`} className="wd-svg" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="wd-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={look.sky[0]} />
          <stop offset="1" stopColor={look.sky[1]} />
        </linearGradient>
      </defs>
      <rect width="1200" height="230" fill="url(#wd-sky)" />
      {props.city === 'sydney' && <rect y="196" width="1200" height="30" fill={look.water} />}
      <Landmark city={props.city} look={look} />
      <rect y="204" width="1200" height="420" fill={look.ground} />
      {props.city === 'paris' && (
        <path d="M0 232 Q300 214 560 250 T1200 226" fill="none" stroke={look.water} strokeWidth="20" />
      )}
      <ellipse cx="520" cy="555" rx="120" ry="24" fill={look.park} />
      <ellipse cx="1090" cy="430" rx="90" ry="40" fill={look.park} />
      <ellipse cx="70" cy="290" rx="90" ry="30" fill={look.park} />
      {ROADS.map(([a, b]) => (
        <path key={a + b} d={`M${PLACE_AT[a].join(' ')} L${PLACE_AT[b].join(' ')}`} stroke={look.road} strokeWidth="20" strokeLinecap="round" />
      ))}
      {ROADS.map(([a, b]) => (
        <path key={a + b} d={`M${PLACE_AT[a].join(' ')} L${PLACE_AT[b].join(' ')}`} stroke="#fff" strokeOpacity="0.6" strokeWidth="2" strokeDasharray="10 12" />
      ))}
      <path d={SHORE_PATH} fill={look.water} />
      <path d={SHORE_PATH} fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="4" />
      {town(props.city).map((h, i) =>
        h.tree ? (
          <g key={i}>
            <rect x={h.x - 2} y={h.y - 10} width="4" height="10" fill="#6d4a2f" />
            <circle cx={h.x} cy={h.y - 17} r="11" fill={look.park} stroke="rgba(0,0,0,0.12)" strokeWidth="2" />
          </g>
        ) : (
          <g key={i}>
            <rect x={h.x - h.w / 2} y={h.y - h.h} width={h.w} height={h.h} fill={h.wall} />
            <rect x={h.x + h.w / 2 - 7} y={h.y - h.h} width="7" height={h.h} fill="rgba(20,30,60,0.14)" />
            {props.city === 'sydney' && h.h > 34 ? (
              <rect x={h.x - h.w / 2} y={h.y - h.h - 4} width={h.w} height="5" fill={look.roof} />
            ) : (
              <path d={`M${h.x - h.w / 2 - 3} ${h.y - h.h} L${h.x} ${h.y - h.h - 13} L${h.x + h.w / 2 + 3} ${h.y - h.h} Z`} fill={look.roof} />
            )}
            <path d={`M${h.x - 8} ${h.y - h.h + 9} h5 M${h.x + 1} ${h.y - h.h + 9} h5`} stroke="#4a6485" strokeWidth="5" />
          </g>
        ),
      )}
      {PLACES.map((p) => (
        <g key={p} transform={`translate(${PLACE_AT[p].join(' ')}) scale(1.12)`}>
          <ellipse cx="0" cy="4" rx="82" ry="20" fill="rgba(20,30,60,0.16)" />
          <Building place={p} look={look} />
        </g>
      ))}
    </svg>
  );
});

export function CityMap(props: { career: Career; onEnter: (place: Location) => void }): React.ReactElement {
  const { career } = props;
  const { day, energy, city } = career.world;
  const rest = useCareer((s) => s.rest);
  const travel = useCareer((s) => s.travel);
  const [flying, setFlying] = useState(false);

  return (
    <section className="wd-map" aria-label={`Map of ${CITY_NAME[city]}`}>
      <div className="wd-bar">
        <h2 className="wd-city">{CITY_NAME[city]}</h2>
        <span className="wd-day">
          {weekday(day)} · Day {day} · Week {weekOf(day)}
        </span>
        <span className="wd-energy">
          Energy
          <span className="wd-energy-track" role="meter" aria-label="Energy" aria-valuemin={0} aria-valuemax={100} aria-valuenow={energy}>
            <span className={energy < 25 ? 'is-low' : ''} style={{ width: `${energy}%` }} />
          </span>
          {energy}
        </span>
        <span className="wd-bar-gap" />
        <button type="button" className="cr-btn cr-btn-ghost wd-sm" aria-expanded={flying} onClick={() => setFlying(!flying)}>
          Travel
        </button>
        <button
          type="button"
          className="cr-btn cr-btn-ghost wd-sm"
          onClick={() => {
            playUiClick();
            rest();
          }}
        >
          Sleep
        </button>
      </div>

      {flying && (
        <div className="wd-travel">
          {VENUES.map((v) => {
            const open = cityOpen(career, v);
            return (
              <button
                key={v}
                type="button"
                className={`wd-flight venue-${v}`}
                disabled={!open || v === city}
                onClick={() => {
                  playUiClick();
                  travel(v);
                  setFlying(false);
                }}
              >
                <span className="wd-flight-name">{CITY_NAME[v]}</span>
                <span className="cr-small">
                  {v === city ? 'You are here' : open ? 'Fly · takes a day' : `Opens in chapter ${CITY_CHAPTER[v]}`}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="wd-scroll">
        <div className="wd-canvas">
          <Drawing city={city} />
          <span className="wd-dusk" style={{ opacity: Math.max(0, (75 - energy) / 75) * 0.5 }} aria-hidden="true" />
          {PLACES.map((p) => {
            const here = missionsAt(career, p);
            const main = here.find((m) => m.kind === 'main');
            const showdown = p === 'stadium' && showdownOpen(career);
            const tour =
              p === 'stadium' &&
              (career.tour.active !== null || eventsInWeek(weekOf(day)).some((e) => e.city === city && entryState(career, e, weekOf(day)) === 'open'));
            const [x, y] = PLACE_AT[p];
            return (
              <button
                key={p}
                type="button"
                className={`wd-place ${main ? 'is-story' : ''}`}
                style={{ left: `${(x / 1200) * 100}%`, top: `${((y - SKY_CUT) / (620 - SKY_CUT)) * 100}%` }}
                onClick={() => props.onEnter(p)}
              >
                <span className="wd-pins">
                  {main && <span className="wd-pin is-main">Story</span>}
                  {tour && <span className="wd-pin is-gold">{career.tour.active ? 'Your next round' : 'Tournament'}</span>}
                  {showdown && <span className="wd-pin is-gold">Showdown</span>}
                  {here.length > (main ? 1 : 0) && <span className="wd-pin">{here.length - (main ? 1 : 0)} side</span>}
                </span>
                <span className="wd-label">
                  <span className="wd-label-name">{PLACE_NAME[city][p]}</span>
                  <span className="wd-label-blurb">{PLACE_BLURB[p]}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
