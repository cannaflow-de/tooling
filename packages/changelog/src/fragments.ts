import {randomInt} from 'node:crypto';
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import path from 'node:path';

import type {ChangelogConfig} from './config';
import {ChangelogError} from './errors';

export const changeTypes = [
    'added',
    'changed',
    'deprecated',
    'removed',
    'fixed',
    'security',
] as const;
export type ChangeType = (typeof changeTypes)[number];

const fragmentFilePattern =
    /^([a-z]+-[a-z]+-[a-z]+)\.(added|changed|deprecated|removed|fixed|security)\.md$/;
const readableNamePattern = /^[a-z]+-[a-z]+-[a-z]+$/;
const maxNameAttempts = 10;

const adjectives = [
    'bold',
    'brave',
    'bright',
    'calm',
    'clear',
    'clever',
    'cool',
    'eager',
    'fair',
    'fast',
    'gentle',
    'grand',
    'happy',
    'kind',
    'lively',
    'merry',
    'neat',
    'noble',
    'proud',
    'quick',
    'quiet',
    'sharp',
    'smart',
    'swift',
] as const;

const colors = [
    'amber',
    'aqua',
    'azure',
    'beige',
    'black',
    'blue',
    'bronze',
    'brown',
    'coral',
    'cyan',
    'gold',
    'green',
    'indigo',
    'ivory',
    'jade',
    'lilac',
    'lime',
    'navy',
    'olive',
    'orange',
    'peach',
    'pink',
    'red',
    'silver',
] as const;

const animals = [
    'badger',
    'bear',
    'beaver',
    'bison',
    'crane',
    'deer',
    'eagle',
    'falcon',
    'finch',
    'fox',
    'gecko',
    'hare',
    'heron',
    'koala',
    'lynx',
    'otter',
    'owl',
    'panda',
    'raven',
    'seal',
    'swan',
    'tiger',
    'whale',
    'wolf',
] as const;

export type ChangelogFragment = {
    area: string;
    filePath: string;
    fileName: string;
    summary: string;
    type: ChangeType;
};

export function createFragment(
    cwd: string,
    config: ChangelogConfig,
    input: {area: string; summary: string; type: ChangeType},
    generateName = createReadableName,
): ChangelogFragment {
    if (!config.areas.includes(input.area)) {
        throw new ChangelogError(
            `Unknown area "${input.area}". Allowed areas: ${config.areas.join(', ')}.`,
        );
    }

    if (!changeTypes.includes(input.type)) {
        throw new ChangelogError(`Unknown change type "${input.type}".`);
    }

    const summary = normalizeSummary(input.summary);
    validateSummary(summary, 'Summary');
    const fragmentsDirectory = path.resolve(cwd, config.fragmentsPath);
    mkdirSync(fragmentsDirectory, {recursive: true});

    for (let attempt = 0; attempt < maxNameAttempts; attempt += 1) {
        const readableName = generateName();
        if (!readableNamePattern.test(readableName)) {
            throw new ChangelogError(
                `Generated fragment name "${readableName}" must contain three lowercase words separated by hyphens.`,
            );
        }

        const fileName = `${readableName}.${input.type}.md`;
        const filePath = path.join(fragmentsDirectory, fileName);
        try {
            writeFileSync(filePath, `${input.area}: ${summary}\n`, {
                encoding: 'utf8',
                flag: 'wx',
            });
        } catch (error) {
            if (isFileExistsError(error)) continue;
            throw error;
        }

        return {
            area: input.area,
            fileName,
            filePath,
            summary,
            type: input.type,
        };
    }

    throw new ChangelogError(
        `Could not create a unique changelog fragment after ${maxNameAttempts} attempts.`,
    );
}

export function readFragments(
    cwd: string,
    config: ChangelogConfig,
): ChangelogFragment[] {
    const directory = path.resolve(cwd, config.fragmentsPath);
    if (!existsSync(directory)) return [];

    return readdirSync(directory)
        .filter((fileName) => !fileName.startsWith('.'))
        .sort()
        .map((fileName) => readFragment(cwd, config, fileName));
}

export function readFragment(
    cwd: string,
    config: ChangelogConfig,
    relativeOrBaseName: string,
): ChangelogFragment {
    const fileName = path.basename(relativeOrBaseName);
    const match = fragmentFilePattern.exec(fileName);
    if (!match) {
        throw new ChangelogError(
            `${fileName} must match <word>-<word>-<word>.<type>.md using a Keep a Changelog type.`,
        );
    }

    const type = match[2] as ChangeType;
    const filePath = path.resolve(cwd, config.fragmentsPath, fileName);
    const content = readFileSync(filePath, 'utf8').trim();

    if (content.includes('\n')) {
        throw new ChangelogError(`${fileName} must contain exactly one line.`);
    }

    const separatorIndex = content.indexOf(': ');
    if (separatorIndex < 1) {
        throw new ChangelogError(
            `${fileName} must use the format "Area: Summary.".`,
        );
    }

    const area = content.slice(0, separatorIndex);
    const summary = content.slice(separatorIndex + 2);
    if (!config.areas.includes(area)) {
        throw new ChangelogError(
            `${fileName} uses unknown area "${area}". Allowed areas: ${config.areas.join(', ')}.`,
        );
    }

    validateSummary(summary, fileName);
    return {area, fileName, filePath, summary, type};
}

function normalizeSummary(summary: string): string {
    const normalized = summary.trim().replace(/\s+/g, ' ');
    if (normalized.length === 0) {
        throw new ChangelogError('Summary must not be empty.');
    }

    return /[.!?]$/.test(normalized) ? normalized : `${normalized}.`;
}

function validateSummary(summary: string, fileName: string): void {
    if (summary.length < 10 || summary.length > 240) {
        throw new ChangelogError(
            `${fileName} summary must contain between 10 and 240 characters.`,
        );
    }
    if (!/[.!?]$/.test(summary)) {
        throw new ChangelogError(
            `${fileName} summary must end with punctuation.`,
        );
    }
}

function createReadableName(): string {
    const adjective = adjectives[randomInt(adjectives.length)]!;
    const color = colors[randomInt(colors.length)]!;
    const animal = animals[randomInt(animals.length)]!;
    return `${adjective}-${color}-${animal}`;
}

function isFileExistsError(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'EEXIST'
    );
}
