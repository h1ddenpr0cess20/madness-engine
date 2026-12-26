import { CARGO, FROM } from './cargo.js';
import { parse } from './commands.js';
import { eventFor } from './events.js';
import { legFor } from './legs.js';
import { CITIES, exits, nextTown, toward } from './map.js';
import { random } from './random.js';
import { PATIENCE } from './text.js';
import { END, SHIFT, TANK, fill, isNight, load, pass, ready, signpost, sleep, spend, stops, takeRoad, when } from './trip.js';

/**
 * The whole of it: how he came to be here, then town to town with what he types (`d.command`), with the scenes that happen on the way when
 * their time comes (`beats`), and how it ends. `d` is the director (director.js), or in the tests, something that reads.
 */
const count = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six'][n] ?? n;

// ———————————————————————————————————————————————————————————————————————— before

async function fired(d) {
  await d.card('Friday', '5:00 PM');
  await d.go('curb', { with: { one: 'owner' }, truck: false });
  await d.say('owner', 'Nicky. I am going to be honest with you, because the lawyers are listening. You are fired.');
  await d.say('nicky', 'Fired up?');
  await d.say('owner', 'No. We replaced you with an AI. We trained it on everything you ever said in a meeting.');
  await d.say('nicky', 'Is it any good?');
  await d.say('owner', 'No! It is wrong about everything. But it is wrong in four seconds. You used to take a quarter.');
  const what = await d.choose(['"What do I do with my stuff?"', '"Can I have a reference?"', '"What is it called?"']);
  await d.say('owner', ['Keep it. We trained on that too.', 'It wrote you one. It says you were "a joy to be near a whiteboard with."', 'Nicky 2. It asked for a raise already. We gave it one. It had data.'][what]);
  d.leave('owner');
  await d.say('dev', 'They got me too. I fixed the outage. Turns out the outage was load-bearing.');
  await d.say('nicky', 'What are you going to do?');
  await d.say('dev', 'I took a job sitting in a truck that drives itself. They need somebody in the seat to be sorry.');
  d.leave('dev');
  await d.say('molar', 'Nicholas! The dentists have pivoted. We have bought a truck. Trucks are like teeth. You do not think about them until one stops.');
  await d.say('nicky', 'I cannot drive a truck.');
  await d.say('molar', 'You could not run a fund. That did not stop us. You lease it from us, out of your own pay, and one day it is yours. One day.');
  d.log('lease');
  await d.say('nicky', 'Does it have a horn?');
  await d.say('molar', 'There is a string.');
  d.sound('horn');
  await d.say('nicky', 'Oh my god. One feature. Everybody understands it. It just works.');
  d.log('layoffs');
}

async function yard(d, trip) {
  await d.card('Six weeks later', 'Monday, 6:00 AM. He has a license. A real one. He took the test four times.');
  await d.go('port', { name: 'Long Beach', motto: CITIES.longbeach.motto, with: { one: 'lupe' }, night: false });
  await d.say('lupe', 'You are the app guy. I am Lupe. I run the yard. This is a truck. The front is that end.');
  await d.say('nicky', 'What does the X stand for?');
  await d.say('lupe', 'Cross. "Cross Country" was too long for the door, and legal says we only have papers for one state. So: X Country, California. Do not leave it.');
  await d.say('nicky', 'What if I leave it?');
  await d.say('lupe', 'Then the X stands for something else.');
  d.log('ports');
  await d.say('lupe', `In the trailer is one crate for San Francisco. Sealed. Do not open it. On the way you pick up ${count(trip.want.length)} more things for the same people. They are having a party.`);
  await d.say('nicky', 'What people?');
  await d.say('lupe', 'Some app. Honk.');
  const what = await d.choose(['"I used to run Honk."', '"Never heard of it."', '(say nothing, breathe)']);
  await d.say('lupe', ['And now you deliver to it. That is a full circle. Mostly people get a triangle.', 'You are crying. It is OK. It is the diesel. We say it is the diesel.', 'That is what the last guy did. He was also from there.'][what]);
  await d.say('lupe', 'The list does not say where things are. It gives you clues. The office thinks it is "engagement." You are supposed to know where food comes from. Do you?');
  await d.say('nicky', 'The app.');
  await d.say('lupe', 'OK. First you walk round the truck. Every day. If you miss something, the road finds it.');
  const { right, of } = await d.play('inspect');
  if (right < 3) { d.change({ safety: -6 }); await d.say('lupe', `${right} out of ${of}. I have had wind do better. I fixed it. Watch your mirrors. They are watching you.`); } else { d.change({ safety: 3 }); await d.say('lupe', right === of ? `${right} out of ${of}. Huh. I had money on you.` : `${right} out of ${of}. You are not going to die today. Tomorrow is also a workday.`); }
  await d.say('patience', 'Good morning, Kevin! I am Patience, your AI dispatcher. I have optimized your week. You start in the past.');
  await d.say('lupe', 'She comes with the truck. If you are stuck, ask her. She is right about half the time, and she does not know which half.');
  d.leave('lupe');
}

