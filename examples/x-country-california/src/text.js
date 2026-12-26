/** Who is in it, what is on the radio, and what is written beside the road. All of the people are made up. */
export const CAST = Object.freeze({
  nicky: { name: 'Nicky Porter', pitch: 150 },
  owner: { name: 'The Owner', pitch: 88 },
  dev: { name: 'Dev, formerly engineering', pitch: 120 },
  counsel: { name: 'Counsel, legal', pitch: 95 },
  molar: { name: 'Dr. Molar, your truck\'s owner', radio: 'Dr. Molar', pitch: 180 },
  lupe: { name: 'Lupe, yard boss', radio: 'Lupe', pitch: 205 },
  reyes: { name: 'Officer Reyes, CHP', radio: 'Officer Reyes', pitch: 190 },
  surya: { name: 'Surya', pitch: 135 },
  harry: { name: 'Harry Gill, Gill & Sons', radio: 'Harry Gill', pitch: 112 },
  dale: { name: 'Big Dale', pitch: 82 },
  founder: { name: 'Toby, founder, Nap Freight', radio: 'Toby', pitch: 250 },
  barista: { name: 'Barista, Burn Rate Coffee', pitch: 165 },
  patience: { name: 'Patience, dispatch (AI)', pitch: 230 },
  patrol: { name: 'CHP, by loudspeaker', pitch: 90 },
  radio: { name: 'AM 1070-ish', pitch: 100 },
  cb: { name: 'Somebody on the CB', pitch: 90 },
});

/** What comes over the radio: `for` the kinds of road it suits, or any; `log`, what is learned. */
export const RADIO = Object.freeze([
  { who: 'patience', words: 'Hi! I am Patience, your AI dispatcher. I am here for you 24/7, and I have never been outside.' },
  { who: 'patience', words: 'I see you have stopped moving. Oh, that is your speedometer. I was looking at a different truck. Drive safe, Kevin!' },
  { who: 'patience', words: 'Great news: I found a faster route. It uses Nevada. I am told we do not discuss Nevada.' },
  { who: 'patience', words: 'You are doing 55 in a 55. Your efficiency score is 61. To raise it, please drive faster without speeding.' },
  { who: 'patience', words: 'I have rescheduled your sleep to a more convenient time. It was last night.' },
  { who: 'molar', words: 'Nicholas, it is Dr. Molar. The other dentists would like to know if the truck is "scaling." I told them that is a different thing. Brush.' },
  { who: 'molar', words: 'We see you braked hard back there. The truck texts us. The truck texts us a lot.' },
  { who: 'radio', words: 'Diesel in California: about six twenty-nine a gallon, a dollar fifty more than everybody else. Scientists describe it as "just rude."', log: 'diesel' },
  { who: 'radio', words: 'The people who count these things say a mile now costs a record two dollars thirty-four to drive. That is without snacks.', log: 'cost' },
  { who: 'radio', words: 'Spot rates are up: three twenty-two a mile for a dry van. Economists credit fewer trucks. Truckers credit whoever they voted for.', log: 'rates' },
  { who: 'radio', words: 'Truckers were asked what worries them. Fuel came first. Then parking, pay, robot trucks, and the English rules. "Being asked" came sixth. I made that one up.', log: 'issues' },
  { who: 'radio', words: 'Two hundred and six thousand tech workers laid off this year. A third of the announcements mention AI. None of them mention who bought it.', log: 'layoffs' },
  { who: 'radio', words: 'California has dropped its rule that private fleets go electric. Fleets that already did would like a word, and an outlet.', log: 'electric' },
  { who: 'radio', words: 'Half the miles robotaxis drove in the state in September had nobody in them. Not in the front. Not in the back. Just vibes, on tires.', log: 'empty' },
  { who: 'radio', words: 'Police can finally cite a driverless car. They mail the company a notice of noncompliance. There is no fine. The car is said to feel nothing.', log: 'ticket' },
  { who: 'radio', words: 'In Texas they have trucks running with nobody in them, half a million miles so far. In California a truck is not allowed to do that yet, so please keep somebody in yours.', log: 'aurora' },
  { who: 'radio', words: 'An appeals court says California did not break the old rules on immigrant truck licenses. It said nothing about the new rules. Both sides have declared victory and a fundraiser.', log: 'court' },
  { who: 'radio', words: 'More than seven thousand trucking schools have been struck off the list. One was a mailbox. It had a four-star rating.', log: 'schools' },
  { who: 'radio', words: 'The median trucker makes fifty-eight thousand six hundred and forty dollars. The median podcast about truckers makes more.', log: 'pay' },
  { who: 'radio', words: 'This hour is brought to you by a mattress, a bet, and a different mattress.' },
  { who: 'radio', words: 'Traffic and weather together. There is traffic. There is weather. They have met.' },
  { who: 'radio', words: 'A new study finds that everyone is tired. It was not finished.' },
  { who: 'cb', words: 'Breaker, breaker. Anybody got a parking spot? No? I am going to park in my feelings.', log: 'parking' },
  { who: 'cb', words: 'You leave a gap in front of a truck so you can stop. Folks see it and think you saved them a seat.', log: 'stopping' },
  { who: 'cb', words: 'If a car cannot see my face in the mirror, I cannot see the car. Tell your cousin. Tell your cousin twice.', log: 'nozone' },
  { who: 'cb', words: 'Broker paid me for a load in "exposure." I said I am a truck. I am already exposed.', log: 'broker' },
  { who: 'nicky', words: 'I used to think the supply chain was a slide. It had three arrows. It did not have a smell.' },
  { who: 'nicky', words: 'I sat in a meeting for two years about moving fast. I am going 55. This is the fastest I have ever moved.' },
  { who: 'nicky', words: 'All my old jobs could be done from anywhere. This one can only be done from here. And here. And here.' },
  { who: 'nicky', words: 'We raised forty million dollars to put honking on a phone. It was on a string. The whole time. It was on a string.' },
  { for: ['sprawl'], who: 'radio', words: 'The port moved nine hundred thousand containers last month, a November record. One had your thing in it. It is out for delivery. It has been out for delivery.', log: 'ports' },
  { for: ['sprawl'], who: 'radio', words: 'In 1980 the Inland Empire had 234 warehouses. Now it has more than four thousand. If you are looking for a tree, try one of the boxes.', log: 'warehouses' },
  { for: ['sprawl', 'bay'], who: 'radio', words: 'The DMV has taken Waymos off the freeway after three of them drove into a construction zone. The cones have asked for privacy.', log: 'waymo' },
  { for: ['valley', 'five'], who: 'cb', words: 'They say nobody lives out here. I count about a million people picking your lunch.', log: 'lettuce' },
  { for: ['valley'], who: 'harry', words: 'Gill and Sons, northbound. My grandfather grew peaches on this road. I haul them. My daughter is in software. I have told her about you.', log: 'sikh' },
  { for: ['mountain', 'grapevine'], who: 'cb', words: 'Go down the hill in the gear you wish you had gone up it in. My daddy said that. He sold insurance.', log: 'grade' },
  { for: ['desert'], who: 'nicky', words: 'There is nothing out here. It is what the office looked like after the third round of layoffs.' },
  { for: ['coast'], who: 'nicky', words: 'This is where the car commercials are from. There was always one car. There was never a truck behind it, wanting to live.' },
  { for: ['donner'], who: 'radio', words: 'Chain controls on Interstate 80. Trucks need them on the drive axle, whatever your tires say about themselves.', log: 'chains' },
]);

