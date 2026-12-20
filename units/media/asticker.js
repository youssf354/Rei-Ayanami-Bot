import { prepareWAMessageMedia } from '@whiskeysockets/baileys'
import { randomBytes } from 'node:crypto'
import { exec } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFileSync, unlinkSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const execAsync = promisify(exec)
const pending = new Map()
let isPatched = false

const MAX_DURATION_SEC = 60 // يعمل الفيديو كامل حتى 60 ثانية (حد أمان للسيرفر)
const MAX_STICKER_BYTES = 950 * 1024
const PENDING_TTL_MS = 3 * 60 * 1000
const IS_LINUX = process.platform === 'linux'

// ═══════════════════════════════════════════════════════════════
// طابور عالمي (عملية ffmpeg واحدة فقط في نفس الوقت لكل البوتات)
// ═══════════════════════════════════════════════════════════════

let jobQueue = Promise.resolve()

function enqueueJob(task) {
  const run = jobQueue.then(task, task)
  jobQueue = run.catch(() => {})
  return run
}

function runLowPriority(cmd, timeout = 120_000) {
  const finalCmd = IS_LINUX ? `nice -n 19 ${cmd}` : cmd
  return execAsync(finalCmd, { timeout, maxBuffer: 2 * 1024 * 1024 })
}

// تنظيف الرام تلقائياً من الطلبات غير المكتملة
setInterval(() => {
  const now = Date.now()
  for (const [k, v] of pending) {
    if (now - (v.ts || 0) > PENDING_TTL_MS) pending.delete(k)
  }
}, 60_000).unref?.()

// ═══════════════════════════════════════════════════════════════
// باتش البروتوكول لدعم الملصقات بالصوت
// ═══════════════════════════════════════════════════════════════

function patchProto(M) {
  if (isPatched) return
  isPatched = true

  const patches = [
    [M, 'audioStickerMessage', 1074, M.FutureProofMessage],
    [M.StickerMessage, 'audioMessage', 210, M.AudioMessage]
  ]

  for (const [type, field, tag, schema] of patches) {
    if (!type || !schema) continue
    const origEncode = type.encode
    type.encode = (message, writer) =>
      message[field]
        ? schema
            .encode(
              message[field],
              origEncode(message, writer).uint32(tag).fork()
            )
            .ldelim()
        : origEncode(message, writer)
  }
}

// ═══════════════════════════════════════════════════════════════
// حقن حقوق البوت (EXIF) مباشرة في WebP
// ═══════════════════════════════════════════════════════════════

function addWebpExif(webpBuffer, packname = 'Rei Bot', author = 'PROTOTYPE') {
  try {
    if (!Buffer.isBuffer(webpBuffer) || webpBuffer.length < 16) return webpBuffer
    if (webpBuffer.toString('ascii', 0, 4) !== 'RIFF' || webpBuffer.toString('ascii', 8, 12) !== 'WEBP') {
      return webpBuffer
    }

    const meta = {
      'sticker-pack-id': `com.rei.${randomBytes(4).toString('hex')}`,
      'sticker-pack-name': String(packname || 'Rei Bot'),
      'sticker-pack-publisher': String(author || 'PROTOTYPE'),
      emojis: ['✨']
    }

    const exifAttr = Buffer.from([
      0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
      0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x16, 0x00, 0x00, 0x00
    ])
    const jsonBuf = Buffer.from(JSON.stringify(meta), 'utf8')
    const exifPayload = Buffer.concat([exifAttr, jsonBuf])
    exifPayload.writeUIntLE(jsonBuf.length, 14, 4)

    const chunks = []
    let hasVp8x = false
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
        const header = Buffer.alloc(8)
        header.write(id, 0, 4, 'ascii')
        header.writeUInt32LE(chunkData.length, 4)
        chunks.push(header, chunkData)
        if (chunkData.length % 2 === 1) chunks.push(Buffer.from([0x00]))
      }

      offset = paddedEnd
    }

    if (!hasVp8x) return webpBuffer

    const exifHeader = Buffer.alloc(8)
    exifHeader.write('EXIF', 0, 4, 'ascii')
    exifHeader.writeUInt32LE(exifPayload.length, 4)
    chunks.push(exifHeader, exifPayload)
    if (exifPayload.length % 2 === 1) chunks.push(Buffer.from([0x00]))

    const body = Buffer.concat(chunks)
    const riffHeader = Buffer.alloc(12)
    riffHeader.write('RIFF', 0, 4, 'ascii')
    riffHeader.writeUInt32LE(body.length + 4, 4)
    riffHeader.write('WEBP', 8, 4, 'ascii')

    return Buffer.concat([riffHeader, body])
  } catch {
    return webpBuffer
  }
}