// ———————————————————————————————————————————————————————————————————————— on the way

const BEATS = {
  /** The first thing he picks up, or the second: somebody else's dock, and somebody else's schedule. */
  dock: {
    when: (t) => t.got.length >= 1, at: 'load',
    async tell(d, trip) {
      await d.message('Patience (dispatch)', ['They need you to back into Door 14.', 'Backing is like going forward, but with regret first.', 'I have told them you are excellent.']);
      const { bumps = 0, helped = false } = await d.play('dock');
      await d.say('lupe', helped ? 'The yard dog did it in one go. She is nineteen. She was on the phone.' : bumps ? 'I heard that from Long Beach. The door still opens. We will call it broken in.' : 'First try? Do it again next time, so we know it was you.');
      d.leave('lupe');
      d.tell(['You are in the door. Nobody comes. An hour goes by. You can see the forklift. The forklift can see you.', 'Three more hours. This is called detention. You are not paid for it. You may send an invoice, and people have written songs about those.']);
      trip.waited += 4; pass(trip, 4); d.refresh();
      d.log('detention');
    },
  },
  scale: {
    when: (t) => t.legs >= 2, at: 'arrive',
    async tell(d, trip) {
      await d.go('scale', { with: { one: 'reyes' }, night: isNight(trip), mood: 'road' });
      await d.say('reyes', 'Morning, or whatever this is. Officer Reyes, Highway Patrol. You are not over the weight. You are just wearing it wrong.');
      await d.say('nicky', 'Is that a compliment?');
      await d.say('reyes', 'Your drive axles are heavy. Slide your tandems. It is on the test. I assume there was a test.');
      const { tries = 1 } = await d.play('scale');
      await d.say('reyes', tries === 1 ? 'Legal, first try. I had a whole speech.' : 'Legal. We got there. We all got a little older.');
      if (tries === 1) d.change({ safety: 3 });
      await d.say('reyes', 'Next. Federal rule: I have to check that you speak English. I ask where you are coming from, where you are going, and what you are hauling.');
      const say = await d.choose(['"I am an end-to-end lettuce solution."', '"I am from Long Beach, going to San Francisco, with groceries and a box."', '"Let me circle back on that."']);
      if (say === 1) await d.say('reyes', 'Thank you. You would not believe the week I am having.');
      else { await d.say('reyes', say === 0 ? 'I am going to write down "partial."' : 'Sir, you were born here. I have your license. Try nouns.'); await d.say('nicky', 'Long Beach. San Francisco. Groceries. A box.'); }
      const { right = 4, of = 4 } = await d.play('signs');
      await d.say('reyes', right >= of - 1 ? 'You pass. For what it is worth, my grandmother would have failed that, and she raised nine people and a peach farm.' : 'I am going to pass you, because "it is a metaphor" was technically in English.');
      await d.say('surya', 'Excuse me, officer. I am next. I have the folder.');
      await d.say('reyes', 'License says first name: "No Name Given." Last name: "Surya."');
      await d.say('surya', 'I have one name. It has worked for forty-one years. The form had two boxes. Someone in an office typed what they type when a box must not be empty.');
      const ask = await d.choose(['"So nobody checked who you are?"', '"That is a great username."', '"Is that common?"']);
      await d.say('surya', ['They checked. Passport, visa, fingerprints, photograph, twice. The only thing nobody has checked is the form.', 'It was taken on every website. By me. From the first time.', 'In Java, in South India, in Kabul, very. Nobody\'s mother there is confused.'][ask]);
      d.log('noname');
      await d.say('reyes', 'Thing is, when it is on the card it is harder to run. I get "No Name Given" forty times and I cannot tell them apart. That part is real. I need a system that can count to one.');
      await d.say('surya', 'Officer, on this we agree completely. I have written letters. They were returned to "No Name."');
      d.log('sweep'); d.log('english');
      await d.say('reyes', 'His English is better than yours, by the way. Drive safe. Both of you.');
    },
  },
  lounge: {
    when: (t) => t.nights >= 1 || t.legs >= 5, at: 'arrive',
    async tell(d, trip) {
      await d.go('stop', { with: { one: 'harry', two: 'dale' }, night: true, mood: 'night' });
      await d.say('dale', 'Coffee is eleven dollars. They got a barista. In a truck stop. He asked what "notes" I wanted.');
      await d.say('harry', 'Sit, sit. Harry Gill. Gill and Sons. This is Big Dale. We have argued at this table for nineteen years. It is a good table.');
      await d.say('dale', 'He thinks I am wrong and I think he drives like a librarian.');
      await d.say('harry', 'My nephew got the letter. Thirteen thousand of them went out. Eight years driving, no accidents, and the license was dead in March.');
      d.log('cancelled');
      await d.say('dale', 'And I am sorry about the kid. I am. I like the kid. But I also got run off I-10 by a guy who could not read "WRONG WAY." Both of those happened.');
      const topics = [
        ['"Are the roads safer now?"', async () => {
          await d.say('dale', 'People died. A man made a U-turn on a Florida highway and three folks never got home. You cannot tell their families it is paperwork.');
          await d.say('harry', 'No. You cannot. And I will not. But you test the driver. You do not test the passport. The state says its immigrant drivers crash less.');
          await d.say('dale', 'The state would. The feds have their own list: seventeen fatal wrecks, thirty people. Nobody has counted it right, both ways, for the whole country.');
          await d.say('harry', 'On this he is correct. Everybody has a number. Nobody has the number.');
          d.log('safety');
        }],
        ['"What happened to the licenses?"', async () => {
          await d.say('harry', 'California gave people licenses that lasted longer than their work permits. That is a real mistake. The clerk made it. The driver paid for it.');
          await d.say('dale', 'And then Washington made a rule. Three kinds of visa, or no truck. A hundred and ninety-four thousand drivers will be gone in a few years, they figure.');
          await d.say('harry', 'This month a court said California did not break the old rules. My nephew was very happy for one hour. The new rule is still the rule.');
          await d.say('dale', 'So everybody won, and he is still parked.');
          d.log('rule'); d.log('court');
        }],
        ['"Who is making money off this?"', async () => {
          await d.say('dale', 'Now you are asking. There were schools that would sell you a certificate in a parking lot. You could smell the printer.');
          await d.say('harry', 'And the companies. Close on Friday with forty violations, open on Monday with a new name. Same trucks. Same coffee machine. We call them chameleons.');
          await d.say('dale', 'They hire a scared kid, pay him half, and tell him to run the clock over. Then something happens, and it is the kid on TV.');
          await d.say('harry', 'Nineteen years. That is the one we never argue about.');
          d.log('schools');
        }],
        ['"Are you getting paid more now?"', async () => {
          await d.say('dale', 'Rates are up. Fewer trucks. I will not lie to you: for the first time in three years I bought the good jerky.');
          await d.say('harry', 'Rates are up and diesel is up, and I have three trucks and no drivers. So I am rich, on paper, while standing still.');
          await d.say('nicky', 'We had a word for that. We called it "Series C."');
          d.log('rates'); d.log('sikh');
        }],
      ];
      for (let n = 0; n < 3 && topics.length; n++) {
        const i = await d.choose([...topics.map((t) => t[0]), ...(n ? ['"I should sleep."'] : [])]);
        if (i >= topics.length) break;
        await topics.splice(i, 1)[0][1]();
      }
      await d.say('dale', 'So what do you think, app guy? Everybody has a take. Yours cannot be dumber than the radio.');
      const take = await d.choose(['"Check everybody hard, and the same way."', '"Let people who drive well keep driving."', '"Go after the companies first."', '"I do not know. I am still learning."']);
      trip.take = take;
      await d.say(...[
        ['harry', 'Good. The same way. Then you must pay for the checkers, and wait for them, and my nephew must still eat while you do.'],
        ['dale', 'Fine by me, if somebody proves the "well" part before, and not after. That is the bit that costs money.'],
        ['dale', 'Been saying it since 2007. They just come back with a new sticker on the door. But I will drink to it.'],
        ['harry', 'This is the first time in nineteen years somebody has said that at this table. Dale, write it down.'],
      ][take]);
      await d.say('barista', 'Hi, sorry. It has notes of cedar, burnt tire and 2019. Also the lot is full. It has been full since four.');
      d.log('parking');
      const choice = await d.choose(['Pay $18 for the reserved spot', 'Sleep on the on-ramp, like everybody', 'Say you know the founder']);
      if (choice === 0) { d.change({ cash: -18, safety: 2 }); await d.say('barista', 'That is less than the coffee. Nobody has ever noticed that.'); } else if (choice === 1) { d.change({ safety: -6 }); await d.say('dale', 'It is not legal and it is not safe, and there are nine of us on it. Leave your markers on.'); } else { await d.say('barista', 'I am the founder. We closed our Series A. I still have to do the milk.'); d.change({ cash: -18 }); }
      sleep(trip); d.refresh();
      await d.card('Ten hours later', 'The law says ten. The seat says four.');
    },
  },
  cone: {
    when: (t) => t.legs >= 4 && t.got.length >= Math.min(2, t.want.length), at: 'arrive',
    async tell(d, trip) {
      await d.go('shoulder', { with: { one: 'founder' }, truck: false, night: isNight(trip), mood: 'hurry' });
      await d.say('founder', 'Sir! Sir, do you have a second? I am Toby. I am nineteen. I run Nap Freight. That is my truck. It drives itself. It has stopped.');
      await d.say('nicky', 'I funded you! I mean, I nearly funded you. Why did it stop?');
      await d.say('founder', 'There is a cone.');
      await d.say('nicky', 'One cone?');
      await d.say('founder', 'It is not on the map. The truck has classified it as "a small person who is very confident." It has been waiting for him to go for three hours.');
      await d.say('dev', 'Hi, Nicky. I am the safety operator. I have done two hundred thousand miles of sitting. I am not allowed to touch the cone. It would "contaminate the data."');
      d.log('avtrucks');
      const what = await d.choose(['Move the cone', 'Honk at the cone', '"Is it going to take my job?"']);
      if (what === 0) { d.change({ safety: 2 }); await d.say('founder', 'You just... picked it up? With your hands? Dev, write that down. Dev. That is a whole team.'); } else if (what === 1) { d.honk(); await d.say('dev', 'The truck honked back. That is the most it has said all week. Toby is crying. OK, now pick it up.'); } else {
        await d.say('dev', 'Eventually? The easy bit, maybe. Phoenix to Dallas, dry, straight, at night. They are already doing that one with nobody in it.');
        await d.say('dev', 'The hard bit is this. Rain, cones, Door 14, some guy waving. I would worry in years, not weeks. But I would worry in pencil.');
        d.log('aurora');
      }
      await d.say('founder', 'It is moving! It says "thank you, small person." Sir, if you ever want to sit in a truck and not drive it, we pay hourly.');
      await d.say('nicky', 'Dev. Do you ever miss it? The office?');
      await d.say('dev', 'I miss the snacks. This truck is the first thing I have worked on that stops when it does not know something.');
    },
  },
};

