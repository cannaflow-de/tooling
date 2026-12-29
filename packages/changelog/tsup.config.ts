import {defineConfig} from 'tsup';

const isProduction = process.env.NODE_ENV === 'production';

export default defineConfig({
    entry: {
        index: 'src/index.ts',
        cli: 'src/cli.ts',
    },
    platform: 'node',
    target: 'node20',
    splitting: false,
    clean: true,
    minify: isProduction,
    sourcemap: true,
    dts: true,
    format: ['esm', 'cjs'],
});
