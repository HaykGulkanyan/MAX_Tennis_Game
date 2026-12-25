/**
 * Every scene of the story, chapter by chapter: the script.
 *
 * Lines can depend on what happened before (a won final, a choice, a bond),
 * so the same scene plays differently in different careers. Speakers are
 * story characters (story/characters.ts), collection players by roster id,
 * 'you' (never voiced) or the narrator.
 */

import type { CastMember, Choice, Cond, Effects, Line, Mood, Scene, SetId } from './types';

// --- Script helpers ---------------------------------------------------------------

const n = (text: string, ...cond: Cond[]): Line => ({ who: 'narrator', text, ...(cond.length ? { if: cond } : {}) });
const say = (who: string, text: string, o: Mood | Partial<Line> = {}): Line =>
  typeof o === 'string' ? { who, text, mood: o } : { who, text, ...o };
const you = (text: string): Line => ({ who: 'you', text });
const pick = (choices: Choice[], ...cond: Cond[]): Line => ({
  who: 'you',
  text: '',
  choices,
  ...(cond.length ? { if: cond } : {}),
});
const opt = (text: string, effects: Effects | null, ...reply: Line[]): Choice => ({
  text,
  ...(effects ? { effects } : {}),
  ...(reply.length ? { reply } : {}),
});
const scene = (id: string, title: string, set: SetId, cast: CastMember[], lines: Line[], night = false): Scene => ({
  id,
  title,
  set,
  cast,
  lines,
  ...(night ? { night } : {}),
});

/** Rosa is away during Chapter 5 if you took the Solaris deal. */
const ROSA_HERE: Cond = { any: [{ flag: 'solaris', max: 0 }, { flag: 'rosaBack', min: 1 }] };
const ROSA_AWAY: Cond = { not: ROSA_HERE };

// --- Chapter 1: Zero to One ----------------------------------------------------------

const CHAPTER_1: Scene[] = [
  scene('c1-arrival', 'Nothing but a Racket', 'home', ['sam'], [
    n('Port Solano. A seaside town with six public courts, one academy, and you.'),
    say('sam', '{first}! You are not dressed. Why are you not dressed?', { mood: 'surprised', spoken: 'Hey! You are not dressed. Why are you not dressed?' }),
    you("It's seven in the morning, Sam."),
    say('sam', "It's seven in the morning on TRYOUT DAY. Rosa Vidal is picking two new players for the academy. Two!"),
    say('sam', "I already signed you up. Don't be mad. Be grateful. Be dressed.", 'happy'),
    pick([
      opt("I'm going to win this whole thing one day.", { flags: { ambition: 2 }, bonds: { sam: 1 } },
        say('sam', "THAT's what I'm talking about. World number one, starting with breakfast.", 'happy')),
      opt('I just want to see how far I can go.', { flags: { ambition: 1 } },
        say('sam', "Honest. I like it. Let's find out together.")),
      opt('You signed me up without asking?', { bonds: { sam: -1 } },
        say('sam', "...Yes? Okay, in hindsight. But you'd have said no, and you'd have been wrong.", 'surprised')),
    ]),
    say('sam', "Grab your racket. The old one. It's the only one you've got."),
    n("A club racket, a hundred and fifty credits, and a friend who believes in you. It's a start."),
  ]),

  scene('c1-tryout-intro', 'The Tryout', 'court-solano', ['rosa', 'leo-brandt'], [
    n('The Solano Academy courts. Twenty hopefuls. Two places.'),
    say('rosa', "You're {first}? Sam's friend. He talks a lot about you.", { mood: 'focused', spoken: "So you're Sam's friend. He talks a lot about you." }),
    say('rosa', "I don't care what he says. I care what the ball says."),
    say('rosa', "You'll play Leo Brandt. He's been here a year. Win two games off him and we'll talk."),
    say('leo-brandt', "Nothing personal. I just don't miss.", 'focused'),
    pick([
      opt("Then I'll make you run.", { flags: { tryoutFire: 1 } }, say('rosa', 'Good. Show me.')),
      opt("I'll do my best, Coach.", { bonds: { rosa: 1 } }, say('rosa', "Don't call me Coach yet.")),
    ]),
    say('rosa', 'One short set. First to four games. Go.'),
  ]),
  scene('c1-tryout-won', 'A Rosa Yes', 'court-solano', ['rosa', 'sam'], [
    say('sam', 'Did you SEE that? Two games! At least two whole games off Leo!', { mood: 'happy', act: 'cheer' }),
    say('rosa', 'Your footwork is a mess. Your serve toss drifts. Your backhand is a rumour.', 'focused'),
    say('rosa', 'Be here at six tomorrow. Not five past.'),
    say('sam', "Is that a yes? That's a yes. That's a Rosa yes!", 'surprised'),
    say('rosa', "It's a 'we'll see'. That's the only promise I make."),
  ]),
  scene('c1-tryout-lost', 'Not Yet', 'court-solano', ['rosa', 'sam'], [
    say('rosa', 'Leo had you on a string. You ran after every ball like it had insulted your family.', 'focused'),
    pick([
      opt('Give me another chance.', { bonds: { rosa: 1 } },
        say('rosa', "You don't need another chance. You need a thousand more hours.")),
      opt("I'll get better on my own.", { bonds: { rosa: -1 } },
        say('rosa', 'On your own? Everybody says that. Nobody does it.', 'angry')),
    ]),
    say('rosa', "But you never stopped running. That can't be taught. Six tomorrow. Don't be late."),
    say('sam', '...Wait. Did you get in? I think you got in!', 'happy'),
  ]),

  scene('c1-drills-intro', 'Six A.M.', 'court-solano', ['rosa'], [
    n('Six in the morning. The sea is grey, the court is wet, and Rosa is already there.'),
    say('rosa', 'Timing. Everybody wants power. Power is easy. Timing is the whole game.'),
    say('rosa', "Hit the ball in the sweet spot and you'll feel it in your chest before you hear it."),
    say('rosa', "Nia Okafor gets everything back. Perfect for practice. Hit three perfect shots against her. I don't care who wins."),
    pick([
      opt("Why do you coach, if you don't make promises?", { bonds: { rosa: 1 }, flags: { askedRosa: 1 } },
        say('rosa', 'Because I made a lot of promises when I played. I kept none of them.'),
        say('rosa', 'Now hit.')),
      opt("Let's go.", null, say('rosa', 'Good. Fewer words, more balls.')),
    ]),
  ]),
  scene('c1-drills-won', 'Like a Bell', 'court-solano', ['rosa'], [
    say('rosa', 'There. That one. Did you feel it?'),
    you('Like a bell.'),
    say('rosa', 'Like a bell. Remember that sound. Chase it every single day.', 'happy'),
  ]),
  scene('c1-drills-lost', 'Again Tomorrow', 'court-solano', ['rosa'], [
    say('rosa', "You're swinging at the ball like you're angry with it. Breathe. Watch it onto the strings."),
    say('rosa', "Again tomorrow. And the day after. That's the job."),
  ]),

  scene('c1-night', 'Floodlights', 'court-solano', ['sam', 'teo'], [
    n("After dark, the public courts belong to whoever has the key. Tonight, that's Teo."),
    say('teo', 'Ah, the famous {first}. Sam says you will be a champion. Sam also said that about his goldfish.', { mood: 'happy', spoken: 'Ah, the famous friend. Sam says you will be a champion. Sam also said that about his goldfish.' }),
    say('sam', 'Bubbles WAS a champion, Teo.', 'angry'),
    say('teo', 'Forty years I have looked after these courts. Rosa Vidal hit her first ball right there, by the net post. Did she tell you?'),
    pick([
      opt("She doesn't tell me anything.", { flags: { teoHint: 1 } },
        say('teo', 'No. She would not. Ask her one day, when you have earned it.')),
      opt('Tell me about her.', { bonds: { teo: 1 }, flags: { teoHint: 1 } },
        say('teo', 'The best player this town ever made. Then one bad year took it all away.'),
        say('teo', 'The rest is hers to tell. Ask her, when you have earned it.')),
    ]),
    say('sam', "Hey. Real talk, {first}. You're going to get good. Really good. I can feel it."),
    say('sam', "Me? I'm just happy to hit with you. Somebody's got to feed you balls."),
    pick([
      opt("We're doing this together, Sam.", { bonds: { sam: 2 } },
        say('sam', "...Okay, stop it, it's dusty out here, there's something in my eye.", 'happy')),
      opt('You could be good too, if you practised.', { bonds: { sam: 1 } },
        say('sam', 'Ha! Maybe. My backhand would need a miracle and a lawyer.', 'happy')),
    ]),
    say('teo', 'Lights off in ten minutes. Go home, champions.'),
  ], true),

  scene('c1-cup-intro', 'The Summer Cup', 'court-solano', ['tomas', 'rosa'], [
    n('The Port Solano Summer Cup. Eight players, a trophy the size of a coffee mug, and the whole town watching.'),
    say('tomas', "Ey! New face! You're Rosa's new project? I'm Tomás Reyes. They call me Dinamita.", 'happy'),
    say('tomas', 'Why? Because when I hit the ball... BOOM!', { mood: 'happy', act: 'cheer' }),
    pick([
      opt("I've heard you're all noise.", { bonds: { tomas: -1 }, flags: { tomasTaunt: 1 } },
        say('tomas', 'Noise? Ha! See you in the final, rookie. Bring earplugs.', 'angry')),
      opt('Nice to meet you, Dinamita.', { bonds: { tomas: 1 } },
        say('tomas', "Polite! I like you. I'll still destroy you, but I like you.", 'happy')),
    ]),
    say('rosa', 'Kai Moana in the semi-final. Big serve, comes to the net. Make him volley from his shoelaces.'),
  ]),
  scene('c1-cup-final', 'Final: Dinamita', 'court-solano', ['tomas', 'rosa'], [
    n('The final. Best of three sets.'),
    say('tomas', "Told you I'd see you here. The whole town came. Half of them came for me.", 'happy'),
    say('tomas', 'And the other half came for the free ice cream.', { if: [{ flag: 'tomasTaunt', min: 1 }] }),
    say('rosa', 'He hits hard and he gets bored. Make the points long and he will start giving them to you.'),
    say('tomas', "Let's give them a show.", 'focused'),
  ]),
  scene('c1-cup-won', 'Champion of Port Solano', 'court-solano', ['sam', 'tomas', 'rosa'], [
    n('Champion of Port Solano.'),
    say('sam', "CHAMPION! My best friend is a CHAMPION! I'm going to cry. I'm already crying.", { mood: 'happy', act: 'cheer' }),
    say('tomas', 'Okay. Okay. You can play. Next time, it is different.', 'angry'),
    say('rosa', 'One trophy. Small town. Small cup.'),
    say('rosa', "...I'm proud of you. Don't get used to hearing it.", 'happy'),
  ]),
  scene('c1-cup-lost', 'Runner-up', 'court-solano', ['tomas', 'sam', 'rosa'], [
    say('tomas', 'DINAMITA! Boom! Thank you, Port Solano!', { mood: 'happy', act: 'cheer' }),
    say('sam', "Hey. You made the final. A month ago you weren't even at the academy."),
    say('rosa', "Now you know what a final feels like. Next time it won't surprise you."),
    say('rosa', 'Nobody remembers who lost their first final. They remember who came back.'),
  ]),
];

