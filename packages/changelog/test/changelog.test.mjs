import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterEach, describe, test} from 'node:test';

import {
    applyRelease,
    ChangelogError,
    checkPolicy,
    createFragment,
    evaluatePolicy,
    findLatestVersion,
    incrementVersion,
    loadConfig,
    planRelease,
    readFragments,
} from '../dist/index.js';

const cliPath = path.resolve(import.meta.dirname, '..', 'dist', 'cli.js');

const config = {
    areas: ['Admin', 'Webshop'],
    changelogPath: 'CHANGELOG.md',
    fragmentsPath: 'changelog.d',
    skipLabel: 'skip-changelog',
    releaseLabel: 'release',
};

const tempDirectories = [];

afterEach(() => {
    while (tempDirectories.length > 0) {
        const dir = tempDirectories.pop();
        if (dir) rmSync(dir, {recursive: true, force: true});
    }
});

describe('changelog fragments', () => {
    test('creates a typed, unique Markdown fragment', () => {
        const cwd = createTemporaryRepository();
        const fragment = createFragment(
            cwd,
            config,
            {
                area: 'Webshop',
                summary: 'Fix sparse product layouts',
                type: 'fixed',
            },
            () => 'calm-green-otter',
        );

        assert.equal(fragment.fileName, 'calm-green-otter.fixed.md');
        assert.equal(
            readFileSync(fragment.filePath, 'utf8'),
            'Webshop: Fix sparse product layouts.\n',
        );
        assert.deepEqual(readFragments(cwd, config), [fragment]);
    });

    test('rejects unknown areas', () => {
        const cwd = createTemporaryRepository();
        assert.throws(
            () =>
                createFragment(cwd, config, {
                    area: 'Unknown',
                    summary: 'Add a visible capability.',
                    type: 'added',
                }),
            ChangelogError,
        );
    });

    test('does not create summaries that its validator would reject', () => {
        const cwd = createTemporaryRepository();
        assert.throws(
            () =>
                createFragment(cwd, config, {
                    area: 'Admin',
                    summary: 'Tiny',
                    type: 'fixed',
                }),
            ChangelogError,
        );
    });

    test('retries when a readable fragment name already exists', () => {
        const cwd = createTemporaryRepository();
        createFragment(
            cwd,
            config,
            {
                area: 'Admin',
                summary: 'Add the first visible capability.',
                type: 'added',
            },
            () => 'calm-green-otter',
        );
        const names = ['calm-green-otter', 'bright-blue-fox'];

        const fragment = createFragment(
            cwd,
            config,
            {
                area: 'Webshop',
                summary: 'Add the second visible capability.',
                type: 'added',
            },
            () => names.shift(),
        );

        assert.equal(fragment.fileName, 'bright-blue-fox.added.md');
    });
});

describe('pull request policy', () => {
    test('accepts one or more fragment paths or the skip label', () => {
        const cwd = createTemporaryRepository();
        const fragment = createFragment(cwd, config, {
            area: 'Admin',
            summary: 'Correct navigation behavior.',
            type: 'fixed',
        });

        assert.match(
            evaluatePolicy(cwd, config, [], [fragment.fileName]).message,
            /1 changelog/,
        );
        assert.match(
            evaluatePolicy(cwd, config, ['skip-changelog'], []).message,
            /skipped/,
        );
    });

    test('rejects missing and contradictory changelog declarations', () => {
        const cwd = createTemporaryRepository();
        const fragment = createFragment(cwd, config, {
            area: 'Admin',
            summary: 'Correct navigation behavior.',
            type: 'fixed',
        });

        assert.throws(
            () => evaluatePolicy(cwd, config, [], []),
            ChangelogError,
        );
        assert.throws(
            () =>
                evaluatePolicy(
                    cwd,
                    config,
                    ['skip-changelog'],
                    [fragment.fileName],
                ),
            ChangelogError,
        );
    });

    test('exempts release pull requests', () => {
        const cwd = createTemporaryRepository();
        assert.match(
            evaluatePolicy(cwd, config, ['release'], []).message,
            /exempt/,
        );
    });

    test('uses the merge base so an outdated branch cannot reuse a deleted fragment', () => {
        const cwd = createTemporaryRepository();
        initializeGitRepository(cwd);
        const fragment = createFragment(cwd, config, {
            area: 'Admin',
            summary: 'Document the common branch behavior.',
            type: 'changed',
        });
        commitAll(cwd, 'common');
        runGit(cwd, 'branch', 'feature');

        rmSync(fragment.filePath);
        commitAll(cwd, 'remove fragment on base');
        const baseSha = runGit(cwd, 'rev-parse', 'HEAD').trim();

        runGit(cwd, 'switch', 'feature');
        writeFileSync(path.join(cwd, 'unrelated.txt'), 'unrelated\n');
        commitAll(cwd, 'unrelated feature change');
        const headSha = runGit(cwd, 'rev-parse', 'HEAD').trim();
        const eventPath = path.join(cwd, 'event.json');
        writeFileSync(
            eventPath,
            JSON.stringify({
                pull_request: {
                    base: {sha: baseSha},
                    head: {sha: headSha},
                    labels: [],
                },
            }),
        );

        assert.throws(
            () => checkPolicy(cwd, config, eventPath),
            /Pull request must add a changelog fragment/,
        );
    });
});

