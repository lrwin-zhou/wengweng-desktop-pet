import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const productName = '嗡嗡桌宠';
const root = new URL('../', import.meta.url);
const base = JSON.parse(readFileSync(new URL('src-tauri/tauri.conf.json', root), 'utf8'));
const config = {
  productName,
  mainBinaryName: 'WengwengPet',
  identifier: 'com.kurocat.wengweng',
  app: {
    windows: base.app.windows.map((window) => window.label === 'main' ? { ...window, title: productName } : window),
  },
  bundle: {
    shortDescription: 'Wengweng, Babai, Feizai and Aze desktop companions',
    icon: ['32x32.png', '128x128.png', '128x128@2x.png', 'icon.icns', 'icon.ico'].map((file) => `icons/wengweng/${file}`),
    resources: { '../LICENSE': 'LICENSE' },
    windows: {
      nsis: {
        installerHooks: null, sidebarImage: null, headerImage: null,
        installerIcon: 'icons/wengweng/icon.ico', uninstallerIcon: 'icons/wengweng/icon.ico',
      },
    },
  },
};
const cli = fileURLToPath(new URL('node_modules/@tauri-apps/cli/tauri.js', root));
const result = spawnSync(process.execPath, [cli, 'build', '--config', JSON.stringify(config), ...process.argv.slice(2)], {
  cwd: fileURLToPath(root),
  env: { ...process.env, VITE_WENGWENG_APP: '1' },
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
