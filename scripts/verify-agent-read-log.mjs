#!/usr/bin/env node
/**
 * Unit checks for agent-read logging and the daily report.
 * Usage: node scripts/verify-agent-read-log.mjs
 */

import {spawnSync} from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {fileURLToPath} from 'url';
import {
  INTERNAL_FETCH_HEADER,
  OTHER_PATH,
  buildAgentReadEvent,
  classifyUserAgent,
  publicPath,
} from '../lib/agent-read-log.js';
import {MIDDLEWARE_MATCHERS} from '../lib/markdown-negotiation-paths.js';
import {PUBLIC_ROUTES} from '../lib/public-routes.js';
import {
  BUILD_MARKERS,
  aggregate,
  isDocsBuild,
  isPublishedPage,
  sitemapRouteKeys,
  parseArgs,
  parseEventLine,
  pathExistsInBuild,
} from './agent-reads-report.mjs';
import {extractEvents, readToken} from './fetch-agent-reads.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let failed = false;
let passed = 0;

function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failed = true;
    console.error(`✗ ${name}\n  expected: ${e}\n  actual:   ${a}`);
  } else {
    passed += 1;
  }
}

function request(url, {ua = '', accept = 'text/html', method = 'GET', extra = {}} = {}) {
  return {
    url,
    method,
    headers: new Headers({'user-agent': ua, accept, ...extra}),
  };
}

const NOW = new Date('2026-11-17T10:00:00Z');
const BASE = 'https://dev.rootstock.io';

// Classification
check('ChatGPT-User is a user fetch',
  classifyUserAgent('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot'),
  {family: 'openai', kind: 'user'});
check('GPTBot is training',
  classifyUserAgent('Mozilla/5.0; compatible; GPTBot/1.2; +https://openai.com/gptbot'),
  {family: 'openai', kind: 'training'});
check('Claude-User is a user fetch', classifyUserAgent('Claude-User/1.0'), {family: 'anthropic', kind: 'user'});
check('ClaudeBot is training', classifyUserAgent('ClaudeBot/1.0; +claudebot@anthropic.com'), {family: 'anthropic', kind: 'training'});
check('Claude-SearchBot is search', classifyUserAgent('Claude-SearchBot/1.0'), {family: 'anthropic', kind: 'search'});
check('PerplexityBot is search', classifyUserAgent('PerplexityBot/1.0'), {family: 'perplexity', kind: 'search'});
check('Perplexity-User is a user fetch', classifyUserAgent('Perplexity-User/1.0'), {family: 'perplexity', kind: 'user'});
check('curl is a tool client', classifyUserAgent('curl/8.7.1'), {family: 'tool-client', kind: 'tool'});
check('a browser is not an agent',
  classifyUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Safari/605.1.15'),
  null);
check('a missing user agent is not an agent', classifyUserAgent(''), null);
check("Node's built-in fetch is a tool client", classifyUserAgent('node'), {family: 'tool-client', kind: 'tool'});
check('Bun is a tool client', classifyUserAgent('Bun/1.1.30'), {family: 'tool-client', kind: 'tool'});
check('a word containing "node" in a browser UA is not a tool', classifyUserAgent('Mozilla/5.0 nodeweb Safari'), null);

// Events
check('human HTML view is not logged',
  buildAgentReadEvent(request(`${BASE}/developers/quickstart/`, {ua: 'Mozilla/5.0 Safari/605.1.15'}), {now: NOW}),
  null);
check('agent HTML view is logged without the query string',
  buildAgentReadEvent(request(`${BASE}/developers/quickstart/?utm_source=chatgpt.com`, {ua: 'ChatGPT-User/1.0'}), {now: NOW}),
  {evt: 'agent_read', v: 1, day: '2026-11-17', path: '/developers/quickstart/', format: 'html', locale: 'en', family: 'openai', kind: 'user'});
