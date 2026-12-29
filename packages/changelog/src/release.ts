import {readFileSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';

import type {ChangelogConfig} from './config';
import {ChangelogError} from './errors';
import {
    type ChangelogFragment,
    type ChangeType,
    changeTypes,
    readFragment,
    readFragments,
} from './fragments';

export type VersionBump = 'major' | 'minor' | 'patch';

const typeHeadings: Record<ChangeType, string> = {
    added: 'Added',
    changed: 'Changed',
    deprecated: 'Deprecated',
    removed: 'Removed',
    fixed: 'Fixed',
    security: 'Security',
};

export type ReleasePlan = {
    currentVersion: string;
    fragmentCount: number;
    fragments: ChangelogFragment[];
    nextVersion: string;
    originalChangelog: string;
    output: string;
};

export function planRelease(
    cwd: string,
    config: ChangelogConfig,
    bump: VersionBump = 'patch',
): ReleasePlan {
    const changelogPath = path.resolve(cwd, config.changelogPath);
    const changelog = readFileSync(changelogPath, 'utf8');
    const currentVersion = findLatestVersion(changelog);
    const nextVersion = incrementVersion(currentVersion, bump);
    const fragments = readFragments(cwd, config);
    const output = renderRelease(changelog, nextVersion, fragments);

    return {
        currentVersion,
        fragmentCount: fragments.length,
        fragments,
        nextVersion,
        originalChangelog: changelog,
        output,
    };
}

export function applyRelease(
    cwd: string,
    config: ChangelogConfig,
    plan: ReleasePlan,
): void {
    for (const planned of plan.fragments) {
        const current = readFragment(cwd, config, planned.fileName);
        if (
            current.area !== planned.area ||
            current.summary !== planned.summary ||
            current.type !== planned.type
        ) {
            throw new ChangelogError(
                `${planned.fileName} changed after the release was planned. Create the release again.`,
            );
        }
    }

    const changelogPath = path.resolve(cwd, config.changelogPath);
    const currentChangelog = readFileSync(changelogPath, 'utf8');
    if (currentChangelog !== plan.originalChangelog) {
        throw new ChangelogError(
            'CHANGELOG.md changed after the release was planned. Create the release again.',
        );
    }

    writeFileSync(changelogPath, plan.output, 'utf8');

    for (const fragment of plan.fragments) {
        rmSync(fragment.filePath);
    }
}

export function findLatestVersion(changelog: string): string {
    const matches = [...changelog.matchAll(/^# (\d+)\.(\d+)\.(\d+)\s*$/gm)];
    if (matches.length === 0) {
        throw new ChangelogError(
            'CHANGELOG.md does not contain a release heading like "# 1.2.3".',
        );
    }

    return matches
        .map((match) => match[0].trim().slice(2))
        .sort(compareVersions)
        .at(-1)!;
}

export function incrementVersion(version: string, bump: VersionBump): string {
    const [major, minor, patch] = parseVersion(version);

    switch (bump) {
        case 'major':
            return `${major + 1n}.0.0`;
        case 'minor':
            return `${major}.${minor + 1n}.0`;
        case 'patch':
            return `${major}.${minor}.${patch + 1n}`;
    }
}

function renderRelease(
    changelog: string,
    nextVersion: string,
    fragments: ChangelogFragment[],
): string {
    const unreleasedMatch = /^# Unreleased\s*$/m.exec(changelog);
    if (unreleasedMatch?.index === undefined) {
        throw new ChangelogError(
            'CHANGELOG.md must contain a "# Unreleased" heading.',
        );
    }

    const unreleasedHeadingEnd =
        unreleasedMatch.index + unreleasedMatch[0].length;
    const nextReleaseMatch = /^# \d+\.\d+\.\d+\s*$/gm;
    nextReleaseMatch.lastIndex = unreleasedHeadingEnd;
    const historyMatch = nextReleaseMatch.exec(changelog);
    if (historyMatch?.index === undefined) {
        throw new ChangelogError(
            'CHANGELOG.md must contain at least one released version.',
        );
    }

    const manualUnreleased = changelog
        .slice(unreleasedHeadingEnd, historyMatch.index)
        .trim();
    if (fragments.length === 0 && manualUnreleased.length === 0) {
        throw new ChangelogError(
            'There are no changelog fragments or existing unreleased entries.',
        );
    }

    const generated = renderFragments(fragments);
    const releaseBody = [manualUnreleased, generated]
        .filter(Boolean)
        .join('\n\n');
    const prefix = changelog.slice(0, unreleasedHeadingEnd).trimEnd();
    const history = changelog.slice(historyMatch.index).trim();

    return `${prefix}\n\n# ${nextVersion}\n\n${releaseBody}\n\n${history}\n`;
}

function renderFragments(fragments: ChangelogFragment[]): string {
    return changeTypes
        .map((type) => {
            const matching = fragments.filter(
                (fragment) => fragment.type === type,
            );
            if (matching.length === 0) return '';

            const entries = matching
                .map((fragment) => `- ${fragment.area}: ${fragment.summary}`)
                .join('\n');
            return `## ${typeHeadings[type]}\n\n${entries}`;
        })
        .filter(Boolean)
        .join('\n\n');
}

function compareVersions(left: string, right: string): number {
    const [leftMajor, leftMinor, leftPatch] = parseVersion(left);
    const [rightMajor, rightMinor, rightPatch] = parseVersion(right);
    if (leftMajor !== rightMajor) return leftMajor < rightMajor ? -1 : 1;
    if (leftMinor !== rightMinor) return leftMinor < rightMinor ? -1 : 1;
    if (leftPatch !== rightPatch) return leftPatch < rightPatch ? -1 : 1;
    return 0;
}

function parseVersion(version: string): [bigint, bigint, bigint] {
    const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(version);
    if (!match) {
        throw new ChangelogError(`Invalid semantic version "${version}".`);
    }
    const [, major, minor, patch] = match;
    if (!major || !minor || !patch) {
        throw new ChangelogError(`Invalid semantic version "${version}".`);
    }
    return [BigInt(major), BigInt(minor), BigInt(patch)];
}