// ═══════════════════════════════════════════════════════════════
// فحص الفيديو في استدعاء ffprobe واحد فقط (مدة + فريمات + صوت)
// ═══════════════════════════════════════════════════════════════

async function probeVideo(inputPath) {
  try {
    const { stdout } = await execAsync(
      `ffprobe -v error -show_entries format=duration:stream=codec_type,avg_frame_rate -of json "${inputPath}"`,
      { timeout: 10_000 }
    )
    const info = JSON.parse(stdout || '{}')
    const streams = Array.isArray(info.streams) ? info.streams : []
    const vStream = streams.find((s) => s.codec_type === 'video')
    const hasAudio = streams.some((s) => s.codec_type === 'audio')

    let fps = 15
    const rawFps = vStream?.avg_frame_rate || ''
    if (rawFps.includes('/')) {
      const [num, den] = rawFps.split('/').map(Number)
      if (num > 0 && den > 0) fps = Math.round(num / den)
    } else if (parseFloat(rawFps) > 0) {
      fps = Math.round(parseFloat(rawFps))
    }

    const durRaw = Math.ceil(parseFloat(info?.format?.duration || MAX_DURATION_SEC))
    const duration = Number.isFinite(durRaw) && durRaw > 0 ? Math.min(durRaw, MAX_DURATION_SEC) : MAX_DURATION_SEC

    return {
      fps: Math.min(Math.max(fps || 15, 8), 24),
      duration,
      hasAudio
    }
  } catch {
    return { fps: 15, duration: MAX_DURATION_SEC, hasAudio: true }
  }
}

// ═══════════════════════════════════════════════════════════════
// تحويل خفيف وسريع يعمل الفيديو كامل مع الحفاظ على حد 950KB
// ═══════════════════════════════════════════════════════════════

async function videoToStickerAndAudio(videoBuffer, packname, author) {
  const id = `${Date.now()}_${randomBytes(3).toString('hex')}`
  const inPath = join(tmpdir(), `astk_in_${id}.mp4`)
  const webpPath = join(tmpdir(), `astk_out_${id}.webp`)
  const m4aPath = join(tmpdir(), `astk_aud_${id}.m4a`)

  writeFileSync(inPath, videoBuffer)

  try {
    const { fps: srcFps, duration, hasAudio } = await probeVideo(inPath)

    // اختيار إعدادات متدرجة حسب طول الفيديو عشان يكمل للآخر تحت 950KB
    const preset =
      duration <= 8
        ? { fps: Math.min(srcFps, 18), size: 384, q: 40 }
        : duration <= 15
          ? { fps: Math.min(srcFps, 14), size: 320, q: 32 }
          : duration <= 30
            ? { fps: Math.min(srcFps, 10), size: 256, q: 24 }
            : { fps: Math.min(srcFps, 8), size: 224, q: 18 }

    const encodeWebp = async ({ fps, size, q }) => {
      const vf = `fps=${fps},scale=${size}:${size}:force_original_aspect_ratio=increase:flags=fast_bilinear,crop=${size}:${size}`
      const cmd = `ffmpeg -y -threads 1 -i "${inPath}" -t ${duration} -vf "${vf}" -c:v libwebp -lossless 0 -compression_level 1 -q:v ${q} -loop 0 -preset default -an "${webpPath}"`
      await runLowPriority(cmd, 120_000)
      return existsSync(webpPath) ? readFileSync(webpPath) : null
    }

    let stickerBuf = await encodeWebp(preset)

    // محاولة احتياطية واحدة فقط لو الحجم تخطى 950KB في الفيديوهات الطويلة
    if (stickerBuf && stickerBuf.length > MAX_STICKER_BYTES) {
      stickerBuf = await encodeWebp({
        fps: Math.min(preset.fps, duration > 25 ? 6 : 8),
        size: duration > 25 ? 192 : 224,
        q: 15
      })
    }

    if (!stickerBuf?.length) {
      throw new Error('فشل تحويل الفيديو إلى ملصق')
    }

    // استخراج الصوت كامل بنفس مدة الفيديو وبمعدل بت خفيف
    const audCmd = hasAudio
      ? `ffmpeg -y -threads 1 -i "${inPath}" -t ${duration} -vn -c:a aac -b:a 64k -ar 22050 -ac 1 "${m4aPath}"`
      : `ffmpeg -y -threads 1 -f lavfi -i anullsrc=r=22050:cl=mono -t ${Math.min(duration, 3)} -c:a aac -b:a 64k "${m4aPath}"`

    await runLowPriority(audCmd, 60_000)

    if (!existsSync(m4aPath)) {
      throw new Error('فشل استخراج الصوت')
    }

    const m4aBuffer = readFileSync(m4aPath)
    const withExif = addWebpExif(stickerBuf, packname, author)

    return {
      stickerBuffer: withExif,
      m4aBuffer,
      seconds: duration
    }
  } finally {
    for (const f of [inPath, webpPath, m4aPath]) {
      try { if (existsSync(f)) unlinkSync(f) } catch {}
    }
  }
}