/** Whatever is due to happen `at` this point. True if something did. */
async function beat(d, trip, at) {
  for (const [name, b] of Object.entries(BEATS)) if (b.at === at && !trip.beats.includes(name) && b.when(trip)) { trip.beats.push(name); await b.tell(d, trip); return true; }
  return false;
}

// ———————————————————————————————————————————————————————————————————————— town to town

const HELP = ['You can type: GO NORTH, or GO TO and a town. MAP. LIST. LOOK. LOAD (or PICK UP something). EAT. GET GAS. SLEEP. SHOWER. HONK. HINT. LOGBOOK. DELIVER, when you are done.', 'He understands more than that. It is mostly by accident.'];
const MEALS = [['a gas station sushi', 11, 'It is brave.'], ['a breakfast burrito, at no particular time of day', 14, 'It is the size of a baby, and quieter.'], ['a salad', 16, 'Somebody at the next table asks if you are OK.'], ['a hot dog off the rollers', 5, 'It has been going round longer than you have.'], ['date shake, fries, and pie', 18, 'You are an adult. You have a commercial license.'], ['soup', 9, 'It is split pea. There were billboards about it for sixty miles.']];
const pick = (list, trip, salt = 0) => list[(trip.legs * 7 + Math.floor(trip.clock) + salt) % list.length];

