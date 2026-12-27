/** What he can have on: the cuts of the Angst street clothes, each in one of their color sets, a T-shirt under it all. */
export const CLOTHES = Object.freeze({
  hoodie: { name: 'Hoodie', uniform: 'hoodie', colors: 'oxblood', shoes: 'highTops' }, bomber: { name: 'Bomber jacket', uniform: 'bomber', colors: 'petrol', shoes: 'highTops' }, overshirt: { name: 'Overshirt', uniform: 'overshirt', colors: 'oxblood', shoes: 'skate' },
  layered: { name: 'Layered tees', uniform: 'layered', colors: 'petrol', shoes: 'skate' }, henley: { name: 'Henley', uniform: 'henley', colors: 'ash', shoes: 'highTops' }, street: { name: 'Black T-shirt', uniform: 'street', colors: 'own', shoes: 'skate' },
});
/** That, as his #customize takes it: `outfits` are his own color sets (`him.choices.outfits`). */
export const lookOf = (id, outfits) => { const { uniform, colors, shoes } = CLOTHES[id]; return { look: { ...outfits[colors], uniform, shoes, ...(colors === 'own' ? {} : { boots: '#232124' }) } }; };