// --- Chapter 2: The First Name ------------------------------------------------------------

const CHAPTER_2: Scene[] = [
  scene('c2-baseline', 'On the Record', 'press', ['priya'], [
    n('A week later, somebody wants to talk to you. On the record.'),
    say('priya', 'Priya Shah, The Baseline. I write about players before everybody else does.', 'happy'),
    say('priya', 'Summer Cup champion, out of nowhere. People are asking who you are.', { if: [{ won: 'c1-cup' }] }),
    say('priya', 'A Summer Cup final in your first month. People are asking who you are.', { if: [{ lost: 'c1-cup' }] }),
    say('priya', 'So. Who are you, {first}?'),
    pick([
      opt('Just a kid from Port Solano who works hard.', { bonds: { priya: 1 }, flags: { image: 1 } },
        say('priya', 'Humble. Readers love humble. Right up until they love winning.', 'happy')),
      opt('The next world number one.', { flags: { image: 2 } },
        say('priya', "Bold! That's my headline. I hope you can back it up.", 'surprised')),
      opt('Write whatever you want.', { bonds: { priya: -1 } },
        say('priya', 'Oh, I will. Fair warning.', 'focused')),
    ]),
    say('priya', 'One more. Your coach, Rosa Vidal. She vanished from the tour fifteen years ago. Has she ever told you why?'),
    pick([
      opt("That's her business.", { bonds: { rosa: 1 } }, say('priya', 'Loyal. Noted.')),
      opt('No. Do you know?', null, say('priya', "I know some. It isn't my story to tell. Not yet.")),
    ]),
    say('priya', "Good luck out there. I'll be watching."),
  ]),

  scene('c2-dinamita-intro', 'Dinamita Returns', 'court-solano', ['tomas'], [
    say('tomas', "I've watched our final eleven times. ELEVEN! I know all your tricks now.", { mood: 'angry', if: [{ won: 'c1-cup' }] }),
    say('tomas', "The runner-up returns! Want to try again? I'll go easy. No, I won't.", { mood: 'happy', if: [{ lost: 'c1-cup' }] }),
    say('tomas', 'Loser buys tacos. Winner chooses the tacos.'),
    pick([
      opt("You're on.", { bonds: { tomas: 1 } }, say('tomas', 'Ha! Now we are talking.', 'happy')),
      opt("I'm here to train, not to eat.", null, say('tomas', 'Everybody is here to eat, {first}. Life is tacos.')),
    ]),
  ]),
  scene('c2-dinamita-won', 'Tacos on Tomás', 'court-solano', ['tomas'], [
    say('tomas', "Fine! Fine. I'm buying. But I choose the hot sauce.", 'angry'),
    say('tomas', "You know what? You're alright, {first}. Next time we meet in a real final, eh?", 'happy'),
  ]),
  scene('c2-dinamita-lost', 'Tacos on You', 'court-solano', ['tomas'], [
    say('tomas', 'BOOM! Tacos on you!', { mood: 'happy', act: 'cheer' }),
    say('tomas', "Don't look so sad. You made me sweat. Nobody makes Dinamita sweat."),
  ]),

  scene('c2-offers', 'First Offers', 'store', ['dani', 'rosa'], [
    n('Ortiz Sports, on the harbour road. The smell of fresh grip tape.'),
    say('dani', "So you're the one everyone's on about. Two companies called my shop looking for you. My shop! I'm not a switchboard.", 'focused'),
    say('dani', 'Volt Rackets want to give you a racket. Northline want to dress you. Little deals, but real ones.'),
    say('rosa', 'At this level you wear one logo. Choose with your game, not with your eyes.'),
    pick([
      opt('Volt. I want the racket.', { flags: { sponsor: 1 } },
        say('dani', 'The Volt Surge 102. Big sweet spot, a bit of extra pop. Good choice for a hungry player.')),
      opt('Northline. I want to look the part.', { flags: { sponsor: 2 } },
        say('dani', "Northline's Harbour kit. Sharp. You'll look like you belong on a big court.")),
    ]),
    say('dani', "And you buy your strings here. Always. That's my price."),
    pick([
      opt('Deal.', { bonds: { dani: 1 } }, say('dani', 'Good. I like you already.', 'happy')),
      opt("We'll see.", null, say('dani', 'Hm. Everyone comes back to Dani eventually.')),
    ]),
  ]),

  scene('c2-ladder-intro', 'The Puzzle', 'court-solano', ['rosa', 'pippa-lowe'], [
    say('rosa', "Pippa Lowe. She reads the game like a book, and she's already read yours twice."),
    say('pippa-lowe', 'Hello! I made notes on your last three matches. Hope you do not mind.', 'happy'),
    say('rosa', "Hit the same shot three times and she'll be waiting for the fourth. Use the slice. Use the drop shot."),
    say('rosa', 'Shift for a slice, Q for a drop shot, Space for a lob. Surprise her.'),
    pick([
      opt('What if I just hit harder?', { bonds: { rosa: -1 } },
        say('rosa', "Then she'll thank you and hit it back harder.", 'angry')),
      opt('Variety. Got it.', { bonds: { rosa: 1 } }, say('rosa', 'Good. Make her guess.')),
    ]),
  ]),
  scene('c2-ladder-won', 'Out of Answers', 'court-solano', ['rosa'], [
    say('rosa', "Did you see her face when you dropped it short? That's a player who's run out of answers.", 'happy'),
  ]),
  scene('c2-ladder-lost', 'Keep a Secret', 'court-solano', ['rosa'], [
    say('rosa', 'She was a step ahead because you told her where to go. Next time, keep a secret.'),
  ]),

  scene('c2-regional-intro', 'The Regional', 'court-solano', ['sam', 'rosa'], [
    n('The Coastal Regional Championship. Players from every town along the coast.'),
    say('sam', 'Sofia Marchetti in the semi. La Tempesta. She hits like a storm and complains like one too.'),
    say('rosa', 'Let her be the storm. You be the harbour wall.'),
  ]),
  scene('c2-regional-final', 'Final: El Profesor', 'court-solano', ['diego-fuentes', 'rosa'], [
    say('diego-fuentes', 'Ah, the young one. I read about you in The Baseline. Let us see if you are as good as the article.'),
    say('rosa', 'Diego Fuentes. He plays like a chess clock. Be patient, and be brave on the big points.'),
  ]),
  scene('c2-regional-won', 'Regional Champion', 'court-solano', ['sam', 'priya', 'aria', 'rosa'], [
    say('sam', 'REGIONAL CHAMPION!', { mood: 'happy', act: 'cheer' }),
    say('priya', 'Two titles in one summer. I may need a bigger headline.', { if: [{ won: 'c1-cup' }] }),
    say('priya', 'Regional champion. I may need a bigger headline.', { if: [{ lost: 'c1-cup' }] }),
    n('In the stands, somebody is not clapping.'),
    say('aria', 'Cute. Small-town tennis.', 'focused'),
    say('sam', "Is that... Aria Castellane? What's SHE doing here?", 'surprised'),
    say('rosa', "Watching you. Remember her face. You'll be seeing a lot of it."),
  ]),
  scene('c2-regional-lost', 'Close Is Information', 'court-solano', ['diego-fuentes', 'sam', 'aria', 'rosa'], [
    say('diego-fuentes', 'A fine match. You will win many of these, once you learn to breathe on the big points.'),
    say('rosa', 'You were close. Close is information.'),
    n('In the stands, a young woman in a white jacket leaves before the trophy ceremony.'),
    say('sam', 'Was that Aria Castellane? Why would she come to a regional?', 'surprised'),
    say('rosa', "Because she's heard about you."),
  ]),
];