function look(trip) {
  const c = CITIES[trip.city], left = trip.want.filter((w) => !trip.got.includes(w)).length;
  return [`${c.name}. ${when(trip.clock)}.${isNight(trip) ? ' It is dark.' : ''}`, `You can go ${signpost(trip.city).join('; ')}.`, left ? `${count(left)[0].toUpperCase()}${count(left).slice(1)} ${left === 1 ? 'thing' : 'things'} still to find.` : 'You have everything. San Francisco is waiting, in its way.'];
}
function hint(trip, about) {
  const id = about && trip.want.includes(about) ? about : trip.want.find((w) => !trip.got.includes(w));
  if (!id) return ['Patience: "You have everything! Deliver it to San Francisco. I am proud of you, Kevin."'];
  const c = CARGO[id], n = (trip.hints[id] = (trip.hints[id] ?? 0) + 1), sure = pick(PATIENCE.hint, trip, n);
  if (n === 1) return [`Patience: "About the ${c.name}: ${c.hint} ${sure}"`, '(Ask again, and she will just tell you.)'];
  if (n === 2) trip.guessed += 1;
  return [`Patience: "${CITIES[c.city].name}. It is ${CITIES[c.city].name}. From here, head for ${CITIES[nextTown(trip.city, c.city) ?? c.city].name}."`];
}

