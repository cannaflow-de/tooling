import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {describe, test} from 'node:test';

const repoRoot = resolve(import.meta.dirname, '..');
const tscBin = resolve(repoRoot, 'node_modules/.bin/tsc');
const pkgDir = resolve(repoRoot, 'node_modules/@cannaflow/tsconfig');

function runTsc(preset, source) {
    const dir = mkdtempSync(join(tmpdir(), 'cannaflow-tsconfig-test-'));
    try {
        writeFileSync(
            join(dir, 'tsconfig.json'),
            JSON.stringify({
                extends: join(pkgDir, preset),
                include: ['index.ts'],
            }),
        );
        writeFileSync(join(dir, 'index.ts'), source);
        try {
            execFileSync(tscBin, ['-p', join(dir, 'tsconfig.json')], {
                cwd: dir,
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'pipe'],
            });
            return {ok: true, output: ''};
        } catch (error) {
            return {
                ok: false,
                output: `${error.stdout ?? ''}\n${error.stderr ?? ''}`,
            };
        }
    } finally {
        rmSync(dir, {recursive: true, force: true});
    }
}

describe('@cannaflow/tsconfig', () => {
    test('all presets -> compile clean strict TypeScript', () => {
        for (const preset of [
            'base.json',
            'node.json',
            'react.json',
            'nextjs.json',
        ]) {
            const result = runTsc(
                preset,
                'export const sum = (a: number, b: number): number => a + b;\n',
            );
            assert.equal(result.ok, true, `${preset} failed: ${result.output}`);
        }
    });

    test('base.json -> enforces noUncheckedIndexedAccess and resolves exclude from consumer configDir', () => {
        const result = runTsc(
            'base.json',
            [
                'export function firstLength(items: string[]): number {',
                '    return items[0].length;',
                '}',
                '',
            ].join('\n'),
        );
        assert.equal(result.ok, false);
        assert.match(result.output, /TS2532|possibly 'undefined'/);

        const dir = mkdtempSync(join(tmpdir(), 'cannaflow-tsconfig-exclude-'));
        try {
            writeFileSync(
                join(dir, 'tsconfig.json'),
                JSON.stringify({extends: join(pkgDir, 'base.json')}),
            );
            writeFileSync(join(dir, 'index.ts'), 'export const ok = 1;\n');
            mkdirSync(join(dir, 'dist'), {recursive: true});
            writeFileSync(
                join(dir, 'dist/broken.ts'),
                'export const bad: number = "not-a-number";\n',
            );
            assert.doesNotThrow(() =>
                execFileSync(tscBin, ['-p', join(dir, 'tsconfig.json')], {
                    cwd: dir,
                    stdio: ['ignore', 'pipe', 'pipe'],
                }),
            );
        } finally {
            rmSync(dir, {recursive: true, force: true});
        }
    });
});
