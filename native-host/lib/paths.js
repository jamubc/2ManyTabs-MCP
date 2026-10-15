import os from 'node:os';
import path from 'node:path';

// The per-user folder for everything the host keeps: tab records and the pairing code.
export function appDataDir(env = process.env, platform = process.platform, home = os.homedir()) {
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', '2manytabs');
  if (platform === 'win32') return path.join(env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), '2manytabs');
  return path.join(env.XDG_STATE_HOME || path.join(home, '.local', 'state'), '2manytabs');
}
