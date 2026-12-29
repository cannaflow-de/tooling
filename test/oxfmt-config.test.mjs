import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {describe, test} from 'node:test';

import {baseConfig, defineConfig} from '@cannaflow/oxfmt-config';

const repoRoot = resolve(import.meta.dirname, '..');
const oxfmtBin = resolve(repoRoot, 'node_modules/.bin/oxfmt');

describe('@cannaflow/oxfmt-config', () => {
    test('defineConfig -> appends overrides and ignorePatterns without mutating baseConfig', () => {
        const merged = defineConfig({
            printWidth: 100,
            overrides: [{files: ['*.md'], options: {printWidth: 90}}],
            ignorePatterns: ['generated/**'],
        });

        assert.equal(merged.printWidth, 100);
        assert.equal(baseConfig.printWidth, 80);
        assert.equal(merged.tabWidth, 4);
        assert.ok(merged.ignorePatterns.includes('pnpm-lock.yaml'));
        assert.ok(merged.ignorePatterns.includes('generated/**'));
        assert.equal(merged.overrides.length, baseConfig.overrides.length + 1);
    });

    test('oxfmt CLI -> passes formatted file and fails unformatted file', () => {
        const dir = mkdtempSync(join(tmpdir(), 'cannaflow-oxfmt-test-'));
        try {
            const configPath = resolve(repoRoot, 'oxfmt.config.mjs');
            const goodFile = join(dir, 'good.ts');
            const badFile = join(dir, 'bad.ts');
            writeFileSync(goodFile, "export const value = {a: 1, b: 'ok'};\n");
            writeFileSync(badFile, 'export const value = { a: 1, b: "ok" }\n');

            assert.doesNotThrow(() =>
                execFileSync(
                    oxfmtBin,
                    ['-c', configPath, '--check', goodFile],
                    {
                        stdio: ['ignore', 'pipe', 'pipe'],
                    },
                ),
            );
            assert.throws(() =>
                execFileSync(oxfmtBin, ['-c', configPath, '--check', badFile], {
                    stdio: ['ignore', 'pipe', 'pipe'],
                }),
            );
        } finally {
            rmSync(dir, {recursive: true, force: true});
        }
    });
});