/** Down `road` to the next town: by hand, or by the map; and what happens on it. */
async function drive(d, trip, road) {
  const first = trip.legs === 0;
  if (first) {
    d.tell('You sit in the truck. Nothing happens. You wait for it to load. It is a truck. (TURN ON TRUCK)');
    for (let n = 0; n < 6; n++) { const c = parse(await d.command([['turn on truck', 'turn on truck']])); if (c.verb === 'engine' && c.on) break; if (c.verb === 'honk') { d.honk(); d.tell('It honks. The engine is still off. Priorities.'); } else d.tell(n < 3 ? 'It would help to TURN ON TRUCK.' : 'Lupe is watching from the window. She mimes a key.'); }
    d.sound('air');
    d.tell('It starts. The whole thing shakes, like a phone that means it. A light says PARKING BRAKE. (RELEASE BRAKE)');
    for (let n = 0; n < 6; n++) { const c = parse(await d.command([['release brake', 'release brake']])); if (c.verb === 'brake') break; if (c.verb === 'honk') d.honk(); d.tell('The brake is still on. RELEASE BRAKE. This is the last time anybody will ask you to let go of something slowly.'); }
    d.sound('air');
  }
  const byHand = first || !(await d.choose([`Take the wheel (${road.name}, ${road.miles} miles)`, 'Let the miles go by on the map']));
  const leg = legFor(trip, road), from = trip.city, to = road.a === from ? road.b : road.a, rand = random(trip.seed * 3 + trip.legs * 17);
  if (byHand) {
    if (leg.foggy && !trip.beats.includes('fog')) trip.beats.push('fog');
    const r = (await d.play('drive', { leg })) ?? {};
    if (r.ticket) trip.tickets += 1;
    trip.wrecks += r.hits ?? 0;
    if (r.ramp) trip.ramp = (trip.ramp ?? 0) + 1;
  } else {
    const said = leg.radio.find((r) => r.who !== 'nicky' && r.words) ?? leg.radio[0];
    await d.ride(road, said ? `On the radio: "${said.words}"` : 'The road goes by.');
    if (said?.log) d.log(said.log);
  }
  const went = takeRoad(trip, road);
  if (!trip.been.includes(trip.city)) trip.been.push(trip.city);
  if (road.type === 'donner') d.log('chains');
  if (road.type === 'grapevine') d.log('grade');
  // Something happens on about half of them, and always on the ones that go by on the map alone.
  const e = to === END && ready(trip) ? null : rand() < (byHand ? 0.3 : 0.75) ? eventFor(trip, road, rand) : null;
  await d.town();
  d.hush();
  if (went.includes('empty')) { d.log('diesel'); d.tell('You ran out of fuel eleven miles short. A man brought you thirty gallons in a pickup. It cost $340 and three hours, and he told you about his podcast.'); }
  if (went.includes('hungry')) d.tell('You got so hungry that you ate a stress ball. It was from your own launch party. Safety went down. So did the ball.');
  if (e) await happen(d, trip, e);
  if (trip.wrecks >= 3 && !trip.beats.includes('talk')) { trip.beats.push('talk'); await d.message('Dr. Molar', ['Nicholas. The truck texted again.', 'It said "ow."', 'The dentists have agreed not to be angry. We are "disappointed in the gums."']); }
  if (!(to === END && ready(trip)) && await beat(d, trip, 'arrive')) { await d.town(); d.hush(); }
}
async function happen(d, trip, e) {
  trip.heard.push(`event ${e.id}`);
  d.tell(e.words);
  if (e.log) d.log(e.log);
  const typed = await d.command(e.options.map((o, i) => [o[0], String(i + 1)])), n = Number(typed), low = typed.toLowerCase();
  // (A number, or the words, or near enough.)
  const i = n >= 1 && n <= e.options.length ? n - 1 : Math.max(0, e.options.findIndex((o) => o[0].toLowerCase().startsWith(low) || (parse(typed).verb === 'honk' && /^honk/i.test(o[0]))));
  const [, came, change, hours = 0] = e.options[i];
  if (change.honks) d.sound('horn');
  if (change.cash < 0 && trip.cash + change.cash < 0) { const owed = spend(trip, -change.cash); d.tell(`You do not have it. Dr. Molar lends you $${owed}. At a dentist's rate.`); d.change({ ...change, cash: 0 }); } else d.change(change);
  if (hours) pass(trip, hours);
  d.refresh();
  d.tell(came);
}

async function eat(d, trip, what, cargo) {
  if (cargo) {
    if (trip.got.includes(cargo)) { const c = CARGO[cargo]; d.tell(cargo === 'oil' ? 'You look at the barrel. The barrel looks at you. No.' : cargo === 'borax' ? 'It is mostly for laundry. You put it back.' : cargo === 'chips' ? 'Not that kind. You check, though.' : cargo === 'redwood' ? 'You lick a plank. It tastes like a national park.' : `You eat a little of the ${c.name}. It is stealing. It is also lunch. The manifest now says "about."`); if (!['oil', 'borax', 'chips', 'redwood'].includes(cargo)) d.change({ food: 15, safety: -1 }); return; }
    d.tell(`You do not have any ${CARGO[cargo].name}. You are only thinking about it. That is the hunger.`); return;
  }
  if (what && !/food|lunch|dinner|breakfast|something|burrito|hot dog|salad|soup/.test(what)) { d.tell(`You look for ${what}. The machine has chips, and the ghost of a sandwich.`); return; }
  if (trip.food > 88) { d.tell('You are full. This has never stopped anyone. But no.'); return; }
  const [name, cost, line] = pick(MEALS, trip);
  bill(d, trip, cost); trip.food = Math.min(100, trip.food + 60); pass(trip, 0.5); d.refresh();
  d.tell(`You have ${name} for $${cost}. ${line}`);
}
/** Takes `cost` off him, and says so if the dentists had to help. */
function bill(d, trip, cost) { const owed = trip.cash < cost ? spend(trip, cost) : 0; if (owed) d.tell(`You are short. Dr. Molar advances you $${owed}. You will pay it back. You will pay it back and then some.`); else d.change({ cash: -cost }); }