check('unknown client reading llms.txt is unclassified',
  buildAgentReadEvent(request(`${BASE}/llms.txt`, {ua: 'SomeAgent/0.1'}), {now: NOW}),
  {evt: 'agent_read', v: 1, day: '2026-11-17', path: '/llms.txt', format: 'entry', locale: 'en', family: 'unknown', kind: 'unclassified'});
check('negotiated markdown on a localized page',
  buildAgentReadEvent(request(`${BASE}/es/concepts/glossary/`, {ua: 'Claude-User/1.0', accept: 'text/markdown'}), {negotiated: true, now: NOW}),
  {evt: 'agent_read', v: 1, day: '2026-11-17', path: '/es/concepts/glossary/', format: 'negotiated', locale: 'es', family: 'anthropic', kind: 'user'});
check('direct .md export by a tool client',
  buildAgentReadEvent(request(`${BASE}/developers/quickstart/index.md`, {ua: 'python-requests/2.32'}), {now: NOW}),
  {evt: 'agent_read', v: 1, day: '2026-11-17', path: '/developers/quickstart/index.md', format: 'md', locale: 'en', family: 'tool-client', kind: 'tool'});
check('HEAD is not a read',
  buildAgentReadEvent(request(`${BASE}/llms.txt`, {ua: 'GPTBot/1.2', method: 'HEAD'}), {now: NOW}),
  null);
check("the middleware's own markdown fetch is not counted twice",
  buildAgentReadEvent(request(`${BASE}/developers/quickstart/index.md`, {accept: 'text/markdown', extra: {[INTERNAL_FETCH_HEADER]: '1'}}), {now: NOW}),
  null);
check('asking for Markdown without getting it is not "negotiated"',
  buildAgentReadEvent(request(`${BASE}/developers/quickstart/index.html`, {ua: 'Claude-User/1.0', accept: 'text/markdown'}), {now: NOW})?.format,
  'html');
check('unknown client that asked for Markdown but got HTML is not logged',
  buildAgentReadEvent(request(`${BASE}/developers/quickstart/`, {ua: 'SomeAgent/0.1', accept: 'text/markdown'}), {now: NOW}),
  null);
check('localized llms.txt is an entry point',
  buildAgentReadEvent(request(`${BASE}/ja/llms-full.txt`, {ua: 'SomeAgent/0.1'}), {now: NOW})?.format,
  'entry');
check('home page Markdown export is counted',
  buildAgentReadEvent(request(`${BASE}/index.md`, {ua: 'SomeAgent/0.1'}), {now: NOW})?.format,
  'md');

// Paths are client input: only public route shapes reach the log
check('an email in the path is not logged',
  buildAgentReadEvent(request(`${BASE}/developers/alice@example.com/index.md`, {ua: 'curl/8.7.1'}), {now: NOW})?.path,
  OTHER_PATH);
check('a percent-encoded email is not logged', publicPath('/developers/alice%40example.com/'), OTHER_PATH);
check('a name shaped like a slug is not logged', publicPath('/developers/john-smith/'), OTHER_PATH);
check('a percent-encoded spelling of a real route is not logged', publicPath('/developers/%71uickstart/'), OTHER_PATH);
check('an unknown root is not logged', publicPath('/wp-admin/setup.php'), OTHER_PATH);
check('an over-long path is not logged', publicPath(`/developers/${'a'.repeat(250)}`), OTHER_PATH);
check('a listed docs route is kept', publicPath('/developers/quickstart/'), '/developers/quickstart/');
check('a listed route without the trailing slash is kept', publicPath('/developers/quickstart'), '/developers/quickstart');
check('a listed route as a Markdown export is kept', publicPath('/developers/quickstart/index.md'), '/developers/quickstart/index.md');
check('a flat Markdown export is kept', publicPath('/developers/quickstart.md'), '/developers/quickstart.md');
check('a stacked index spelling is not a published page', publicPath('/developers/quickstart/index.html/index.md'), OTHER_PATH);
check('a stacked extension is not a published page', publicPath('/developers/quickstart.md.md'), OTHER_PATH);
check('a localized docs route is kept', publicPath('/ko/concepts/glossary/index.md'), '/ko/concepts/glossary/index.md');
check('the cheatsheet is kept', publicPath('/cheatsheet.md'), '/cheatsheet.md');
check('a localized home page is kept', publicPath('/es/'), '/es/');
check('a localized home page export is kept with its locale',
  buildAgentReadEvent(request(`${BASE}/ja/index.md`, {ua: 'SomeAgent/0.1'}), {now: NOW}),
  {evt: 'agent_read', v: 1, day: '2026-11-17', path: '/ja/index.md', format: 'md', locale: 'ja', family: 'unknown', kind: 'unclassified'});
