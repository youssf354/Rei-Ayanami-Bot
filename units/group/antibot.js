import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { listAuthSessions } from '../../magi/authStore.js'

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DATA_DIR = path.join(ROOT_DIR, 'data')
const STORE_PATH = path.join(DATA_DIR, 'antibot.json')

const LOCK_TTL_MS = 15_000
const WARN_TTL_MS = 5 * 60 * 1000

const groupModes = new Map()
const recentKicks = new Map()
const recentAdminWarns = new Map()

const WRAPPER_KEYS = [
  'ephemeralMessage',
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'documentWithCaptionMessage',
  'editedMessage'
]

const BOT_ONLY_MSG_KEYS = [
  'interactiveMessage',
  'buttonsMessage',
  'listMessage',
  'templateMessage',
  'botForwardedMessage',
  'richResponseMessage',
  'carouselMessage'
]

function loadStoreSync() {
  try {
    if (!fs.existsSync(STORE_PATH)) return
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'))
    if (!raw || typeof raw !== 'object') return
    for (const [chatId, val] of Object.entries(raw)) {
      if (val === true || val === 'smart') groupModes.set(chatId, 'smart')
      else if (val === 'strict') groupModes.set(chatId, 'strict')
    }
  } catch {}
}

async function saveStore() {
  try {
    await fsp.mkdir(DATA_DIR, { recursive: true })
    const obj = Object.fromEntries(groupModes.entries())
    await fsp.writeFile(STORE_PATH, JSON.stringify(obj, null, 2), 'utf8')
  } catch (err) {
    console.error('[ANTIBOT] Failed to save store:', err.message)
  }
}

loadStoreSync()

function cleanNum(jid) {
  if (!jid) return ''
  return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '')
}

function unwrapMessage(msg) {
  let cur = msg
  for (let i = 0; i < 6 && cur && typeof cur === 'object'; i++) {
    const wrapper = WRAPPER_KEYS.find((k) => cur[k]?.message)
    if (!wrapper) break
    cur = cur[wrapper].message
  }
  return cur || null
}

function getInnerContextInfo(inner) {
  if (!inner || typeof inner !== 'object') return null
  for (const val of Object.values(inner)) {
    if (val && typeof val === 'object' && val.contextInfo && typeof val.contextInfo === 'object') {
      return val.contextInfo
    }
  }
  return null
}

function detectRogueBot(msgId, rawMessage, mode = 'smart') {
  const id = String(msgId || '').trim()
  if (!id) return null

  if (/^BAE5[A-F0-9]{12}$/i.test(id)) return { type: 'Baileys (BAE5)' }
  if (/^B24E[A-F0-9]{16}$/i.test(id)) return { type: 'Baileys (B24E)' }
  if (/^8SCO[A-F0-9]{16}$/i.test(id)) return { type: 'Baileys (8SCO)' }
  if (/^ACA1[A-F0-9]{28}$/i.test(id)) return { type: 'Baileys (ACA1)' }
  if (/^NJX-/i.test(id)) return { type: 'NJX Bot' }
  if (/^(?:EVO|Lyru-|EvoGlobalBot-|FizzxyTheGreat-)/i.test(id)) return { type: 'Evo Bot' }

  const isStandardWeb3EB0 = /^3EB0[0-9A-F]{16}(?:[0-9A-F]{2})?$/i.test(id)
  if (/^3EB0/i.test(id) && !isStandardWeb3EB0) {
    return { type: 'Baileys Custom (3EB0)' }
  }

  const inner = unwrapMessage(rawMessage)
  if (inner) {
    const botKey = BOT_ONLY_MSG_KEYS.find((k) => Boolean(inner[k]))
    if (botKey) {
      return { type: `Bot Payload (${botKey.replace('Message', '')})` }
    }

    const ctxInfo = getInnerContextInfo(inner)
    if (ctxInfo) {
      if (ctxInfo.externalAdReply && (isStandardWeb3EB0 || ctxInfo.externalAdReply.renderLargerThumbnail)) {
        return { type: 'Baileys Bot (AdReply Card)' }
      }
      if (ctxInfo.participant === '0@s.whatsapp.net') {
        return { type: 'Bot (Fake Verified Quote)' }
      }
      if (isStandardWeb3EB0 && ctxInfo.forwardedNewsletterMessageInfo && ctxInfo.stanzaId) {
        return { type: 'Baileys Bot (Newsletter Reply)' }
      }
    }
  }

  if (mode === 'strict' && isStandardWeb3EB0) {
    return { type: 'Baileys / WA Web (Strict 3EB0)' }
  }

  return null
}

