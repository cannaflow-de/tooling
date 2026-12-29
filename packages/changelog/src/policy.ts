import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import path from 'node:path';

import type {ChangelogConfig} from './config';
import {ChangelogError} from './errors';
import {readFragment, readFragments} from './fragments';

type PullRequestEvent = {
    pull_request?: {
        base?: {sha?: string};
        head?: {sha?: string};
        labels?: {name?: string}[];
    };
};

export type PolicyResult = {
    message: string;
};

export function checkPolicy(
    cwd: string,
    config: ChangelogConfig,
    eventPath = process.env.GITHUB_EVENT_PATH,
): PolicyResult {
    readFragments(cwd, config);

    if (!eventPath) {
        return {message: 'All changelog fragments are valid.'};
    }

    const event = JSON.parse(
        readFileSync(eventPath, 'utf8'),
    ) as PullRequestEvent;
    const pullRequest = event.pull_request;
    if (!pullRequest) {
        return {
            message:
                'All changelog fragments are valid; no pull request policy was evaluated.',
        };
    }

    const baseSha = pullRequest.base?.sha;
    const headSha = pullRequest.head?.sha;
    if (!baseSha || !headSha) {
        throw new ChangelogError(
            'Pull request event does not contain base and head SHAs.',
        );
    }

    const labels = (pullRequest.labels ?? [])
        .map((label) => label.name)
        .filter((name): name is string => typeof name === 'string');
    const addedFiles = listAddedFiles(
        cwd,
        config.fragmentsPath,
        baseSha,
        headSha,
    );
    return evaluatePolicy(cwd, config, labels, addedFiles);
}

export function evaluatePolicy(
    cwd: string,
    config: ChangelogConfig,
    labels: string[],
    addedFiles: string[],
): PolicyResult {
    if (labels.includes(config.releaseLabel)) {
        return {
            message: `Release pull request is exempt via the "${config.releaseLabel}" label.`,
        };
    }

    for (const fileName of addedFiles) {
        readFragment(cwd, config, fileName);
    }

    const skipped = labels.includes(config.skipLabel);
    const hasFragment = addedFiles.length > 0;
    if (skipped && hasFragment) {
        throw new ChangelogError(
            `Pull request has both a changelog fragment and the "${config.skipLabel}" label. Remove one.`,
        );
    }
    if (!skipped && !hasFragment) {
        throw new ChangelogError(
            `Pull request must add a changelog fragment or use the "${config.skipLabel}" label. Run "cannaflow-changelog add" to create one.`,
        );
    }

    return {
        message: skipped
            ? `Changelog explicitly skipped via the "${config.skipLabel}" label.`
            : `${addedFiles.length} changelog fragment${addedFiles.length === 1 ? '' : 's'} added and valid.`,
    };
}

function listAddedFiles(
    cwd: string,
    fragmentsPath: string,
    baseSha: string,
    headSha: string,
): string[] {
    const output = execFileSync(
        'git',
        [
            'diff',
            '--diff-filter=A',
            '--name-only',
            `${baseSha}...${headSha}`,
            '--',
            fragmentsPath,
        ],
        {cwd, encoding: 'utf8'},
    );

    return output
        .split('\n')
        .map((fileName) => fileName.trim())
        .filter(Boolean)
        .map((fileName) => path.basename(fileName))
        .filter((fileName) => !fileName.startsWith('.'));
}
