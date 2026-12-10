'use strict';

const { BASE_APP_ID, log, ensure_linux, ensure_commands, ensure_flathub, run } = require('./common');
const { prepare } = require('./manifest');

const APP_ID = `${BASE_APP_ID}.dev`;

function main() {
    if (!ensure_linux()) process.exit(1);
    if (!ensure_commands(['flatpak', 'flatpak-builder'])) process.exit(1);
    if (!ensure_flathub()) process.exit(1);

    let staged;
    try {
        staged = prepare(APP_ID);
    } catch (error) {
        log('ERROR', error.message);
        process.exit(1);
    }

    log('INFO', `构建并安装 ${APP_ID}。`);
    const built = run('flatpak-builder', [
        '--force-clean',
        '--user',
        '--install',
        '--install-deps-from=flathub',
        staged.build_dir,
        staged.manifest_path
    ]);
    if (!built) process.exit(1);

    log('INFO', `已安装 ${APP_ID}，可用 flatpak run ${APP_ID} 启动。`);
}

main();
