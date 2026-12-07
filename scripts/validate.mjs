#!/usr/bin/env node
/**
 * Package validation for dsh-video-analyzer. Checks the manifest, display
 * resources, browser module contract, and Host JavaScript syntax before a
 * bundle install or publish.
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const failures = []
const notes = []

function fail(message) {
  failures.push(message)
}

function readText(relative) {
  return fs.readFileSync(path.join(root, relative), 'utf8')
}

function exists(relative) {
  return fs.existsSync(path.join(root, relative))
}

const manifest = JSON.parse(readText('package.json'))
if (manifest.name !== 'dsh-video-analyzer') fail('package name must be dsh-video-analyzer')
if (manifest.author?.name !== 'Zmang-Tech') fail('author.name must be Zmang-Tech')
if (!manifest.dsh?.bundle?.patch) fail('dsh.bundle.patch is missing')
if (!manifest.dsh?.client?.platform) fail('dsh.client.platform is missing')
if (manifest.dsh.client.platform !== 'web') fail('dsh.client.platform must be web')
for (const dependency of ['@ffmpeg-installer/ffmpeg', '@ffprobe-installer/ffprobe']) {
  if (!manifest.dependencies?.[dependency]) fail(`missing dependency ${dependency}`)
}
if (manifest.exports?.['.'] !== './index.js') fail('exports["."] must be ./index.js')
if (manifest.exports?.['./client'] !== './client.mjs') fail('exports["./client"] must be ./client.mjs')
if (!String(manifest.icon ?? '').startsWith('./')) fail('top-level icon must be a package-relative path')
if (manifest.files?.includes('docs') !== true) fail('files must include docs')
if (!exists('NOTICE')) fail('missing NOTICE (FFmpeg attribution)')
if (manifest.files?.includes('NOTICE') !== true) fail('files must include NOTICE')

const patch = readText('cordis.patch.yml')
if (!/id:\s*video-analyzer/.test(patch)) fail('cordis.patch.yml does not insert video-analyzer')
if (!/name:\s*dsh-video-analyzer/.test(patch)) fail('cordis.patch.yml does not name dsh-video-analyzer')

for (const localeName of ['en', 'zh']) {
  const file = `locale/${localeName}.json`
  if (!exists(file)) {
    fail(`missing ${file}`)
    continue
  }
  let document
  try {
    document = JSON.parse(readText(file))
  } catch (error) {
    fail(`${file} is not valid JSON: ${error.message}`)
    continue
  }
  for (const key of ['title', 'description', 'detail']) {
    if (typeof document.meta?.[key] !== 'string' || document.meta[key].trim().length === 0) {
      fail(`${file} meta.${key} is empty`)
    }
  }
  if (document.meta?.detail !== undefined) {
    const detail = document.meta.detail
    if (!detail.endsWith('.md') && !detail.endsWith('.markdown')) fail(`${file} meta.detail is not Markdown`)
    if (!exists(detail)) fail(`${file} meta.detail points at a missing file: ${detail}`)
    else {
      const lines = readText(detail).trim().split(/\r?\n/)
      if (lines.length !== 1 || !/^!\[[^\]]+\]\([^)]+\)$/.test(lines[0])) {
        fail(`${detail} must contain exactly one Markdown image line`)
      }
    }
  }
}

if (exists('icon.svg')) {
  const icon = readText('icon.svg')
  const size = fs.statSync(path.join(root, 'icon.svg')).size
  if (size > 256 * 1024) fail(`icon.svg exceeds 256 KiB (${size} bytes)`)
  if (!/^<svg[\s>]/i.test(icon.trim())) fail('icon.svg does not start with an svg element')
  if (/<script[\s>]/i.test(icon)) fail('icon.svg contains a script')
} else {
  fail('missing icon.svg')
}

for (const preview of ['docs/preview.svg']) {
  if (!exists(preview)) {
    fail(`missing ${preview}`)
    continue
  }
  const svg = readText(preview)
  if (!/^<svg[\s>]/i.test(svg.trim())) fail(`${preview} is not an SVG document`)
  if (!/width="640"/.test(svg) || !/height="300"/.test(svg)) fail(`${preview} must be 640x300`)
  for (const forbidden of ['<script', '<foreignObject', '<text', 'onload=', 'onclick=', '<style']) {
    if (svg.toLowerCase().includes(forbidden.toLowerCase())) fail(`${preview} contains forbidden ${forbidden}`)
  }
  if (fs.statSync(path.join(root, preview)).size > 1024 * 1024) fail(`${preview} exceeds 1 MiB`)
}

if (!exists('client.mjs')) {
  fail('missing client.mjs (the browser bundle)')
} else {
  const client = readText('client.mjs')
  if (!client.includes("id: 'dsh-video-analyzer'")) fail("client.mjs loader id is not 'dsh-video-analyzer'")
  if (!client.includes("id: PANEL_ID") && !client.includes("id: 'video-analyzer'")) fail('client.mjs does not register the video-analyzer panel id')
  if (!client.includes("sidebar.panellist")) fail('client.mjs does not register a sidebar entry')
  if (!client.includes("name: 'main'")) fail('client.mjs does not register the main panel')
  if (client.includes('@deepseek-ai/')) fail('client.mjs must not import DSH client packages')
  if (client.includes('react-dom')) fail('client.mjs must not import react-dom')
  if (/document\.body\s*=/.test(client)) fail('client.mjs must not replace document.body')
  if (client.length < 20_000) notes.push('client.mjs is unusually small for the specified workspace')
}

/** Check every shipped JavaScript file parses. */
const jsFiles = []
const walk = directory => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.tmp-tests') continue
    const target = path.join(directory, entry.name)
    if (entry.isDirectory()) walk(target)
    else if (/\.(?:js|mjs)$/.test(entry.name)) jsFiles.push(target)
  }
}
walk(root)
for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' })
  if (result.status !== 0) fail(`syntax error in ${path.relative(root, file)}: ${result.stderr.trim()}`)
}

if (failures.length > 0) {
  console.error(`dsh-video-analyzer validation failed (${failures.length}):`)
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
for (const note of notes) console.warn(`note: ${note}`)
console.log(`dsh-video-analyzer validation OK (${jsFiles.length} JS files, ${manifest.dependencies ? Object.keys(manifest.dependencies).length : 0} deps)`)
