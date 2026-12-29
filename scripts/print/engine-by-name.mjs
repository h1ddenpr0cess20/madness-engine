/** For `register` of node:module: a module that asks for `madness-engine` by name (Madness Classics') gets this engine, installed or not. */
export const resolve = (name, about, next) => next(name, /^madness-engine(\/|$)/.test(name) ? { ...about, parentURL: import.meta.url } : about);
