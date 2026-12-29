import {execFileSync} from 'node:child_process';
import {readdirSync, readFileSync, realpathSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export class PublishError extends Error {
    name = 'PublishError';
}

export function listPublishablePackages(packagesDir) {
    const entries = readdirSync(packagesDir, {withFileTypes: true})
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();

    const packages = [];
    for (const dirName of entries) {
        const dir = join(packagesDir, dirName);
        const manifest = JSON.parse(
            readFileSync(join(dir, 'package.json'), 'utf8'),
        );
        if (manifest.private) continue;
        if (!manifest.name || !manifest.version) {
            throw new PublishError(
                `Package in ${dir} is missing name or version.`,
            );
        }
        packages.push({
            dir,
            name: manifest.name,
            version: manifest.version,
        });
    }
    return packages;
}

export async function isVersionPublished(
    name,
    version,
    {fetchImpl = fetch} = {},
) {
    const encodedName = encodeURIComponent(name);
    const encodedVersion = encodeURIComponent(version);
    const url = `https://registry.npmjs.org/${encodedName}/${encodedVersion}`;
    const response = await fetchImpl(url, {
        method: 'GET',
        headers: {accept: 'application/json'},
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 404) return false;
    if (response.ok) return true;
    throw new PublishError(
        `Registry check for ${name}@${version} failed with HTTP ${response.status}.`,
    );
}

export async function publishChangedPackages({
    packagesDir,
    dryRun = false,
    fetchImpl = fetch,
    runPublish = (pkg) => {
        const args = [
            'publish',
            '--no-git-checks',
            '--access',
            'public',
            '--provenance',
        ];
        if (dryRun) args.push('--dry-run');
        execFileSync('pnpm', args, {cwd: pkg.dir, stdio: 'inherit'});
    },
    log = console.log,
}) {
    const packages = listPublishablePackages(packagesDir);
    const published = [];
    const skipped = [];

    for (const pkg of packages) {
        const alreadyPublished = await isVersionPublished(
            pkg.name,
            pkg.version,
            {fetchImpl},
        );
        if (alreadyPublished) {
            log(`Skipping ${pkg.name}@${pkg.version}: already on npm.`);
            skipped.push(pkg);
            continue;
        }
        log(
            `${dryRun ? '[dry-run] Would publish' : 'Publishing'} ${pkg.name}@${pkg.version}...`,
        );
        runPublish(pkg);
        published.push(pkg);
    }

    return {published, skipped};
}

const isMain = () => {
    if (!process.argv[1]) return false;
    try {
        return (
            realpathSync(resolve(process.argv[1])) ===
            realpathSync(fileURLToPath(import.meta.url))
        );
    } catch {
        return resolve(process.argv[1]) === fileURLToPath(import.meta.url);
    }
};

if (isMain()) {
    const dryRun = process.argv.includes('--dry-run');
    const packagesDir = resolve(import.meta.dirname, '..', 'packages');
    await publishChangedPackages({packagesDir, dryRun});
}