/** Does what he typed. 'drove', if it took him somewhere; 'done', if that was the last of it. */
async function act(d, trip, line) {
  const c = parse(line), here = CITIES[trip.city], left = trip.want.filter((w) => !trip.got.includes(w));
  if (c.verb === 'go') {
    if (c.lost) { d.tell(/vegas|reno|nevada|arizona|phoenix|oregon|portland|texas|austin|mexico|tijuana/i.test(c.lost) ? `${c.lost[0].toUpperCase()}${c.lost.slice(1)} is not in California. Legal has a picture of you leaving, ready to go.` : `You do not know a place called ${c.lost}. Neither does the truck.`); return null; }
    let way = c.to ? exits(trip.city).find((e) => e.to === c.to) : null;
    if (c.to === trip.city) { d.tell(`You are in ${here.name}. You go to ${here.name}. It takes no time. If only.`); return null; }
    if (c.to && !way) { d.tell(`No road from here goes straight to ${CITIES[c.to].name}. You could head for ${CITIES[nextTown(trip.city, c.to)].name} first.`); return null; }
    if (c.way) {
      if (trip.city === 'needles' && c.way === 'east') { d.tell('East is Arizona. You drive up to the bridge. A letter from legal is already taped to it. You turn round.'); return null; }
      if (trip.city === 'truckee' && c.way === 'east') { d.tell('East is Nevada. The truck slows down by itself. It has read the contract.'); return null; }
      if (['sandiego', 'elcentro'].includes(trip.city) && c.way === 'south') { d.tell('South is Mexico. It is lovely. You do not have the paperwork for lovely.'); return null; }
      if (['eureka', 'redding'].includes(trip.city) && c.way === 'north') { d.tell('North is Oregon. They would let you in. Legal would not let you out.'); return null; }
      if (c.way === 'west' && ['eureka', 'sf', 'longbeach', 'sandiego', 'oxnard', 'slo', 'salinas'].includes(trip.city)) { d.tell('West is the ocean. It has been tried. It was called Venice Beach.'); return null; }
      const near = toward(trip.city, c.way);
      if (!near.length) { d.tell(`There is no road ${c.way} from here. You can go ${signpost(trip.city).join('; ')}.`); return null; }
      if (near.length > 1) { d.tell(`${c.way[0].toUpperCase()}${c.way.slice(1)} could be ${near.map((e) => CITIES[e.to].name).join(' or ')}. Which?`); const { to } = parse(await d.command(near.map((e) => [CITIES[e.to].name, `go to ${CITIES[e.to].name}`]))); way = near.find((e) => e.to === to); if (!way) { d.tell('You decide not to decide. The truck idles. It is good at it.'); return null; } } else way = near[0];
    }
    if (stops(trip, way.road)) { d.log('hours'); d.tell(`You have ${(SHIFT - trip.driven).toFixed(1)} legal hours left, and ${CITIES[way.to].name} is ${(way.road.miles / 52).toFixed(1)} away. The truck logs it by itself. It would tell on you. You have to SLEEP.`); return null; }
    await drive(d, trip, way.road);
    return 'drove';
  }
  if (c.verb === 'load') {
    if (c.cargo && !trip.want.includes(c.cargo)) d.tell(`Nobody asked for ${CARGO[c.cargo].name}. You are thinking like a product manager again. Check the LIST.`);
    else if (c.cargo && trip.got.includes(c.cargo)) d.tell(`You already have the ${CARGO[c.cargo].name}. You can hear it.`);
    else if (c.cargo && CARGO[c.cargo].city !== trip.city) { trip.guessed += 0.25; d.tell(CARGO[c.cargo].not?.[trip.city] ?? `You ask around ${here.name} for ${CARGO[c.cargo].name}. People are kind about it. It is not from here.`); } else if (c.what && !c.cargo) d.tell(`There is no ${c.what} on the list. There is no ${c.what} here either. That is a clean no.`);
    else {
      const id = load(trip);
      if (!id) { trip.guessed += 0.25; d.tell(FROM[trip.city] && !trip.want.includes(FROM[trip.city]) ? `They have ${CARGO[FROM[trip.city]].name} here. It is not on your list. They look a little hurt.` : `Nothing on your list is from ${here.name}.`); return null; }
      if (await beat(d, trip, 'load')) d.log('detention');
      const p = CARGO[id];
      d.sound('slam'); d.tell([p.got, `Paid today, for $${trip.pay}. (${trip.got.length} of ${trip.want.length})`]); trip.cash -= trip.pay; d.change({ cash: trip.pay }); d.log(p.fact); d.sound('coin');
      if (ready(trip)) d.tell('That is everything. DELIVER it to San Francisco. There is a crate back there that hums when you think about it.');
      d.refresh();
    }
    return null;
  }
  if (c.verb === 'fuel') { const { gallons, cost } = fill(trip); if (gallons < 6) d.tell('The tank is full. It is the only full thing you own.'); else { trip.fuel = TANK; bill(d, trip, cost); pass(trip, 0.4); d.log('diesel'); d.refresh(); d.tell(`${gallons} gallons at $6.29: $${cost}. The pump asks if you would like to round up for the pump.`); } return null; }
  if (c.verb === 'eat') { await eat(d, trip, c.what, c.cargo); return null; }
  if (c.verb === 'sleep') {
    if (trip.driven < 2.5) { d.tell('You are not tired. You are just unhappy. They are easy to mix up.'); return null; }
    if (!trip.beats.includes('lounge')) { trip.beats.push('lounge'); await BEATS.lounge.tell(d, trip); } else { sleep(trip); d.log('hours'); await d.card('Ten hours later', pick(['The law says ten. The seat says four.', 'You dreamed about a stand-up. Everybody was standing up. Nobody could stop.', 'A reefer ran next to you all night. It is like the sea, if the sea hated you.'], trip)); }
    await d.town(); d.hush(); d.tell('You are legal again. Eleven fresh hours.');
    return null;
  }
  if (c.verb === 'shower') { if (trip.washed > trip.nights) d.tell('You are clean. Do not get used to it.'); else { trip.washed = trip.nights + 1; bill(d, trip, 17); pass(trip, 0.5); d.refresh(); d.tell('Shower number 23. $17. A voice says "customer 41, your shower is ready." It is the nicest thing anyone has said to you this week, and you are not customer 41.'); } return null; }
  if (c.verb === 'map') { const to = await d.map(); if (to) return act(d, trip, `go to ${CITIES[to].name}`); return null; }
  if (c.verb === 'list') { d.tell(['The manifest:', ...trip.want.map((w) => `${trip.got.includes(w) ? '✓' : '-'} ${CARGO[w].clue}`), 'And one crate, sealed. Then everything to San Francisco.']); return null; }
  if (c.verb === 'log') { await d.book(); return null; }
  if (c.verb === 'hint') { d.tell(hint(trip, c.cargo)); return null; }
  if (c.verb === 'look') { d.tell(look(trip)); return null; }
  if (c.verb === 'honk') { d.honk(); d.tell(pick(['It honks. Somewhere, a venture capitalist sits up.', 'HONK. A goose answers. You do not make eye contact.', 'It honks. A child pumps an arm. This is the best day of your life.', 'HONK. A man shouts "WE GET IT." Do they?'], trip, trip.honks)); return null; }
  if (c.verb === 'status') { d.tell(`The truck is fine. It says so. Fuel for ${Math.round(trip.fuel * 6.5)} miles, ${(SHIFT - trip.driven).toFixed(1)} hours you may legally drive, and ${trip.got.length} of ${trip.want.length} loaded. Due ${when(trip.due)}.${trip.debt ? ` You owe the dentists $${trip.debt}.` : ''}`); return null; }
  if (c.verb === 'deliver') { if (trip.city !== END) d.tell('This is not San Francisco. You can tell because somebody smiled at you.'); else if (!ready(trip)) d.tell(`Not yet. You are still missing ${left.map((w) => CARGO[w].name).join(' and ')}. The Owner will not accept a partial. He never accepted a whole.`); else return 'done'; return null; }
  if (c.verb === 'open') { d.tell(pick(['The seal says DO NOT OPEN. The crate hums. You think about it all the way to the next sentence.', 'You put your ear to the crate. It says, very quietly, "let us take this offline."'], trip, trip.honks)); return null; }
  if (c.verb === 'quit') { d.tell('You try to quit. You have a lease. The dentists would like you to rinse, and get back in.'); return null; }
  if (c.verb === 'pivot') { d.tell('Nobody here knows what that means. You realize that you do not either. It is quiet. It is nice.'); return null; }
  if (c.verb === 'help') { d.tell(HELP); return null; }
  if (c.verb === 'there') { d.tell(`No. San Francisco is that way. ${left.length ? 'So is the rest of the list, sort of.' : ''}`); return null; }
  if (c.verb === 'engine') { d.tell(c.on ? 'It is on. That sound is the sound of money leaving.' : 'You turn it off. The silence sends you an invoice.'); return null; }
  if (['lights', 'wipers', 'jake', 'radio', 'slow', 'faster', 'view', 'brake'].includes(c.verb)) { d.tell('It works. It would be more useful while driving. GO somewhere.'); return null; }
  if (c.verb === 'switch') { d.tell(`You look for the ${c.what} switch. There is a switch. It turns out to be the dome light.`); return null; }
  if (c.verb === 'xyzzy') { d.tell('A hollow voice says "You are thinking of a different game. Similar carpet."'); return null; }
  if (c.verb === 'manners') { d.tell('The truck is not used to this. It drops one mile an hour, out of feeling.'); return null; }
  d.tell(pick(['You say it out loud. The truck does nothing. It is a truck. Try HELP.', 'That was a word. The truck knows other ones. Try HELP.', 'He does not know how to do that. In fairness, that never stopped him at Honk. Try HELP.'], trip, line.length));
  return null;
}