check('a locale-like prefix is not a locale', publicPath('/espanol/concepts/'), OTHER_PATH);
check('a section root written as index/index.md is kept', publicPath('/developers/index/index.md'), '/developers/index/index.md');
check('index/index.md on an ordinary page is not a published page', publicPath('/developers/quickstart/index/index.md'), OTHER_PATH);
check('the route list is not empty', PUBLIC_ROUTES.size > 100, true);

check('POST is never logged',
  buildAgentReadEvent(request(`${BASE}/llms.txt`, {ua: 'GPTBot/1.2', method: 'POST'}), {now: NOW}),
  null);

// Report parsing rejects anything outside the schema
const good = JSON.stringify({evt: 'agent_read', v: 1, day: '2026-11-17', path: '/llms.txt', format: 'entry', locale: 'en', family: 'openai', kind: 'user'});
check('raw event line parses', parseEventLine(good)?.kind, 'user');
check('Vercel log wrapper parses', parseEventLine(JSON.stringify({timestamp: 1, message: good}))?.path, '/llms.txt');
check('extra fields are dropped',
  Object.keys(parseEventLine(JSON.stringify({...JSON.parse(good), ip: '1.2.3.4', ua: 'x'}))),
  ['day', 'path', 'format', 'locale', 'family', 'kind']);
check('unknown kind is rejected', parseEventLine(good.replace('"user"', '"admin"')), null);
check('a family the logger never writes is rejected', parseEventLine(good.replace('"openai"', '"constructor"')), null);
check('a family that is not a string is rejected',
  parseEventLine(JSON.stringify({...JSON.parse(good), family: {toString: 'x'}})),
  null);
check('non-JSON line is rejected', parseEventLine('GET /llms.txt 200'), null);
check('a day that is not a string is rejected',
  parseEventLine(JSON.stringify({...JSON.parse(good), day: ['2026-11-17']})),
  null);
check('a raw path in an old log line is re-filtered',
  parseEventLine(JSON.stringify({...JSON.parse(good), path: '/developers/alice@example.com/'}))?.path,
  OTHER_PATH);

// Aggregation
const events = [
  {day: '2026-11-17', path: '/llms.txt', format: 'entry', locale: 'en', family: 'openai', kind: 'user'},
  {day: '2026-11-17', path: '/llms.txt', format: 'entry', locale: 'en', family: 'anthropic', kind: 'training'},
  {day: '2026-11-16', path: '/developers/quickstart/index.md', format: 'md', locale: 'en', family: 'tool-client', kind: 'tool'},
];
const report = aggregate(events, '2026-11-17T12:00:00Z', 0, true);
check('report window', report.window, {from: '2026-11-16', to: '2026-11-17'});
check('report totals', report.totals.reads, 3);
check('report kinds', report.totals.byKind, {user: 1, training: 1, tool: 1});
check('report top path', report.days[1].topPaths, [{path: '/llms.txt', reads: 2}]);
check('report is labelled an estimate', report.estimate, true);
check('without a build check, no paths are published',
  aggregate(events, '2026-11-17T12:00:00Z').days[1].topPaths,
  []);
