'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { ROOT, FLATPAK_DIR, BASE_APP_ID, log } = require('./common');

const MANIFEST_PATH = path.join(FLATPAK_DIR, `${BASE_APP_ID}.yml`);
const DESKTOP_PATH = path.join(FLATPAK_DIR, `${BASE_APP_ID}.desktop`);
const METAINFO_PATH = path.join(FLATPAK_DIR, `${BASE_APP_ID}.metainfo.xml`);
const ICON_PATH = path.join(FLATPAK_DIR, `${BASE_APP_ID}.svg`);
const CACHE_DIR = path.join(ROOT, 'dist', 'cache', 'flatpak');
const SOURCE_ARCHIVE = /^      - type: archive\n        url: https:\/\/github\.com\/TheOninesixY\/EsprinNemo\/archive\/refs\/tags\/[^\n]+\n        sha256: [0-9a-f]{64}\n        dest: app\n        strip-components: 1\n/m;
const LOCAL_SOURCE = '      - type: dir\n        path: app\n        dest: app\n';

function copy(source, target) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(source, target, { recursive: true });
}

function stage_app(app_dir) {
    fs.mkdirSync(app_dir, { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(app_dir, 'package.json'));
    fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(app_dir, 'LICENSE'));
    copy(path.join(ROOT, 'src', 'desktop'), path.join(app_dir, 'src', 'desktop'));
    copy(path.join(ROOT, 'assets'), path.join(app_dir, 'assets'));
}

function make_desktop(app_id, hidden) {
    let text = fs.readFileSync(DESKTOP_PATH, 'utf8');
    text = text.replace(`Icon=${BASE_APP_ID}`, `Icon=${app_id}`);
    text = text.replace(`StartupWMClass=${BASE_APP_ID}`, `StartupWMClass=${app_id}`);
    if (hidden) {
        text = text.replace('[Desktop Entry]\n', '[Desktop Entry]\nNoDisplay=true\n');
    } else {
        text = text.replace('Name=EsprinNemo', 'Name=EsprinNemo Dev');
    }
    return text;
}

function make_metainfo(app_id) {
    return fs.readFileSync(METAINFO_PATH, 'utf8')
        .replace(`<id>${BASE_APP_ID}</id>`, `<id>${app_id}</id>`)
        .replace(`<launchable type="desktop-id">${BASE_APP_ID}.desktop</launchable>`, `<launchable type="desktop-id">${app_id}.desktop</launchable>`);
}

function make_manifest(app_id) {
    const text = fs.readFileSync(MANIFEST_PATH, 'utf8');
    if (!SOURCE_ARCHIVE.test(text)) throw new Error('清单中未找到源码下载条目。');
    return text.replace(SOURCE_ARCHIVE, LOCAL_SOURCE).split(BASE_APP_ID).join(app_id);
}

function prepare(app_id, options = {}) {
    const prefix = `${BASE_APP_ID}.`;
    if (!app_id.startsWith(prefix) || app_id.length === prefix.length) throw new Error(`无效的 app ID：${app_id}`);
    const dir = path.join(CACHE_DIR, app_id.slice(prefix.length));
    fs.rmSync(dir, { recursive: true, force: true });
    stage_app(path.join(dir, 'app'));
    fs.writeFileSync(path.join(dir, `${app_id}.desktop`), make_desktop(app_id, Boolean(options.hidden)));
    fs.writeFileSync(path.join(dir, `${app_id}.metainfo.xml`), make_metainfo(app_id));
    fs.copyFileSync(ICON_PATH, path.join(dir, `${app_id}.svg`));
    const manifest_path = path.join(dir, 'manifest.yml');
    fs.writeFileSync(manifest_path, make_manifest(app_id));
    log('INFO', `已生成 ${path.relative(ROOT, manifest_path)}。`);
    return {
        manifest_path,
        build_dir: path.join(dir, 'build')
    };
}

module.exports = {
    prepare
};
