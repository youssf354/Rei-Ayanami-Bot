import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { parsePhoneNumber } from 'awesome-phonenumber'
import { defineUnit } from '../../magi/unit.js'

const RATE_LIMIT_MS = 90_000
const PENDING_CONTACT_TTL_MS = 180_000
const STOP_DELAY_MS = 5_000

const rateLimitMap = new Map()
const pendingContacts = new Map()
const installingLock = new Set()
const lidCache = new Map()

function cleanPhone(raw) {
  const base = String(raw || '').split('@')[0].split(':')[0]
  const digits = base.replace(/\D/g, '')
  if (/^01[0125]\d{8}$/.test(digits)) return `2${digits}`
  return digits.length >= 7 && digits.length <= 15 ? digits : null
}

function isValidPhone(digits) {
  if (!digits || digits.length < 8 || digits.length > 15) return false
  try {
    const pn = parsePhoneNumber(`+${digits}`)
    return Boolean(pn?.valid && pn?.regionCode)
  } catch {
    return false
  }
}

async function convertLidToPhone(lid, sock, mainSock) {
  if (!lid) return null
  if (lidCache.has(lid)) return lidCache.get(lid)

  if (lid.endsWith('@s.whatsapp.net')) {
    const num = cleanPhone(lid)
    if (num) {
      lidCache.set(lid, num)
      return num
    }
  }

  if (lid.endsWith('@lid')) {
    for (const s of [sock, mainSock]) {
      try {
        const pn = await s?.signalRepository?.lidMapping?.getPNForLID?.(lid)
        const num = cleanPhone(pn)
        if (num) {
          if (lidCache.size > 2000) lidCache.clear()
          lidCache.set(lid, num)
          return num
        }
      } catch {}
    }
  }

  return null
}

async function resolveSenderPhone(ctx) {
  const mainSock = ctx.kernel?.socket

  if (ctx.sender?.endsWith('@s.whatsapp.net')) {
    const num = cleanPhone(ctx.sender)
    if (num) return num
  }

  if (ctx.sender?.endsWith('@lid')) {
    const num = await convertLidToPhone(ctx.sender, ctx.sock, mainSock)
    if (num) return num
  }

  const participant = ctx.raw?.key?.participant
  if (participant) {
    const num = await convertLidToPhone(participant, ctx.sock, mainSock)
    if (num) return num
  }

  const participantPn = ctx.raw?.key?.participantPn
  if (participantPn) {
    const num = cleanPhone(participantPn)
    if (num) return num
  }

  return null
}

function findContactMessage(obj) {
  if (!obj || typeof obj !== 'object') return null
  if (obj.contactMessage) return obj.contactMessage.vcard || null
  if (obj.contactsArrayMessage?.contacts?.length) {
    return obj.contactsArrayMessage.contacts[0]?.vcard || null
  }
  const wrappers = [
    'ephemeralMessage',
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension',
    'documentWithCaptionMessage',
    'editedMessage'
  ]
  for (const key of wrappers) {
    if (obj[key]?.message) {
      const found = findContactMessage(obj[key].message)
      if (found) return found
    }
  }
  return null
}

function extractPhoneFromVcard(vcard = '') {
  if (!vcard || typeof vcard !== 'string') return { phone: null, hasOnlyLid: false }
  const waid = vcard.match(/waid=(\+?\d{7,15})/i)
  if (waid?.[1]) return { phone: cleanPhone(waid[1]), hasOnlyLid: false }

  const tel = vcard.match(/TEL[^:]*:([+\d\s\-()]+)/i)
  if (tel?.[1]) return { phone: cleanPhone(tel[1]), hasOnlyLid: false }

  if (/X-WA-LID:\d+/i.test(vcard)) {
    return { phone: null, hasOnlyLid: true }
  }
  return { phone: null, hasOnlyLid: false }
}

function resolvePairImage(kernel) {
  const imgDir = kernel.paths.image
  const explicitPair = kernel.config?.appearance?.pairImage
  const bootImg = kernel.config?.appearance?.bootImage

  const candidates = [
    path.join(imgDir, 'pair.png'),
    path.join(imgDir, 'pair.jpg'),
    path.join(imgDir, 'pair.jpeg'),
    path.join(imgDir, 'pair.webp'),
    explicitPair ? (path.isAbsolute(explicitPair) ? explicitPair : path.resolve(imgDir, '..', explicitPair)) : null,
    bootImg ? (path.isAbsolute(bootImg) ? bootImg : path.resolve(imgDir, '..', bootImg)) : null,
    path.join(imgDir, 'text.png')
  ].filter(Boolean)

  for (const fp of candidates) {
    if (fs.existsSync(fp)) {
      try {
        return fs.readFileSync(fp)
      } catch {}
    }
  }
  return null
}

