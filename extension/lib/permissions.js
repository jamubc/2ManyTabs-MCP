// What the popup's "Read pages" switch grants: reading and scripting any website.
export const PAGE_ACCESS = {
  permissions: ['scripting'],
  origins: ['*://*/*'],
  ...(import.meta.env?.BROWSER === 'firefox' ? { data_collection: ['websiteContent'] } : {}),
};

// "Run scripts" (Firefox only) needs no extra browser permission beyond PAGE_ACCESS, so it is an
// extension setting the user flips in the popup; hosts cannot write extension storage.
export const RUN_SCRIPTS_KEY = 'runScripts';