// --- Chapter 3: The Rivalry ---------------------------------------------------------------

const CHAPTER_3: Scene[] = [
  scene('c3-comet', 'Comet', 'court-solano', ['aria', 'rosa'], [
    n('Aria Castellane has come to Port Solano for the season. Her coach says the sea air helps. Everyone else says she came to see you.'),
    say('aria', "So you're the local hero. I thought you'd be taller.", 'focused'),
    say('aria', "I've been called the future since I was twelve. I don't plan on sharing it with someone who learned tennis in a car park."),
    pick([
      opt('See you on court, then.', { bonds: { aria: 1 }, flags: { ariaTone: 1 } },
        say('aria', 'Oh, I like that. Short and sweet. Like our match will be.', 'happy')),
      opt('You talk a lot for a future.', { flags: { ariaTone: 2 } },
        say('aria', 'Careful. I remember everything.', 'angry')),
      opt('Your forehand is incredible, honestly.', { bonds: { aria: 1 }, flags: { ariaTone: 3 } },
        say('aria', '...Thank you. I mean, obviously. But thank you.', 'surprised')),
    ]),
    say('rosa', "That girl is the most talented player I've seen in fifteen years."),
    say('rosa', "She's also never had to fight for anything. You have. That's your edge."),
  ]),

  scene('c3-clash-intro', 'First Clash', 'court-solano', ['aria'], [
    n('Word has spread. The whole academy has come to watch.'),
    say('aria', 'Try not to embarrass yourself in front of your friends.', 'focused'),
    say('aria', "And... thanks. For what you said about my forehand. Doesn't mean I'll go easy.", { if: [{ flag: 'ariaTone', min: 3 }] }),
  ]),
  scene('c3-clash-won', 'A Fluke?', 'court-solano', ['aria', 'rosa'], [
    say('aria', "That was a fluke. A lucky day. It won't happen again.", 'angry'),
    say('aria', "Enjoy it, {first}. Next time I'm ready."),
    say('rosa', "She's rattled. Good. A rattled genius is still a genius, so don't relax.", 'happy'),
  ]),
  scene('c3-clash-lost', "Today's Truth", 'court-solano', ['aria', 'rosa'], [
    say('aria', 'Like I said. The future.', 'happy'),
    say('rosa', "She's better than you right now. That's today's truth. Tomorrow's is still being written."),
  ]),

  scene('c3-wrist', 'The Wrist', 'home', ['sam', 'rosa'], [
    n('Three days later. A practice serve, a sharp pain, and a racket on the ground.'),
    say('sam', "Ice. More ice. Do we have more ice? I'm getting more ice.", 'surprised'),
    say('rosa', "It's a strain, not a break. Two weeks. Maybe less, if you're sensible."),
    say('rosa', "There's an exhibition this weekend. People will tell you to play through it. Don't."),
    pick([
      opt("You're right. I'll rest.", { bonds: { rosa: 1 }, flags: { rested: 1 } },
        say('rosa', 'Good. Champions are made on rest days too.')),
      opt("I can't stop now. Aria won't stop.", { bonds: { rosa: -1 }, flags: { rested: 0 } },
        say('rosa', "Aria isn't the one with the bad wrist. Two weeks. That's not a request.", 'angry')),
    ]),
    say('sam', 'I will bring snacks. And your favourite film. And more ice.', 'happy'),
    say('rosa', 'When I was twenty-three I played through an injury. One match. I never played on the tour again.'),
    say('rosa', "Don't be me, {first}. Be better than me."),
  ]),

  scene('c3-comeback-intro', 'Back on Court', 'court-solano', ['rosa', 'sam', 'elin-sundqvist'], [
    say('rosa', 'Easy does it. Clean contact, nothing forced. Four perfect shots and we call it a good day.'),
    say('sam', "Two weeks of films and ice and you're bouncing like a puppy. Go!", { mood: 'happy', if: [{ flag: 'rested', min: 1 }] }),
    say('sam', "You didn't really rest, did you? I can tell. Be careful out there.", { if: [{ flag: 'rested', max: 0 }] }),
    say('elin-sundqvist', 'I come to the net a lot. Just so you know. It is only fair.'),
    say('rosa', 'Let her come. Then pass her.'),
  ]),
  scene('c3-comeback-won', 'Maintenance', 'court-solano', ['rosa'], [
    say('rosa', "Better than before. Rest isn't weakness. It's maintenance.", 'happy'),
  ]),
  scene('c3-comeback-lost', 'Rust', 'court-solano', ['rosa'], [
    say('rosa', "Rusty. That's alright. Rust comes off."),
  ]),

  scene('c3-pier-intro', 'The Pier Invitational', 'court-solano', ['tomas', 'aria'], [
    n('The Pier Invitational. One match under the lights. The whole town is here.'),
    say('tomas', 'Hey, {first}! Even my abuela came. She says: beat the French girl.', 'happy'),
    say('aria', "I've thought about that day every morning since. Tonight I fix it.", { mood: 'angry', if: [{ won: 'c3-clash' }] }),
    say('aria', 'Back for more? I admire the stubbornness.', { if: [{ lost: 'c3-clash' }] }),
    pick([
      opt('May the best player win.', { bonds: { aria: 1 } }, say('aria', 'She usually does.')),
      opt("Tonight's my night.", null, say('aria', "We'll see.", 'focused')),
    ]),
  ], true),
  scene('c3-pier-won', 'For Real', 'court-solano', ['aria', 'tomas'], [
    say('aria', "Twice. You've beaten me twice. Nobody does that.", { mood: 'surprised', if: [{ won: 'c3-clash' }] }),
    say('aria', "One each. Fine. Now it's a rivalry.", { mood: 'focused', if: [{ lost: 'c3-clash' }] }),
    say('aria', "You're for real, aren't you?"),
    say('tomas', 'Abuela is SO happy right now!', { mood: 'happy', act: 'cheer' }),
  ], true),
  scene('c3-pier-lost', 'Not Smiling', 'court-solano', ['aria', 'rosa'], [
    say('aria', "You make it hard. I'll give you that. Nobody else here does."),
    say('rosa', "You were in it to the very end. She knows it. That's why she isn't smiling."),
  ], true),

  scene('c3-open-intro', 'The Solano Open', 'court-solano', ['priya', 'rosa'], [
    say('priya', 'The Solano Open. Biggest event on the coast. Scouts from the professional tour are in the stands.'),
    say('priya', "Everyone wants the same final: you against Castellane. The Baseline ran a poll. It's very close."),
    say('rosa', 'Hana Seo first. Iron Lotus. She never gives up a point, so you will have to earn every one.'),
  ]),
  scene('c3-open-final', 'Final: Comet', 'court-solano', ['aria', 'rosa'], [
    say('aria', 'Here we are. Exactly where everyone said we would be.'),
    say('aria', "For what it's worth... I'm glad it's you.", { if: [{ bond: 'aria', min: 4 }] }),
    say('aria', "Let's finish this. In front of everyone.", { mood: 'focused', if: [{ bond: 'aria', max: 3 }] }),
    say('rosa', 'Whatever happens, you belong in this final. Now go and take it.'),
  ]),
  scene('c3-open-won', 'Solano Open Champion', 'court-solano', ['aria', 'rosa', 'marlowe'], [
    n('Solano Open champion.'),
    say('aria', "Congratulations. I mean it. Don't make me say it twice."),
    say('rosa', "Fifteen years I've waited to see someone from this town lift that trophy.", 'happy'),
    say('marlowe', "Excuse me. Marlowe Reed. I represent players. Good ones. And I think you're about to need me."),
    say('marlowe', "The professional tour is calling, {first}. Here's my card.", 'happy'),
  ]),
  scene('c3-open-lost', 'The Tour Noticed', 'court-solano', ['aria', 'rosa', 'marlowe'], [
    say('aria', "That was the best match I've ever played. Because you made me."),
    say('rosa', "Head up. You lost the final of the biggest event on the coast. A year ago you didn't have a coach."),
    say('marlowe', 'Marlowe Reed. I represent players. Losing a final like that? The tour noticed.'),
    say('marlowe', "Here's my card. Call me.", 'happy'),
  ]),
];

