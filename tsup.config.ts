import { defineConfig, type Options } from 'tsup';

const common: Options = { target: 'es2020', sourcemap: true };

export default defineConfig([
  {
    ...common,
    entry: ['src/index.ts', 'src/testing.ts'],
    format: ['esm', 'cjs'],
    dts: true,
    // Сборки идут параллельно: не удаляем результат соседней.
    clean: ['!**/*.global.*'],
    // JSON-каталоги сообщений публикуются как `eimzo-ts/locales/<язык>.json`.
    onSuccess: 'node scripts/copy-locales.mjs',
  },
  { ...common, entry: ['src/index.ts'], format: 'iife', globalName: 'EimzoClient' },
]);