/** The boards: read at 55, by somebody who should be looking at the road. */
export const BOARDS = Object.freeze([
  'INJURED? BORED?\nCALL LARRY', 'THIS BILLBOARD WAS\nWRITTEN BY AI. sorry', 'NOW HIRING: HUMANS\n(temp)', 'HOMES FROM THE LOW 900s\n(parking extra)', 'YOUR AD HERE\nYOUR DATA THERE',
  'SUBSCRIBE TO ROAD+\nnow with fewer potholes', 'LARRY WON ME $2 MILLION\n-Larry', 'DATING IS HARD\nwe made an app about it\nnow it is harder', 'THE END IS NEAR\nnext exit, clean restrooms',
  'WE BUY UGLY TRUCKS\n(we saw you)', 'AI FOR DOGS\nthey asked for this', 'GOOSE CROSSING\nthey know what they did', 'IS IT BURNOUT\nOR IS IT TUESDAY?', 'VOTE\n(you know who)\n(no, the other one)', 'ASK YOUR DOCTOR\nif you have one',
]);
export const LOCAL = Object.freeze({
  sprawl: ['EVERYTHING YOU ORDERED\nis behind this sign', 'WAREHOUSE FOR LEASE\n1,000,000 sq ft\nno windows, no questions'], five: ['NO WATER = NO ALMONDS\n= NO LATTES', 'PRAY FOR RAIN\n(not here. up there)', 'PEA SOUP\n61 MILES\nstay strong'], valley: ['CONGRESS CREATED\nDUST BOWL\nCALIFORNIA CREATED\nSIGNS', 'FRUIT. REAL FRUIT.\nfrom a tree. ask us how'],
  desert: ['ANOTHER DATA CENTER\nCOMING SOON\nbring water', 'LAST GAS FOR 60 MILES\nyou can tell by the price', 'WORLD\'S LARGEST THING\n(it is a thermometer)'], coast: ['WINE TASTING\ntrucks: no', '$30 BURRITO\nit has a view'], bay: ['OUR AI REPLACED\nTHIS ENTIRE BILLBOARD\nTEAM. HI MOM', 'YOU ARE A DAY\'S PAY\nFROM THE BRIDGE TOLL'],
  mountain: ['SLOW TRUCKS\nUSE RIGHT LANE\nslow people, any lane'], donner: ['THE DONNER INN\nfull menu'], grapevine: ['BRAKES: 40% OFF\n(so are yours)', 'TEJON PASS\npride of the radiator\nindustry'],
});

/** What a driverless car is thinking, or may be. */
export const PATIENCE = Object.freeze({
  hint: ['I am ninety percent sure of this.', 'I asked myself, and I agreed.', 'Sourced from the internet, which I ate.', 'You could have asked a farmer. But you asked me, and I am flattered.'],
});