function checkRateLimit(sender) {
  const now = Date.now()
  const expiresAt = rateLimitMap.get(sender) || 0
  if (expiresAt > now) {
    return Math.ceil((expiresAt - now) / 1000)
  }
  rateLimitMap.set(sender, now + RATE_LIMIT_MS)
  if (rateLimitMap.size > 1000) {
    for (const [k, exp] of rateLimitMap.entries()) {
      if (exp <= now) rateLimitMap.delete(k)
    }
  }
  return 0
}

async function sendRequestContactButton(sock, chatJid, bodyText) {
  await sock.relayMessage(
    chatJid,
    {
      messageContextInfo: {
        messageSecret: crypto.randomBytes(32)
      },
      interactiveMessage: {
        body: { text: bodyText },
        nativeFlowMessage: {
          buttons: [{ name: 'request_contact_info', buttonParamsJson: '{}' }],
          messageParamsJson: '{}'
        }
      }
    },
    {
      additionalNodes: [
        {
          tag: 'biz',
          attrs: {},
          content: [
            {
              tag: 'interactive',
              attrs: { type: 'native_flow', v: '1' },
              content: [{ tag: 'native_flow', attrs: { name: 'request_contact_info' } }]
            }
          ]
        }
      ]
    }
  )
}

async function beginPairing(ctx, phone) {
  const subunits = ctx.kernel.services.get('subunits')
  if (!subunits?.startSubUnit) {
    return ctx.reply(ctx.t('disabled'))
  }

  if (!isValidPhone(phone)) {
    return ctx.reply(ctx.t('invalidPhone', { phone }))
  }

  const [waCheck] = (await ctx.kernel.socket?.onWhatsApp?.(`${phone}@s.whatsapp.net`).catch(() => [])) || []
  if (waCheck && !waCheck.exists) {
    return ctx.reply(ctx.t('invalidPhone', { phone }))
  }

  if (installingLock.has(phone)) {
    return ctx.reply(ctx.t('alreadyInstalling'))
  }

  const waitSec = checkRateLimit(ctx.sender)
  if (waitSec > 0 && !ctx.isOwner) {
    return ctx.reply(ctx.t('rateLimit', { seconds: waitSec }))
  }

  const existing = subunits.getSubUnit(phone)
  if (existing && existing.status === 'open') {
    return ctx.reply(ctx.t('alreadyConnected', { phone }))
  }

  installingLock.add(phone)
  setTimeout(() => installingLock.delete(phone), 30_000)

  await ctx.react('⏳').catch(() => {})
  const imgBuffer = resolvePairImage(ctx.kernel)

  try {
    await subunits.stopSubUnit(phone, { removeSession: true }).catch(() => {})

    await subunits.startSubUnit(ctx.kernel, phone, {
      onCode: async (formatted, rawCode) => {
        installingLock.delete(phone)
        const body = ctx.t('codeBody', { phone, code: formatted })

        const card = ctx.interactive()
          .setMode('interactive')
          .setTitle(ctx.config.bot?.name || ctx.t('defaultTitle'))
          .setSubtitle(`+${phone}`)
          .setBody(body)
          .addCopy(ctx.t('copyBtn'), rawCode)

        if (imgBuffer) card.setImage(imgBuffer)

        await card.send(ctx.chat, { quoted: ctx.msg }).catch(async () => {
          await ctx.reply(body)
        })
      },

      onOpen: async () => {
        installingLock.delete(phone)
        await ctx.send({
          text: ctx.t('connected', { phone })
        }).catch(() => {})
      },

      onClose: async (reason) => {
        installingLock.delete(phone)
        if (reason === 'pair_error') {
          await ctx.send({
            text: ctx.t('pairError', { phone })
          }).catch(() => {})
        }
      }
    })
  } catch (err) {
    installingLock.delete(phone)
    rateLimitMap.delete(ctx.sender)
    await ctx.reply(ctx.t('startError', { error: err.message }))
  }
}

