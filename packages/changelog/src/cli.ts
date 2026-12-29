#!/usr/bin/env node

import {execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline/promises';

import {loadConfig} from './config';
import {ChangelogError} from './errors';
import {type ChangeType, changeTypes, createFragment} from './fragments';
import {checkPolicy} from './policy';
import {applyRelease, planRelease, type VersionBump} from './release';

const help = `Usage: cannaflow-changelog <command> [options]

Commands:
  add       Create a changelog fragment
  check     Validate fragments and enforce pull request policy
  release   Build the next release in CHANGELOG.md

Add options:
  --type <type>       added, changed, deprecated, removed, fixed, security
  --area <area>       Repository-configured area
  --summary <text>    User-facing summary

Release options:
  --major             Increment the major version
  --minor             Increment the minor version
  --patch             Increment the patch version (default)
  --yes               Skip confirmation
  --allow-dirty       Allow release generation with uncommitted changes
`;

async function run(): Promise<void> {
    const [command, ...args] = process.argv.slice(2);
    const cwd = process.cwd();

    if (!command || command === '--help' || command === '-h') {
        process.stdout.write(help);
        return;
    }

    const config = loadConfig(cwd);
    switch (command) {
        case 'add':
            await add(cwd, config, args);
            return;
        case 'check': {
            assertNoArguments(args, 'check');
            const result = checkPolicy(cwd, config);
            process.stdout.write(`${result.message}\n`);
            return;
        }
        case 'release':
            await release(cwd, config, args);
            return;
        default:
            throw new ChangelogError(
                `Unknown command "${command}".\n\n${help}`,
            );
    }
}

async function add(
    cwd: string,
    config: ReturnType<typeof loadConfig>,
    args: string[],
): Promise<void> {
    const options = parseValueOptions(args, ['type', 'area', 'summary']);
    const readline = createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    try {
        const rawType =
            options.type ?? (await select('Type', [...changeTypes], readline));
        if (!changeTypes.includes(rawType as ChangeType)) {
            throw new ChangelogError(`Unknown change type "${rawType}".`);
        }
        const area =
            options.area ?? (await select('Area', config.areas, readline));
        const summary =
            options.summary ?? (await readline.question('Summary: '));
        const fragment = createFragment(cwd, config, {
            area,
            summary,
            type: rawType as ChangeType,
        });
        process.stdout.write(`Created ${fragment.filePath}\n`);
    } finally {
        readline.close();
    }
}

async function release(
    cwd: string,
    config: ReturnType<typeof loadConfig>,
    args: string[],
): Promise<void> {
    const flags = parseFlags(args, [
        'major',
        'minor',
        'patch',
        'yes',
        'allow-dirty',
    ]);
    const bumps = (['major', 'minor', 'patch'] as const).filter((bump) =>
        flags.has(bump),
    );
    if (bumps.length > 1) {
        throw new ChangelogError(
            'Choose only one of --major, --minor, or --patch.',
        );
    }
    if (!flags.has('allow-dirty')) assertCleanWorkingTree(cwd);

    const bump: VersionBump = bumps[0] ?? 'patch';
    const plan = planRelease(cwd, config, bump);
    process.stdout.write(
        `Latest version: ${plan.currentVersion}\nRelease type:   ${bump}\nNext version:   ${plan.nextVersion}\nFragments:      ${plan.fragmentCount}\n`,
    );

    if (!flags.has('yes')) {
        const readline = createInterface({
            input: process.stdin,
            output: process.stdout,
        });
        try {
            const answer = await readline.question(
                `\nCreate release ${plan.nextVersion}? [y/N] `,
            );
            if (answer.trim().toLowerCase() !== 'y') {
                process.stdout.write('Release cancelled.\n');
                return;
            }
        } finally {
            readline.close();
        }
    }

    applyRelease(cwd, config, plan);
    process.stdout.write(`Created changelog release ${plan.nextVersion}.\n`);
}

async function select(
    label: string,
    values: string[],
    readline: ReturnType<typeof createInterface>,
): Promise<string> {
    process.stdout.write(`${label}:\n`);
    values.forEach((value, index) =>
        process.stdout.write(`  ${index + 1}. ${value}\n`),
    );
    const answer = await readline.question('Select a number: ');
    const index = Number.parseInt(answer, 10) - 1;
    const selected = values[index];
    if (!selected) {
        throw new ChangelogError(`Invalid ${label.toLowerCase()} selection.`);
    }
    return selected;
}

function parseValueOptions(
    args: string[],
    names: string[],
): Record<string, string> {
    const options: Record<string, string> = {};
    for (let index = 0; index < args.length; index += 2) {
        const argument = args[index];
        const value = args[index + 1];
        const name = argument?.startsWith('--') ? argument.slice(2) : '';
        if (!names.includes(name) || !value || value.startsWith('--')) {
            throw new ChangelogError(
                `Invalid option near "${argument ?? ''}".`,
            );
        }
        options[name] = value;
    }
    return options;
}

function parseFlags(args: string[], names: string[]): Set<string> {
    const flags = new Set<string>();
    for (const argument of args) {
        const name = argument.startsWith('--') ? argument.slice(2) : '';
        if (!names.includes(name)) {
            throw new ChangelogError(`Unknown option "${argument}".`);
        }
        flags.add(name);
    }
    return flags;
}

function assertNoArguments(args: string[], command: string): void {
    if (args.length > 0) {
        throw new ChangelogError(`${command} does not accept arguments.`);
    }
}

function assertCleanWorkingTree(cwd: string): void {
    const output = execFileSync('git', ['status', '--porcelain'], {
        cwd,
        encoding: 'utf8',
    });
    if (output.trim()) {
        throw new ChangelogError(
            'Working tree is not clean. Commit changes before creating a release or use --allow-dirty.',
        );
    }
}

void run().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Error: ${message}\n`);
    process.exitCode = 1;
});
