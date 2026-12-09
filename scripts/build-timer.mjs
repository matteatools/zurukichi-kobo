import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || fileURLToPath(new URL('..', import.meta.url)));
const read = name => fs.readFileSync(path.join(root, 'timer', name), 'utf8');
const iconUri = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(root, 'assets/app-icons/timer.svg')).toString('base64');
const inlineIcon = html => html.replaceAll('../assets/app-icons/timer.svg', iconUri);
function replaceRequired(text, before, after) {
  if (!text.includes(before)) throw new Error(`Expected timer source was not found: ${before}`);
  return text.replaceAll(before, after);
}
const inlineScript = source => `<script>${source.replace(/<\/script/gi, '<\\/script')}</script>`;
const css = read('style.css');
const stripExports = source => source.replace(/^export /gm, '');
function bundleModule(name, filename) {
  const source = read(filename);
  const names = [...source.matchAll(/^export (?:function|const) (\w+)/gm)].map(match => match[1]);
  return `const ${name}=(()=>{\n${stripExports(source)}\nreturn {${names.join(',')}};\n})();`;
}

// file:// windows have opaque origins. Keep the opener/source checks and allow
// those origins, matching the existing offline timer's messaging behavior.
let projectionScript = stripExports(read('projection.js'));
projectionScript = replaceRequired(projectionScript, 'event.origin===origin',
  "(event.origin===origin||(['null','file://'].includes(origin)&&['null','file://'].includes(event.origin)))");
projectionScript = replaceRequired(projectionScript, ',location.origin)', ",'*')");
let projectionHtml = replaceRequired(inlineIcon(read('projection.html')), '<link rel="stylesheet" href="style.css">', `<style>${css}</style>`);
projectionHtml = replaceRequired(projectionHtml, '<script type="module" src="projection.js"></script>', inlineScript(projectionScript));

let controller = stripExports(read('projection-controller.js'));
controller = replaceRequired(controller, "new URL('projection.html',location.href).href", "''");
controller = replaceRequired(controller, ',location.origin)', ",'*')");
controller = replaceRequired(controller, 'event.origin===location.origin',
  "(event.origin===location.origin||(['null','file://'].includes(location.origin)&&['null','file://'].includes(event.origin)))");
controller = replaceRequired(controller, " button.textContent='投影画面を表示';",
  ` projection.document.open();projection.document.write(${JSON.stringify(projectionHtml).replaceAll('<', '\\u003c')});projection.document.close();\n button.textContent='投影画面を表示';`);

let app = read('app.js').replace(/^import\{([^}]+)\}from'\.\/(engine|milestones)\.js[^']*';/gm,
  (_, names, module) => `const {${names}}=${module};`);
if (/^import\b/m.test(app)) throw new Error('Unbundled timer import');
const script = [bundleModule('engine', 'engine.js'), bundleModule('milestones', 'milestones.js'),
  `(()=>{\n${app}\n})();`, `(()=>{\n${controller}\n})();`].join('\n');
let html = replaceRequired(inlineIcon(read('index.html')), '<title>タイマー</title>', '<title>タイマー — オフライン版</title>');
html = html.replace(/<link rel="stylesheet" href="style\.css[^\"]*">/, () => `<style>${css}</style>`);
html = html.replace(/<script type="module" src="app\.js[^\"]*"><\/script>/, () => inlineScript(script));
html = replaceRequired(html, '<script type="module" src="projection-controller.js"></script>', '');
if (/<script[^>]+src=|<link[^>]+href=["'](?!data:)/i.test(html)) throw new Error('External timer dependency remains');
const target = path.join(root, 'downloads', 'timer-offline.html');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(`${target}.tmp`, html);
fs.renameSync(`${target}.tmp`, target);
console.log(`timer-offline.html (${Buffer.byteLength(html)} bytes)`);