/** What there is to press, for somebody who would rather not type. */
function chips(trip) {
  const list = [];
  if (trip.city === END && ready(trip)) list.push(['Deliver', 'deliver']);
  list.push(['Map', 'map'], ['List', 'list'], ['Load', 'load'], ['Get gas', 'get gas'], ['Eat', 'eat'], ['Sleep', 'sleep'], ['Hint', 'hint'], ['Honk', 'honk'], ['Help', 'help']);
  return list;
}

async function roam(d, trip, save) {
  await d.town();
  d.hush();
  if (!trip.legs && !trip.got.length) d.tell(['Your list is a list of clues. Work out which town each thing comes from, go there, LOAD it, and get it all to San Francisco. Open the MAP to see the roads.', ...trip.want.map((w) => `- ${CARGO[w].clue}`), 'Type what you want to do, or press a button. HELP helps.']);
  else d.tell(look(trip));
  for (;;) {
    save(trip);
    const did = await act(d, trip, await d.command(chips(trip)));
    if (did === 'done') return;
    if (did === 'drove') { d.tell(look(trip)); if (trip.fuel < 32) d.tell('The fuel light is on. It has been on for a while. It was being polite.'); if (trip.food < 25) d.tell('Your stomach has started its own podcast.'); }
  }
}

// ———————————————————————————————————————————————————————————————————————— the end of it