function collectOwnBotNumbers(ctx) {
  const nums = new Set()
  const addUser = (u) => {
    if (!u) return
    for (const v of [u.id, u.jid, u.lid]) {
      const n = cleanNum(v)
      if (n) nums.add(n)
    }
  }

  addUser(ctx.sock?.user)
  addUser(ctx.kernel?.socket?.user)

  const subunits = ctx.kernel?.services?.get('subunits')
  if (subunits?.listSubUnits && subunits?.getSubUnit) {
    try {
      for (const item of subunits.listSubUnits()) {
        const p = cleanNum(item.phone)
        if (p) nums.add(p)
        const entry = subunits.getSubUnit(item.phone)
        addUser(entry?.sock?.user)
      }
    } catch {}
  }

  try {
    for (const savedPhone of listAuthSessions()) {
      const p = cleanNum(savedPhone)
      if (p) nums.add(p)
    }
  } catch {}

  const owners = ctx.config?.owners || ctx.config?.owner || []
  if (Array.isArray(owners)) {
    for (const o of owners) {
      const n = cleanNum(typeof o === 'object' ? (o.jid || o.number || o.id) : o)
      if (n) nums.add(n)
    }
  }

  return nums
}

function findParticipant(participants, jidCandidates) {
  const numSet = new Set(jidCandidates.map(cleanNum).filter(Boolean))
  if (!numSet.size) return null

  return participants.find((p) => {
    const pNums = [p.id, p.jid, p.lid, p.phoneNumber].map(cleanNum).filter(Boolean)
    return pNums.some((n) => numSet.has(n))
  }) || null
}

function isParticipantWhitelisted(target, candidateNums, ownNums) {
  if (candidateNums.some((n) => n && ownNums.has(n))) return true
  if (!target) return false
  const pNums = [target.id, target.jid, target.lid, target.phoneNumber].map(cleanNum).filter(Boolean)
  return pNums.some((n) => ownNums.has(n))
}

async function getGroupMetadataSafe(ctx, chatId) {
  if (ctx.msg?.groupMetadata?.participants?.length) return ctx.msg.groupMetadata
  const cached = ctx.kernel?.caches?.groups?.get?.(chatId)
  if (cached?.participants?.length) return cached
  const fetched = await ctx.sock.groupMetadata(chatId).catch(() => null)
  if (fetched) ctx.kernel?.caches?.groups?.set?.(chatId, fetched)
  return fetched
}

