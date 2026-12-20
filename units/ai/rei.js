import fs from 'node:fs'
import path from 'node:path'
import axios from 'axios'

const API_URL = 'https://2b.exrproto.com/api/rei/public'
const API_KEY = 'free_bot_2026'

const DATA_FILE = path.resolve(process.cwd(), 'data', 'rei-auto.json')
const AUTO_COOLDOWN_MS = 4000

const attachedSockets = new WeakSet()
const autoCooldowns = new Map()
const inFlight = new Set()

// ═══════════════════════════════════════════════════════════════
// حفظ وقراءة الجروبات المفعّل فيها الرد التلقائي
// ═══════════════════════════════════════════════════════════════

function loadEnabledGroups() {
  try {
    if (!fs.existsSync(DATA_FILE)) return new Set()
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch {
    return new Set()
  }
}

const enabledGroups = loadEnabledGroups()

function saveEnabledGroups() {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true })
    fs.writeFileSync(DATA_FILE, JSON.stringify([...enabledGroups], null, 2), 'utf8')
  } catch (err) {
    console.error('[Rei Auto] Failed to save state:', err?.message || err)
  }
}

// ═══════════════════════════════════════════════════════════════
// أدوات مساعدة (JID / Admin / Owner / Message Unwrap)
// ═══════════════════════════════════════════════════════════════

function extractDigits(jid = '') {
  return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '')
}

function unwrapMessage(message) {
  let msg = message
  while (msg) {
    if (msg.ephemeralMessage?.message) msg = msg.ephemeralMessage.message
    else if (msg.viewOnceMessage?.message) msg = msg.viewOnceMessage.message
    else if (msg.viewOnceMessageV2?.message) msg = msg.viewOnceMessageV2.message
    else if (msg.documentWithCaptionMessage?.message) msg = msg.documentWithCaptionMessage.message
    else break
  }
  return msg || {}
}

function extractTextAndContext(raw) {
  const m = unwrapMessage(raw?.message)
  if (m.extendedTextMessage) {
    return {
      text: String(m.extendedTextMessage.text || '').trim(),
      contextInfo: m.extendedTextMessage.contextInfo || null
    }
  }
  if (m.conversation) {
    return {
      text: String(m.conversation || '').trim(),
      contextInfo: null
    }
  }
  return { text: '', contextInfo: null }
}

function isBotJid(participant, sock) {
  if (!participant || !sock?.user) return false
  const pDigits = extractDigits(participant)
  if (!pDigits) return false

  const botIds = [sock.user.id, sock.user.lid, sock.user.jid].filter(Boolean)
  return botIds.some((id) => extractDigits(id) === pDigits)
}

function isSenderOwner(sender, config) {
  const digits = extractDigits(sender)
  if (!digits) return false

  const rawOwners = [
    config?.owner?.number,
    config?.owner?.jid,
    config?.owner?.lid,
    ...(Array.isArray(config?.owner?.numbers) ? config.owner.numbers : []),
    ...(Array.isArray(config?.owners) ? config.owners : []),
    ...(Array.isArray(config?.owner) ? config.owner : []),
    typeof config?.owner === 'string' ? config.owner : null,
    config?.ownerNumber
  ].filter(Boolean)

  return rawOwners.some((o) => {
    if (typeof o === 'string' || typeof o === 'number') {
      return extractDigits(String(o)) === digits
    }
    if (o && typeof o === 'object') {
      return [o.number, o.jid, o.lid, o.id].some((v) => v && extractDigits(String(v)) === digits)
    }
    return false
  })
}

function getPrefixes(config) {
  const raw = config?.bot?.prefix ?? config?.prefix ?? ['.', '!', '/', '#']
  if (Array.isArray(raw)) return raw.filter(Boolean).map(String)
  if (typeof raw === 'string' && raw) return [raw]
  return ['.', '!', '/', '#']
}

async function isGroupAdmin(ctx) {
  if (ctx.isOwner) return true
  if (ctx.isAdmin === true || ctx.isGroupAdmin === true) return true
  try {
    const meta = ctx.msg?.groupMetadata || (await ctx.sock.groupMetadata(ctx.chat))
    const participants = meta?.participants || []
    const senderDigits = extractDigits(ctx.sender)
    const match = participants.find((p) => {
      const ids = [p.id, p.jid, p.lid].filter(Boolean)
      return ids.some((id) => extractDigits(id) === senderDigits)
    })
    return Boolean(match && (match.admin === 'admin' || match.admin === 'superadmin'))
  } catch {
    return false
  }
}

async function reactSafe(sock, chat, key, emoji) {
  try {
    if (sock && chat && key) {
      await sock.sendMessage(chat, { react: { text: emoji, key } })
    }
  } catch {}
}