check('the other-path bucket is never published',
  aggregate([{...events[0], path: OTHER_PATH}], '2026-11-17T12:00:00Z', 0, true).days[0].topPaths,
  []);

// Unknown paths are dropped when a build directory is given
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-reads-'));
fs.mkdirSync(path.join(tmp, 'developers', 'quickstart'), {recursive: true});
fs.writeFileSync(path.join(tmp, 'developers', 'quickstart', 'index.html'), '');
fs.writeFileSync(path.join(tmp, 'llms.txt'), '');
check('existing page route is kept', pathExistsInBuild(tmp, '/developers/quickstart/'), true);
check('existing entry file is kept', pathExistsInBuild(tmp, '/llms.txt'), true);
check('probe for a missing page is dropped', pathExistsInBuild(tmp, '/wp-admin/'), false);
check('traversal is rejected', pathExistsInBuild(tmp, '/developers/%2e%2e/%2e%2e/etc/passwd'), false);
check('a malformed percent escape is an unknown path', pathExistsInBuild(tmp, '/developers/%ZZ/index.md'), false);

// A missing build directory stops the report instead of writing zero reads
const logFile = path.join(tmp, 'log.jsonl');
const outFile = path.join(tmp, 'out.json');
fs.writeFileSync(logFile, `${good}\n`);
const run = spawnSync(process.execPath, [
  path.join(__dirname, 'agent-reads-report.mjs'),
  '--in', logFile, '--out', outFile, '--build-dir', path.join(tmp, 'missing-build'),
], {encoding: 'utf8'});
check('missing build directory exits with an error', run.status, 2);
check('missing build directory writes no report', fs.existsSync(outFile), false);
const otherLog = path.join(tmp, 'other.jsonl');
fs.writeFileSync(otherLog, `${good}\n${JSON.stringify({...JSON.parse(good), path: OTHER_PATH})}\n`);
// Sitemap check: only pages the live sitemap lists are counted and published
const sitemapRoutes = ['/', '/developers/quickstart/', '/es/concepts/glossary/']
  .concat(Array.from({length: 60}, (_, n) => `/resources/page-${n}/`));