describe('release generation', () => {
    test('finds and increments semantic versions', () => {
        assert.equal(findLatestVersion('# 0.2.0\n\n# 0.10.0\n'), '0.10.0');
        assert.equal(incrementVersion('0.1.63', 'patch'), '0.1.64');
        assert.equal(incrementVersion('0.1.63', 'minor'), '0.2.0');
        assert.equal(incrementVersion('0.1.63', 'major'), '1.0.0');
        assert.equal(
            incrementVersion('9007199254740992.0.0', 'major'),
            '9007199254740993.0.0',
        );
        assert.throws(
            () => incrementVersion('01.2.3', 'patch'),
            ChangelogError,
        );
    });

    test('supports the existing cannaflow changelog history', () => {
        const cwd = createTemporaryRepository();
        writeFileSync(
            path.join(cwd, 'CHANGELOG.md'),
            [
                '# Changelog',
                '',
                '# Unreleased',
                '',
                '- Webshop: Existing pending change.',
                '',
                '# 0.1.63',
                '',
                '- Latest release.',
                '',
                '# 0.1.49a',
                '',
                '- Legacy suffixed release.',
                '',
                '## 0.1.21',
                '',
                '- Legacy second-level heading.',
                '',
                '# 0.0.176',
                '',
                '- Duplicate release.',
                '',
                '# 0.0.176',
                '',
                '- Duplicate release.',
                '',
            ].join('\n'),
        );

        const plan = planRelease(cwd, config);
        assert.equal(plan.currentVersion, '0.1.63');
        assert.equal(plan.nextVersion, '0.1.64');
        assert.equal(plan.fragmentCount, 0);
        assert.ok(
            plan.output.includes(
                '# Unreleased\n\n# 0.1.64\n\n- Webshop: Existing pending change.',
            ),
        );
    });

    test('creates a patch release, groups fragments, and preserves manual unreleased entries', () => {
        const cwd = createTemporaryRepository();
        writeFileSync(
            path.join(cwd, 'CHANGELOG.md'),
            '# Changelog\n\n# Unreleased\n\n- Existing: Preserve this entry.\n\n# 0.1.63\n\n- Previous release.\n',
        );
        createFragment(cwd, config, {
            area: 'Admin',
            summary: 'Add a compact navigation mode.',
            type: 'added',
        });
        createFragment(cwd, config, {
            area: 'Webshop',
            summary: 'Keep sparse product results full width.',
            type: 'fixed',
        });

        const plan = planRelease(cwd, config);
        assert.equal(plan.nextVersion, '0.1.64');
        assert.ok(
            plan.output.includes(
                '# Unreleased\n\n# 0.1.64\n\n- Existing: Preserve this entry.\n\n## Added',
            ),
        );
        assert.ok(
            plan.output.includes('- Admin: Add a compact navigation mode.'),
        );
        assert.ok(
            plan.output.includes(
                '## Fixed\n\n- Webshop: Keep sparse product results full width.',
            ),
        );

        applyRelease(cwd, config, plan);
        assert.deepEqual(readFragments(cwd, config), []);
        assert.equal(
            readFileSync(path.join(cwd, 'CHANGELOG.md'), 'utf8'),
            plan.output,
        );
    });

    test('deletes only unchanged fragments included in the plan', () => {
        const cwd = createTemporaryRepository();
        writeFileSync(
            path.join(cwd, 'CHANGELOG.md'),
            '# Changelog\n\n# Unreleased\n\n# 0.1.63\n\n- Previous release.\n',
        );
        const planned = createFragment(cwd, config, {
            area: 'Admin',
            summary: 'Correct the planned behavior.',
            type: 'fixed',
        });
        const plan = planRelease(cwd, config);
        const later = createFragment(cwd, config, {
            area: 'Webshop',
            summary: 'Add a later capability.',
            type: 'added',
        });

        applyRelease(cwd, config, plan);
        assert.deepEqual(
            readFragments(cwd, config).map((fragment) => fragment.fileName),
            [later.fileName],
        );
        assert.throws(() => readFileSync(planned.filePath, 'utf8'));
    });

    test('rejects a planned fragment changed before release application', () => {
        const cwd = createTemporaryRepository();
        const changelogPath = path.join(cwd, 'CHANGELOG.md');
        const originalChangelog =
            '# Changelog\n\n# Unreleased\n\n# 0.1.63\n\n- Previous release.\n';
        writeFileSync(changelogPath, originalChangelog);
        const fragment = createFragment(cwd, config, {
            area: 'Admin',
            summary: 'Correct the planned behavior.',
            type: 'fixed',
        });
        const plan = planRelease(cwd, config);
        writeFileSync(
            fragment.filePath,
            'Admin: Change the summary after planning.\n',
        );

        assert.throws(
            () => applyRelease(cwd, config, plan),
            /changed after the release was planned/,
        );
        assert.equal(readFileSync(changelogPath, 'utf8'), originalChangelog);
    });

    test('rejects a changelog changed before release application', () => {
        const cwd = createTemporaryRepository();
        const changelogPath = path.join(cwd, 'CHANGELOG.md');
        writeFileSync(
            changelogPath,
            '# Changelog\n\n# Unreleased\n\n# 0.1.63\n\n- Previous release.\n',
        );
        const fragment = createFragment(cwd, config, {
            area: 'Admin',
            summary: 'Correct the planned behavior.',
            type: 'fixed',
        });
        const plan = planRelease(cwd, config);
        const changedChangelog =
            '# Changelog\n\n# Unreleased\n\n- Later edit.\n\n# 0.1.63\n\n- Previous release.\n';
        writeFileSync(changelogPath, changedChangelog);

        assert.throws(
            () => applyRelease(cwd, config, plan),
            /CHANGELOG\.md changed after the release was planned/,
        );
        assert.equal(readFileSync(changelogPath, 'utf8'), changedChangelog);
        assert.deepEqual(readFragments(cwd, config), [fragment]);
    });
});

