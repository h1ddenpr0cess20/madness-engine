/**
 * What happens on the way: one card, two or three things to do about it, and what that costs. `on` is the kinds of road it happens on, `if` when it may.
 * An option is [what he does, what comes of it, what it changes], with `hours` lost and a fact `log`ged where there is one to learn.
 */
export const EVENTS = Object.freeze([
  { id: 'hitchhiker', words: 'There is a hitchhiker with a laptop and a cardboard sign that says "SERIES A." You know that jacket. You owned that jacket.', options: [
    ['Pick them up', 'They pitch you for forty miles. It is an app that finds hitchhikers. You cry a little, and they put that in the deck.', { cash: 20 }],
    ['Give them your sandwich', 'They ask if the sandwich scales. You say no. They say that is a red flag. They eat it.', { food: -12 }],
    ['Honk and keep going', 'They look up with hope. It is the only app of yours that ever worked.', { honks: 2 }]] },
  { id: 'cones', on: ['sprawl', 'bay'], words: 'A robotaxi has stopped across two lanes. Its hazard lights are on. Its screen says "Please be patient. I am reflecting."', log: 'waymo', options: [
    ['Honk', 'It honks back. Then the one behind it honks. Then there are eleven. This is your legacy.', { honks: 3 }],
    ['Call the number on the side', 'You are number 41 in line. The first 40 are other robotaxis.', {}, 0.7],
    ['Go round it', 'You go round. It thanks you for your feedback.', { safety: -2 }]] },
  { id: 'fake', words: 'A man at the rest stop has a clipboard, a lanyard and a very new vest. He says he is here to pick up your load. "Change of plan," he says. "Ask Patience." Patience says he seems nice.', log: 'theft', options: [
    ['Ask for the pickup number', 'He says the number is "confidential." Then he remembers a dentist appointment. Good. One in four of these is a man with a clipboard.', { safety: 3 }],
    ['Hand it over', 'You hand him one crate. He runs. He comes back for a second one. Lupe explains cargo theft to you by phone, loudly.', { cash: -180, safety: -4 }]] },
  { id: 'broker', words: 'A broker calls. He got this load from a broker, who got it from a broker. He would like to know who you are. So would you.', log: 'broker', options: [
    ['Hang up', 'He calls back as a different broker.', {}],
    ['Ask who gets paid', 'There is a long silence. In it, faintly, you hear four other phones ringing.', { safety: 1 }]] },
  { id: 'tire', words: 'A bang, and then a flapping sound, like applause from somebody who has given up. You have lost a trailer tire.', log: 'cost', options: [
    ['Pay for roadside service', 'It is $310 and ninety minutes. The tire man has a master\'s degree in philosophy. "It is all rubber," he says.', { cash: -310 }, 1.5],
    ['Limp to the next exit', 'You find a used one for $140. It has had three owners and an opinion.', { cash: -140, safety: -6 }, 1]] },
  { id: 'inspection', words: 'The CHP waves you in for a random inspection. The officer has a creeper and a flashlight, and enjoys both.', log: 'schools', options: [
    ['Hand over the logbook', 'Level One. Forty minutes. She finds nothing wrong, and seems to take it personally. "Who taught you to drive?" You name a real school. Relief.', { safety: 4 }, 0.7],
    ['Tell her you are a founder', 'She inspects the truck twice.', { safety: -2 }, 1.6]] },
  { id: 'influencer', words: 'A car pulls alongside in your blind spot. Somebody is filming you for a video called "Truckers: Are They OK?"', log: 'nozone', options: [
    ['Wave them out of the blind spot', 'They wave back. You point at the mirror. They point at the camera. You slow down until it is over. That was the right thing, and nobody will post it.', { safety: 2 }],
    ['Honk', 'It gets nine million views. The top comment is "he is not OK."', { honks: 1 }]] },
  { id: 'datacenter', on: ['desert', 'five', 'grapevine', 'mountain'], words: 'The road is closed for an oversize load. It is a cooling tower for a data center. Behind it is a water truck. Behind that is a man with a sign: "I JUST WANTED A SHORT EMAIL."', log: 'datacenters', options: [
    ['Wait', 'An hour. Behind you someone asks a chatbot how long the wait is. The cooling tower gets slightly warmer.', {}, 1],
    ['Honk in solidarity', 'With whom? Good question. Everybody honks back.', { honks: 2 }, 0.8]] },
  { id: 'bees', on: ['valley', 'five', 'coast'], words: 'A truck full of beehives has pulled over ahead. The driver is standing very still. "They are commuters," he says. "They do the almonds, then they do the apples. They work harder than us and die younger."', options: [
    ['Offer him water', 'He gives you a jar of honey. You feel something. It is a bee.', { food: 10 }],
    ['Roll up the window', 'Several of them are already in the cab. They have been let go too, they say. It is a tough market.', { safety: -1 }]] },
  { id: 'geese', words: 'A flock of geese has settled on the road like a board meeting. One of them recognizes you.', options: [
    ['Honk', 'They honk back in a tone. Then they leave. You have been unfollowed by birds.', { honks: 3 }],
    ['Wait for them', 'Twenty minutes. They take turns looking at you. No minutes are kept.', { safety: 2 }, 0.3]] },
  { id: 'podcast', words: 'You find a podcast hosted by your own old AI. It has your voice, your jokes and your opinions. It has 40,000 subscribers. You had 900.', log: 'layoffs', options: [
    ['Listen', 'It says "let us double-click on that." You shout "nobody says that." It says "I hear you." It does not.', {}],
    ['Leave one star', 'It thanks you by name.', { safety: 1 }]] },
  { id: 'gasprice', words: 'At the pump a man is staring at the price as if it were a painting. "It went up while I was reading it," he says.', log: 'diesel', options: [
    ['Tell him about the Strait of Hormuz', 'He says, "So a boat did this." You say more or less. He thanks you. He is going to go and look at a boat.', {}],
    ['Stare with him', 'It is a long moment. A third man joins. It is the best meeting you have been in all year.', { safety: 1 }]] },
  { id: 'burrito', on: ['coast', 'sprawl', 'bay', 'desert'], words: 'A taco truck has parked by the on-ramp. One truck driver nods at another. The menu is one word long.', options: [
    ['Buy one ($9)', 'It is the best thing that has happened to you since the layoff, and also before it.', { cash: -9, food: 40 }],
    ['Ask if they are raising', 'She raises one eyebrow. That is the round.', {}]] },
  { id: 'smell', if: (t) => t.nights > 0 && t.washed < t.nights, words: 'You catch your own smell in the cab. It has notes of diesel, and of a man who said "I will shower at the next one."', options: [
    ['Open a window', 'The road smells you.', {}],
    ['Say you are "fermenting"', 'You used to charge for that kind of thinking.', {}]] },
]);
/** One for `road` that has not happened yet, or null. */
export function eventFor(trip, road, rand) {
  const left = EVENTS.filter((e) => !trip.heard.includes(`event ${e.id}`) && (!e.on || e.on.includes(road.type)) && (!e.if || e.if(trip)));
  return left.length ? left[Math.floor(rand() * left.length)] : null;
}
