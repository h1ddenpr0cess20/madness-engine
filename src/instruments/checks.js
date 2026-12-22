/** What every instrument checks its options with. */
export const HEX = /^#[0-9a-f]{6}$/i;
export const hex = (value, label) => { if (!HEX.test(value)) throw new TypeError(`${label} must be a six-digit hex color`); return value; };
export const known = (table, name, label) => {
  const names = Array.isArray(table) ? table : Object.keys(table);
  if (!names.includes(name)) throw new Error(`no ${label} called ${name}; choose ${names.join(', ')}`);
  return name;
};