const sitemapXml = `<?xml version="1.0"?><urlset>${sitemapRoutes.map((r) => `<url><loc>https://dev.rootstock.io${r}</loc></url>`).join('')}</urlset>`;
const sitemapKeys = sitemapRouteKeys(sitemapXml);
check('sitemap keys drop the locale and trailing slash', sitemapKeys.has('/concepts/glossary') && sitemapKeys.has('/developers/quickstart'), true);
check('a listed page is published', isPublishedPage(sitemapKeys, '/developers/quickstart/index.md'), true);
check('a page removed from the site is not published', isPublishedPage(sitemapKeys, '/dev-tools/cross-chain-bridges/powpeg/'), false);
check('/(other) is never published', isPublishedPage(sitemapKeys, OTHER_PATH), false);
check('entry files count without a sitemap entry', isPublishedPage(sitemapKeys, '/llms.txt'), true);
const sitemapFile = path.join(tmp, 'sitemap.xml');
fs.writeFileSync(sitemapFile, sitemapXml);
const sitemapLog = path.join(tmp, 'sitemap-log.jsonl');
fs.writeFileSync(sitemapLog, [
  good,
  JSON.stringify({...JSON.parse(good), path: OTHER_PATH}),
  JSON.stringify({...JSON.parse(good), path: '/developers/quickstart/', format: 'html'}),
  JSON.stringify({...JSON.parse(good), path: '/developers/rpc-api/rootstock/methods/', format: 'html'}),
].join('\n') + '\n');
const sitemapOut = path.join(tmp, 'sitemap-out.json');
spawnSync(process.execPath, [path.join(__dirname, 'agent-reads-report.mjs'), '--in', sitemapLog, '--out', sitemapOut, '--sitemap', sitemapFile], {encoding: 'utf8'});
const sitemapReport = JSON.parse(fs.readFileSync(sitemapOut, 'utf8'));
check('sitemap mode counts only live pages', [sitemapReport.totals.reads, sitemapReport.droppedUnknownPaths, sitemapReport.pathsVerified], [2, 2, true]);
fs.rmSync(sitemapOut);
const tinySitemap = path.join(tmp, 'tiny-sitemap.xml');
fs.writeFileSync(tinySitemap, '<html>Service unavailable</html>');
const tinyRun = spawnSync(process.execPath, [path.join(__dirname, 'agent-reads-report.mjs'), '--in', sitemapLog, '--out', sitemapOut, '--sitemap', tinySitemap], {encoding: 'utf8'});
check('an error page instead of a sitemap stops the report', [tinyRun.status, fs.existsSync(sitemapOut)], [2, false]);
const emptyBuild = path.join(tmp, 'empty-build');
fs.mkdirSync(emptyBuild);
check('an empty folder is not a docs build', isDocsBuild(emptyBuild), false);
const emptyRun = spawnSync(process.execPath, [
  path.join(__dirname, 'agent-reads-report.mjs'),
  '--in', logFile, '--out', outFile, '--build-dir', emptyBuild,
], {encoding: 'utf8'});
check('an empty build directory exits with an error', emptyRun.status, 2);
check('an empty build directory writes no report', fs.existsSync(outFile), false);
for (const marker of ['index.html', 'llms.txt', 'sitemap.xml']) fs.writeFileSync(path.join(emptyBuild, marker), '');
check('a check-links build without the Markdown exports is not a docs build', isDocsBuild(emptyBuild), false);
for (const marker of BUILD_MARKERS) fs.writeFileSync(path.join(emptyBuild, marker), '');
check('a folder with every build marker is a docs build', isDocsBuild(emptyBuild), true);

// Option parsing: a flag without a value is an error, never a silent default
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
check('a trailing --build-dir without a value is rejected', throws(() => parseArgs(['--in', 'logs.jsonl', '--build-dir'])), true);
check('a trailing --out without a value is rejected', throws(() => parseArgs(['--in', 'logs.jsonl', '--out'])), true);
check('a flag followed by another flag is rejected', throws(() => parseArgs(['--build-dir', '--in', 'logs.jsonl'])), true);
check('an unknown flag is rejected', throws(() => parseArgs(['--in', 'logs.jsonl', '--outt', 'x.json'])), true);
check('valid options parse', [...parseArgs(['--in', '-', '--build-dir', 'build']).entries()], [['--in', '-'], ['--build-dir', 'build']]);
check('the removed --trust-route-list flag is rejected', throws(() => parseArgs(['--in', '-', '--trust-route-list'])), true);
check('a trailing --sitemap without a value is rejected', throws(() => parseArgs(['--in', 'logs.jsonl', '--sitemap'])), true);
check('a mistyped flag is not taken as a filename', throws(() => parseArgs(['--in', '-', '--out', '--sitmap'])), true);
check('verified paths publish top paths',
  aggregate(events, '2026-11-17T12:00:00Z', 0, true).days[1].topPaths.length > 0,
  true);

