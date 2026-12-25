/**
 * What arrives on the phone: messages (some with replies that change bonds)
 * and posts on Rally, the made-up tennis network. Each arrives once, on the
 * day its conditions first hold; world.ts does the delivering.
 */

import type { Cond, Effects } from '../story/types';
import { BRANDS, CONTRACTS } from '../tour/sponsors';

export type Reply = { text: string; effects?: Effects; answer: string };
export type Message = {
  id: string;
  /** A story character, or 'tour' for the tour office. */
  from: string;
  text: string;
  when: Cond[];
  replies?: Reply[];
};
export type Post = { id: string; who: string; text: string; when: Cond[]; likes: number };

/** Accounts that are not story characters or players. */
export const ACCOUNTS: Record<string, { name: string; handle: string }> = {
  tour: { name: 'Tour Office', handle: '@touroffice' },
  baseline: { name: 'The Baseline', handle: '@thebaseline' },
  solano: { name: 'Port Solano Courts', handle: '@solanocourts' },
  ...Object.fromEntries(Object.entries(BRANDS).map(([id, b]) => [id, { name: b.name, handle: `@${id}` }])),
};

const bond = (id: string, n = 1): Effects => ({ bonds: { [id]: n } });

export const MESSAGES: Message[] = [
  // Chapter 1
  {
    id: 'm-sam-tryout', from: 'sam', when: [{ done: 'c1-arrival' }],
    text: 'Tryout today!! How are you feeling? Be honest.',
    replies: [
      { text: 'Ready. Let’s go.', effects: bond('sam'), answer: 'THAT is my best friend. I already told everyone you’re winning.' },
      { text: 'Nervous.', effects: bond('sam'), answer: 'Good. Nervous means it matters. I’ll be the loud one by the fence.' },
    ],
  },
  { id: 'm-rosa-rules', from: 'rosa', when: [{ done: 'c1-tryout' }], text: 'Rosa here. Three rules. Sleep. Train when you are fresh, not when you are bored. Never be late. That is all.' },
  {
    id: 'm-teo-key', from: 'teo', when: [{ done: 'c1-night' }],
    text: 'The floodlight switch is behind the third bin. I did not tell you this.',
    replies: [
      { text: 'Thank you, Teo.', effects: bond('teo'), answer: 'Turn them off after. The moths need rest too.' },
      { text: 'What switch? 😇', effects: bond('teo'), answer: 'Ha! You learn fast.' },
    ],
  },
  { id: 'm-tour-cup', from: 'tour', when: [{ done: 'c1-night' }], text: 'INVITATION: Port Solano Summer Cup. Semi-final and final at the Stadium. Your place is confirmed.' },
  {
    id: 'm-tomas-cup', from: 'tomas', when: [{ won: 'c1-cup' }],
    text: 'I watched the final again. I was winning until I was not. Rematch soon, eh?',
    replies: [
      { text: 'Any time. You hit like a truck.', effects: bond('tomas'), answer: 'A FAST truck. Thank you. Respect.' },
      { text: 'Bring tacos.', effects: bond('tomas'), answer: 'Finally somebody who understands tennis.' },
    ],
  },
  { id: 'm-tour-open', from: 'tour', when: [{ done: 'c1-cup' }], text: 'You are on the tour list. There is a Challenger in Port Solano every week: enter at the Stadium, Wednesday to Saturday. Points count toward the world rankings.' },
  // Chapter 2
  {
    id: 'm-priya-intro', from: 'priya', when: [{ done: 'c2-baseline' }],
    text: 'Your interview is live. Reads well. One follow-up, on the record: what do you want people to remember?',
    replies: [
      { text: 'That I never stopped running.', effects: bond('priya'), answer: 'That’s my headline. Thank you.' },
      { text: 'Ask me after I win something big.', effects: bond('priya'), answer: 'I will. I keep notes.' },
      { text: 'No comment.', answer: 'Noted. Also a quote, technically.' },
    ],
  },
  { id: 'm-dani-stock', from: 'dani', when: [{ done: 'c2-offers' }], text: 'New rackets on the wall. I put one aside with your name on it. You still have to pay for it, I’m not a charity.' },
  { id: 'm-tour-sponsors', from: 'tour', when: [{ done: 'c2-offers' }], text: 'Sponsors may now offer you contracts. Read them at the Tennis Center. You can hold two at a time.' },
  { id: 'm-tour-regional', from: 'tour', when: [{ done: 'c2-ladder' }], text: 'INVITATION: Coastal Regional Championship, at the Stadium. Players to beat: Marchetti, and whoever survives the other half.' },
  {
    id: 'm-rosa-regional', from: 'rosa', when: [{ done: 'c2-regional' }],
    text: 'I looked at your footwork from the Regional. Better. Still ugly on the left.',
    replies: [
      { text: 'I’ll fix it this week.', effects: bond('rosa'), answer: 'I know you will. Six o’clock.' },
      { text: 'Was that a compliment?', effects: bond('rosa'), answer: 'Do not tell anyone.' },
    ],
  },
  // Chapter 3
  {
    id: 'm-aria-first', from: 'aria', when: [{ done: 'c3-clash' }],
    text: 'Who gave you my number? Never mind. Your return is late on wide serves. Fix it, or this will be boring.',
    replies: [
      { text: 'Thanks. I mean it.', effects: bond('aria'), answer: 'It wasn’t a favour. ...You’re welcome.' },
      { text: 'You’re watching my matches?', effects: bond('aria'), answer: 'I watch everyone. Don’t get ideas.' },
      { text: 'Worry about your own game.', effects: bond('aria', -1), answer: 'I never have to.' },
    ],
  },
  { id: 'm-sam-wrist', from: 'sam', when: [{ done: 'c3-wrist' }], text: 'Ice. Rest. Ice again. I made a chart. There are colours on it.' },
  {
    id: 'm-teo-open', from: 'teo', when: [{ done: 'c3-pier' }],
    text: 'Forty years I prepare these courts. For the Open I painted the lines twice. Win or lose, they are straight for you.',
    replies: [
      { text: 'I’ll make you proud.', effects: bond('teo'), answer: 'You did that already. Now play.' },
      { text: 'They’ve never looked better.', effects: bond('teo'), answer: 'You noticed! Nobody notices lines.' },
    ],
  },
  // Chapter 4
  {
    id: 'm-marlowe-plan', from: 'marlowe', when: [{ done: 'c4-agent' }],
    text: 'Champ! Flights booked, hotel booked, croissants researched. Anything you need from me?',
    replies: [
      { text: 'Just let me play tennis.', effects: bond('marlowe'), answer: 'Done. I’ll do the shouting.' },
      { text: 'A bigger room for Sam’s bags.', effects: bond('sam'), answer: 'I saw the bags. Already upgraded.' },
    ],
  },
  { id: 'm-tour-paris', from: 'tour', when: [{ done: 'c4-paris' }], text: 'QUALIFYING: you are entered in the professional qualifying event in Paris. Grass court. Good luck.' },
  {
    id: 'm-viktor', from: 'viktor', when: [{ done: 'c4-viktor' }],
    text: 'Good match. I am old and I sleep well after good matches. You?',
    replies: [
      { text: 'Not a minute. Still replaying it.', effects: bond('viktor'), answer: 'This stops around thirty. Enjoy it.' },
      { text: 'Like a stone.', effects: bond('viktor'), answer: 'Then you will last long in this sport.' },
    ],
  },
  { id: 'm-priya-lumiere', from: 'priya', when: [{ done: 'c4-lumiere' }], text: 'My editor just asked how to spell your name. I told her to learn it.' },
  // Chapter 5
  {
    id: 'm-sam-muscles', from: 'sam', when: [{ done: 'c5-sam' }],
    text: 'Reading about knees. Knees are a design mistake. How’s yours?',
    replies: [
      { text: 'Fine. Miss you out here.', effects: bond('sam'), answer: 'Miss you too. Win something so I can shout at a laptop.' },
      { text: 'Stop studying, start sleeping.', effects: bond('sam'), answer: 'That’s MY line, I’m the physio.' },
    ],
  },
  { id: 'm-tour-harbour', from: 'tour', when: [{ done: 'c5-reborn' }], text: 'INVITATION: Harbour Masters, Sydney. International championship. The draw includes Moreau and Quinn.' },
  {
    id: 'm-zara', from: 'zara', when: [{ done: 'c5-harbour' }],
    text: 'You made me run on Sunday. Nobody makes me run on Sundays.',
    replies: [
      { text: 'Get used to it.', effects: bond('zara'), answer: 'Good. I was getting bored up here.' },
      { text: 'It was an honour.', effects: bond('zara'), answer: 'Save the honour. Bring the forehand.' },
    ],
  },
  // Chapter 6
  {
    id: 'm-duval', from: 'duval', when: [{ done: 'c6-maestro' }],
    text: 'A young friend taught me to send messages. I will send only one. Play the ball, not the occasion.',
    replies: [
      { text: 'I’ll remember that.', effects: bond('duval'), answer: 'I sent two. Forgive me.' },
      { text: 'Your friend is a good teacher.', effects: bond('duval'), answer: 'She is nine. She is merciless.' },
    ],
  },
  {
    id: 'm-aria-crown', from: 'aria', when: [{ done: 'c6-eve' }],
    text: 'Can’t sleep either?',
    replies: [
      { text: 'See you out there.', effects: bond('aria'), answer: 'See you out there. Don’t hold back.' },
      { text: 'Whatever happens, thank you.', effects: bond('aria'), answer: 'Same. Now go to bed.' },
    ],
  },
  { id: 'm-rosa-end', from: 'rosa', when: [{ done: 'c6-crown' }], text: 'Take one day off. ONE. Then come home. There are kids here who want to know how you did it.' },
  // Sponsors, when a contract's goal is reached
  ...CONTRACTS.map((c): Message => ({
    id: `m-deal-${c.id}`,
    from: c.brand,
    when: [{ flag: `deal-${c.id}`, min: 1 }],
    text: `“${c.title}”: goal reached! Your bonus of ${c.bonus.toLocaleString('en')} credits is paid.${c.item ? ' There is something special in your locker, too.' : ''}`,
  })),
];

