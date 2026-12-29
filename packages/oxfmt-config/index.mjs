export const baseConfig = Object.freeze({
    printWidth: 80,
    tabWidth: 4,
    singleAttributePerLine: true,
    bracketSameLine: false,
    semi: true,
    singleQuote: true,
    bracketSpacing: false,
    trailingComma: 'all',
    sortPackageJson: false,
    overrides: [
        {
            // pnpm and Renovate serialize this file with two-space indentation.
            files: ['pnpm-workspace.yaml'],
            options: {tabWidth: 2},
        },
        {
            files: ['*.tsx'],
            options: {printWidth: 120},
        },
    ],
    ignorePatterns: [
        'dist',
        'pnpm-lock.yaml',
        '**/.git',
        '**/node_modules',
        'next-env.d.ts',
    ],
});

/**
 * Create an oxfmt configuration extending Cannaflow's defaults.
 * `overrides` and `ignorePatterns` are appended to the defaults by default.
 */
export function defineConfig(config = {}) {
    const {overrides = [], ignorePatterns = [], ...rest} = config;
    return {
        ...baseConfig,
        ...rest,
        overrides: [...baseConfig.overrides, ...overrides],
        ignorePatterns: [...baseConfig.ignorePatterns, ...ignorePatterns],
    };
}

export default baseConfig;