export default defineUnit({
  id: 'subbot.pair',
  category: 'subbot',
  description: {
    ar: 'تنصيب وربط بوت فرعي جديد عبر كود الربط أو إيقاف وحذف جلسة بوت فرعي',
    en: 'Pair and link a new sub-bot via pairing code, or stop and remove an existing sub-bot session'
  },
  access: {
    role: 'user',
    scope: 'any',
    cooldown: 5
  },
  actions: {
    pair: {
      triggers: {
        ar: ['تنصيب', 'ربط'],
        en: ['pair', 'serbot', 'jadibot']
      }
    },
    stop: {
      triggers: {
        ar: ['ايقاف_تنصيب', 'حذف_تنصيب'],
        en: ['stopbot', 'delbot']
      }
    }
  },
  messages: {
    ar: {
      defaultTitle: 'نظام التنصيب',
      mainOnly: '⚠️ أمر التنصيب يعمل من البوت الرئيسي فقط.',
      disabled: '❌ نظام التنصيب غير مفعّل حالياً.',
      invalidPhone: '❌ *رقم غير صالح:* {phone}\nتأكد من كتابة رقم واتساب صحيح مع كود الدولة (مثال: 2010xxxxxxxx).',
      alreadyInstalling: '⏳ يوجد طلب تنصيب قيد التنفيذ لهذا الرقم بالفعل، انتظر لحظة.',
      rateLimit: '⏳ برجاء الانتظار *{seconds} ثانية* قبل طلب تنصيب جديد.',
      alreadyConnected: '✅ الرقم *+{phone}* متصل بالفعل كبوت فرعي وشغال.',
      codeBody: '🔗 *كود ربط البوت الفرعي للرقم:* +{phone}\n\n🔑 *الكود:* `{code}`\n\n*خطوات الربط:*\n1️⃣ افتح واتساب ← الأجهزة المرتبطة (Linked Devices)\n2️⃣ اضغط *ربط جهاز* ← *الربط برقم الهاتف*\n3️⃣ انسخ الكود من الزر بالأسفل وأدخله خلال دقيقة.',
      copyBtn: '📋 نسخ كود الربط',
      connected: '✅ *تم ربط البوت الفرعي بنجاح!*\n• الرقم: +{phone}',
      pairError: '❌ فشل استخراج كود الربط للرقم *+{phone}*. تأكد من الرقم وحاول لاحقاً.',
      startError: '❌ تعذّر بدء التنصيب: {error}',
      lidContactWarn: '⚠️ شاركت *جهة اتصال يوزر (LID)* بدل رقم هاتف حقيقي.\nاكتب `{prefix}تنصيب` تاني وشارك رقم هاتف، أو اكتبه مباشرة:\n`{prefix}تنصيب 2010xxxxxxxx`',
      invalidContact: '❌ لم أتمكن من استخراج رقم هاتف صالح من جهة الاتصال.',
      hiddenPhone: '🔒 *رقم هاتفك مخفي (وضع اليوزر نيم)*\n\nاضغط الزر اللي هيظهرلك دلوقتي لمشاركة رقمك، أو اكتب:\n`{prefix}تنصيب 2010xxxxxxxx`',
      shareContactBtn: '📱 *اضغط الزر بالأسفل لمشاركة رقمك والبدء في التنصيب*',
      stopUsage: '❌ اكتب رقم الهاتف بعد الأمر، مثال:\n`{prefix}ايقاف_تنصيب 2010xxxxxxxx`',
      stopNotAllowed: '⛔ يمكنك إيقاف البوت الفرعي الخاص برقمك فقط.',
      stopNotFound: '⚠️ لا يوجد بوت فرعي متصل بهذا الرقم (*+{phone}*).',
      stopGoodbye: '🤍 *شكراً لاستخدامك خدماتنا!*\n⏳ جاري إلغاء التنصيب وحذف جلسة الرقم *+{phone}* خلال *5 ثواني*...'
    },
    en: {
      defaultTitle: 'Sub-Bot Installer',
      mainOnly: '⚠️ The pairing command only works on the main bot.',
      disabled: '❌ Sub-bot installation is currently disabled.',
      invalidPhone: '❌ *Invalid number:* {phone}\nMake sure to enter a valid WhatsApp number with country code (e.g., 2010xxxxxxxx).',
      alreadyInstalling: '⏳ A pairing request for this number is already in progress. Please wait a moment.',
      rateLimit: '⏳ Please wait *{seconds} seconds* before requesting a new pairing.',
      alreadyConnected: '✅ *+{phone}* is already connected as an active sub-bot.',
      codeBody: '🔗 *Sub-Bot Pairing Code for:* +{phone}\n\n🔑 *Code:* `{code}`\n\n*How to link:*\n1️⃣ Open WhatsApp -> Linked Devices\n2️⃣ Tap *Link a Device* -> *Link with phone number*\n3️⃣ Copy the code below and enter it within 1 minute.',
      copyBtn: '📋 Copy Pairing Code',
      connected: '✅ *Sub-Bot connected successfully!*\n• Number: +{phone}',
      pairError: '❌ Failed to generate pairing code for *+{phone}*. Check the number and try again.',
      startError: '❌ Could not start pairing: {error}',
      lidContactWarn: '⚠️ You shared a *LID contact* instead of a real phone number.\nRun `{prefix}pair` again with a real number, or type it directly:\n`{prefix}pair 2010xxxxxxxx`',
      invalidContact: '❌ Could not extract a valid phone number from the shared contact.',
      hiddenPhone: '🔒 *Your phone number is hidden (Username mode)*\n\nTap the button below to share your number, or type:\n`{prefix}pair 2010xxxxxxxx`',
      shareContactBtn: '📱 *Tap the button below to share your number and start pairing*',
      stopUsage: '❌ Provide the phone number after the command, e.g.:\n`{prefix}stopbot 2010xxxxxxxx`',
      stopNotAllowed: '⛔ You can only stop your own sub-bot.',
      stopNotFound: '⚠️ No active sub-bot found for *+{phone}*.',
      stopGoodbye: '🤍 *Thank you for using our services!*\n⏳ Canceling installation and removing session for *+{phone}* in *5 seconds*...'
    }
  },

  hooks: {
    async passive(ctx) {
      const pending = pendingContacts.get(ctx.sender)
      if (!pending) return false

      if (Date.now() > pending.expiresAt) {
        pendingContacts.delete(ctx.sender)
        return false
      }

      if (ctx.chat !== pending.chat) return false

      const vcard = findContactMessage(ctx.raw?.message)
      if (!vcard) return false

      pendingContacts.delete(ctx.sender)
      const { phone, hasOnlyLid } = extractPhoneFromVcard(vcard)

      if (hasOnlyLid && !phone) {
        await ctx.reply(ctx.t('lidContactWarn', { prefix: ctx.config.prefixes?.[0] || '.' }))
        return true
      }

      if (!phone) {
        await ctx.reply(ctx.t('invalidContact'))
        return true
      }

      await beginPairing(ctx, phone)
      return true
    }
  },

  async execute(ctx) {
    const subunits = ctx.kernel.services.get('subunits')

    if (ctx.action === 'stop') {
      const argPhone = cleanPhone(ctx.args[0])
      const selfPhone = ctx.isSubUnit
        ? cleanPhone(ctx.sock?.subUnitPhone)
        : await resolveSenderPhone(ctx)

      if (ctx.isSubUnit && !ctx.isSubOwner && !ctx.isOwner) {
        return ctx.reply(ctx.t('stopNotAllowed'))
      }

      if (argPhone && !ctx.isOwner && selfPhone && argPhone !== selfPhone) {
        return ctx.reply(ctx.t('stopNotAllowed'))
      }

      const targetPhone = (ctx.isOwner && argPhone) ? argPhone : (selfPhone || argPhone)
      if (!targetPhone) {
        return ctx.reply(ctx.t('stopUsage', { prefix: ctx.prefix }))
      }

      const existing = subunits?.getSubUnit?.(targetPhone)
      if (!existing) {
        return ctx.reply(ctx.t('stopNotFound', { phone: targetPhone }))
      }

      await ctx.reply(ctx.t('stopGoodbye', { phone: targetPhone }))

      setTimeout(() => {
        subunits?.stopSubUnit?.(targetPhone, { removeSession: true }).catch(() => {})
      }, STOP_DELAY_MS)
      return
    }

    if (ctx.isSubUnit) {
      return ctx.reply(ctx.t('mainOnly'))
    }

    const argPhone = cleanPhone(ctx.args[0])
    if (argPhone) {
      return await beginPairing(ctx, argPhone)
    }

    const detected = await resolveSenderPhone(ctx)
    if (detected) {
      return await beginPairing(ctx, detected)
    }

    pendingContacts.set(ctx.sender, {
      chat: ctx.chat,
      expiresAt: Date.now() + PENDING_CONTACT_TTL_MS
    })

    await ctx.reply(ctx.t('hiddenPhone', { prefix: ctx.prefix }))
    await sendRequestContactButton(ctx.sock, ctx.chat, ctx.t('shareContactBtn')).catch(() => {})
  }
})