export const POSTS: Post[] = [
  { id: 'p-title-challenger', who: 'solano', when: [{ flag: 'title-challenger', min: 1 }], likes: 320, text: '{name} takes a Challenger title. The first tour points taste best.' },
  { id: 'p-title-tour', who: 'baseline', when: [{ flag: 'title-tour', min: 1 }], likes: 8800, text: 'A tour title for {name}. The locker room is starting to notice.' },
  { id: 'p-title-masters', who: 'baseline', when: [{ flag: 'title-masters', min: 1 }], likes: 46000, text: '{name} is a MASTERS champion. We need a bigger headline font.' },
  { id: 'p-title-major', who: 'tour', when: [{ flag: 'title-major', min: 1 }], likes: 190000, text: 'Your World Tennis Classic champion: {name}.' },
  { id: 'p-tryouts', who: 'solano', when: [], likes: 34, text: 'Tryouts at the academy this week. Two places. Bring water, bring courage.' },
  { id: 'p-sam-tryout', who: 'sam', when: [{ done: 'c1-tryout' }], likes: 12, text: 'My best friend just walked onto Rosa Vidal’s court and did NOT faint. Proud.' },
  { id: 'p-cup-won', who: 'solano', when: [{ won: 'c1-cup' }], likes: 210, text: 'We have a new Summer Cup champion: {name}! The tacos afterwards were also excellent.' },
  { id: 'p-cup-lost', who: 'solano', when: [{ lost: 'c1-cup' }], likes: 160, text: 'What a Summer Cup. {name} fought for every ball. Keep an eye on this one.' },
  { id: 'p-interview', who: 'baseline', when: [{ done: 'c2-baseline' }], likes: 480, text: 'NEW: “A name to learn.” Priya Shah meets {name}, the newcomer from Port Solano.' },
  { id: 'p-regional', who: 'baseline', when: [{ won: 'c2-regional' }], likes: 1300, text: 'Regional champion {name} came from nowhere. Nowhere has good courts, apparently.' },
  { id: 'p-aria', who: 'aria', when: [{ done: 'c3-comet' }], likes: 9400, text: 'Training week in a small town. The courts are better than people say. So is one of the players.' },
  { id: 'p-open-won', who: 'baseline', when: [{ won: 'c3-open' }], likes: 5200, text: 'STUNNER: {name} wins the Solano Open. Teo the groundskeeper is reported to be “not crying”.' },
  { id: 'p-open-lost', who: 'baseline', when: [{ lost: 'c3-open' }], likes: 3900, text: 'Castellane’s side of the draw was brutal, but {name} is ready for the tour.' },
  { id: 'p-paris', who: 'sam', when: [{ done: 'c4-paris' }], likes: 88, text: 'PARIS!! I have bought a beret. There will be photos. You cannot stop me.' },
  { id: 'p-viktor', who: 'viktor', when: [{ done: 'c4-viktor' }], likes: 7100, text: 'Played {name} today. Strong hands. Young knees. I miss my young knees.' },
  { id: 'p-lumiere', who: 'baseline', when: [{ won: 'c4-lumiere' }], likes: 21000, text: '{name} WINS THE LUMIÈRE. First pro title. Remember where you were.' },
  { id: 'p-gala', who: 'marlowe', when: [{ done: 'c5-gala' }], likes: 640, text: 'Great night at the gala. My client ate eleven tiny sandwiches. A champion in every category.' },
  { id: 'p-harbour', who: 'zara', when: [{ won: 'c5-harbour' }], likes: 88000, text: 'Beaten fair and square in Sydney. {name}, enjoy the view. I’m coming to get it back.' },
  { id: 'p-maestro', who: 'duval', when: [{ done: 'c6-maestro' }], likes: 120000, text: 'One last season. One last Crown. Let us make it a beautiful one.' },
  { id: 'p-number1', who: 'baseline', when: [{ flag: 'number1', min: 1 }], likes: 154000, text: 'IT’S OFFICIAL: {name} is the new world number one.' },
  { id: 'p-crown-won', who: 'aria', when: [{ won: 'c6-crown' }], likes: 230000, text: 'From a tryout in Port Solano to the Crown. Congratulations, {first}. See you next year. I’ll win that one.' },
  { id: 'p-crown-lost', who: 'baseline', when: [{ lost: 'c6-crown' }], likes: 140000, text: 'The Crown got away, the love did not. The whole stadium stood up for {name}.' },
];
