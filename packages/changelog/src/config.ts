import {readFileSync} from 'node:fs';
import path from 'node:path';

import {ChangelogError} from './errors';

export const configFileName = 'cannaflow-changelog.json';

export type ChangelogConfig = {
    areas: string[];
    changelogPath: string;
    fragmentsPath: string;
    skipLabel: string;
    releaseLabel: string;
};

export function loadConfig(cwd: string): ChangelogConfig {
    const configPath = path.resolve(cwd, configFileName);
    let value: unknown;

    try {
        value = JSON.parse(readFileSync(configPath, 'utf8'));
    } catch (error) {
        throw new ChangelogError(
            `Could not read ${configFileName}: ${error instanceof Error ? error.message : String(error)}`,
        );
    }

    if (!isRecord(value)) {
        throw new ChangelogError(
            `${configFileName} must contain a JSON object.`,
        );
    }

    const areas = value.areas;
    const changelogPath = value.changelogPath;
    const fragmentsPath = value.fragmentsPath;
    const skipLabel = value.skipLabel;
    const releaseLabel = value.releaseLabel;

    if (
        !Array.isArray(areas) ||
        areas.length === 0 ||
        !areas.every(
            (area) =>
                typeof area === 'string' &&
                area.trim().length > 0 &&
                area === area.trim() &&
                !area.includes(': ') &&
                !area.includes('\n') &&
                !area.includes('\r'),
        )
    ) {
        throw new ChangelogError(
            'areas must be non-empty, trimmed strings without line breaks or the ": " delimiter.',
        );
    }

    return {
        areas: [...new Set(areas)],
        changelogPath: requireString(changelogPath, 'changelogPath'),
        fragmentsPath: requireString(fragmentsPath, 'fragmentsPath'),
        skipLabel: requireString(skipLabel, 'skipLabel'),
        releaseLabel: requireString(releaseLabel, 'releaseLabel'),
    };
}

function requireString(value: unknown, name: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
        throw new ChangelogError(`${name} must be a non-empty string.`);
    }
    return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
