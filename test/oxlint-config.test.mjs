import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {describe, test} from 'node:test';

const repoRoot = resolve(import.meta.dirname, '..');
const oxlintBin = resolve(repoRoot, 'node_modules/.bin/oxlint');

function runOxlint(configObj, files) {
    const dir = mkdtempSync(join(tmpdir(), 'cannaflow-oxlint-test-'));
    try {
        writeFileSync(
            join(dir, '.oxlintrc.json'),
            JSON.stringify(configObj, null, 2),
        );
        for (const [name, content] of Object.entries(files)) {
            writeFileSync(join(dir, name), content);
        }
        try {
            const stdout = execFileSync(
                oxlintBin,
                ['-c', join(dir, '.oxlintrc.json'), ...Object.keys(files)],
                {cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']},
            );
            return {ok: true, output: stdout};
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

const pkgDir = resolve(repoRoot, 'node_modules/@cannaflow/oxlint-config');

describe('@cannaflow/oxlint-config', () => {
    test('base.json -> passes clean TS and catches unsorted/unused imports', () => {
        const clean = runOxlint(
            {extends: [join(pkgDir, 'base.json')]},
            {
                'good.ts': [
                    "import {join} from 'node:path';",
                    '',
                    "export const out = join('a', 'b');",
                    '',
                ].join('\n'),
            },
        );
        assert.equal(clean.ok, true, clean.output);

        const dirty = runOxlint(
            {extends: [join(pkgDir, 'base.json')]},
            {
                'bad.ts': [
                    "import {unused} from 'node:fs';",
                    "import {join} from 'node:path';",
                    '',
                    "export const out = join('a', 'b');",
                    '',
                ].join('\n'),
            },
        );
        assert.equal(dirty.ok, false);
        assert.match(dirty.output, /unused-imports\(no-unused-imports\)/);
    });

    test('react.json -> catches inline transition: all (including trailing, computed key) and ignores && left operand', () => {
        const bad = runOxlint(
            {extends: [join(pkgDir, 'react.json')]},
            {
                'bad.tsx': [
                    'export function Box() {',
                    "    return <div style={{transition: 'all 200ms ease'}} />;",
                    '}',
                    '',
                ].join('\n'),
            },
        );
        assert.equal(bad.ok, false);
        assert.match(bad.output, /cannaflow\(no-inline-transition-all\)/);

        const badTrailing = runOxlint(
            {extends: [join(pkgDir, 'react.json')]},
            {
                'bad-trailing.tsx': [
                    'export function Box() {',
                    "    return <div style={{['transition']: '200ms ease all'}} />;",
                    '}',
                    '',
                ].join('\n'),
            },
        );
        assert.equal(badTrailing.ok, false);
        assert.match(
            badTrailing.output,
            /cannaflow\(no-inline-transition-all\)/,
        );

        const good = runOxlint(
            {extends: [join(pkgDir, 'react.json')]},
            {
                'good.tsx': [
                    'export function Box({mode}: {mode: string}) {',
                    "    return <div style={{transition: mode === 'all' && 'opacity 200ms ease'}} />;",
                    '}',
                    '',
                ].join('\n'),
            },
        );
        assert.equal(good.ok, true, good.output);
    });

    test('nextjs.json -> resolves and lints clean component', () => {
        const clean = runOxlint(
            {extends: [join(pkgDir, 'nextjs.json')]},
            {
                'page.tsx': [
                    'export default function Page() {',
                    '    return <main>Hello</main>;',
                    '}',
                    '',
                ].join('\n'),
            },
        );
        assert.equal(clean.ok, true, clean.output);
    });

    test('prisma.json -> catches Prisma create spread and as any, allows explicit fields', () => {
        const config = {
            extends: [join(pkgDir, 'base.json'), join(pkgDir, 'prisma.json')],
        };

        const badSpread = runOxlint(config, {
            'spread.ts': [
                'type Db = {user: {create: (args: {data: Record<string, unknown>}) => void}};',
                'export function createUser(db: Db, input: {email: string}) {',
                '    db.user.create({data: {...input}});',
                '}',
                '',
            ].join('\n'),
        });
        assert.equal(badSpread.ok, false);
        assert.match(badSpread.output, /Write every column explicitly/);

        const badAny = runOxlint(config, {
            'any.ts': [
                'export function cast(value: unknown) {',
                '    return value as any;',
                '}',
                '',
            ].join('\n'),
        });
        assert.equal(badAny.ok, false);
        assert.match(badAny.output, /Narrow unknown input/);

        const good = runOxlint(config, {
            'explicit.ts': [
                'type Db = {user: {create: (args: {data: {email: string}}) => void}};',
                'export function createUser(db: Db, input: {email: string}) {',
                '    db.user.create({data: {email: input.email}});',
                '}',
                '',
            ].join('\n'),
        });
        assert.equal(good.ok, true, good.output);
    });
});