async function requestRei({ message, sessionKey, isOwner, ownerName, senderName, botName }) {
  const { data } = await axios.post(
    API_URL,
    {
      message,
      key: sessionKey,
      isOwner: Boolean(isOwner),
      ownerName,
      senderName,
      botName
    },
    {
      timeout: 35_000,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': API_KEY
      }
    }
  )

  if (!data?.status || !data?.result) {
    throw new Error(data?.error || 'Empty API response')
  }
  return data.result
}

// ═══════════════════════════════════════════════════════════════
// مستمع الرد التلقائي عند الريبلاي على رسائل البوت
// ═══════════════════════════════════════════════════════════════

export function attachReiAutoReply(sock, config = {}) {
  if (!sock?.ev || attachedSockets.has(sock)) return
  attachedSockets.add(sock)

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify' || !Array.isArray(messages)) return

    for (const raw of messages) {
      try {
        if (!raw?.message || !raw.key) continue
        if (raw.key.fromMe) continue

        const chat = raw.key.remoteJid || ''
        if (!chat || chat === 'status@broadcast' || !chat.endsWith('@g.us')) continue
        if (!enabledGroups.has(chat)) continue

        const { text, contextInfo } = extractTextAndContext(raw)
        if (!text || !contextInfo?.stanzaId || !contextInfo?.participant) continue

        // نتأكد إن الريبلاي على رسالة من البوت نفسه
        if (!isBotJid(contextInfo.participant, sock)) continue

        // تجاهل الرسائل اللي تبدأ ببادئة أمر عشان ما نتعارضش مع باقي الأوامر
        const prefixes = getPrefixes(config)
        if (prefixes.some((p) => text.startsWith(p))) continue

        const sender = raw.key.participant || chat
        const lockKey = `${chat}:${sender}`
        const now = Date.now()
        const last = autoCooldowns.get(lockKey) || 0

        if (now - last < AUTO_COOLDOWN_MS || inFlight.has(lockKey)) continue
        autoCooldowns.set(lockKey, now)
        inFlight.add(lockKey)

        if (autoCooldowns.size > 500) {
          const oldest = autoCooldowns.keys().next().value
          if (oldest) autoCooldowns.delete(oldest)
        }

        try {
          const isOwner = isSenderOwner(sender, config)
          const senderName = raw.pushName || ''
          const configOwnerName = config?.owner?.name || config?.bot?.ownerName || ''
          const botName = config?.bot?.name || 'راي'
          const botId = extractDigits(sock.user?.id || botName) || 'rei'

          await sock.sendPresenceUpdate('composing', chat).catch(() => {})

          const reply = await requestRei({
            message: text,
            sessionKey: `${botId}:${chat}:${sender}`,
            isOwner,
            ownerName: configOwnerName || (isOwner ? senderName : ''),
            senderName,
            botName
          })

          await sock.sendMessage(chat, { text: reply }, { quoted: raw })
        } catch (err) {
          console.error('[Rei Auto] Reply error:', err?.message || err)
        } finally {
          inFlight.delete(lockKey)
        }
      } catch (err) {
        console.error('[Rei Auto] Upsert error:', err?.message || err)
      }
    }
  })
}

// ═══════════════════════════════════════════════════════════════
// أمر البوت الأساسي + أوامر التحكم للمشرفين
// ═══════════════════════════════════════════════════════════════

