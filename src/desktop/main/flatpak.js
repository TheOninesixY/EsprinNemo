const fs = require('node:fs');

const FLATPAK_ARG = '--esprin-nemo-flatpak';
const FLATPAK_INFO_PATH = '/.flatpak-info';

function isFlatpakRun() {
  if (process.platform !== 'linux') return false;
  if (process.env.FLATPAK_ID) return true;
  try {
    return fs.existsSync(FLATPAK_INFO_PATH);
  } catch (error) {
    return false;
  }
}

module.exports = {
  FLATPAK_ARG,
  isFlatpakRun
};
