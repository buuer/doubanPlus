import { copyFileSync, cpSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as esbuild from 'esbuild'
import { createManifest } from './manifest.mjs'

const ROOT_DIR = process.cwd()
const DIST_DIR = resolve(ROOT_DIR, 'dist')
const ASSETS_IMAGES_DIR = resolve(ROOT_DIR, 'assets/images')
const POPUP_HTML_SRC = resolve(ROOT_DIR, 'src/popup/index.html')

const VALID_TARGETS = /** @type {const} */ (['chrome', 'firefox'])

function parseArgs(argv) {
  let targetArg = 'all'
  let watch = false

  for (const arg of argv) {
    if (arg.startsWith('--target=')) {
      targetArg = arg.slice('--target='.length)
    } else if (arg === '--watch') {
      watch = true
    }
  }

  const targets =
    targetArg === 'all'
      ? [...VALID_TARGETS]
      : VALID_TARGETS.includes(targetArg)
        ? [targetArg]
        : null

  if (!targets) {
    throw new Error(`Invalid --target value "${targetArg}". Expected chrome, firefox, or all.`)
  }

  return { targets, watch }
}

/**
 * @param {'chrome' | 'firefox'} target
 */
function prepareStaticFiles(target) {
  const outDir = resolve(DIST_DIR, target)
  rmSync(outDir, { recursive: true, force: true })
  mkdirSync(resolve(outDir, 'images'), { recursive: true })
  cpSync(ASSETS_IMAGES_DIR, resolve(outDir, 'images'), { recursive: true })
  copyFileSync(POPUP_HTML_SRC, resolve(outDir, 'popup.html'))

  const manifest = createManifest(target)
  writeFileSync(resolve(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  return outDir
}

/**
 * @param {'chrome' | 'firefox'} target
 * @param {string} outDir
 * @param {boolean} watch
 */
function createBuildOptions(target, outDir, watch) {
  return {
    entryPoints: {
      content: resolve(ROOT_DIR, 'src/content/index.ts'),
      background: resolve(ROOT_DIR, 'src/background/index.ts'),
      popup: resolve(ROOT_DIR, 'src/popup/index.ts'),
    },
    outdir: outDir,
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: target === 'firefox' ? ['firefox140'] : ['chrome109'],
    minify: !watch,
    sourcemap: watch ? 'inline' : false,
    legalComments: 'none',
    charset: 'utf8',
    logLevel: 'info',
  }
}

function printSummary(target, outDir) {
  const contentKb = (statSync(resolve(outDir, 'content.js')).size / 1024).toFixed(2)
  const bgKb = (statSync(resolve(outDir, 'background.js')).size / 1024).toFixed(2)
  const popupKb = (statSync(resolve(outDir, 'popup.js')).size / 1024).toFixed(2)
  console.log(
    `[build:${target}] content.js ${contentKb} KB | background.js ${bgKb} KB | popup.js ${popupKb} KB`
  )
}

async function main() {
  const { targets, watch } = parseArgs(process.argv.slice(2))

  if (watch) {
    const contexts = []
    for (const target of targets) {
      const outDir = prepareStaticFiles(target)
      const ctx = await esbuild.context(createBuildOptions(target, outDir, true))
      await ctx.watch()
      contexts.push(ctx)
      console.log(`[watch:${target}] Watching for changes...`)
    }
    return
  }

  for (const target of targets) {
    const outDir = prepareStaticFiles(target)
    await esbuild.build(createBuildOptions(target, outDir, false))
    printSummary(target, outDir)
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