// --- Chapter 4: The Professional Life -----------------------------------------------------------

const CHAPTER_4: Scene[] = [
  scene('c4-agent', 'The Offer', 'office', ['marlowe'], [
    n("Marlowe's office is all glass and very expensive water."),
    say('marlowe', 'Here is the plan. Professional qualifying in Paris. On grass. Then the tour: sponsors, travel, rankings. The real thing.'),
    say('marlowe', 'One thing. Rosa Vidal is a fine coach for a small town. The tour is a different animal. I know people. Famous people.'),
    pick([
      opt("Rosa stays. That's not negotiable.", { bonds: { rosa: 2, marlowe: -1 }, flags: { keptRosa: 1 } },
        say('marlowe', 'Loyalty. Old-fashioned. Fine. I can sell loyalty.')),
      opt('Let me think about it.', { bonds: { marlowe: 1 }, flags: { keptRosa: 0 } },
        say('marlowe', 'Smart. Always keep your options open.', 'happy')),
    ]),
    say('marlowe', "Here's a signing bonus. Pack for Paris, and learn to stay low. Grass is a whole different game."),
  ]),

  scene('c4-paris', 'City of Grass', 'court-paris', ['sam', 'rosa'], [
    n('Paris. Your first time abroad. The courts are fresh-cut grass, and the ball skids like it is late for something.'),
    say('sam', "We're in PARIS! I bought a beret. Is it too much? It's too much.", 'happy'),
    say('rosa', 'On grass the ball skids and stays low. Points are short. Serve well, move first, bend your knees.'),
    say('rosa', "Marlowe tells me you're 'considering options' for a new coach.", { if: [{ flag: 'keptRosa', max: 0 }] }),
    pick([
      opt("You're my coach, Rosa. Always.", { bonds: { rosa: 1 }, flags: { keptRosa: 1 } },
        say('rosa', '...Alright. Then let us get to work.')),
      opt('I have to do what is best for my career.', { bonds: { rosa: -1 } },
        say('rosa', "Then win here, and we'll talk about what's best.", 'focused')),
    ], { flag: 'keptRosa', max: 0 }),
    say('sam', "Also, I'm your official hitting partner now. Marlowe got me a badge. It says STAFF. I've never been staff."),
  ]),

  scene('c4-qualifier-intro', 'Qualifying', 'court-paris', ['rosa', 'mateo-silva'], [
    say('rosa', 'Qualifying. Nobody films it, nobody watches it, and it matters more than anything.'),
    say('mateo-silva', 'Bom dia! Beautiful day for tennis, no? Every day is a beautiful day for tennis.', 'happy'),
    say('rosa', "Mateo Silva. He plays with joy. Don't get caught smiling back."),
  ]),
  scene('c4-qualifier-won', 'Main Draw', 'court-paris', ['rosa', 'sam'], [
    say('rosa', "You're in the main draw. That is a professional tournament, {first}.", 'happy'),
    say('sam', "WE'RE PROFESSIONALS!", { mood: 'happy', act: 'cheer' }),
  ]),
  scene('c4-qualifier-lost', 'Wildcard', 'court-paris', ['rosa'], [
    say('rosa', "Lost in qualifying. Every pro has done it. Marlowe got you a wildcard anyway. Don't waste it."),
  ]),

  scene('c4-viktor-intro', 'The Viking', 'court-paris', ['viktor'], [
    say('viktor', 'Ah. The new one. Everyone in the locker room talks about you.'),
    say('viktor', 'I am Viktor Holm. Twelve years on the tour. Every year, new ones come. Some stay.'),
    say('viktor', 'Here. Bread. I bake it myself. Eat, then we play. I do not like to beat hungry people.', 'happy'),
    pick([
      opt('Thanks, Viktor.', { bonds: { viktor: 1 } },
        say('viktor', 'Good manners. Good. Now I will serve very hard at you.', 'happy')),
      opt("I'm not hungry.", { bonds: { viktor: -1 } }, say('viktor', 'Your loss. Literally, I think.')),
    ]),
  ]),
  scene('c4-viktor-won', 'Welcome to the Tour', 'court-paris', ['viktor'], [
    say('viktor', 'Hm. You return my serve like it is nothing. That has not happened for a long time.', 'surprised'),
    say('viktor', 'Welcome to the tour, kid. Come and find me for bread any time.', 'happy'),
  ]),
  scene('c4-viktor-lost', 'Bring a Better Return', 'court-paris', ['viktor'], [
    say('viktor', 'Good fight. Most of them do not take a game off me.'),
    say('viktor', 'Come back stronger. Bring a better return. And an appetite.', 'happy'),
  ]),

  scene('c4-lumiere-intro', 'The Lumière', 'court-paris', ['priya', 'rosa'], [
    say('priya', "Priya Shah, The Baseline, reporting from Paris. You're the youngest player left in the draw."),
    say('priya', 'First professional title? No pressure.', 'happy'),
    say('rosa', "Lucas Ferreira. They call him Laser. He'll put the ball on a coin. Take time away from him."),
  ]),
  scene('c4-lumiere-final', 'Final: The Glacier', 'court-paris', ['ingrid-halvorsen', 'rosa'], [
    say('ingrid-halvorsen', "I don't talk much before finals."),
    say('ingrid-halvorsen', 'Good luck.'),
    say('rosa', 'The Glacier. She will make you play fifty shots. Be the one who plays fifty-one.'),
  ]),
  scene('c4-lumiere-won', 'Paris Champion', 'court-paris', ['sam', 'marlowe', 'rosa'], [
    n('Lumière Grass Champion. Your first professional title.'),
    say('sam', "PARIS CHAMPION! I'm wearing the beret forever now.", { mood: 'happy', act: 'cheer' }),
    say('marlowe', 'My phone has not stopped. Sponsors, interviews, a cereal company. A cereal company, {first}!', 'surprised'),
    say('rosa', 'On grass. In Paris. Your first time on the stuff.', 'happy'),
  ]),
  scene('c4-lumiere-lost', 'A Story', 'court-paris', ['ingrid-halvorsen', 'marlowe', 'rosa'], [
    say('ingrid-halvorsen', 'You almost had me. Almost is a long way on grass.'),
    say('marlowe', "A professional final in your first event. Sponsors don't need trophies. They need stories. You're a story."),
    say('rosa', 'Next stop: the world tour.'),
  ]),
];