export default {
  id: 'ai.rei',
  category: 'ai',
  description: {
    ar: 'الدردشة مع شخصية راي + تشغيل/إيقاف الرد التلقائي للمشرفين',
    en: 'Chat with Rei AI + enable/disable auto-reply for group admins'
  },
  triggers: {
    ar: ['راي', 'ري'],
    en: ['rei', 'rey']
  },
  messages: {
    ar: {
      help: [
        '✨ *راي (Rei)*',
        '',
        '• *الدردشة:* `{prefix}{cmd} <رسالتك>`',
        '• *مسح الذاكرة:* `{prefix}{cmd} مسح`',
        '• *الرد التلقائي (للمشرفين):*',
        '  ↳ `{prefix}{cmd} تشغيل` — تفعيل الرد عند الريبلاي على البوت',
        '  ↳ `{prefix}{cmd} ايقاف` — إيقاف الرد التلقائي في الجروب',
        '  ↳ *الحالة الحالية:* {status}'
      ].join('\n'),
      statusOn: '✅ مفعّل',
      statusOff: '❌ متوقف',
      groupOnly: '⚠️ أمر تشغيل وإيقاف الرد التلقائي يعمل داخل المجموعات فقط.',
      adminOnly: '⛔ هذا الأمر متاح لمشرفي المجموعة أو المطور فقط.',
      enabled: '✅ تم *تفعيل* الرد التلقائي لراي في هذا الجروب.\n💬 أي شخص يرد (Reply) على رسالة من البوت هترد عليه راي تلقائياً.',
      disabled: '🛑 تم *إيقاف* الرد التلقائي لراي في هذا الجروب.',
      cleared: '🗑️ خلاص نسيت الكلام اللي فات، نبدأ من جديد.',
      empty: '⚠️ في مشكلة في الـ API حالياً، جرب تاني بعد شوية.',
      error: '❌ في مشكلة في الـ API: {err}'
    },
    en: {
      help: [
        '✨ *Rei*',
        '',
        '• *Chat:* `{prefix}{cmd} <your message>`',
        '• *Reset memory:* `{prefix}{cmd} reset`',
        '• *Auto-Reply (Admins):*',
        '  ↳ `{prefix}{cmd} on` — Enable auto-reply when replying to bot',
        '  ↳ `{prefix}{cmd} off` — Disable auto-reply in this group',
        '  ↳ *Current status:* {status}'
      ].join('\n'),
      statusOn: '✅ Enabled',
      statusOff: '❌ Disabled',
      groupOnly: '⚠️ Auto-reply toggle is only available in groups.',
      adminOnly: '⛔ This command is restricted to group admins or the bot owner.',
      enabled: '✅ Rei auto-reply is now *enabled* in this group.\n💬 Anyone replying to a bot message will get an automatic reply from Rei.',
      disabled: '🛑 Rei auto-reply is now *disabled* in this group.',
      cleared: '🗑️ Memory cleared. Fresh start.',
      empty: '⚠️ API issue right now, please try again shortly.',
      error: '❌ API Error: {err}'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 2
  },
  async execute(ctx) {
    // ربط مستمع الرد التلقائي بالسوكت تلقائياً (مرة واحدة فقط)
    if (ctx.sock) attachReiAutoReply(ctx.sock, ctx.config)

    const message = String(ctx.text || ctx.args?.join(' ') || '').trim()
    const cmd = ctx.command || (ctx.lang === 'en' ? 'rei' : 'راي')
    const isGroup = String(ctx.chat || '').endsWith('@g.us')

    if (!message) {
      const status = isGroup
        ? enabledGroups.has(ctx.chat)
          ? ctx.t('statusOn')
          : ctx.t('statusOff')
        : ctx.t('statusOff')
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd, status }))
    }

    // تشغيل الرد التلقائي للمشرفين
    if (/^(on|enable|تشغيل|تفعيل)$/i.test(message)) {
      if (!isGroup) return await ctx.reply(ctx.t('groupOnly'))
      if (!(await isGroupAdmin(ctx))) return await ctx.reply(ctx.t('adminOnly'))

      enabledGroups.add(ctx.chat)
      saveEnabledGroups()
      return await ctx.reply(ctx.t('enabled'))
    }

    // إيقاف الرد التلقائي للمشرفين
    if (/^(off|disable|ايقاف|إيقاف|تعطيل)$/i.test(message)) {
      if (!isGroup) return await ctx.reply(ctx.t('groupOnly'))
      if (!(await isGroupAdmin(ctx))) return await ctx.reply(ctx.t('adminOnly'))

      enabledGroups.delete(ctx.chat)
      saveEnabledGroups()
      return await ctx.reply(ctx.t('disabled'))
    }

    const botId = extractDigits(ctx.sock?.user?.id || ctx.config?.bot?.name || 'rei') || 'rei'
    const sessionKey = `${botId}:${ctx.chat}:${ctx.sender}`

    // مسح الذاكرة
    if (/^(reset|clear|new|مسح|جديد)$/i.test(message)) {
      await axios
        .post(
          API_URL,
          { key: sessionKey, reset: true },
          { timeout: 15_000, headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY } }
        )
        .catch(() => {})
      return await ctx.reply(ctx.t('cleared'))
    }

    await reactSafe(ctx.sock, ctx.chat, ctx.raw?.key || ctx.msg?.key, '✨')

    try {
      const senderName = ctx.pushName || ctx.msg?.pushName || ctx.raw?.pushName || ''
      const configOwnerName = ctx.config?.owner?.name || ctx.config?.bot?.ownerName || ''
      const botName = ctx.config?.bot?.name || 'راي'

      const reply = await requestRei({
        message,
        sessionKey,
        isOwner: Boolean(ctx.isOwner),
        ownerName: configOwnerName || (ctx.isOwner ? senderName : ''),
        senderName,
        botName
      })

      await reactSafe(ctx.sock, ctx.chat, ctx.raw?.key || ctx.msg?.key, '✅')
      await ctx.reply(reply)
    } catch (err) {
      await reactSafe(ctx.sock, ctx.chat, ctx.raw?.key || ctx.msg?.key, '❌')
      const errMsg = err?.response?.data?.error || err?.message || 'Unknown error'
      await ctx.reply(ctx.t('error', { err: String(errMsg).slice(0, 200) }))
    }
  }
}