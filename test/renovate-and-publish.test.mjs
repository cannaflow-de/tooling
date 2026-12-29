import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, test} from 'node:test';

import {
    isVersionPublished,
    listPublishablePackages,
    publishChangedPackages,
    PublishError,
} from '../scripts/publish-changed.mjs';

const repoRoot = resolve(import.meta.dirname, '..');

describe('renovate/default.json', () => {
    test('valid JSON without private tokens, with auto-merge for @cannaflow/* and github-actions', () => {
        const raw = readFileSync(
            resolve(repoRoot, 'renovate/default.json'),
            'utf8',
        );
        assert.doesNotMatch(raw, /secrets\.|GH_PACKAGES_REGISTRY_PAT/);
        const config = JSON.parse(raw);
        assert.equal(config.timezone, 'Europe/Berlin');

        const toolingRule = config.packageRules.find((rule) =>
            rule.matchPackagePrefixes?.includes('@cannaflow/'),
        );
        assert.ok(toolingRule, 'Expected @cannaflow/ auto-merge rule');
        assert.equal(toolingRule.automerge, true);
        assert.equal(toolingRule.platformAutomerge, true);

        const actionsRule = config.packageRules.find((rule) =>
            rule.matchPackagePrefixes?.includes('cannaflow-de/github-actions'),
        );
        assert.ok(actionsRule, 'Expected github-actions auto-merge rule');
        assert.equal(actionsRule.automerge, true);
    });
});

describe('scripts/publish-changed.mjs', () => {
    test('listPublishablePackages -> finds all four @cannaflow/* packages', () => {
        const pkgs = listPublishablePackages(resolve(repoRoot, 'packages'));
        assert.deepEqual(
            pkgs.map((pkg) => pkg.name),
            [
                '@cannaflow/changelog',
                '@cannaflow/oxfmt-config',
                '@cannaflow/oxlint-config',
                '@cannaflow/tsconfig',
            ],
        );
    });

    test('isVersionPublished -> handles 404, 200, and unexpected HTTP errors', async () => {
        assert.equal(
            await isVersionPublished('@cannaflow/tsconfig', '0.1.0', {
                fetchImpl: async () => new Response('', {status: 404}),
            }),
            false,
        );
        assert.equal(
            await isVersionPublished('@cannaflow/tsconfig', '0.1.0', {
                fetchImpl: async () => new Response('{}', {status: 200}),
            }),
            true,
        );
        await assert.rejects(
            () =>
                isVersionPublished('@cannaflow/tsconfig', '0.1.0', {
                    fetchImpl: async () => new Response('', {status: 500}),
                }),
            PublishError,
        );
    });

    test('publishChangedPackages -> skips already published versions and publishes only new ones', async () => {
        const publishedNames = [];
        const result = await publishChangedPackages({
            packagesDir: resolve(repoRoot, 'packages'),
            fetchImpl: async (url) =>
                new Response('{}', {
                    status: url.includes('oxfmt-config') ? 200 : 404,
                }),
            runPublish: (pkg) => publishedNames.push(pkg.name),
            log: () => undefined,
        });
        assert.deepEqual(publishedNames, [
            '@cannaflow/changelog',
            '@cannaflow/oxlint-config',
            '@cannaflow/tsconfig',
        ]);
        assert.equal(result.skipped.length, 1);
        assert.equal(result.published.length, 3);
    });
});