async function extractAudioOnly(audioBuffer) {
  const id = `${Date.now()}_${randomBytes(3).toString('hex')}`
  const inPath = join(tmpdir(), `aud_in_${id}.bin`)
  const outPath = join(tmpdir(), `aud_out_${id}.m4a`)

  writeFileSync(inPath, audioBuffer)

  try {
    const cmd = `ffmpeg -y -threads 1 -i "${inPath}" -t ${MAX_DURATION_SEC} -vn -c:a aac -b:a 64k -ar 22050 -ac 1 "${outPath}"`
    await runLowPriority(cmd, 60_000)

    if (!existsSync(outPath)) throw new Error('فشل معالجة الصوت')
    const m4aBuffer = readFileSync(outPath)

    let seconds = 5
    try {
      const { stdout } = await execAsync(
        `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${outPath}"`,
        { timeout: 8000 }
      )
      const s = Math.ceil(parseFloat(stdout.trim()))
      if (Number.isFinite(s) && s > 0) seconds = s
    } catch {}

    return { m4aBuffer, seconds }
  } finally {
    try { if (existsSync(inPath)) unlinkSync(inPath) } catch {}
    try { if (existsSync(outPath)) unlinkSync(outPath) } catch {}
  }
}

async function sendAudioSticker(sock, chat, stickerBuffer, m4aBuffer, seconds) {
  const prepAud = await prepareWAMessageMedia(
    {
      audio: m4aBuffer,
      mimetype: 'audio/mp4',
      ptt: false,
      seconds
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

  patchProto(p.constructor)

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

async function reactSafe(ctx, emoji) {
  try {
    if (typeof ctx.react === 'function') return await ctx.react(emoji)
    const key = ctx.raw?.key || ctx.msg?.key
    if (ctx.sock && key) {
      await ctx.sock.sendMessage(ctx.chat, { react: { text: emoji, key } })
    }
  } catch {}
}

async function downloadQuotedMedia(ctx, quoted) {
  if (!quoted) return null
  if (typeof quoted.download === 'function') return await quoted.download()
  if (typeof ctx.downloadMedia === 'function') return await ctx.downloadMedia(quoted)
  if (typeof ctx.sock?.downloadMediaMessage === 'function') {
    return await ctx.sock.downloadMediaMessage(quoted)
  }
  return null
}

// ═══════════════════════════════════════════════════════════════
// أمر البوت: units/media/asticker.js
// ═══════════════════════════════════════════════════════════════

export default {
  id: 'media.asticker',
  category: 'media',
  description: {
    ar: 'تحويل فيديو أو (ملصق + صوت) إلى ملصق متحرك بصوت وحقوق البوت',
    en: 'Convert a video or (sticker + audio) into an animated audio sticker with bot metadata'
  },
  triggers: {
    ar: ['صوت_استيكر', 'صوت_ستيك', 'ملصق_صوت'],
    en: ['asticker', 'audiosticker']
  },
  messages: {
    ar: {
      help: [
        '🎵 *ملصق بصوت (Audio Sticker)*',
        '',
        '• *من فيديو:* رد على أي فيديو (حتى 60 ثانية) بـ `{prefix}{cmd}`',
        '• *دمج يدوي:* رد على *ملصق* بـ `{prefix}{cmd}` ثم رد على *صوت* بـ `{prefix}{cmd}`'
      ].join('\n'),
      invalidMedia: '❌ لازم ترد على *فيديو* أو *ملصق* أو *صوت*.',
      downloadFail: '❌ فشل تحميل الوسائط، جرب تاني.',
      needSticker: '✅ تم تجهيز الصوت، دلوقتي رد على *ملصق* بـ `{prefix}{cmd}`',
      needAudio: '✅ تم حفظ الملصق، دلوقتي رد على *صوت* بـ `{prefix}{cmd}`',
      error: '❌ حصل خطأ: {err}'
    },
    en: {
      help: [
        '🎵 *Audio Sticker*',
        '',
        '• *From video:* Reply to a video (up to 60s) with `{prefix}{cmd}`',
        '• *Manual merge:* Reply to a *sticker* with `{prefix}{cmd}`, then reply to an *audio* with `{prefix}{cmd}`'
      ].join('\n'),
      invalidMedia: '❌ Please reply to a *video*, *sticker*, or *audio*.',
      downloadFail: '❌ Failed to download media, please try again.',
      needSticker: '✅ Audio saved. Now reply to a *sticker* with `{prefix}{cmd}`',
      needAudio: '✅ Sticker saved. Now reply to an *audio* with `{prefix}{cmd}`',
      error: '❌ Error: {err}'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 8
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 'asticker' : 'صوت_استيكر')
    const quoted = ctx.quoted || ctx.msg?.quoted

    if (!quoted) {
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))
    }

    const qMsg = quoted.message || quoted.fakeObj?.message || {}
    const mtype = quoted.mtype || quoted.type || ''

    const hasVideo = Boolean(qMsg.videoMessage) || mtype === 'videoMessage'
    const hasAudio = Boolean(qMsg.audioMessage) || mtype === 'audioMessage'
    const hasSticker = Boolean(qMsg.stickerMessage) || mtype === 'stickerMessage'

    if (!hasVideo && !hasAudio && !hasSticker) {
      return await ctx.reply(ctx.t('invalidMedia'))
    }

    const packname = ctx.config?.bot?.name || 'Rei Ayanami'
    const author = ctx.config?.owner?.name || ctx.config?.bot?.author || 'MAGI ⦂ UNIT-00'

    try {
      if (hasVideo) {
        await reactSafe(ctx, '⏳')
        const vidBuf = await downloadQuotedMedia(ctx, quoted)
        if (!vidBuf?.length) {
          await reactSafe(ctx, '❌')
          return await ctx.reply(ctx.t('downloadFail'))
        }

        const { stickerBuffer, m4aBuffer, seconds } = await enqueueJob(() =>
          videoToStickerAndAudio(vidBuf, packname, author)
        )

        await sendAudioSticker(ctx.sock, ctx.chat, stickerBuffer, m4aBuffer, seconds)
        await reactSafe(ctx, '✅')
        return
      }

      const key = `${ctx.chat}:${ctx.sender}`
      const state = pending.get(key) || {}
      state.ts = Date.now()

      if (hasSticker) {
        const buf = await downloadQuotedMedia(ctx, quoted)
        if (!buf?.length) return await ctx.reply(ctx.t('downloadFail'))
        state.sticker = addWebpExif(buf, packname, author)
      }

      if (hasAudio) {
        const audBuf = await downloadQuotedMedia(ctx, quoted)
        if (!audBuf?.length) return await ctx.reply(ctx.t('downloadFail'))
        const { m4aBuffer, seconds } = await enqueueJob(() => extractAudioOnly(audBuf))
        state.m4aBuffer = m4aBuffer
        state.seconds = seconds
      }

      if (!state.sticker) {
        pending.set(key, state)
        return await ctx.reply(ctx.t('needSticker', { prefix: ctx.prefix, cmd }))
      }

      if (!state.m4aBuffer) {
        pending.set(key, state)
        return await ctx.reply(ctx.t('needAudio', { prefix: ctx.prefix, cmd }))
      }

      pending.delete(key)
      await reactSafe(ctx, '⏳')
      await sendAudioSticker(ctx.sock, ctx.chat, state.sticker, state.m4aBuffer, state.seconds || 5)
      await reactSafe(ctx, '✅')
    } catch (err) {
      console.error('[AUDIOSTICKER ERROR]', err)
      await reactSafe(ctx, '❌')
      await ctx.reply(ctx.t('error', { err: err?.message || String(err) }))
    }
  }
}