describe('config and CLI', () => {
    test('loadConfig -> reads valid cannaflow-changelog.json and deduplicates areas', () => {
        const cwd = createTemporaryRepository();
        writeFileSync(
            path.join(cwd, 'cannaflow-changelog.json'),
            JSON.stringify({
                ...config,
                areas: ['Admin', 'Webshop', 'Admin'],
            }),
        );

        assert.deepEqual(loadConfig(cwd), config);
    });

    test('CLI -> prints help and runs non-interactive add and check', () => {
        const helpOutput = execFileSync(process.execPath, [cliPath, '--help'], {
            encoding: 'utf8',
        });
        assert.match(helpOutput, /Usage: cannaflow-changelog/);

        const cwd = createTemporaryRepository();
        writeFileSync(
            path.join(cwd, 'cannaflow-changelog.json'),
            JSON.stringify(config),
        );
        const addOutput = execFileSync(
            process.execPath,
            [
                cliPath,
                'add',
                '--type',
                'fixed',
                '--area',
                'Webshop',
                '--summary',
                'Fix sparse product layouts.',
            ],
            {cwd, encoding: 'utf8'},
        );
        assert.match(addOutput, /Created .*\.fixed\.md/);

        const checkOutput = execFileSync(process.execPath, [cliPath, 'check'], {
            cwd,
            encoding: 'utf8',
            env: {...process.env, GITHUB_EVENT_PATH: ''},
        });
        assert.match(checkOutput, /All changelog fragments are valid/);
    });
});

function createTemporaryRepository() {
    const dir = mkdtempSync(path.join(tmpdir(), 'cannaflow-changelog-'));
    tempDirectories.push(dir);
    return dir;
}

function initializeGitRepository(cwd) {
    runGit(cwd, 'init', '--initial-branch=main');
    runGit(cwd, 'config', 'user.email', 'test@example.com');
    runGit(cwd, 'config', 'user.name', 'Test User');
}

function commitAll(cwd, message) {
    runGit(cwd, 'add', '.');
    runGit(cwd, 'commit', '-m', message);
}

function runGit(cwd, ...args) {
    return execFileSync('git', args, {cwd, encoding: 'utf8'});
}
