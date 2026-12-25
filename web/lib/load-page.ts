/** Loads a page from scratch after a login or logout, so nothing from before stays in memory. */
export const loadPage = (path: string) => window.location.assign(path);
