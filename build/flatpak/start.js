'use strict';

const { spawn } = require('node:child_process');
const { constants } = require('node:os');

const { BASE_APP_ID, log, ensure_linux, ensure_commands, ensure_flathub, run } = require('./common');
const { prepare } = require('./manifest');

const APP_ID = `${BASE_APP_ID}.src`;
const SIGNAL_EXIT_CODES = {
    SIGINT: 130,
    SIGTERM: 143
};

function run_app() {
    return new Promise(resolve => {
        const child = spawn('flatpak', ['run', APP_ID], { stdio: 'inherit' });
        const handlers = {};

        for (const signal of Object.keys(SIGNAL_EXIT_CODES)) {
            handlers[signal] = () => {
                if (child.exitCode === null && child.signalCode === null) child.kill(signal);
            };
            process.on(signal, handlers[signal]);
        }

        const detach = () => {
            for (const signal of Object.keys(handlers)) process.off(signal, handlers[signal]);
        };

        child.on('error', error => {
            detach();
            log('ERROR', `启动失败：${error.message}`);
            resolve(1);
        });

        child.on('exit', (code, signal) => {
            detach();
            if (signal) resolve(SIGNAL_EXIT_CODES[signal] || 128 + (constants.signals[signal] || 0));
            else resolve(code === null ? 1 : code);
        });
    });
}

function uninstall() {
    return run('flatpak', ['uninstall', '--user', '--noninteractive', '--no-related', APP_ID]);
}

async function main() {
    if (!ensure_linux()) process.exit(1);
    if (!ensure_commands(['flatpak', 'flatpak-builder'])) process.exit(1);
    if (!ensure_flathub()) process.exit(1);

    let staged;
    try {
        staged = prepare(APP_ID, { hidden: true });
    } catch (error) {
        log('ERROR', error.message);
        process.exit(1);
    }

    log('INFO', `构建并临时安装 ${APP_ID}。`);
    const built = run('flatpak-builder', [
        '--force-clean',
        '--user',
        '--install',
        '--install-deps-from=flathub',
        staged.build_dir,
        staged.manifest_path
    ]);
    if (!built) process.exit(1);

    log('INFO', `启动 ${APP_ID}。`);
    const code = await run_app();
    log('INFO', `应用已退出，卸载 ${APP_ID}。`);
    const removed = uninstall();
    process.exit(code !== 0 ? code : (removed ? 0 : 1));
}

main();