// Vercel CLI output: keep only clean agent_read events, follow the cursor
const cliEvent = {evt: 'agent_read', v: 1, day: '2026-11-17', path: '/llms.txt', format: 'entry', locale: 'en', family: 'openai', kind: 'user'};
const cliPage = [
  JSON.stringify({type: 'log', data: {message: JSON.stringify(cliEvent), requestId: 'abc', proxy: {clientIp: '192.0.2.1'}}}),
  JSON.stringify({type: 'log', data: {message: 'unrelated log line'}}),
  JSON.stringify({type: 'request', data: {path: '/llms.txt'}}),
  'not json',
  JSON.stringify({type: 'summary', recordsReturned: 3, pagination: {hasMore: true, next: 'cursor-2'}}),
].join('\n');
const extracted = extractEvents(cliPage);
check('CLI output keeps only agent_read events', extracted.events, [cliEvent]);
check('extracted events feed the report', parseEventLine(JSON.stringify(extracted.events[0]))?.path, '/llms.txt');
check('CLI output drops request metadata', JSON.stringify(extracted.events).includes('192.0.2.1'), false);
check('CLI cursor is followed when there is more', extracted.next, 'cursor-2');
check('CLI log records are counted', extracted.records, 2);
check('token with a trailing line break is trimmed', readToken('tok_abc\n'), 'tok_abc');
check('token with surrounding spaces is trimmed', readToken('  tok_abc \r\n'), 'tok_abc');
check('empty token is refused', throws(() => readToken('  \n')), true);
check('missing token is refused', throws(() => readToken(undefined)), true);
check('token with inner whitespace is refused', throws(() => readToken('tok a')), true);
check('token value is not echoed in the error', (() => { try { readToken('secret value'); } catch (e) { return e.message.includes('secret'); } return true; })(), false);
check('output with no summary line is refused', throws(() => extractEvents(cliPage.split('\n')[0])), true);
check('more pages without a cursor is refused',
  throws(() => extractEvents(JSON.stringify({type: 'summary', pagination: {hasMore: true}}))),
  true);
check('the last page has no cursor',
  extractEvents(JSON.stringify({type: 'summary', pagination: {hasMore: false, next: 'x'}})).next,
  null);
fs.rmSync(tmp, {recursive: true, force: true});

// The middleware wires the kill switch and the internal-fetch header
const middlewareSource = fs.readFileSync(path.join(__dirname, '..', 'middleware.js'), 'utf8');
check('middleware logs after negotiation completes, with its outcome',
  /const response = await negotiateMarkdown\(request\);[^]*?logAgentRead\(request, \{negotiated: response !== undefined\}\);[^]*?return response;/.test(middlewareSource),
  true);
check('localized home pages reach the middleware',
  ['/es', '/es/', '/es/index.md', '/ja', '/ja/', '/ja/index.md', '/ko', '/ko/', '/ko/index.md']
    .every((route) => MIDDLEWARE_MATCHERS.includes(route)),
  true);

// A failed negotiation fetch serves nothing, so it logs nothing
const {default: middleware} = await import('../middleware.js');
const realFetch = globalThis.fetch;
const realLog = console.log;
const logged = [];
console.log = (line) => logged.push(line);
globalThis.fetch = async () => { throw new Error('network down'); };
let threw = false;
try {
  await middleware(request(`${BASE}/developers/quickstart/`, {ua: 'Claude-User/1.0', accept: 'text/markdown'}));
} catch {
  threw = true;
}
globalThis.fetch = async () => new Response('', {status: 404});
await middleware(request(`${BASE}/developers/quickstart/`, {ua: 'Claude-User/1.0', accept: 'text/markdown'}));
globalThis.fetch = realFetch;
console.log = realLog;
check('a failed negotiation fetch is not logged', threw && logged.length === 1, true);
check('an HTML fallback after a 404 Markdown fetch is logged as html', JSON.parse(logged[0] ?? '{}').format, 'html');
check('localized llms files reach the middleware',
  ['/es/llms.txt', '/ja/llms-full.txt', '/index.md', '/cheatsheet.md'].every((route) => MIDDLEWARE_MATCHERS.includes(route)),
  true);
check('middleware marks its own markdown fetch', middlewareSource.includes('[INTERNAL_FETCH_HEADER]'), true);

if (failed) {
  console.error('\nAgent-read logging verification failed.');
  process.exit(1);
}
console.log(`✓ ${passed} agent-read logging checks passed`);
