// What the popup's "Read pages" switch grants: reading and scripting any website.
export const PAGE_ACCESS = {
  permissions: ['scripting'],
  origins: ['*://*/*'],
  ...(import.meta.env?.BROWSER === 'firefox' ? { data_collection: ['websiteContent'] } : {}),
};

// "Run scripts" is an extension setting the user flips in the popup; hosts cannot write extension storage.
export const RUN_SCRIPTS_KEY = 'runScripts';

export const SCRIPT_SITES_KEY = 'scriptSites';

export const SCRIPT_ENGINE = import.meta.env?.BROWSER === 'firefox'
  ? (import.meta.env?.MODE === 'full' ? 'eval' : 'none')
  : 'userScripts';

export const USER_SCRIPTS = { permissions: ['userScripts'] };

export function userScriptsAvailable() {
  try {
    browser.userScripts.getScripts().catch(() => {});
    return true;
  } catch {
    return false;
  }
}