export default {
  id: 'group.antibot',
  category: 'group',
  description: {
    ar: 'طرد البوتات الغريبة من الجروب تلقائياً بدون طرد مستخدمي واتساب ويب أو البوتات الفرعية',
    en: 'Auto-kick foreign bots from the group without affecting WhatsApp Web users or sub-bots'
  },
  triggers: {
    ar: ['مضاد_البوتات', 'نوبوت', 'مضاد_بوت', 'انتي_بوت'],
    en: ['antibot', 'nobot']
  },
  messages: {
    ar: {
      groupOnly: '❌ الأمر ده شغال في الجروبات بس.',
      adminOnly: '❌ الأمر ده لمشرفين الجروب أو المطور بس.',
      onSmart: '✅ *تم تفعيل مضاد البوتات (الوضع الذكي الآمن)*\n🛡️ هيطرد أي بوت غريب بدون ما يطرد مستخدمي واتساب ويب أو البوتات الفرعية.',
      onStrict: '⚠️ *تم تفعيل مضاد البوتات (الوضع الصارم)*\nتنبيه: الوضع ده بيطرد أي رسالة `3EB0` حتى لو من مستخدم عادي فاتح واتساب ويب!',
      off: '❌ تم تعطيل مضاد البوتات في الجروب ده.',
      alreadyOn: 'ℹ️ مضاد البوتات مفعّل بالفعل على وضع: *{mode}*.',
      alreadyOff: 'ℹ️ مضاد البوتات معطّل بالفعل.',
      status: [
        '🛡️ *{botName} — نظام مضاد البوتات*',
        '',
        '• *الحالة:* {state}',
        '',
        '📋 *الأوامر:*',
        '• `{prefix}{cmd} اون` — تفعيل ذكي (آمن على واتساب ويب ✅)',
        '• `{prefix}{cmd} صارم` — تفعيل صارم (يطرد كل 3EB0 حتى واتساب ويب ⚠️)',
        '• `{prefix}{cmd} اوف` — تعطيل'
      ].join('\n'),
      kicked: [
        '🛡️ *تم اكتشاف وطرد بوت دخيل!*',
        '',
        '• *الحساب:* @{user}',
        '• *التصنيف:* `{type}`',
        '{extra}'
      ].join('\n'),
      needAdmin: '⚠️ تم رصد بوت دخيل (@{user} — `{type}`) لكن البوت محتاج صلاحية *مشرف (Admin)* عشان يقدر يطرده.',
      kickFailed: '⚠️ تم رصد بوت دخيل (@{user} — `{type}`) لكن فشل الطرد.'
    },
    en: {
      groupOnly: '❌ This command only works in groups.',
      adminOnly: '❌ Only group admins or bot owners can use this command.',
      onSmart: '✅ *Anti-Bot enabled (Smart Safe Mode)*\n🛡️ Kicks rogue bots without affecting WhatsApp Web users or sub-bots.',
      onStrict: '⚠️ *Anti-Bot enabled (Strict Mode)*\nWarning: This kicks ALL `3EB0` messages, including regular WhatsApp Web users!',
      off: '❌ Anti-Bot disabled in this group.',
      alreadyOn: 'ℹ️ Anti-Bot is already enabled (*{mode}* mode).',
      alreadyOff: 'ℹ️ Anti-Bot is already disabled.',
      status: [
        '🛡️ *{botName} — Anti-Bot System*',
        '',
        '• *Status:* {state}',
        '',
        '📋 *Usage:*',
        '• `{prefix}{cmd} on` — Smart mode (WhatsApp Web safe ✅)',
        '• `{prefix}{cmd} strict` — Strict mode (kicks all 3EB0 ⚠️)',
        '• `{prefix}{cmd} off` — Disable'
      ].join('\n'),
      kicked: [
        '🛡️ *Rogue Bot Detected & Removed!*',
        '',
        '• *Account:* @{user}',
        '• *Signature:* `{type}`',
        '{extra}'
      ].join('\n'),
      needAdmin: '⚠️ Rogue bot detected (@{user} — `{type}`), but I need *Admin* rights to remove it.',
      kickFailed: '⚠️ Rogue bot detected (@{user} — `{type}`), but removal failed.'
    }
  },
  access: {
    scope: 'group',
    role: 'admin',
    cooldown: 3
  },
  hooks: {
    async passive(ctx) {
      try {
        const chatId = ctx.chat
        if (!chatId || !chatId.endsWith('@g.us')) return false

        const mode = groupModes.get(chatId)
        if (!mode) return false

        const raw = ctx.raw || ctx.msg?.raw
        if (!raw || raw.key?.fromMe) return false

        const msgId = raw.key?.id || ctx.msg?.id || ''
        const detected = detectRogueBot(msgId, raw.message, mode)
        if (!detected) return false

        const senderId = ctx.sender || raw.key?.participant || ''
        const senderNum = cleanNum(senderId)
        const altNum = cleanNum(raw.key?.participantAlt)
        if (!senderNum && !altNum) return false

        const ownNums = collectOwnBotNumbers(ctx)
        if (ownNums.has(senderNum) || (altNum && ownNums.has(altNum))) return false

        const now = Date.now()
        const lockKey = `${chatId}:${senderNum || altNum}`
        const lastKick = recentKicks.get(lockKey)
        if (lastKick && now - lastKick < LOCK_TTL_MS) return false

        const meta = await getGroupMetadataSafe(ctx, chatId)
        const participants = meta?.participants || []
        if (!participants.length) return false

        const botSelf = findParticipant(participants, [
          ctx.sock?.user?.id,
          ctx.sock?.user?.jid,
          ctx.sock?.user?.lid
        ])
        const botIsAdmin = Boolean(botSelf && (botSelf.admin === 'admin' || botSelf.admin === 'superadmin'))

        const target = findParticipant(participants, [senderId, raw.key?.participant, raw.key?.participantAlt])
        if (isParticipantWhitelisted(target, [senderNum, altNum], ownNums)) return false

        if (target?.admin === 'superadmin') return false

        recentKicks.set(lockKey, now)
        setTimeout(() => recentKicks.delete(lockKey), LOCK_TTL_MS).unref?.()

        const displayJid = target?.jid || target?.id || senderId
        const displayNum = cleanNum(displayJid) || senderNum || altNum

        if (!botIsAdmin) {
          const lastWarn = recentAdminWarns.get(chatId) || 0
          if (now - lastWarn > WARN_TTL_MS) {
            recentAdminWarns.set(chatId, now)
            await ctx.sock.sendMessage(chatId, {
              text: ctx.t('needAdmin', { user: displayNum, type: detected.type }),
              mentions: [displayJid]
            }).catch(() => {})
          }
          return false
        }

        const kickJid = target?.id || target?.jid || senderId
        let demoted = false
        let kicked = false

        if (target?.admin === 'admin') {
          try {
            await ctx.sock.groupParticipantsUpdate(chatId, [kickJid], 'demote')
            demoted = true
            await new Promise((r) => setTimeout(r, 800))
          } catch {}
        }

        try {
          await ctx.sock.groupParticipantsUpdate(chatId, [kickJid], 'remove')
          kicked = true
        } catch {
          const fallbackJid = target?.jid && target.jid !== kickJid ? target.jid : senderId
          if (fallbackJid && fallbackJid !== kickJid) {
            try {
              await ctx.sock.groupParticipantsUpdate(chatId, [fallbackJid], 'remove')
              kicked = true
            } catch {}
          }
        }

        const extra = demoted
          ? (ctx.lang === 'en' ? '⬇️ Demoted before removal.' : '⬇️ تم سحب الإشراف منه قبل الطرد.')
          : ''

        await ctx.sock.sendMessage(chatId, {
          text: kicked
            ? ctx.t('kicked', { user: displayNum, type: detected.type, extra }).trim()
            : ctx.t('kickFailed', { user: displayNum, type: detected.type }),
          mentions: [displayJid]
        }).catch(() => {})

        return false
      } catch (err) {
        console.error('[ANTIBOT ERROR]', err.message)
        return false
      }
    }
  },
  async execute(ctx) {
    if (!ctx.isGroup && !ctx.chat?.endsWith('@g.us')) {
      return await ctx.reply(ctx.t('groupOnly'))
    }
    if (!ctx.isOwner && !ctx.isAdmin) {
      return await ctx.reply(ctx.t('adminOnly'))
    }

    const cmd = ctx.command || (ctx.lang === 'en' ? 'antibot' : 'مضاد_البوتات')
    const arg = String(ctx.args?.[0] || '').trim().toLowerCase()
    const current = groupModes.get(ctx.chat) || null
    const isEn = ctx.lang === 'en'

    if (['on', 'smart', 'safe', 'اون', 'تشغيل', 'ذكي', 'تفعيل'].includes(arg)) {
      if (current === 'smart') {
        return await ctx.reply(ctx.t('alreadyOn', { mode: isEn ? 'Smart' : 'الذكي الآمن' }))
      }
      groupModes.set(ctx.chat, 'smart')
      await saveStore()
      return await ctx.reply(ctx.t('onSmart'))
    }

    if (['strict', 'hard', 'صارم', 'قوي'].includes(arg)) {
      if (current === 'strict') {
        return await ctx.reply(ctx.t('alreadyOn', { mode: isEn ? 'Strict' : 'الصارم' }))
      }
      groupModes.set(ctx.chat, 'strict')
      await saveStore()
      return await ctx.reply(ctx.t('onStrict'))
    }

    if (['off', 'stop', 'اوف', 'ايقاف', 'إيقاف', 'تعطيل'].includes(arg)) {
      if (!current) return await ctx.reply(ctx.t('alreadyOff'))
      groupModes.delete(ctx.chat)
      await saveStore()
      return await ctx.reply(ctx.t('off'))
    }

    const state = current === 'smart'
      ? (isEn ? '🟢 Active (Smart — WA Web Safe)' : '🟢 مفعّل (الوضع الذكي — آمن على واتساب ويب)')
      : current === 'strict'
        ? (isEn ? '🟠 Active (Strict — All 3EB0)' : '🟠 مفعّل (الوضع الصارم — كل 3EB0)')
        : (isEn ? '🔴 Disabled' : '🔴 معطّل')

    await ctx.reply(
      ctx.t('status', {
        botName: ctx.config?.bot?.name || 'Rei Ayanami',
        state,
        prefix: ctx.prefix,
        cmd
      })
    )
  }
}