// --- Chapter 5: The World Tour ------------------------------------------------------------------

const CHAPTER_5: Scene[] = [
  scene('c5-gala', 'The Gala', 'lounge', ['marlowe', 'zara'], [
    n('The World Tour Gala, Sydney. Chandeliers, cameras, and every top player on the planet.'),
    say('marlowe', "Smile. Everyone's watching. And there: Zara Quinn. World number one. Don't stare."),
    say('zara', "So you're the one Marlowe won't stop talking about. Paris, on grass. Very sweet.", 'happy'),
    say('zara', "Free advice from the top. Enjoy this year. It's the last one where nobody expects anything from you."),
    pick([
      opt("I'll see you at the top, Zara.", { bonds: { zara: 1 }, flags: { zaraChallenge: 1 } },
        say('zara', 'Ooh. Bold. I like bold. Bold is fun to beat.', 'happy')),
      opt("Thanks. I'm just happy to be here.", { bonds: { zara: -1 } },
        say('zara', "That's what they all say. Right before they go home.")),
      opt('Is that advice or a threat?', { bonds: { zara: 1 } }, say('zara', "Why can't it be both?", 'happy')),
    ]),
    say('marlowe', 'Big news. Solaris, the sports drink, wants a five-year deal. Huge money.'),
    say('marlowe', 'The catch: they want you training at their academy in California. Their coaches. Their way. Rosa stays home.'),
    pick([
      opt('Not without Rosa.', { flags: { solaris: 0 }, bonds: { rosa: 2, marlowe: -1 } },
        say('marlowe', "You're making it very hard for me to make you rich. Fine. I'll find another way.")),
      opt('Take the deal.', { flags: { solaris: 1 }, bonds: { rosa: -2, marlowe: 2 }, money: 1500 },
        say('marlowe', "Now THAT is a career move. I'll tell Rosa. Gently.", 'happy')),
    ]),
  ]),

  scene('c5-sam', "Sam's News", 'home', ['sam'], [
    n("A hotel room in Sydney, two in the morning. Sam can't sleep."),
    say('sam', '{first}... I have to tell you something. I applied to university. Sports physiotherapy.', { spoken: 'Listen... I have to tell you something. I applied to university. Sports physiotherapy.' }),
    say('sam', "I got in. It starts in the spring. I'd have to stop travelling with you."),
    pick([
      opt("Sam, that's amazing. You have to go.", { bonds: { sam: 2 }, flags: { samPhysio: 1 } },
        say('sam', "...You mean it? I thought you'd be angry.", 'surprised')),
      opt('But I need you here.', { bonds: { sam: -1 }, flags: { samPhysio: 1 } },
        say('sam', "I know. That's why this is so hard.")),
    ]),
    say('sam', 'Here is my idea. I study, and when I am qualified, I come back. As your physio. Team {first}, forever.', { spoken: 'Here is my idea. I study, and when I am qualified, I come back. As your physio. One team, forever.' }),
    pick([
      opt('Team forever.', { bonds: { sam: 1 } }, say('sam', 'YES. Okay. Okay! Now I can sleep.', { mood: 'happy', act: 'cheer' })),
    ]),
    say('sam', "And hey... call Rosa. She misses you. She won't say it, but she does.", { if: [ROSA_AWAY] }),
  ], true),

  scene('c5-thunder-intro', 'Thunder Down Under', 'court-sydney', [{ id: 'rosa', if: [ROSA_HERE] }, { id: 'marlowe', if: [ROSA_AWAY] }, 'hiro-nakamura'], [
    n('Sydney. Hard courts, a harbour wind, and a crowd that loves an underdog.'),
    say('rosa', 'Hiro Nakamura. Serve and volley. Every point is two shots. Get the return low, at his feet.', { if: [ROSA_HERE] }),
    say('marlowe', 'The Solaris coaches say: return deep, hit hard. They have a spreadsheet about it.', { if: [ROSA_AWAY] }),
    say('hiro-nakamura', 'It is an honour to play you.', 'focused'),
  ]),
  scene('c5-thunder-won', 'A Wall with Eyes', 'court-sydney', ['hiro-nakamura'], [
    say('hiro-nakamura', 'Your returns. Like a wall with eyes. I bow to you.', 'surprised'),
  ]),
  scene('c5-thunder-lost', 'Two Shots', 'court-sydney', ['hiro-nakamura'], [
    say('hiro-nakamura', 'Fast points, fast match. You will learn to read my serve. Then we will have a real fight.'),
  ]),

  scene('c5-reborn-intro', 'The Rivalry Reborn', 'court-sydney', ['priya', 'aria'], [
    say('priya', "The Baseline's most-read story this year: Castellane against {last}. The rivalry that started in a seaside town.", { spoken: "The Baseline's most-read story this year: Castellane against you. The rivalry that started in a seaside town." }),
    say('aria', 'Funny. Two years ago I said you learned tennis in a car park. Now I study your matches.', { if: [{ bond: 'aria', min: 5 }] }),
    say('aria', 'Still here? I keep waiting for you to go away.', { mood: 'focused', if: [{ bond: 'aria', max: 4 }] }),
    say('aria', "You've beaten me before. Don't think it gets any easier.", { if: [{ beat: 'aria-castellane' }] }),
    say('aria', "I've never lost to you. I don't intend to start in Sydney.", { if: [{ not: { beat: 'aria-castellane' } }] }),
    pick([
      opt("I'd never have got this far without you pushing me.", { bonds: { aria: 2 } },
        say('aria', "Don't. I'll lose focus. ...Same, by the way.", 'surprised')),
      opt("Let's settle it.", null, say('aria', 'Again and again, apparently.')),
    ]),
  ]),
  scene('c5-reborn-won', 'Always Changing', 'court-sydney', ['aria'], [
    say('aria', 'Every time I think I have you figured out, you change.'),
    say('aria', 'Dinner after the tournament? As rivals. Strictly rivals.', { mood: 'happy', if: [{ bond: 'aria', min: 6 }] }),
  ]),
  scene('c5-reborn-lost', 'Best Tennis', 'court-sydney', ['aria'], [
    say('aria', 'Yes!', { mood: 'happy', act: 'cheer' }),
    say('aria', "That one I'll remember. You made me play my best tennis. Again."),
  ]),

  scene('c5-harbour-intro', 'The Harbour Masters', 'court-sydney', ['marlowe', { id: 'rosa', if: [ROSA_HERE] }], [
    n('The Harbour Masters. One of the great championships of the tour, beneath the sails of the Opera House.'),
    say('marlowe', "Win this and you're top ten. Top ten, {first}! They'll put your face on cereal boxes.", 'happy'),
    say('rosa', "Celeste Moreau in the semi. The Artist. She'll find angles you didn't know the court had. Stay calm.", { if: [ROSA_HERE] }),
    n("Your phone buzzes. A message from Rosa: 'Celeste loves the backhand corner. Don't let her. R.'", ROSA_AWAY),
  ]),
  scene('c5-harbour-final', 'Final: The Queen', 'court-sydney', ['zara'], [
    say('zara', "I said I'd see you at the top. Here's the top. Windy up here, isn't it?", 'happy'),
    say('zara', "You told me you'd get here. Not many people keep their promises to me.", { if: [{ flag: 'zaraChallenge', min: 1 }] }),
    say('zara', "Let's give them a final.", 'focused'),
  ]),
  scene('c5-harbour-won', 'Harbour Champion', 'court-sydney', ['zara', 'marlowe', 'sam', { id: 'rosa', if: [ROSA_HERE] }], [
    n('Harbour Masters champion. Your first international championship.'),
    say('zara', "Well. That's annoying. Congratulations. Enjoy it, because I'm coming for it next year."),
    say('marlowe', 'Top ten. TOP TEN. I need to sit down.', 'surprised'),
    say('sam', 'I flew in for this. My lecturer thinks I have the flu.', { mood: 'happy', act: 'cheer' }),
    say('rosa', 'Look at you. Champion of the most beautiful harbour in the world.', { mood: 'happy', if: [ROSA_HERE] }),
    n("Among a hundred messages, one short text: 'Proud of you. R.'", ROSA_AWAY),
  ]),
  scene('c5-harbour-lost', 'Next Year', 'court-sydney', ['zara', 'marlowe', 'sam'], [
    say('zara', "Good final. Really. Most people freeze in their first one. You didn't."),
    say('marlowe', 'Runner-up at the Harbour Masters. Top fifteen! The sponsors are calling.'),
    say('sam', 'Next year, the trophy. I can feel it.'),
  ]),
];

