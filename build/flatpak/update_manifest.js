'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const { ROOT, FLATPAK_DIR, BASE_APP_ID, log } = require('./common');

const MANIFEST_PATH = path.join(FLATPAK_DIR, `${BASE_APP_ID}.yml`);

function read_version(file, name) {
    let parsed;
    try {
        parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
        throw new Error(`无法读取${name}版本，请确认 ${path.relative(ROOT, file)} 存在。`);
    }
    if (typeof parsed.version !== 'string' || !parsed.version) throw new Error(`${name}版本无效。`);
    return parsed.version;
}

async function download_sha256(url) {
    log('INFO', `下载 ${url}。`);
    const response = await fetch(url, { redirect: 'follow' });
    if (!response.ok) throw new Error(`下载失败（HTTP ${response.status}）：${url}`);
    const hash = createHash('sha256');
    const reader = response.body.getReader();
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        hash.update(value);
    }
    return hash.digest('hex');
}

function archives(version, electron_version, lucide_version) {
    return [
        {
            name: '源码',
            url_pattern: /https:\/\/github\.com\/TheOninesixY\/EsprinNemo\/archive\/refs\/tags\/v[^\s]+\.tar\.gz/,
            url: `https://github.com/TheOninesixY/EsprinNemo/archive/refs/tags/v${version}.tar.gz`
        },
        {
            name: 'Electron x86_64',
            url_pattern: /https:\/\/github\.com\/electron\/electron\/releases\/download\/v[^\s]+\/electron-v[^\s]+-linux-x64\.zip/,
            url: `https://github.com/electron/electron/releases/download/v${electron_version}/electron-v${electron_version}-linux-x64.zip`
        },
        {
            name: 'Electron aarch64',
            url_pattern: /https:\/\/github\.com\/electron\/electron\/releases\/download\/v[^\s]+\/electron-v[^\s]+-linux-arm64\.zip/,
            url: `https://github.com/electron/electron/releases/download/v${electron_version}/electron-v${electron_version}-linux-arm64.zip`
        },
        {
            name: 'lucide',
            url_pattern: /https:\/\/registry\.npmjs\.org\/lucide\/-\/lucide-[^\s]+\.tgz/,
            url: `https://registry.npmjs.org/lucide/-/lucide-${lucide_version}.tgz`
        }
    ];
}

async function main() {
    const version = read_version(path.join(ROOT, 'package.json'), '项目');
    const electron_version = read_version(path.join(ROOT, 'node_modules', 'electron', 'package.json'), 'Electron');
    const lucide_version = read_version(path.join(ROOT, 'node_modules', 'lucide', 'package.json'), 'lucide');
    let text = fs.readFileSync(MANIFEST_PATH, 'utf8');
    const changes = [];

    for (const entry of archives(version, electron_version, lucide_version)) {
        const pattern = new RegExp(`url: (${entry.url_pattern.source})(\\n(\\s+)sha256: )([0-9a-f]{64})`);
        const match = text.match(pattern);
        if (!match) throw new Error(`清单中未找到${entry.name}的下载条目。`);
        if (match[1] === entry.url) continue;

        const sha256 = await download_sha256(entry.url);
        text = text.replace(pattern, () => `url: ${entry.url}${match[2]}${sha256}`);
        changes.push(`${entry.name}：${match[1]} → ${entry.url}`);
    }

    if (!changes.length) {
        log('INFO', '清单下载地址已是最新。');
        return;
    }

    fs.writeFileSync(MANIFEST_PATH, text);
    for (const change of changes) log('INFO', `已更新${change}`);
    log('INFO', '清单下载地址与 sha256 已更新。');
}

main().catch(error => {
    log('ERROR', error.message);
    process.exit(1);
});
