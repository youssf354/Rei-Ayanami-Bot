const SIGNAL_NOISE_PATTERNS = [
  /^Closing session/i,
  /^Closing open session/i,
  /^Opening session/i,
  /^Removing old closed session/i,
  /^Session already closed/i,
  /^Decrypted message with closed session/i,
  /^Failed to decrypt message with any known session/i,
  /^Session error:/i
]

function installSignalLogFilter() {
  const isNoise = (args) => {
    if (!args.length) return false
    const first = args[0]
    if (typeof first === 'string' && SIGNAL_NOISE_PATTERNS.some((rx) => rx.test(first.trim()))) {
      return true
    }
    if (first && typeof first === 'object' && first.constructor?.name === 'SessionEntry') {
      return true
    }
    return false
  }

  for (const method of ['log', 'info', 'warn', 'error']) {
    const original = console[method].bind(console)
    console[method] = (...args) => {
      if (isNoise(args)) return
      original(...args)
    }
  }
}

installSignalLogFilter()

import EventEmitter from 'node:events'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import chalk from 'chalk'
import pino from 'pino'
import NodeCache from 'node-cache'
import qrcode from 'qrcode-terminal'
import sharp from 'sharp'
import { Boom } from '@hapi/boom'
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore
} from '@whiskeysockets/baileys'

import config from './config.js'
import { createAuthStore, initAuthStore } from './magi/authStore.js'

sharp.cache(false)
sharp.concurrency(1)

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url))
const LOCAL_TMP_DIR = path.resolve(ROOT_DIR, 'tmp')

// توجيه الملفات المؤقتة لمجلد ./tmp على الهارد بدل /tmp اللي على الرام (tmpfs)
try {
  fs.mkdirSync(LOCAL_TMP_DIR, { recursive: true })
  process.env.TMPDIR = LOCAL_TMP_DIR
  process.env.TMP = LOCAL_TMP_DIR
  process.env.TEMP = LOCAL_TMP_DIR
} catch {}

const MAIN_SESSION_ID = 'main'
const MAX_MAIN_RECONNECT_ATTEMPTS = 15
const MAX_CONSECUTIVE_405 = 3
const TEMP_PREFIXES = ['astk_', 'vid_', 'aud_', 'stk_', 'media_', 'sticker_']
const BAILEYS_TEMP_RE = /^(?:video|audio|image|document|sticker|ptt|gif|media)[A-Z0-9_-]{8,}-(?:enc|original)$/i

export const KernelState = Object.freeze({
  COLD: 'COLD',
  BOOTING: 'BOOTING',
  AWAITING_LINK: 'AWAITING_LINK',
  SYNCHRONIZED: 'SYNCHRONIZED',
  RECOVERING: 'RECOVERING',
  MAIN_OFFLINE: 'MAIN_OFFLINE',
  TERMINATED: 'TERMINATED'
})

const palette = Object.freeze({
  ice: chalk.hex('#7DD3FC'),
  steel: chalk.hex('#38BDF8'),
  alert: chalk.hex('#F43F5E'),
  muted: chalk.hex('#64748B'),
  text: chalk.hex('#F8FAFC')
})

const logoPalette = Object.freeze({
  hairLight: chalk.hex('#BAE6FD'),
  hairMid: chalk.hex('#7DD3FC'),
  hairDeep: chalk.hex('#38BDF8'),
  skin: chalk.hex('#FCE7D6'),
  eyeUpper: chalk.hex('#E11D48'),
  eyeIris: chalk.hex('#FB7185'),
  collar: chalk.hex('#64748B'),
  suit: chalk.hex('#F8FAFC'),
  accent: chalk.hex('#F43F5E')
})

function resolvePixelStyle(row, col, ch) {
  if (ch === ' ' || ch === '\u2800') return null
  if (row <= 4) return 'hairLight'
  if (row <= 10) return col < 14 || col > 48 ? 'hairDeep' : 'hairMid'
  if (row === 11) {
    if (col >= 22 && col <= 38 && !(col >= 28 && col <= 31)) return 'skin'
    return col < 15 || col > 47 ? 'hairDeep' : 'hairMid'
  }
  if (row === 12) {
    if ((col >= 23 && col <= 28) || (col >= 32 && col <= 37)) return 'eyeUpper'
    if (col >= 29 && col <= 31) return 'hairMid'
    if (col >= 21 && col <= 41) return 'skin'
    return col < 15 || col > 47 ? 'hairDeep' : 'hairMid'
  }
  if (row === 13) {
    if ((col >= 24 && col <= 27) || (col >= 33 && col <= 37)) return 'eyeIris'
    if (col >= 29 && col <= 31) return 'hairMid'
    if (col >= 21 && col <= 41) return 'skin'
    return col < 15 || col > 47 ? 'hairDeep' : 'hairMid'
  }
  if (row <= 16) {
    if (col >= 20 && col <= 40) return 'skin'
    return col < 16 || col > 46 ? 'hairDeep' : 'hairMid'
  }
  if (row <= 18) {
    if (col >= 23 && col <= 36) return 'skin'
    return 'hairDeep'
  }
  if (row <= 21) {
    if (col >= 24 && col <= 36) return 'skin'
    return 'hairDeep'
  }
  if (row <= 24) {
    if (col >= 25) return 'collar'
    return 'hairDeep'
  }
  if (row >= 26 && row <= 29 && col >= 20 && col <= 29) return 'accent'
  if (col >= 45) return 'collar'
  return 'suit'
}