// --- Chapter 6: The Legacy ------------------------------------------------------------------------

const CHAPTER_6: Scene[] = [
  scene('c6-maestro', 'The Maestro', 'lounge', ['duval'], [
    n('A quiet players’ lounge. An old champion stirring his coffee.'),
    say('duval', 'Ah. The young one from the seaside. Sit, sit. I am Augustin Duval. You may have heard of me. Or your parents have.', 'happy'),
    say('duval', 'This is my last season. Twenty years. Retired twice, came back twice. This time it is true. Probably.'),
    say('duval', 'I watched your Harbour final. You play with your heart in your hands. That is dangerous. Also beautiful.'),
    pick([
      opt("What's the secret to lasting twenty years?", { bonds: { duval: 1 } },
        say('duval', 'Love the practice more than the trophies. Trophies live in a cupboard. Practice is every day.')),
      opt("I'm going to beat you before you retire.", { bonds: { duval: 1 }, flags: { duvalChallenge: 1 } },
        say('duval', 'Good! I would hate to retire without one more proper fight.', 'happy')),
    ]),
    say('duval', 'And say hello to Rosa Vidal for me. We played mixed doubles once, long ago. She was the better player.'),
  ]),

  scene('c6-return', 'Home Court', 'court-solano', ['teo', 'rosa'], [
    n('Before the last stretch of the season, you go home. Port Solano. Six public courts. One academy.'),
    say('teo', 'Look who it is! The champion! I kept your court exactly as you left it. Cracked.', 'happy'),
    say('rosa', 'Solaris sent you home, then? Or did you come on your own?', { if: [ROSA_AWAY] }),
    pick([
      opt('I came for you. I want you back as my coach.', { bonds: { rosa: 3 }, flags: { rosaBack: 1 } },
        say('rosa', "...About time. Come on. Your backhand's gone lazy in California.", 'happy')),
    ], ROSA_AWAY),
    say('rosa', "You didn't need to come back. But I'm glad you did.", { if: [{ flag: 'solaris', max: 0 }] }),
    say('rosa', 'Teo told you, didn’t he? About my injury. The year I lost everything.'),
    say('rosa', 'Fifteen years I was angry at tennis. Then a kid with a club racket walked onto my court and chased every ball like it mattered.'),
    say('rosa', 'You gave it back to me, {first}. Whatever happens at the Crown, remember that.', 'happy'),
    pick([
      opt('We did it together.', { bonds: { rosa: 1 } }, say('rosa', "We did. Now let's finish it.")),
      opt("I couldn't have done it without you.", { bonds: { rosa: 1 } }, say('rosa', "I know. Don't tell Sam I said so.", 'happy')),
    ]),
  ]),

  scene('c6-clockwork-intro', 'Clockwork', 'court-sydney', ['nikolai-varga', 'rosa'], [
    say('nikolai-varga', 'I have studied two hundred and twelve of your points. Your second serve goes to the backhand seventy-one percent of the time.', 'focused'),
    say('rosa', 'Then serve to the forehand.'),
  ]),
  scene('c6-clockwork-won', 'Unpredicted', 'court-sydney', ['nikolai-varga'], [
    say('nikolai-varga', '...My data did not predict that.', 'surprised'),
  ]),
  scene('c6-clockwork-lost', 'As Calculated', 'court-sydney', ['nikolai-varga'], [
    say('nikolai-varga', 'As calculated. But only just. My model needs updating.'),
  ]),

  scene('c6-number1-intro', 'Number One', 'court-paris', ['marlowe', 'zara'], [
    say('marlowe', 'The ranking maths is simple. Beat Zara here and you are world number one. Lose, and she keeps it through the Crown.'),
    say('zara', "You took my trophy in Sydney. You're not taking my ranking in Paris.", { mood: 'focused', if: [{ won: 'c5-harbour' }] }),
    say('zara', 'We have done this before. You know how it ends.', { if: [{ lost: 'c5-harbour' }] }),
    say('zara', "But... I've enjoyed this. Having someone to chase me. It's lonely at the top.", { if: [{ bond: 'zara', min: 4 }] }),
  ]),
  scene('c6-number1-won', 'World Number One', 'court-paris', ['zara', 'sam', 'rosa'], [
    n('World number one.'),
    say('zara', 'Say it out loud. Number one. It feels strange the first time.'),
    say('zara', "Enjoy the view. I'll be right behind you.", 'happy'),
    say('sam', 'WORLD! NUMBER! ONE!', { mood: 'happy', act: 'cheer' }),
    say('rosa', 'From a car park to the top of the world.', 'happy'),
  ]),
  scene('c6-number1-lost', 'What Lasts', 'court-paris', ['zara', 'rosa'], [
    say('zara', "Still mine. But you're the only one who has ever made me worry."),
    say('rosa', "Rankings change every week. The Crown doesn't. Let's go and win the thing that lasts."),
  ]),

  scene('c6-eve', 'The Night Before', 'lounge', ['sam', 'aria', 'rosa'], [
    n("The night before the Crown Championship. Nobody can sleep."),
    say('sam', 'Look at us. Team {first}. Rosa, me, a very tired agent...', { mood: 'happy', spoken: 'Look at us. The whole team. Rosa, me, a very tired agent...' }),
    say('sam', "Whatever happens tomorrow, you're still the kid who hit balls with me until the lights went out.", { if: [{ bond: 'sam', min: 7 }] }),
    say('sam', "We've drifted a bit this year. I know. But I'm here. I'll always be here.", { if: [{ bond: 'sam', max: 6 }] }),
    say('aria', "Don't look so surprised. I'm in your half of the draw. Semi-final, if we both win."),
    say('aria', 'I came to say good luck. Properly. You made me a better player. I hate it. Thank you.', { if: [{ bond: 'aria', min: 6 }] }),
    say('aria', 'I came to tell you to sleep well. I want you at your best when I beat you.', { mood: 'focused', if: [{ bond: 'aria', max: 5 }] }),
    say('rosa', "Tomorrow, the Crown. Augustin Duval's last tournament. The whole world watching."),
    say('rosa', 'Whatever happens, you have already done the impossible. Now go and enjoy it.'),
    pick([
      opt('Thank you. All of you.', { bonds: { sam: 1, rosa: 1, aria: 1 } },
        say('sam', 'Group hug! Aria too. Especially Aria.', { mood: 'happy', act: 'cheer' })),
      opt("I'm going to win it.", { flags: { crownVow: 1 } }, say('rosa', 'I know.', 'happy')),
    ]),
  ], true),

  scene('c6-crown-intro', 'The Crown', 'court-sydney', ['priya', 'rosa'], [
    n('The Crown Championship. The oldest trophy in tennis. One week. One champion.'),
    say('priya', 'Three years ago I wrote a hundred words about a kid from Port Solano. Today it is the front page.', 'happy'),
    say('priya', 'Semi-final: {last} against Castellane. Of course it is.', { spoken: 'Semi-final: you against Castellane. Of course it is.' }),
    say('rosa', 'You know her game better than anyone, and she knows yours. Play the point in front of you.'),
  ]),
  scene('c6-crown-final', 'Final: The Maestro', 'court-sydney', ['duval', 'rosa'], [
    n('The final. Augustin Duval, in the last match of his career.'),
    say('duval', 'Twenty years, and I am still nervous. Isn’t it wonderful?', 'happy'),
    say('duval', 'You said you would beat me before I retire. Last chance, my friend.', { if: [{ flag: 'duvalChallenge', min: 1 }] }),
    say('duval', 'Let us play something they will remember.'),
  ]),
  scene('c6-ending-won', 'Crown Champion', 'court-sydney', ['duval', 'aria', 'sam', 'rosa'], [
    n('Crown Champion.'),
    say('duval', 'Magnificent. I lose my last match to the future of tennis. I could not have planned it better.', 'happy'),
    say('duval', 'Take care of the game for me.'),
    say('aria', "I'll be coming for that trophy next year. Every year. Get used to it, partner.", { mood: 'happy', if: [{ bond: 'aria', min: 6 }] }),
    say('aria', "Enjoy it. Next year it's mine.", { mood: 'focused', if: [{ bond: 'aria', max: 5 }] }),
    say('sam', "I qualify in eight months and you're the Crown Champion. We did it, {first}!", { mood: 'happy', act: 'cheer', if: [{ flag: 'samPhysio', min: 1 }] }),
    say('rosa', "When you walked onto my court I made you no promises. I'll make one now: I'll be there. Every match. Until you send me home.", { mood: 'happy', if: [{ bond: 'rosa', min: 6 }] }),
    say('rosa', 'I always said I make no promises. You kept them all anyway.', { mood: 'happy', if: [{ bond: 'rosa', max: 5 }] }),
    n('World number one. Crown Champion. From nobody to number one.', { flag: 'number1', min: 1 }),
    n('Crown Champion. And next week, a shot at world number one.', { flag: 'number1', max: 0 }),
    n("This isn't the end. It's the first page."),
  ]),
  scene('c6-ending-lost', 'The First Page', 'court-sydney', ['duval', 'aria', 'sam', 'rosa'], [
    n('Augustin Duval lifts the Crown one last time.'),
    say('duval', 'You made an old man play the match of his life. I will tell my grandchildren about you.'),
    say('duval', 'Next year, the Crown is yours. I am certain of it.', 'happy'),
    say('aria', "Next year it's you or me. Nobody else. Deal?", { if: [{ bond: 'aria', min: 6 }] }),
    say('aria', "Don't get comfortable. I'm coming for it too.", { if: [{ bond: 'aria', max: 5 }] }),
    say('sam', "I'll be qualified by next year's Crown. Team {first} will be complete.", { spoken: "I'll be qualified by next year's Crown. The team will be complete.", if: [{ flag: 'samPhysio', min: 1 }] }),
    say('rosa', 'Look at them. Twenty thousand people on their feet. Not for the score. For you.', { if: [{ bond: 'rosa', min: 6 }] }),
    say('rosa', 'When you walked onto my court I promised you nothing. Here is a promise: we come back, and we win it.', 'happy'),
    n('World number one. A Crown finalist. From nobody to number one.', { flag: 'number1', min: 1 }),
    n("This isn't the end. It's the first page."),
  ]),
];

