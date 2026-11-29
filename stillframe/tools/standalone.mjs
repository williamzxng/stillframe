import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(project, 'dist');
const entry = path.join(root, 'index.html');
const output = path.resolve(process.argv[2] || path.join(project, '..', 'index.html'));
const mime = {
  '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.js': 'text/javascript', '.css': 'text/css',
};

function localFile(url, relativeTo) {
  if (/^(?:data:|blob:|#)/i.test(url)) return null;
  if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(url)) {
    throw new Error(`An external resource cannot be played offline: ${url}`);
  }
  const pathname = decodeURIComponent(url.split(/[?#]/, 1)[0]);
  const file = pathname.startsWith('/')
    ? path.resolve(root, '.' + pathname)
    : path.resolve(path.dirname(relativeTo), pathname);
  const relative = path.relative(root, file);
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new Error(`Resource lies outside dist: ${url}`);
  }
  return file;
}

function dataUri(url, relativeTo) {
  const file = localFile(url, relativeTo);
  if (!file) return url;
  const type = mime[path.extname(file).toLowerCase()] || 'application/octet-stream';
  return `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;
}

function inlineCss(css, file) {
  if (/@import\s/i.test(css)) throw new Error('Bundle stylesheet imports before export.');
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,
    (_, quote, url) => `url("${dataUri(url.trim(), file)}")`);
}

function attribute(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, 'is'));
  return match?.[2];
}

function replaceAttribute(tag, name, value) {
  return tag.replace(new RegExp(`(\\s${name}\\s*=\\s*)(["'])(.*?)\\2`, 'is'),
    (_, prefix) => `${prefix}"${value}"`);
}

function rewrite(tag) {
  if (/^<style\b/i.test(tag)) return inlineCss(tag, entry);
  if (/^<script\b/i.test(tag)) {
    const src = attribute(tag.slice(0, tag.indexOf('>') + 1), 'src');
    if (!src) return tag;
    if (attribute(tag, 'type') === 'module') throw new Error('Bundle ES modules before export.');
    return replaceAttribute(tag, 'src', dataUri(src, entry));
  }
  if (/^<link\b/i.test(tag)) {
    const rel = attribute(tag, 'rel') || '';
    const href = attribute(tag, 'href');
    if (!href) return tag;
    if (rel.split(/\s+/).includes('stylesheet')) {
      const file = localFile(href, entry);
      if (!file) return tag;
      const media = attribute(tag, 'media');
      return `<style${media ? ` media="${media}"` : ''}>${inlineCss(fs.readFileSync(file, 'utf8'), file)}</style>`;
    }
    if (/\b(?:icon|preload)\b/.test(rel)) return replaceAttribute(tag, 'href', dataUri(href, entry));
    return tag;
  }
  let rewritten = tag;
  for (const name of ['src', 'poster']) {
    const url = attribute(tag, name);
    if (url) rewritten = replaceAttribute(rewritten, name, dataUri(url, entry));
  }
  return rewritten;
}

const relativeOutput = path.relative(root, output);
if (relativeOutput !== '..' && !relativeOutput.startsWith('..' + path.sep) && !path.isAbsolute(relativeOutput)) {
  throw new Error('Choose an output outside dist to keep the hosted game separate.');
}
const tags = /<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<(?:link|img|source|audio|video)\b[^>]*>/gi;
const document = fs.readFileSync(entry, 'utf8').replace(tags, rewrite);
const assets = path.join(root, 'assets');
const fontLicenses = fs.existsSync(assets)
  ? fs.readdirSync(assets).filter(name => name.endsWith('-license.txt')).sort()
    .map(name => ['assets/' + name, path.join(assets, name)])
  : [];
const licenses = [['Three.js', path.join(root, 'vendor', 'THREE-LICENSE.txt')], ...fontLicenses]
  .map(([name, file]) => `<!-- ${name} license\n${fs.readFileSync(file, 'utf8')} -->`).join('\n');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, document.replace(/<\/html\s*>/i, () => licenses + '\n</html>'));
console.log(`Wrote ${output} (${fs.statSync(output).size.toLocaleString('en-US')} bytes)`);
