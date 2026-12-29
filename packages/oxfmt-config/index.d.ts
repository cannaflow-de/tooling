export type OxfmtOverride = {
    files: string[];
    excludeFiles?: string[];
    options: Record<string, unknown>;
};

export type OxfmtConfig = {
    printWidth?: number;
    tabWidth?: number;
    singleAttributePerLine?: boolean;
    bracketSameLine?: boolean;
    semi?: boolean;
    singleQuote?: boolean;
    bracketSpacing?: boolean;
    trailingComma?: 'all' | 'es5' | 'none';
    sortPackageJson?: boolean | {sortScripts?: boolean};
    overrides?: OxfmtOverride[];
    ignorePatterns?: string[];
    [key: string]: unknown;
};

export declare const baseConfig: Readonly<OxfmtConfig>;
export declare function defineConfig(config?: OxfmtConfig): OxfmtConfig;
export default baseConfig;
