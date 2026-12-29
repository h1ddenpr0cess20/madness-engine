/** The gear's tabs: what is chosen on each, and the colors that go with it. */
export const GEAR_PAGES = {
  football: {
    Head: { gear: ['Helmet', 'Facemask', 'Visor', 'Chinstrap', 'Helmet stripe', 'Decal', 'Eye black'], colors: ['Helmet', 'Facemask', 'Decal'] },
    Top: { gear: ['Jersey', 'Pads', 'Jersey stripes'], colors: ['Jersey', 'Numbers', 'Trim', 'Undershirt', 'Pads'] },
    Arms: { gear: ['Sleeves', 'Elbows', 'Wrists', 'Gloves'], colors: ['Sleeves', 'Gloves', 'Grip'] },
    Legs: { gear: ['Pants', 'Towel', 'Socks', 'Cleats'], colors: ['Pants', 'Stripe', 'Belt', 'Socks', 'Cleats', 'Soles'] },
  },
  hockey: {
    Head: { gear: ['Helmet', 'Face', 'Visor tint', 'Ear guards', 'Chinstrap', 'Decals'], colors: ['Helmet', 'Cage'] },
    Top: { gear: ['Jersey', 'Stripes', 'Collar', 'Crest', 'Letter', 'Pads'], colors: ['Jersey', 'Numbers', 'Trim', 'Stripe', 'Crest', 'Undershirt', 'Pads'] },
    Hands: { gear: ['Gloves'], colors: ['Gloves', 'Palms'] },
    Legs: { gear: ['Pants', 'Socks', 'Sock tape', 'Skates', 'Steel'], colors: ['Pants', 'Socks', 'Skates', 'Holders', 'Laces'] },
  },
  'hockey goalie': {
    Head: { gear: ['Helmet', 'Mask cage', 'Mask paint', 'Throat guard', 'Decals'], colors: ['Mask', 'Mask paint', 'Cage'] },
    Top: { gear: ['Jersey', 'Stripes', 'Collar', 'Crest', 'Letter', 'Pads'], colors: ['Jersey', 'Numbers', 'Trim', 'Stripe', 'Crest', 'Undershirt', 'Pads'] },
    Hands: { gear: ['Gloves'], colors: ['Leg pads', 'Pad marks', 'Gloves', 'Palms'] },
    Legs: { gear: ['Leg pads', 'Pants', 'Socks', 'Skates', 'Steel'], colors: ['Leg pads', 'Pad marks', 'Pants', 'Socks', 'Skates', 'Holders', 'Laces'] },
  },
  'figure skater': {
    Head: { gear: ['Headpiece'], colors: ['Trim', 'Crystals'] },
    Costume: { gear: ['Costume', 'Skirt', 'Neckline', 'Sleeves', 'Crystals', 'Sash', 'Gloves'], colors: ['Costume', 'Skirt', 'Lining', 'Trim', 'Crystals', 'Mesh', 'Gloves'] },
    Legs: { gear: ['Legs', 'Steel'], colors: ['Tights', 'Trousers', 'Skates', 'Soles', 'Laces'] },
  },
  spaceman: {
    Head: { gear: ['Helmet', 'Visor', 'Bill', 'Ear flap'], colors: ['Helmet', 'Panels', 'Crest', 'Metal', 'Glow'] },
    Suit: { gear: ['Pinstripes', 'Script', 'Pack', 'Chest box'], colors: ['Suit', 'Pinstripes', 'Panels', 'Joints', 'Numbers', 'Trim', 'Pack'] },
    'Gloves and boots': { gear: [], colors: ['Gloves', 'Palms', 'Boots', 'Soles'] },
  },
  soldier: {
    Head: { gear: ['Helmet', 'Mount'], colors: ['Helmet'] },
    Top: { gear: ['Pattern', 'Vest', 'Pouches', 'Radio', 'Gloves'], colors: ['Base', 'Patch', 'Dark', 'Undershirt', 'Vest', 'Webbing', 'Pouches', 'Gloves', 'Grip'] },
    Legs: { gear: ['Knees', 'Boots'], colors: ['Belt', 'Pads', 'Boots', 'Soles'] },
  },
  'football referee': {
    Head: { gear: ['Cap'], colors: ['Cap'] },
    Top: { gear: ['Sleeves', 'Whistle'], colors: ['Shirt', 'Stripes', 'Numbers', 'Undershirt', 'Whistle'] },
    Legs: { gear: ['Trousers', 'Flag', 'Shoes'], colors: ['Trousers', 'Piping', 'Belt', 'Flag', 'Shoes', 'Soles', 'Laces'] },
  },
  'hockey referee': {
    Head: { gear: ['Helmet', 'Face'], colors: ['Helmet'] },
    Top: { gear: ['Armbands', 'Whistle'], colors: ['Shirt', 'Stripes', 'Numbers', 'Armbands', 'Undershirt', 'Whistle'] },
    Legs: { gear: ['Trousers', 'Skates', 'Steel'], colors: ['Trousers', 'Piping', 'Belt', 'Skates', 'Holders', 'Laces'] },
  },
};
/** What of a team's colors its button shows. */
export const TEAM_SWATCHES = { football: ['Helmet', 'Jersey', 'Pants'], hockey: ['Jersey', 'Trim', 'Pants'], 'hockey goalie': ['Jersey', 'Trim', 'Leg pads'], 'figure skater': ['Costume', 'Skirt', 'Trim'], spaceman: ['Suit', 'Panels', 'Glow'], soldier: ['Base', 'Patch', 'Vest'], 'football referee': ['Shirt', 'Stripes', 'Trousers'], 'hockey referee': ['Shirt', 'Stripes', 'Armbands'] };
