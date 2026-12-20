import { prepareWAMessageMedia, downloadContentFromMessage } from '@whiskeysockets/baileys'
import { randomBytes } from 'node:crypto'
import { patchAudioStickerProto } from '../../magi/socket.js'

function buildExifChunk(packname, author) {
  const meta = {
    'sticker-pack-id': `com.rei.${randomBytes(4).toString('hex')}`,
    'sticker-pack-name': String(packname || 'Rei Ayanami'),
    'sticker-pack-publisher': String(author || 'MAGI ⦂ UNIT-00'),
    emojis: ['✨']
  }

  const exifAttr = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00
  ])
  const jsonBuf = Buffer.from(JSON.stringify(meta), 'utf8')
  const payload = Buffer.concat([exifAttr, jsonBuf])
  payload.writeUIntLE(jsonBuf.length, 14, 4)

  const header = Buffer.alloc(8)
  header.write('EXIF', 0, 4, 'ascii')
  header.writeUInt32LE(payload.length, 4)

  return payload.length % 2 === 1
    ? Buffer.concat([header, payload, Buffer.from([0x00])])
    : Buffer.concat([header, payload])
}

function setWebpExif(webpBuffer, packname, author) {
  if (!Buffer.isBuffer(webpBuffer) || webpBuffer.length < 16) return webpBuffer
  if (webpBuffer.toString('ascii', 0, 4) !== 'RIFF' || webpBuffer.toString('ascii', 8, 12) !== 'WEBP') {
    return webpBuffer
  }

  const chunks = []
  let hasVp8x = false
  let hasAlpha = false
  let offset = 12

  while (offset + 8 <= webpBuffer.length) {
    const id = webpBuffer.toString('ascii', offset, offset + 4)
    const size = webpBuffer.readUInt32LE(offset + 4)
    const dataStart = offset + 8
    const dataEnd = Math.min(dataStart + size, webpBuffer.length)
    const paddedEnd = dataStart + size + (size % 2)

    if (id !== 'EXIF') {
      const chunkData = Buffer.from(webpBuffer.subarray(dataStart, dataEnd))
      if (id === 'VP8X' && chunkData.length >= 1) {
        hasVp8x = true
        chunkData[0] |= 0x08
      }
      if (id === 'ALPH' || id === 'VP8L') hasAlpha = true

      const header = Buffer.alloc(8)
      header.write(id, 0, 4, 'ascii')
      header.writeUInt32LE(chunkData.length, 4)
      chunks.push(header, chunkData)
      if (chunkData.length % 2 === 1) chunks.push(Buffer.from([0x00]))
    }

    offset = paddedEnd
  }

  if (!hasVp8x) {
    const vp8xHeader = Buffer.alloc(8)
    vp8xHeader.write('VP8X', 0, 4, 'ascii')
    vp8xHeader.writeUInt32LE(10, 4)

    const vp8xData = Buffer.alloc(10)
    vp8xData[0] = 0x08 | (hasAlpha ? 0x10 : 0x00)
    vp8xData[4] = 0xff; vp8xData[5] = 0x01; vp8xData[6] = 0x00
    vp8xData[7] = 0xff; vp8xData[8] = 0x01; vp8xData[9] = 0x00
    chunks.unshift(vp8xHeader, vp8xData)
  }

  chunks.push(buildExifChunk(packname, author))

  const body = Buffer.concat(chunks)
  const riffHeader = Buffer.alloc(12)
  riffHeader.write('RIFF', 0, 4, 'ascii')
  riffHeader.writeUInt32LE(body.length + 4, 4)
  riffHeader.write('WEBP', 8, 4, 'ascii')

  return Buffer.concat([riffHeader, body])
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

async function sendAudioSticker(sock, chat, stickerBuffer, audioBuffer, audioMsg) {
  const prepAud = await prepareWAMessageMedia(
    {
      audio: audioBuffer,
      mimetype: audioMsg?.mimetype || 'audio/mp4',
      ptt: false,
      seconds: audioMsg?.seconds || 5
    },
    { upload: sock.waUploadToServer }
  )

  const p = await prepareWAMessageMedia(
    {
      sticker: stickerBuffer,
      isAnimated: true
    },
    { upload: sock.waUploadToServer }
  )

  patchAudioStickerProto(p.constructor)

  const payload = {
    ...p,
    stickerMessage: {
      ...p.stickerMessage,
      height: p.stickerMessage?.height || 512,
      width: p.stickerMessage?.width || 512,
      isAnimated: true,
      audioMessage: prepAud.audioMessage
    },
    messageContextInfo: {
      messageSecret: randomBytes(32)
    }
  }

  await sock.relayMessage(chat, payload, {})
}

async function downloadQuoted(ctx, quoted) {
  if (!quoted) return null
  if (typeof quoted.download === 'function') return await quoted.download()
  if (typeof ctx.downloadMedia === 'function') return await ctx.downloadMedia(quoted)
  if (typeof ctx.sock?.downloadMediaMessage === 'function') return await ctx.sock.downloadMediaMessage(quoted)
  return null
}

export default {
  id: 'media.wm',
  category: 'media',
  description: {
    ar: 'تغيير حقوق الملصق (ثابت، متحرك، أو بصوت) بدون فقدان الصوت',
    en: 'Change sticker watermark (static, animated, or audio sticker) while preserving audio'
  },
  triggers: {
    ar: ['حقوق', 'سرقة', 'تعديل_حقوق'],
    en: ['wm', 'take', 'steal']
  },
  messages: {
    ar: {
      help: [
        '🏷️ *تغيير حقوق الملصق (WM)*',
        '',
        '• رد على أي ملصق (عادي أو بصوت) بـ `{prefix}{cmd} اسم الحزمة | المؤلف`',
        '• أو رد بـ `{prefix}{cmd}` فقط لوضع حقوق البوت'
      ].join('\n'),
      notSticker: '❌ لازم ترد على *ملصق* عشان أغيّر حقوقه.',
      downloadFail: '❌ فشل تحميل الملصق، جرب تاني.',
      error: '❌ حصل خطأ: {err}'
    },
    en: {
      help: [
        '🏷️ *Sticker Watermark (WM)*',
        '',
        '• Reply to any sticker (normal or audio) with `{prefix}{cmd} Pack Name | Author`',
        '• Or reply with `{prefix}{cmd}` to apply bot metadata'
      ].join('\n'),
      notSticker: '❌ Please reply to a *sticker*.',
      downloadFail: '❌ Failed to download sticker.',
      error: '❌ Error: {err}'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 3
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 'wm' : 'حقوق')
    const quoted = ctx.quoted || ctx.msg?.quoted
    if (!quoted) return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))

    const qMsg = unwrapMsg(quoted.raw?.message || quoted.message || quoted.fakeObj?.message || {})
    const qType = quoted.mtype || quoted.type || ''
    const isSticker = Boolean(qMsg.stickerMessage || qMsg.audioStickerMessage) || qType === 'stickerMessage'
    if (!isSticker) return await ctx.reply(ctx.t('notSticker'))

    const defaultPack = ctx.config?.bot?.name || 'Rei Ayanami'
    const defaultAuthor = ctx.config?.owner?.name || ctx.config?.bot?.author || 'MAGI ⦂ UNIT-00'
    const rawText = String(ctx.text || ctx.args?.join(' ') || '').trim()

    let packname = defaultPack
    let author = defaultAuthor
    if (rawText) {
      const parts = rawText.split(/[|/]/).map((s) => s.trim()).filter(Boolean)
      packname = parts[0] || defaultPack
      author = parts.length >= 2 ? parts.slice(1).join(' ') : ''
    }

    try {
      const buf = await downloadQuoted(ctx, quoted)
      if (!buf?.length) return await ctx.reply(ctx.t('downloadFail'))

      const updated = setWebpExif(buf, packname, author)
      const audioMsg = extractStickerAudio(ctx, quoted)

      if (audioMsg && (audioMsg.url || audioMsg.directPath)) {
        const audioBuf = await downloadAudioMsg(audioMsg)
        if (audioBuf?.length) {
          await sendAudioSticker(ctx.sock, ctx.chat, updated, audioBuf, audioMsg)
          return
        }
      }

      const quotedRaw = ctx.raw || ctx.msg?.raw || undefined
      await ctx.sock.sendMessage(ctx.chat, { sticker: updated }, { quoted: quotedRaw })
    } catch (err) {
      console.error('[WM ERROR]', err)
      await ctx.reply(ctx.t('error', { err: err?.message || String(err) }))
    }
  }
}