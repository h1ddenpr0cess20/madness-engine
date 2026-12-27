/** For `register` of node:module: an example that asks for `madness-engine` by name gets this package, whether or not the example has been installed. */
export const resolve = (name, about, next) => next(name, /^madness-engine(\/|$)/.test(name) ? { ...about, parentURL: import.meta.url } : about);
