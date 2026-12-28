// The page and the visual as complete HTML files: styles, fonts, and scripts are inline, so they make
// no other request. LAN mode then has no asset route that must carry the token.
import fs from 'node:fs';
import module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (file: string, encoding: BufferEncoding = 'utf8') =>
  fs.readFileSync(path.join(ROOT, file), encoding);

/** Bun and Node each have a function that removes the types. Neither needs a build step. */
const removeTypes = (code: string): string =>
  'Bun' in globalThis
    ? new Bun.Transpiler({ loader: 'ts', target: 'browser' }).transformSync(
        code,
      )
    : module.stripTypeScriptTypes(code);

// shortcut: one shared scope, so two browser modules cannot use the same top-level name, and only
// `import { a } from "./b.ts"` works. Use a real bundler if that becomes a problem.
export function bundle(entry: string) {
  const seen = new Set<string>();
  const add = (file: string): string => {
    if (seen.has(file)) return '';
    seen.add(file);
    let before = '';
    const code = read(file).replace(
      /^import (type )?[^;]*?from ['"](\..+?)['"];$/gm,
      (_, isType, target) => {
        if (!isType) before += add(path.join(path.dirname(file), target));
        return '';
      },
    );
    return before + code.replace(/^export /gm, '');
  };
  return removeTypes(add(entry));
}

const once = <T>(make: () => T) => {
  let made: { value: T } | undefined;
  return () => {
    made ??= { value: make() };
    return made.value;
  };
};
const inline = (css: string, script: string) =>
  `<style>\n${css}</style>\n<script type="module">\n${script}</script>`;

const page = once(() => {
  const css = read('page/ui.css').replace(
    /url\("(fonts\/[\w-]+\.woff2)"\)/g,
    (_, font) =>
      `url("data:font/woff2;base64,${read(`page/${font}`, 'base64')}")`,
  );
  return read('page/page.html').replace('<!-- grill-ui -->', () =>
    inline(css, bundle('page/page.ts')),
  );
});
export const pageHtml = (theme: string) =>
  page().replace('__GRILL_THEME__', theme);

const kit = once(() =>
  inline(read('kit/visual-kit.css'), bundle('kit/visual-kit.ts')),
);
/** The agent writes only the content of a visual. Without the marker, the file stays as it is. */
export const visualHtml = (file: string) =>
  fs.readFileSync(file, 'utf8').replace('<!-- grill-kit -->', kit);