function colorizeLogo(raw) {
  const lines = raw.replace(/\r/g, '').split('\n')
  return lines.map((line, row) => {
    const chars = Array.from(line)
    let out = ''
    let activeKey = null
    let chunk = ''

    const flush = () => {
      if (!chunk) return
      out += activeKey ? logoPalette[activeKey](chunk) : chunk
      chunk = ''
    }

    for (let col = 0; col < chars.length; col++) {
      const ch = chars[col]
      const key = resolvePixelStyle(row, col, ch)
      if (key !== activeKey) {
        flush()
        activeKey = key
      }
      chunk += ch
    }
    flush()
    return out
  }).join('\n')
}

function readConsoleLine(promptText) {
  if (promptText) console.log(promptText)
  return new Promise((resolve) => {
    process.stdin.resume()
    process.stdin.setEncoding('utf8')
    let buffer = ''

    const onData = (chunk) => {
      buffer += String(chunk)
      while (/[\r\n]/.test(buffer)) {
        const idx = buffer.search(/[\r\n]/)
        const line = buffer.slice(0, idx).trim()
        const sep = buffer[idx] === '\r' && buffer[idx + 1] === '\n' ? 2 : 1
        buffer = buffer.slice(idx + sep)
        if (line.length > 0) {
          process.stdin.off('data', onData)
          process.stdin.pause()
          resolve(line)
          return
        }
      }
    }

    process.stdin.on('data', onData)
  })
}

function normalizePhoneInput(raw) {
  const digits = String(raw || '').replace(/\D/g, '')
  if (/^01[0125]\d{8}$/.test(digits)) {
    return `2${digits}`
  }
  if (digits.length >= 8 && digits.length <= 15) {
    return digits
  }
  return null
}

function probeBinary(cmd, args = ['-version']) {
  return new Promise((resolve) => {
    const proc = spawn(cmd, args, { stdio: 'ignore' })
    proc.once('error', () => resolve(false))
    proc.once('close', (code) => resolve(code !== 127))
  })
}

