import { downloadContentFromMessage } from '@whiskeysockets/baileys'
import sharp from 'sharp'

const DEFAULT_API_BASE = 'https://2b.exrproto.com'
const DEFAULT_API_KEY = 'free_bot_2026'

function getApiConfig(ctx) {
  const base = String(
    ctx?.config?.api?.mediaUrl ||
    process.env.MEDIA_API_URL ||
    DEFAULT_API_BASE
  ).trim().replace(/\/+$/, '')

  const key = String(
    ctx?.config?.api?.mediaKey ||
    process.env.MEDIA_API_KEY ||
    DEFAULT_API_KEY
  ).trim()

  return { base, key }
}

function unwrapMsg(msg) {
  let curr = msg
  for (let i = 0; i < 4 && curr && typeof curr === 'object'; i++) {
    if (curr.ephemeralMessage?.message) curr = curr.ephemeralMessage.message
    else if (curr.viewOnceMessage?.message) curr = curr.viewOnceMessage.message
    else if (curr.viewOnceMessageV2?.message) curr = curr.viewOnceMessageV2.message
    else break
  }
  return curr || {}
}

function extractStickerAudio(ctx, quoted) {
  const qMsg = unwrapMsg(quoted?.raw?.message || quoted?.message || quoted?.fakeObj?.message || {})
  const st =
    qMsg.stickerMessage ||
    unwrapMsg(qMsg.audioStickerMessage?.message)?.stickerMessage ||
    (quoted?.type === 'stickerMessage' ? quoted.content : null)

  const directAudio = st?.audioMessage || qMsg.audioStickerMessage?.audioMessage || null
  if (directAudio) return directAudio

  const cached = quoted?.id ? unwrapMsg(ctx.kernel?.caches?.messages?.get?.(quoted.id)) : null
  return (
    cached?.stickerMessage?.audioMessage ||
    unwrapMsg(cached?.audioStickerMessage?.message)?.stickerMessage?.audioMessage ||
    cached?.audioStickerMessage?.audioMessage ||
    null
  )
}

async function downloadAudioMsg(audioMsg) {
  const stream = await downloadContentFromMessage(audioMsg, 'audio')
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  return Buffer.concat(chunks)
}

async function convertViaSiteApi({ base, key }, webpBuffer, audioBuffer = null) {
  const payload = {
    webp: webpBuffer.toString('base64'),
    ...(audioBuffer?.length ? { audio: audioBuffer.toString('base64') } : {})
  }

  const res = await fetch(`${base}/api/sticker2video/public`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': key
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(120_000)
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`API Error (${res.status}): ${errText.slice(0, 150) || 'فشل التحويل'}`)
  }

  const mp4Buf = Buffer.from(await res.arrayBuffer())
  if (mp4Buf.length < 1000) throw new Error('الفيديو الراجع من الموقع تالف أو صغير جداً')
  return mp4Buf
}

async function reactSafe(ctx, emoji) {
  try {
    if (typeof ctx.react === 'function') return await ctx.react(emoji)
    const key = ctx.raw?.key || ctx.msg?.key
    if (ctx.sock && key) await ctx.sock.sendMessage(ctx.chat, { react: { text: emoji, key } })
  } catch {}
}

async function downloadQuoted(ctx, quoted) {
  if (!quoted) return null
  if (typeof quoted.download === 'function') return await quoted.download()
  if (typeof ctx.downloadMedia === 'function') return await ctx.downloadMedia(quoted)
  if (typeof ctx.sock?.downloadMediaMessage === 'function') return await ctx.sock.downloadMediaMessage(quoted)
  return null
}

function formatSize(bytes) {
  if (!bytes) return '—'
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(2)} MB`
}

export default {
  id: 'media.toimg',
  category: 'media',
  description: {
    ar: 'تحويل الملصق الثابت إلى صورة والمتحرك (أو بصوت) إلى فيديو عبر API الموقع',
    en: 'Convert static stickers to image and animated/audio stickers to video via site API'
  },
  triggers: {
    ar: ['لصورة', 'لصوره', 'لفيديو', 'ستيكر_فيديو'],
    en: ['toimg', 'tovid', 's2v', 'sticker2video']
  },
  messages: {
    ar: {
      help: '🖼️ رد على أي *ملصق* (ثابت، متحرك، أو بصوت) بـ `{prefix}{cmd}` لتحويله لصورة أو فيديو.',
      notSticker: '❌ لازم ترد على *ملصق*.',
      downloadFail: '❌ فشل تحميل الملصق، جرب تاني.',
      doneVideo: '✅ *تم التحويل*\n📦 *الحجم:* {size}',
      error: '❌ حصل خطأ: {err}'
    },
    en: {
      help: '🖼️ Reply to any *sticker* (static, animated, or audio) with `{prefix}{cmd}` to convert it.',
      notSticker: '❌ Please reply to a *sticker*.',
      downloadFail: '❌ Failed to download sticker.',
      doneVideo: '✅ *Converted*\n📦 *Size:* {size}',
      error: '❌ Error: {err}'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 5
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 'toimg' : 'لصورة')
    const quoted = ctx.quoted || ctx.msg?.quoted
    if (!quoted) return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))

    const qMsg = unwrapMsg(quoted.raw?.message || quoted.message || quoted.fakeObj?.message || {})
    const qType = quoted.mtype || quoted.type || ''
    const stickerMsg =
      qMsg.stickerMessage ||
      unwrapMsg(qMsg.audioStickerMessage?.message)?.stickerMessage ||
      (qType === 'stickerMessage' ? quoted.content || quoted.msg : null)
    if (!stickerMsg) return await ctx.reply(ctx.t('notSticker'))

    const audioMsg = extractStickerAudio(ctx, quoted)
    const isAnimated = Boolean(stickerMsg.isAnimated || audioMsg)
    const quotedRaw = ctx.raw || ctx.msg?.raw || undefined

    try {
      await reactSafe(ctx, '⏳')
      const buf = await downloadQuoted(ctx, quoted)
      if (!buf?.length) {
        await reactSafe(ctx, '❌')
        return await ctx.reply(ctx.t('downloadFail'))
      }

      if (isAnimated) {
        let audioBuf = null
        if (audioMsg && (audioMsg.url || audioMsg.directPath)) {
          audioBuf = await downloadAudioMsg(audioMsg).catch(() => null)
        }

        const mp4Buf = await convertViaSiteApi(getApiConfig(ctx), buf, audioBuf)

        await ctx.sock.sendMessage(
          ctx.chat,
          {
            video: mp4Buf,
            mimetype: 'video/mp4',
            caption: ctx.t('doneVideo', { size: formatSize(mp4Buf.length) })
          },
          { quoted: quotedRaw }
        )
      } else {
        const pngBuf = await sharp(buf).png().toBuffer()
        await ctx.sock.sendMessage(ctx.chat, { image: pngBuf }, { quoted: quotedRaw })
      }

      await reactSafe(ctx, '✅')
    } catch (err) {
      console.error('[TOIMG ERROR]', err)
      await reactSafe(ctx, '❌')
      await ctx.reply(ctx.t('error', { err: err?.message || String(err) }))
    }
  }
}