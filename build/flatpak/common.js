'use strict';

const path = require('node:path');
const { spawnSync } = require('node:child_process');

const MODULE = 'Flatpak';
const ROOT = path.resolve(__dirname, '..', '..');
const FLATPAK_DIR = path.join(ROOT, 'build', 'flatpak');
const BASE_APP_ID = 'io.github.theoninesixy.EsprinNemo';
const FLATHUB_REPO = 'https://dl.flathub.org/repo/flathub.flatpakrepo';

function log(level, message) {
    const line = `[Desktop:${level}] ${MODULE}：${message}`;
    if (level === 'ERROR' || level === 'WARN') console.error(line);
    else console.log(line);
}

function ensure_linux() {
    if (process.platform === 'linux') return true;
    log('ERROR', 'Flatpak 仅支持 Linux。');
    return false;
}

function has_command(name) {
    const result = spawnSync(name, ['--version'], { stdio: 'ignore' });
    return !result.error && result.status === 0;
}

function ensure_commands(names) {
    const missing = names.filter(name => !has_command(name));
    if (!missing.length) return true;
    log('ERROR', `未找到 ${missing.join('、')}，请先安装后再运行。`);
    return false;
}

function run(command, args) {
    const result = spawnSync(command, args, { stdio: 'inherit' });
    if (result.error) {
        log('ERROR', `无法执行 ${command}：${result.error.message}`);
        return false;
    }
    if (result.status !== 0) {
        log('ERROR', `${command} 退出码 ${result.status}。`);
        return false;
    }
    return true;
}

function ensure_flathub() {
    if (run('flatpak', ['remote-add', '--if-not-exists', '--user', 'flathub', FLATHUB_REPO])) return true;
    log('ERROR', '添加 Flathub 远程仓库失败。');
    return false;
}

module.exports = {
    ROOT,
    FLATPAK_DIR,
    BASE_APP_ID,
    log,
    ensure_linux,
    ensure_commands,
    ensure_flathub,
    run
};