function formatBytes(bytes) {
  const mb = bytes / (1024 * 1024)
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`
  return `${mb.toFixed(1)} MB`
}

function resolveServerPort(cfg) {
  const candidates = [
    process.env.SERVER_PORT,
    process.env.PORT,
    process.env.ALLOCATION_PORT,
    cfg?.web?.port,
    3000
  ]
  for (const val of candidates) {
    const num = Number(val)
    if (Number.isInteger(num) && num > 0 && num <= 65535) return num
  }
  return 3000
}

export class ReiKernel extends EventEmitter {
  #state = KernelState.COLD
  #socket = null
  #timers = new Set()
  #reconnectTimer = null
  #reconnectAttempts = 0
  #consecutive405 = 0
  #mainHalted = false
  #authPlan = null
  #bootNotified = false
  #subunitsBooted = false
  #waVersion = null

  constructor(cfg) {
    super()
    this.config = cfg
    this.port = resolveServerPort(cfg)
    if (this.config.web) this.config.web.port = this.port
    this.startedAt = Date.now()
    this.services = new Map()
    this.mainAuthStore = null
    this.capabilities = { ffmpeg: false, ffprobe: false }

    this.caches = {
      retry: new NodeCache({ stdTTL: 180, checkperiod: 60, useClones: false }),
      devices: new NodeCache({ stdTTL: 600, checkperiod: 120, useClones: false }),
      groups: new NodeCache({ stdTTL: 600, checkperiod: 120, useClones: false }),
      signal: new NodeCache({ stdTTL: 600, checkperiod: 120, useClones: false }),
      messages: new NodeCache({ stdTTL: 120, checkperiod: 60, useClones: false })
    }

    this.paths = {
      session: path.resolve(ROOT_DIR, cfg.session.mainDir),
      subSessions: path.resolve(ROOT_DIR, cfg.session.subDir),
      backups: path.resolve(ROOT_DIR, cfg.session.backupDir),
      temp: LOCAL_TMP_DIR,
      image: path.resolve(ROOT_DIR, 'image'),
      logo: path.resolve(ROOT_DIR, 'magi', 'logo.txt')
    }
  }

  get state() {
    return this.#state
  }

  get socket() {
    return this.#socket
  }

  #transition(nextState, meta = {}) {
    const prev = this.#state
    this.#state = nextState
    this.emit('state:change', { prev, next: nextState, ...meta })
  }

  #log(level, message) {
    const stamp = new Date().toLocaleTimeString('en-GB', { hour12: false })
    const tag = palette.ice(`[${this.config.bot.unitCode}]`)
    const color = level === 'error' ? palette.alert : level === 'dim' ? palette.muted : palette.text
    console.log(`${palette.muted(stamp)} ${tag} ${color(message)}`)
  }

  #renderHeader() {
    console.clear()
    if (fs.existsSync(this.paths.logo)) {
      try {
        const rawLogo = fs.readFileSync(this.paths.logo, 'utf8')
        if (rawLogo.trim()) {
          console.log(colorizeLogo(rawLogo))
          console.log('')
        }
      } catch {}
    }
    const line = '─'.repeat(58)
    console.log(palette.ice(`┌${line}┐`))
    console.log(
      palette.ice('│') +
      palette.text.bold('   MAGI // UNIT-00 — REI AYANAMI RUNTIME'.padEnd(58)) +
      palette.ice('│')
    )
    console.log(
      palette.ice('│') +
      palette.muted(`   Port: ${this.port} | Locales: ${this.config.languages.supported.join('/')}`.padEnd(58)) +
      palette.ice('│')
    )
    console.log(palette.ice(`└${line}┘\n`))
  }

  async #prepareFilesystem() {
    const dirs = [
      this.paths.session,
      this.paths.subSessions,
      this.paths.backups,
      this.paths.temp,
      this.paths.image
    ]
    await Promise.all(dirs.map((dir) => fsp.mkdir(dir, { recursive: true })))
    this.mainAuthStore = createAuthStore(path.join(this.paths.session, 'main.db'))
  }

  async #detectCapabilities() {
    const [ffmpeg, ffprobe] = await Promise.all([
      probeBinary('ffmpeg'),
      probeBinary('ffprobe')
    ])
    this.capabilities = Object.freeze({ ffmpeg, ffprobe })
    this.#log('dim', `Media tools: ffmpeg=${ffmpeg} | ffprobe=${ffprobe} | port=${this.port}`)
  }

  async #mountSubsystems() {
    const registry = [
      ['database', './magi/database.js', 'initDatabase'],
      ['i18n', './magi/i18n.js', 'initI18n'],
      ['loader', './magi/loader.js', 'initUnits'],
      ['dispatcher', './magi/dispatcher.js', null],
      ['socketExt', './magi/socket.js', null],
      ['subunits', './magi/subunits.js', 'initSubUnits'],
      ['web', './magi/web.js', 'initWebInstaller'],
      ['telegram', './magi/telegram.js', 'initTelegramBot']
    ]

    for (const [key, relPath, bootHook] of registry) {
      const fullPath = path.resolve(ROOT_DIR, relPath)
      if (!fs.existsSync(fullPath)) continue

      try {
        const mod = await import(fullPath)
        if (bootHook && typeof mod[bootHook] === 'function') {
          await mod[bootHook](this)
        }
        this.services.set(key, mod)
        this.#log('dim', `Subsystem mounted: ${key}`)
      } catch (err) {
        this.#log('error', `Subsystem failed (${key}): ${err.message}`)
      }
    }

    if (!this.services.has('subunits')) {
      initAuthStore(path.join(this.paths.subSessions, 'subunits.db'))
    }
  }

  #bootSubUnits() {
    if (this.#subunitsBooted) return
    this.#subunitsBooted = true
    const subunits = this.services.get('subunits')
    if (subunits?.reconnectAll) {
      this.#log('dim', 'Starting SubUnits independently of Main Unit...')
      subunits.reconnectAll(this).catch((err) => {
        this.#log('error', `SubUnits reconnect error: ${err.message}`)
      })
    }
  }

  async #resolveAuthPlan() {
    if (this.mainAuthStore.hasAuthSession(MAIN_SESSION_ID)) {
      return { mode: 'resume', phone: null }
    }

    const argv = process.argv.slice(2)
    const envMode = (process.env.REI_AUTH_MODE || '').toLowerCase()
    const envPhone = process.env.REI_PHONE || argv.find((a) => a.startsWith('--phone='))?.split('=')[1]

    if (argv.includes('--qr') || envMode === 'qr') {
      return { mode: 'qr', phone: null }
    }

    if (argv.includes('--pair') || envMode === 'pair' || envPhone) {
      const phone = await this.#promptValidPhone(envPhone)
      return { mode: 'pair', phone }
    }

    console.log(palette.text('  Select authentication channel:\n'))
    console.log(`   ${palette.steel('1)')} ${palette.text('Pairing Code')} ${palette.muted('(8-digit phone link - Recommended)')}`)
    console.log(`   ${palette.steel('2)')} ${palette.text('QR Code     ')} ${palette.muted('(Terminal scan via WhatsApp camera)')}\n`)

    let selected = ''
    while (selected !== '1' && selected !== '2') {
      selected = await readConsoleLine(palette.ice('  [00] Enter 1 or 2:'))
      if (selected !== '1' && selected !== '2') {
        this.#log('error', 'Invalid choice. Type 1 or 2.')
      }
    }

    if (selected === '2') {
      this.#log('info', 'QR Code mode selected. Initializing session...')
      return { mode: 'qr', phone: null }
    }

    this.#log('info', 'Pairing Code mode selected.')
    const validPhone = await this.#promptValidPhone(null)
    this.#log('info', `Target number accepted (+${validPhone}). Initializing session...`)
    return { mode: 'pair', phone: validPhone }
  }

  async #promptValidPhone(initial) {
    const direct = normalizePhoneInput(initial)
    if (direct) return direct

    let valid = null
    while (!valid) {
      const raw = await readConsoleLine(palette.ice('  [00] Enter phone number (e.g. 010... or 2010...):'))
      valid = normalizePhoneInput(raw)
      if (!valid) {
        this.#log('error', 'Invalid phone format. Include country code or Egyptian 01x number.')
      }
    }
    return valid
  }

  async #snapshotCredentials() {
    try {
      const dbFile = path.join(this.paths.session, 'main.db')
      if (!fs.existsSync(dbFile)) return

      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const target = path.join(this.paths.backups, `snapshot-${stamp}.db`)
      await fsp.copyFile(dbFile, target)

      const files = (await fsp.readdir(this.paths.backups))
        .filter((f) => f.startsWith('snapshot-') && (f.endsWith('.db') || f.endsWith('.json')))
        .sort()

      while (files.length > this.config.session.maxBackups) {
        await fsp.unlink(path.join(this.paths.backups, files.shift())).catch(() => {})
      }
    } catch (err) {
      this.#log('error', `Snapshot failed: ${err.message}`)
    }
  }

  async #sweepTempFiles(force = false) {
    const cutoff = force ? Infinity : Date.now() - 10 * 60 * 1000
    let removed = 0

    // 1) تنظيف مجلد ./tmp المحلي بالكامل (يشمل ملفات البوت وملفات Baileys المؤقتة)
    try {
      const entries = await fsp.readdir(this.paths.temp)
      for (const name of entries) {
        const fp = path.join(this.paths.temp, name)
        const stat = await fsp.stat(fp).catch(() => null)
        if (stat?.isFile() && stat.mtimeMs < cutoff) {
          await fsp.unlink(fp).catch(() => {})
          removed++
        }
      }
    } catch {}

    // 2) تنظيف احتياطي لـ /tmp (في حال كتب أي subprocess أو مكتبة فيه مباشرة)
    const extraTmpDirs = new Set(['/tmp', os.tmpdir()])
    extraTmpDirs.delete(this.paths.temp)

    for (const dir of extraTmpDirs) {
      try {
        const entries = await fsp.readdir(dir)
        for (const name of entries) {
          const isBotTemp = TEMP_PREFIXES.some((p) => name.startsWith(p))
          const isBaileysTemp = BAILEYS_TEMP_RE.test(name)
          if (!isBotTemp && !isBaileysTemp) continue

          const fp = path.join(dir, name)
          const stat = await fsp.stat(fp).catch(() => null)
          if (stat?.isFile() && stat.mtimeMs < cutoff) {
            await fsp.unlink(fp).catch(() => {})
            removed++
          }
        }
      } catch {}
    }

    return removed
  }

  async #runAutoMaintenance(force = false) {
    const beforeMB = Math.round(process.memoryUsage().rss / 1024 / 1024)
    const removed = await this.#sweepTempFiles(force)

    for (const cache of Object.values(this.caches)) {
      try { cache._checkData?.(false) } catch {}
    }

    const subunits = this.services.get('subunits')
    try { subunits?.sweepSubUnitCaches?.() } catch {}

    if (typeof global.gc === 'function') {
      try { global.gc() } catch {}
    }

    const afterMB = Math.round(process.memoryUsage().rss / 1024 / 1024)
    if (removed > 0 || beforeMB - afterMB >= 15) {
      this.#log('dim', `Auto-clean: RAM ${beforeMB}MB -> ${afterMB}MB | tmp removed: ${removed}`)
    }
  }

  #scheduleMaintenance() {
    this.#runAutoMaintenance(true).catch(() => {})

    const backupTimer = setInterval(
      () => this.#snapshotCredentials(),
      this.config.session.backupIntervalMs
    )
    const cleanTimer = setInterval(() => this.#runAutoMaintenance(false), 5 * 60 * 1000)

    this.#timers.add(backupTimer)
    this.#timers.add(cleanTimer)
  }

  async #sendBootReport(sock, selfNumber) {
    if (!this.config.public?.notifySelfOnBoot || this.#bootNotified) return
    if (!selfNumber || selfNumber === 'unknown') return

    this.#bootNotified = true
    const selfJid = `${selfNumber}@s.whatsapp.net`

    try {
      const mem = process.memoryUsage()
      const totalMem = os.totalmem()
      const usedMem = totalMem - os.freemem()
      const cpus = os.cpus() || []
      const cpuModel = (cpus[0]?.model || 'Unknown CPU').replace(/\s+/g, ' ').trim()
      const load1m = os.loadavg?.()[0]?.toFixed(2) ?? '0.00'
      const db = this.services.get('database')
      const i18n = this.services.get('i18n')
      const counts = db?.getCounts?.() || { users: 0, chats: 0 }

      const lidNum = sock.user?.lid?.split(':')[0]?.split('@')[0]
      const selfUser = db?.getUser?.(selfJid)
      const lidUser = lidNum ? db?.getUser?.(`${lidNum}@lid`) : null
      const activeUser = selfUser?.lang ? selfUser : lidUser
      const lang = i18n?.resolveLanguage?.({ user: activeUser }) || this.config.languages?.default || 'ar'
      const isEn = lang === 'en'

      const timeStr = new Date().toLocaleString(isEn ? 'en-US' : 'ar-EG', { hour12: true })
      const channelName = this.config.channel?.name || this.config.bot.name

      const lines = isEn
        ? [
            '✅ *Bot Connected Successfully*',
            '',
            `• *Unit:* ${this.config.bot.name} (UNIT-${this.config.bot.unitCode})`,
            `• *Number:* +${selfNumber}`,
            `• *Web Port:* ${this.port}`,
            `• *Languages:* ${this.config.languages.supported.join(' / ')} (Active: ${lang})`,
            `• *Boot Time:* ${timeStr}`,
            '',
            '📊 *Server Stats:*',
            `• *Bot RAM (RSS):* ${formatBytes(mem.rss)} (Heap: ${formatBytes(mem.heapUsed)})`,
            `• *Server RAM:* ${formatBytes(usedMem)} / ${formatBytes(totalMem)}`,
            `• *CPU:* ${cpus.length} cores — ${cpuModel}`,
            `• *Load (1m):* ${load1m}`,
            `• *OS:* ${os.platform()} ${os.arch()} | Node ${process.version}`,
            `• *Media Tools:* FFmpeg ${this.capabilities.ffmpeg ? '✅' : '❌'}`,
            `• *Database:* ${counts.users} users | ${counts.chats} groups`
          ]
        : [
            '✅ *تم اتصال البوت بنجاح*',
            '',
            `• *الوحدة:* ${this.config.bot.name} (UNIT-${this.config.bot.unitCode})`,
            `• *الرقم:* +${selfNumber}`,
            `• *بورت الموقع:* ${this.port}`,
            `• *اللغات:* ${this.config.languages.supported.join(' / ')} (النشطة: ${lang})`,
            `• *وقت التشغيل:* ${timeStr}`,
            '',
            '📊 *إحصائيات السيرفر:*',
            `• *رام البوت (RSS):* ${formatBytes(mem.rss)} (Heap: ${formatBytes(mem.heapUsed)})`,
            `• *رام السيرفر:* ${formatBytes(usedMem)} / ${formatBytes(totalMem)}`,
            `• *المعالج:* ${cpus.length} نواة — ${cpuModel}`,
            `• *الضغط (Load 1m):* ${load1m}`,
            `• *النظام:* ${os.platform()} ${os.arch()} | Node ${process.version}`,
            `• *أدوات الميديا:* FFmpeg ${this.capabilities.ffmpeg ? '✅' : '❌'}`,
            `• *قاعدة البيانات:* ${counts.users} مستخدم | ${counts.chats} جروب`
          ]

      if (this.config.channel?.enabled && this.config.channel?.jid) {
        lines.push(
          '',
          isEn ? `📢 *Bot Channel:* ${channelName}` : `📢 *قناة البوت:* ${channelName}`
        )
        if (this.config.channel.url) {
          lines.push(`🔗 ${this.config.channel.url}`)
        }
      }

      const caption = lines.join('\n')
      const rawImg = this.config.appearance?.bootImage || this.config.appearance?.replyCard?.thumbnail || './image/text.png'
      const resolvedImg = /^https?:\/\//i.test(rawImg) ? rawImg : path.resolve(ROOT_DIR, rawImg)
      const hasImage = /^https?:\/\//i.test(resolvedImg) || fs.existsSync(resolvedImg)

      if (hasImage) {
        await sock.sendMessage(selfJid, {
          image: { url: resolvedImg },
          caption
        })
      } else {
        await sock.sendMessage(selfJid, { text: caption })
      }
    } catch (err) {
      this.#log('error', `Boot report failed: ${err.message}`)
    }
  }

  #detachMainSocket() {
    if (this.#reconnectTimer) {
      clearTimeout(this.#reconnectTimer)
      this.#timers.delete(this.#reconnectTimer)
      this.#reconnectTimer = null
    }

    const oldSock = this.#socket
    this.#socket = null

    if (oldSock) {
      try { oldSock.ev?.removeAllListeners?.() } catch {}
      try { oldSock.ws?.close?.() } catch {}
    }
  }

  #haltMainUnit({ reason, code, detail, clearSession = false }) {
    if (this.#mainHalted) return
    this.#mainHalted = true
    this.#detachMainSocket()

    if (clearSession) {
      try { this.mainAuthStore.deleteAuthSession(MAIN_SESSION_ID) } catch {}
    }

    this.#transition(KernelState.MAIN_OFFLINE, { reason, code })

    const line = '─'.repeat(58)
    console.log('')
    console.log(palette.alert(`┌${line}┐`))
    console.log(
      palette.alert('│') +
      palette.alert.bold(`  MAIN UNIT STOPPED — ${reason}`.slice(0, 58).padEnd(58)) +
      palette.alert('│')
    )
    console.log(
      palette.alert('│') +
      palette.text(`  Status: ${code ?? 'unknown'} | Main session cleared: ${clearSession ? 'YES' : 'NO'}`.slice(0, 58).padEnd(58)) +
      palette.alert('│')
    )
    if (detail) {
      console.log(
        palette.alert('│') +
        palette.muted(`  ${detail}`.slice(0, 58).padEnd(58)) +
        palette.alert('│')
      )
    }
    console.log(
      palette.alert('│') +
      palette.ice('  SubUnits, Web & Server remain ONLINE (zero log spam).'.padEnd(58)) +
      palette.alert('│')
    )
    console.log(
      palette.alert('│') +
      palette.muted('  Restart when ready to link a new main number.'.padEnd(58)) +
      palette.alert('│')
    )
    console.log(palette.alert(`└${line}┘\n`))
  }

  async #openSocket() {
    if (this.#state === KernelState.TERMINATED || this.#mainHalted) return

    this.#detachMainSocket()

    const { state, saveCreds } = await this.mainAuthStore.useSQLiteAuthState(MAIN_SESSION_ID)
    if (!this.#waVersion) {
      const { version } = await fetchLatestBaileysVersion()
      this.#waVersion = version
    }
    const version = this.#waVersion
    const isPairing = this.#authPlan.mode === 'pair'

    const sock = makeWASocket({
      version,
      logger: pino({ level: 'silent' }),
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'fatal' }), this.caches.signal)
      },
      browser: Browsers.windows('Chrome'),
      markOnlineOnConnect: this.config.public.markOnlineOnConnect,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      generateHighQualityLinkPreview: false,
      shouldIgnoreJid: (jid) => jid === 'status@broadcast',
      msgRetryCounterCache: this.caches.retry,
      userDevicesCache: this.caches.devices,
      defaultQueryTimeoutMs: 60_000,
      connectTimeoutMs: 60_000,
      keepAliveIntervalMs: 30_000,
      cachedGroupMetadata: async (jid) => this.caches.groups.get(jid),
      getMessage: async (key) => {
        if (!key?.id) return undefined
        return this.caches.messages.get(key.id) || undefined
      }
    })

    const socketExt = this.services.get('socketExt')
    if (socketExt?.attachSocketHelpers) {
      socketExt.attachSocketHelpers(sock, this)
    }

    this.#socket = sock
    this.#wireSocketEvents(sock, saveCreds)

    if (isPairing && !sock.authState.creds.registered && this.#authPlan.phone) {
      this.#transition(KernelState.AWAITING_LINK, { mode: 'pair' })
      this.#requestPairCode(sock, this.#authPlan.phone)
    }
  }

  #requestPairCode(sock, phone) {
    const timer = setTimeout(async () => {
      this.#timers.delete(timer)
      if (
        this.#state === KernelState.TERMINATED ||
        this.#mainHalted ||
        sock !== this.#socket ||
        sock.authState.creds.registered
      ) return

      try {
        this.#log('info', `Requesting 8-digit pairing code for +${phone}...`)
        const custom = this.config.bot.customPairingCode
        let code

        try {
          code = custom && /^[A-Z0-9]{8}$/i.test(custom)
            ? await sock.requestPairingCode(phone, custom)
            : await sock.requestPairingCode(phone)
        } catch {
          code = await sock.requestPairingCode(phone)
        }

        const display = code?.match(/.{1,4}/g)?.join('-') || code
        console.log('')
        console.log(palette.ice('  ┌──────────────────────────────┐'))
        console.log(palette.ice('  │') + palette.text.bold(`    PAIRING CODE: ${display}    `) + palette.ice('│'))
        console.log(palette.ice('  └──────────────────────────────┘'))
        console.log(palette.muted('  WhatsApp -> Linked Devices -> Link a Device -> Link with phone number\n'))
      } catch (err) {
        this.#log('error', `Pairing code error: ${err.message}`)
      }
    }, 2500)

    this.#timers.add(timer)
  }

  #wireSocketEvents(sock, saveCreds) {
    sock.ev.on('creds.update', saveCreds)

    sock.ev.on('connection.update', (update) => this.#onConnectionUpdate(sock, update))

    sock.ev.on('groups.update', async (updates) => {
      for (const item of updates) {
        if (item?.id) this.caches.groups.del(item.id)
      }
      const dispatcher = this.services.get('dispatcher')
      if (dispatcher?.onGroupsUpdate) {
        await dispatcher.onGroupsUpdate(this, updates).catch(() => {})
      }
    })

    sock.ev.on('group-participants.update', async (event) => {
      if (event?.id) this.caches.groups.del(event.id)
      const dispatcher = this.services.get('dispatcher')
      if (dispatcher?.onParticipantsUpdate) {
        await dispatcher.onParticipantsUpdate(this, event).catch(() => {})
      }
    })

    if (this.config.public.rejectCalls) {
      sock.ev.on('call', async (calls) => {
        for (const call of calls) {
          if (call.status === 'offer') {
            await sock.rejectCall(call.id, call.from).catch(() => {})
          }
        }
      })
    }

    sock.ev.on('messages.upsert', async (packet) => {
      if (packet.type !== 'notify') return
      if (Array.isArray(packet.messages)) {
        for (const m of packet.messages) {
          if (m?.key?.id && m?.message) {
            this.caches.messages.set(m.key.id, m.message)
          }
        }
      }
      const dispatcher = this.services.get('dispatcher')

      if (dispatcher?.dispatch) {
        await dispatcher.dispatch(this, packet).catch((err) => {
          this.#log('error', `Dispatch failure: ${err.message}`)
        })
      } else {
        const msg = packet.messages?.[0]
        if (!msg || msg.key.fromMe) return
        const body = msg.message?.conversation || msg.message?.extendedTextMessage?.text || ''
        if (body) this.#log('dim', `${msg.pushName || msg.key.remoteJid}: ${body}`)
      }
    })

    sock.ev.on('messages.update', async (updates) => {
      const dispatcher = this.services.get('dispatcher')
      if (!dispatcher?.dispatch || !Array.isArray(updates) || !updates.length) return

      const syntheticMessages = []
      for (const item of updates) {
        const editedMsg =
          item?.update?.message?.editedMessage?.message?.protocolMessage?.editedMessage ||
          item?.update?.message?.protocolMessage?.editedMessage ||
          item?.update?.message?.editedMessage?.message ||
          item?.update?.message
        if (!item?.key?.id || !editedMsg) continue

        this.caches.messages.set(item.key.id, editedMsg)
        syntheticMessages.push({
          key: item.key,
          message: {
            protocolMessage: {
              type: 14,
              key: item.key,
              editedMessage: editedMsg
            }
          },
          messageTimestamp: Math.floor(Date.now() / 1000)
        })
      }

      if (syntheticMessages.length) {
        await dispatcher.dispatch(this, { type: 'notify', messages: syntheticMessages }).catch((err) => {
          this.#log('error', `Edit dispatch failure: ${err.message}`)
        })
      }
    })
  }

  async #onConnectionUpdate(sock, { connection, lastDisconnect, qr }) {
    // تجاهل أي إيفنت متأخر من سوكيت قديم تم فصله
    if (sock !== this.#socket || this.#state === KernelState.TERMINATED || this.#mainHalted) return

    if (qr && this.#authPlan?.mode === 'qr') {
      this.#transition(KernelState.AWAITING_LINK, { mode: 'qr' })
      this.#log('info', 'Scan the QR code below via WhatsApp Linked Devices:')
      console.log('')
      qrcode.generate(qr, { small: true })
    }

    if (connection === 'open') {
      this.#reconnectAttempts = 0
      this.#consecutive405 = 0
      this.#authPlan = { mode: 'resume', phone: null }
      this.#transition(KernelState.SYNCHRONIZED)

      const selfNumber = this.#socket?.user?.id?.split(':')[0] || 'unknown'
      if (this.#socket?.user && selfNumber !== 'unknown') {
        this.#socket.user.jid = `${selfNumber}@s.whatsapp.net`
      }

      this.#log('info', `Synchronization complete — ${this.config.bot.name} online (+${selfNumber})`)
      await this.#snapshotCredentials()
      await this.#sendBootReport(this.#socket, selfNumber)
      this.#bootSubUnits()
      this.emit('ready', this.#socket)
    }

    if (connection === 'close') {
      const code = new Boom(lastDisconnect?.error)?.output?.statusCode

      // 1) حالات الإيقاف النهائي — طباعة مرة واحدة بدون قفل السيرفر أو التأثير على البوتات الفرعية
      if (code === DisconnectReason.loggedOut) {
        this.#haltMainUnit({
          reason: 'LOGGED OUT',
          code,
          detail: 'Main number logged out or unlinked from phone.',
          clearSession: true
        })
        return
      }

      if (code === (DisconnectReason.forbidden ?? 403)) {
        this.#haltMainUnit({
          reason: 'BANNED / FORBIDDEN',
          code,
          detail: 'WhatsApp rejected or restricted this account.',
          clearSession: false
        })
        return
      }

      if (code === DisconnectReason.badSession) {
        this.#haltMainUnit({
          reason: 'BAD SESSION',
          code,
          detail: 'Corrupted main session cleared automatically.',
          clearSession: true
        })
        return
      }

      if (code === DisconnectReason.connectionReplaced) {
        this.#haltMainUnit({
          reason: 'CONNECTION REPLACED',
          code,
          detail: 'Main session opened elsewhere — paused to prevent loop.',
          clearSession: false
        })
        return
      }

      if (code === DisconnectReason.multideviceMismatch) {
        this.#haltMainUnit({
          reason: 'MULTIDEVICE MISMATCH',
          code,
          detail: 'Device sync mismatch — main session cleared.',
          clearSession: true
        })
        return
      }

      if (code === 405) {
        this.#consecutive405 += 1
        if (this.#consecutive405 >= MAX_CONSECUTIVE_405) {
          this.#haltMainUnit({
            reason: 'CONNECTION REJECTED (405)',
            code,
            detail: 'Repeated 405 rejections — paused to prevent spam.',
            clearSession: false
          })
          return
        }
      } else {
        this.#consecutive405 = 0
      }

      // 2) فصل مؤقت (نت / ريستارت واتساب) — محاولة إعادة اتصال بسقف محدد
      this.#reconnectAttempts += 1
      if (this.#reconnectAttempts > MAX_MAIN_RECONNECT_ATTEMPTS) {
        this.#haltMainUnit({
          reason: 'MAX RETRIES REACHED',
          code,
          detail: `Failed ${MAX_MAIN_RECONNECT_ATTEMPTS} consecutive times — paused cleanly.`,
          clearSession: false
        })
        return
      }

      const waitMs = Math.min(60_000, 1500 * Math.pow(2, this.#reconnectAttempts - 1))
      this.#transition(KernelState.RECOVERING, { code, waitMs })
      this.#log(
        'error',
        `Link dropped (status: ${code ?? 'unknown'}). Re-syncing in ${(waitMs / 1000).toFixed(1)}s (${this.#reconnectAttempts}/${MAX_MAIN_RECONNECT_ATTEMPTS})...`
      )

      if (this.#reconnectTimer) {
        clearTimeout(this.#reconnectTimer)
        this.#timers.delete(this.#reconnectTimer)
      }

      const timer = setTimeout(() => {
        this.#timers.delete(timer)
        if (this.#reconnectTimer === timer) this.#reconnectTimer = null
        this.#openSocket().catch((err) => this.#log('error', `Recovery failed: ${err.message}`))
      }, waitMs)

      this.#reconnectTimer = timer
      this.#timers.add(timer)
    }
  }

  async ignite() {
    if (this.#state !== KernelState.COLD) return
    this.#transition(KernelState.BOOTING)
    this.#renderHeader()

    await this.#prepareFilesystem()
    await this.#detectCapabilities()
    await this.#mountSubsystems()
    this.#scheduleMaintenance()
    this.#bootSubUnits()
    this.#authPlan = await this.#resolveAuthPlan()
    await this.#openSocket()
  }

  async terminate(signal = 'MANUAL', exitCode = 0) {
    if (this.#state === KernelState.TERMINATED) return
    this.#transition(KernelState.TERMINATED, { signal })
    this.#log('dim', `Shutting down kernel (${signal})...`)

    this.#detachMainSocket()
    for (const timer of this.#timers) clearTimeout(timer)
    this.#timers.clear()

    try {
      this.services.get('web')?.closeWebInstaller?.()
      this.services.get('telegram')?.stopTelegramBot?.()
      const db = this.services.get('database')
      if (db?.flushDatabase) await db.flushDatabase()
      await this.#snapshotCredentials()
      this.mainAuthStore?.close?.()
      Object.values(this.caches).forEach((c) => c.close?.())
    } catch {}

    process.exit(exitCode)
  }
}

const kernel = new ReiKernel(config)

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => kernel.terminate(sig, 0))
}
process.on('uncaughtException', (err) => console.error(palette.alert('[Kernel Exception]'), err))
process.on('unhandledRejection', (err) => console.error(palette.alert('[Kernel Rejection]'), err))

kernel.ignite().catch((err) => {
  console.error(palette.alert('[Fatal Boot Error]'), err)
  process.exit(1)
})