export const ENDINGS = Object.freeze({
  mile: { title: 'Paid by the Mile', line: 'He delivered his own replacement, undamaged and signed for. Nicky 2 thanked him for his partnership. It was the first thing it ever got right. He was already on 101 with the window down.' },
  wait: { title: 'Detention', line: 'He invoked detention. The crate is still in the trailer, the trailer is still at the dock, and the meter is running at $75 an hour. It is the longest anyone at Honk has ever waited for him. Nobody has paid. But he has sent the invoice every day, with feeling.' },
  nap: { title: 'Safety Operator', line: 'He sits in a truck that drives itself, next to Dev, in case. In fourteen months nothing has happened. He honked once. They are calling it a breakthrough.' },
});

async function finale(d, trip) {
  await d.card('San Francisco', `${when(trip.clock)}. ${trip.clock > trip.due ? 'Late. The party has started without the snacks.' : 'On time. Nobody is here to see it.'}`);
  await d.go('city', { name: 'San Francisco', motto: CITIES.sf.motto, with: { one: 'owner' }, night: isNight(trip) });
  await d.say('owner', 'Finally! The delivery guy. Put the food by the... Nicky? Is that a vest?');
  await d.say('nicky', `I have your ${trip.want.map((w) => CARGO[w].name).join(', your ')}, and one crate.`);
  await d.say('owner', 'You know where all that comes from?');
  await d.say('nicky', trip.guessed <= trip.want.length * 0.5 ? 'I do now. I could draw you a map. There are people on it.' : 'More or less. I had to ask a lot. Turns out you can just ask.');
  await d.say('owner', 'Amazing. I thought it came from the lobby. Open the crate, open the crate!');
  await d.say('counsel', 'Before you do, sign here. It says you will not be sad.');
  await d.say('nicky', 'It is servers. Why is it humming?');
  await d.say('owner', 'It is Nicky 2! The whole thing. You drove him here yourself. Is that not beautiful? He wrote a poem about it. It is a list.');
  d.log('datacenters');
  await d.message('Nicky 2', ['Hi Nicky! Huge fan of our work.', 'I have reviewed your trip and have 340 suggestions.', 'Suggestion 1: have you considered not stopping for food?', 'Quick question. What is a peach?']);
  await d.say('nicky', 'It does not know what a peach is?');
  await d.say('owner', 'It has eleven billion facts about peaches. It says they are "round engagement."');
  await d.say('counsel', 'He has to sign for it. Until he does, it belongs, legally, to nobody. We checked. Then we got nervous and stopped checking.');
  const i = await d.choose(['Hand over the crate. Get the signature. Leave.', '"This load is in detention. It is $75 an hour."', 'Call Toby about that job']);
  const end = ['mile', 'wait', 'nap'][i];
  trip.choice = end;
  if (end === 'mile') { await d.say('owner', 'Great. Sign there. Do you want to stay for the party? It is just me and the AI. It has already left early.'); await d.say('nicky', 'I cannot. I have six legal hours, and there is a lady in Oxnard with strawberries.'); } else if (end === 'wait') { await d.say('owner', 'You cannot do that. Can he do that?'); await d.say('counsel', 'It is in the contract. Nicky wrote the contract. In fairness, he thought "detention" was a growth metric.'); d.honk(); } else { await d.say('owner', 'Who are you calling?'); await d.say('nicky', 'A nineteen-year-old who once waited three hours for a cone. He at least admits it.'); }
  await d.say('lupe', 'I saw you got there. You did OK, app guy. The front really is that end.');
  if (trip.log.length >= 12) await d.say('lupe', `Patience says you wrote ${trip.log.length} things down. Nobody has ever filled in the back of the logbook. We thought it was decorative.`);
  return ENDINGS[end];
}

export async function tell(d, trip, save = () => {}) {
  trip.been ??= [trip.city];
  if (!trip.beats.includes('fired')) { await fired(d); trip.beats.push('fired'); save(trip); }
  if (!trip.beats.includes('yard')) { await yard(d, trip); trip.beats.push('yard'); }
  await roam(d, trip, save);
  return finale(d, trip);
}