// --- Side stories ------------------------------------------------------------------------------------

const SIDE: Scene[] = [
  scene('s-teo-clinic', 'Saturday Clinic', 'court-solano', ['teo'], [
    say('teo', 'Every Saturday the little ones come for a free clinic. My knees are not what they were. Fancy helping?'),
    n('Two hours. Thirty children. Two hundred balls. One lost shoe.'),
    say('teo', 'Look at them. Five years from now, one of them will want to be you.', 'happy'),
    pick([
      opt("I'll come every Saturday I can.", { bonds: { teo: 2 }, flags: { clinic: 1 } },
        say('teo', 'Then I will keep the juice cold.', 'happy')),
      opt('Once was enough, Teo.', null, say('teo', 'Ha! Honest. Here, a few credits from the club, for your trouble.')),
    ]),
  ]),

  scene('s-rubber-band-intro', 'Rubber Band', 'court-solano', ['nia-okafor'], [
    say('nia-okafor', 'Everyone says nobody can hit through me. Want to prove them wrong? Four clean winners.', 'happy'),
  ]),
  scene('s-rubber-band-won', 'Four Clean Winners', 'court-solano', ['nia-okafor'], [
    say('nia-okafor', 'Four winners past me? Nobody does that! Okay. Rematch next week.', 'surprised'),
  ]),
  scene('s-rubber-band-lost', 'Made of Rubber', 'court-solano', ['nia-okafor'], [
    say('nia-okafor', "Told you. I'm made of rubber.", 'happy'),
  ]),

  scene('s-serve-school-intro', 'Serve School', 'court-solano', ['kai-moana', 'rosa'], [
    say('kai-moana', 'My dad taught me to serve on the beach. Wind in your face, sand in your shoes. Show me your serve, mate.', 'happy'),
    say('rosa', 'Toss it in front. Hit up, not out. Two aces.'),
  ]),
  scene('s-serve-school-won', 'Sea Breeze', 'court-solano', ['kai-moana'], [
    say('kai-moana', 'Aces! The sea breeze approves.', 'happy'),
  ]),
  scene('s-serve-school-lost', 'Stop Thinking', 'court-solano', ['kai-moana'], [
    say('kai-moana', 'Keep tossing. The ace comes when you stop thinking about it.'),
  ]),

  scene('s-sams-final', "Sam's Big Day", 'court-solano', ['sam'], [
    n('Sam has reached the final of the club B-grade. Sam has never reached the final of anything.'),
    say('sam', "I'm going to be sick. Am I going to be sick? Tell me what to do!", 'surprised'),
    pick([
      opt('Breathe. Watch the ball. Have fun.', { bonds: { sam: 2 }, flags: { samWon: 1 } },
        n('He breathes. He watches the ball. He wins six games to four.'),
        say('sam', 'I WON! I WON A THING!', { mood: 'happy', act: 'cheer' })),
      opt('Hit everything to their backhand.', { bonds: { sam: 1 }, flags: { samWon: 1 } },
        n('He hits everything to the backhand. It works. Seven games to five.'),
        say('sam', "You're a genius!", { mood: 'happy', act: 'cheer' })),
    ]),
    say('sam', "So this is how it feels. It's the best feeling in the world."),
  ]),

  scene('s-photo', 'Behind the Baseline', 'press', ['priya'], [
    say('priya', "The Baseline wants a proper feature. Photos, the works. They're even paying you."),
    say('priya', 'Tell me something nobody knows about you.'),
    pick([
      opt('I started with one racket and a hundred and fifty credits.', { bonds: { priya: 1 }, flags: { shared: 1 } },
        say('priya', "That's the story. That's exactly the story.", 'happy')),
      opt('Some things stay private.', null, say('priya', 'Fair. Mystery sells too.')),
    ]),
  ]),

  scene('s-silk-intro', 'Silk', 'court-solano', ['jun-takeda'], [
    say('jun-takeda', 'Tennis is like calligraphy. One clean stroke is worth a hundred messy ones. Show me four.'),
  ]),
  scene('s-silk-won', 'Clean Strokes', 'court-solano', ['jun-takeda'], [
    say('jun-takeda', 'Beautiful. You have a calm hand.', 'happy'),
  ]),
  scene('s-silk-lost', 'Messy Ink', 'court-solano', ['jun-takeda'], [
    say('jun-takeda', 'Too much ink. Fewer strokes. Cleaner ones.'),
  ]),

  scene('s-racket-doctor', 'The Racket Doctor', 'store', ['dani'], [
    say('dani', "Give me that racket. Look at these strings. When did you last restring? Don't answer. I can tell."),
    n('Twelve minutes later your racket sounds like a new instrument.'),
    say('dani', "Now sign a few rackets for the window. People will pay extra. You'll get a cut.", 'happy'),
    pick([
      opt('Thanks, Dani. Really.', { bonds: { dani: 2 } }, say('dani', "Don't get soppy. Get winning.", 'happy')),
      opt('Is there a discount for champions?', { bonds: { dani: -1 } }, say('dani', 'There is a surcharge for cheek.', 'angry')),
    ]),
  ]),

  scene('s-tacos-intro', 'Tacos and Topspin', 'court-solano', ['tomas'], [
    say('tomas', 'Okay, {first}, honest. Everybody says I hit hard but I do not think. You think. Teach me?'),
    say('tomas', 'We practise. Win three games and I buy dinner. Lose and... I still buy dinner. I like dinner.', 'happy'),
  ]),
  scene('s-tacos-won', 'Practice Partners', 'court-solano', ['tomas'], [
    say('tomas', 'I see it now! You make me run before I hit. Sneaky. I like it.', 'happy'),
    say('tomas', 'Friends? Friends who still want to destroy each other in finals?'),
  ]),
  scene('s-tacos-lost', 'Still Dinner', 'court-solano', ['tomas'], [
    say('tomas', 'Ha! Today Dinamita learned nothing and won anyway. Dinner is still on me.', 'happy'),
  ]),

  scene('s-wall-intro', 'The Wall of Fez', 'court-solano', ['rafiq-haddad'], [
    say('rafiq-haddad', 'Long points? Wonderful. I brought snacks. Five winners past me and I share them.', 'happy'),
  ]),
  scene('s-wall-won', 'Snacks Shared', 'court-solano', ['rafiq-haddad'], [
    say('rafiq-haddad', 'Five! A deal is a deal. Dates or almonds?', 'happy'),
  ]),
  scene('s-wall-lost', 'More Snacks', 'court-solano', ['rafiq-haddad'], [
    say('rafiq-haddad', 'The wall stands. But you knocked loose a few bricks.'),
  ]),

  scene('s-rosa-story', "Rosa's Story", 'court-solano', ['rosa'], [
    n('Late. Everyone else has gone home. Rosa is sitting by the net post.'),
    say('rosa', 'Teo talks too much. But you asked, and you have earned it.'),
    say('rosa', 'I was ranked twenty-second in the world. I hurt my shoulder before the biggest match of my life. I played anyway.'),
    say('rosa', 'I won that match. I never played another. The shoulder never came back.'),
    say('rosa', "That's why I make no promises. Promises make you do stupid things."),
    pick([
      opt('Thank you for telling me.',{ bonds: { rosa: 2 }, flags: { heardRosa: 1 } },
        say('rosa', 'Now you know why I shout about rest days.')),
      opt('Do you regret it?', { bonds: { rosa: 1 }, flags: { heardRosa: 1 } },
        say('rosa', 'Every day. And not at all. Both. That is tennis.')),
    ]),
  ], true),

  scene('s-charity-intro', 'Charity Exhibition', 'court-paris', ['sofia-marchetti', 'marlowe'], [
    say('marlowe', 'An exhibition for youth tennis. Every perfect shot raises money. Make it rain.'),
    say('marlowe', 'The money goes to the Port Solano Saturday clinic. Teo cried on the phone.', { if: [{ flag: 'clinic', min: 1 }] }),
    say('sofia-marchetti', 'An exhibition? Fine. But I still hate losing.', 'angry'),
  ]),
  scene('s-charity-won', 'Money for the Kids', 'court-paris', ['sofia-marchetti'], [
    say('sofia-marchetti', 'Three perfect shots. The children get new rackets. Okay, okay, I am happy for them.', 'happy'),
  ]),
  scene('s-charity-lost', 'Next Year', 'court-paris', ['sofia-marchetti'], [
    say('sofia-marchetti', 'Not enough perfect shots, but the crowd gave plenty anyway. Next year, more!'),
  ]),

  scene('s-gazelle-intro', 'The Gazelle', 'court-paris', ['amara-diallo'], [
    say('amara-diallo', 'They say I cover the court like a gazelle. Can you outrun me?', 'happy'),
  ]),
  scene('s-gazelle-won', 'Outrun', 'court-paris', ['amara-diallo'], [
    say('amara-diallo', 'Fast. Very fast. We will meet again.', 'surprised'),
  ]),
  scene('s-gazelle-lost', 'Still the Gazelle', 'court-paris', ['amara-diallo'], [
    say('amara-diallo', 'Close! Keep those legs moving.'),
  ]),

  scene('s-practice-partners-intro', 'Practice Partners', 'court-sydney', ['aria'], [
    say('aria', "Don't tell anyone. My hitting partner is sick and you're the only one here who can keep up."),
    say('aria', 'Three games. Then we go back to hating each other.', 'happy'),
  ]),
  scene('s-practice-partners-won', 'Secret Practice', 'court-sydney', ['aria'], [
    say('aria', 'Same time tomorrow? ...As rivals. Obviously.', 'happy'),
  ]),
  scene('s-practice-partners-lost', 'Keep Up', 'court-sydney', ['aria'], [
    say('aria', "You kept up. Mostly. Don't tell anyone that either."),
  ]),

  scene('s-first-day', "Sam's First Day", 'home', ['sam'], [
    n('A video call from Sam. Behind him: a lecture theatre the size of a stadium.'),
    say('sam', 'First day! I learned the names of twelve muscles. TWELVE. Ask me about the rotator cuff.', 'happy'),
    pick([
      opt('Tell me about the rotator cuff.', { bonds: { sam: 2 } },
        say('sam', 'It is four muscles! FOUR! You use them every serve! Isn’t that beautiful?', 'happy')),
      opt("I'm proud of you, Sam.", { bonds: { sam: 1 } }, say('sam', "Stop it. I'm in a library. People are looking.")),
    ]),
  ]),

  scene('s-maestro-clinic-intro', 'Lessons from the Maestro', 'court-sydney', ['duval', 'celeste-moreau'], [
    say('duval', 'Today I teach you one thing: touch. Celeste, my dear, will help.'),
    say('celeste-moreau', 'Five perfect shots. Not hard ones. Perfect ones. There is a difference.'),
    say('duval', 'Hit the ball like you are handing it a gift.', 'happy'),
  ]),
  scene('s-maestro-clinic-won', 'A Gift', 'court-sydney', ['duval'], [
    say('duval', 'You see? The ball goes where it is asked, when it is asked kindly.', 'happy'),
  ]),
  scene('s-maestro-clinic-lost', 'Kindly', 'court-sydney', ['duval'], [
    say('duval', 'Too much muscle. Ask the ball, do not order it. Again, another day.'),
  ]),

  scene('s-hometown-intro', 'Home Exhibition', 'court-solano', ['teo', 'leo-brandt'], [
    say('teo', 'The whole town is here. Even the gulls.', 'happy'),
    say('teo', 'And the clinic kids. All thirty of them. They made a banner.', { if: [{ flag: 'clinic', min: 1 }] }),
    say('leo-brandt', 'Remember your tryout? Two games off me. Let us see how many today.', 'happy'),
  ]),
  scene('s-hometown-won', 'Hometown Hero', 'court-solano', ['teo'], [
    say('teo', 'Forty years on these courts, and this is my favourite day.', { mood: 'happy', act: 'cheer' }),
  ]),
  scene('s-hometown-lost', 'Still a Hero', 'court-solano', ['teo'], [
    say('teo', 'Nobody cares about the score today. Look at those faces.', 'happy'),
  ]),
];

export const SCENES: Scene[] = [...CHAPTER_1, ...CHAPTER_2, ...CHAPTER_3, ...CHAPTER_4, ...CHAPTER_5, ...CHAPTER_6, ...SIDE];

const BY_ID = new Map(SCENES.map((s) => [s.id, s]));

export function storyScene(id: string): Scene | undefined {
  return BY_ID.get(id);
}
