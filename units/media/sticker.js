import { randomBytes } from 'node:crypto'
import { exec } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFileSync, unlinkSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'

const execAsync = promisify(exec)

const MAX_VIDEO_SEC = 10
const MAX_STICKER_BYTES = 950 * 1024
const IS_LINUX = process.platform === 'linux'

// ═══════════════════════════════════════════════════════════════
// طابور عالمي (عملية ffmpeg واحدة فقط في نفس الوقت لكل البوتات)
// ═══════════════════════════════════════════════════════════════

let videoQueue = Promise.resolve()

function enqueueVideo(task) {
  const run = videoQueue.then(task, task)
  videoQueue = run.catch(() => {})
  return run
}

function runLowPriority(cmd, timeout = 90_000) {
  const finalCmd = IS_LINUX ? `nice -n 19 ${cmd}` : cmd
  return execAsync(finalCmd, { timeout, maxBuffer: 2 * 1024 * 1024 })
}

// ═══════════════════════════════════════════════════════════════
// حقن حقوق البوت (EXIF) في WebP ثابت أو متحرك بدون مكتبات خارجية
// ═══════════════════════════════════════════════════════════════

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

function addWebpExif(webpBuffer, packname, author, width = 512, height = 512) {
  try {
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
          chunkData[0] |= 0x08 // تفعيل علم EXIF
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

    // لو الملف ثابت بدون VP8X نضيف رأس VP8X عشان واتساب يقرأ الـ EXIF
    if (!hasVp8x) {
      const vp8xHeader = Buffer.alloc(8)
      vp8xHeader.write('VP8X', 0, 4, 'ascii')
      vp8xHeader.writeUInt32LE(10, 4)

      const vp8xData = Buffer.alloc(10)
      vp8xData[0] = 0x08 | (hasAlpha ? 0x10 : 0x00) // EXIF (+ Alpha لو موجود)
      const w = Math.max(1, Math.min(width, 16777216)) - 1
      const h = Math.max(1, Math.min(height, 16777216)) - 1
      vp8xData[4] = w & 0xff
      vp8xData[5] = (w >> 8) & 0xff
      vp8xData[6] = (w >> 16) & 0xff
      vp8xData[7] = h & 0xff
      vp8xData[8] = (h >> 8) & 0xff
      vp8xData[9] = (h >> 16) & 0xff

      chunks.unshift(vp8xHeader, vp8xData)
    }

    chunks.push(buildExifChunk(packname, author))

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
// تحويل الصور الثابتة بـ sharp (سريع جداً بدون ffmpeg)
// ═══════════════════════════════════════════════════════════════

async function imageToSticker(imgBuffer, packname, author, crop = false) {
  const webp = await sharp(imgBuffer)
    .resize(512, 512, {
      fit: crop ? 'cover' : 'contain',
      position: 'center',
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    })
    .webp({ quality: 80, effort: 2 })
    .toBuffer()

  return addWebpExif(webp, packname, author, 512, 512)
}

// ═══════════════════════════════════════════════════════════════
// تحويل الفيديو / GIF بـ ffmpeg خفيف (thread واحد + أولوية منخفضة)
// ═══════════════════════════════════════════════════════════════

async function getVideoDuration(inputPath) {
  try {
    const { stdout } = await execAsync(
      `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${inputPath}"`,
      { timeout: 8000 }
    )
    const sec = Math.ceil(parseFloat(stdout.trim()))
    return Number.isFinite(sec) && sec > 0 ? Math.min(sec, MAX_VIDEO_SEC) : MAX_VIDEO_SEC
  } catch {
    return MAX_VIDEO_SEC
  }
}

async function videoToSticker(videoBuffer, packname, author, crop = false) {
  const id = `${Date.now()}_${randomBytes(3).toString('hex')}`
  const inPath = join(tmpdir(), `stk_in_${id}.mp4`)
  const outPath = join(tmpdir(), `stk_out_${id}.webp`)

  writeFileSync(inPath, videoBuffer)

  try {
    const duration = await getVideoDuration(inPath)

    const preset =
      duration <= 5
        ? { fps: 15, size: 384, q: 42 }
        : { fps: 12, size: 320, q: 32 }

    const encode = async ({ fps, size, q }) => {
      const scaleFilter = crop
        ? `scale=${size}:${size}:force_original_aspect_ratio=increase:flags=fast_bilinear,crop=${size}:${size}`
        : `scale=${size}:${size}:force_original_aspect_ratio=decrease:flags=fast_bilinear,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`

      const vf = `fps=${fps},${scaleFilter}`
      const cmd = `ffmpeg -y -threads 1 -i "${inPath}" -t ${duration} -vf "${vf}" -c:v libwebp -lossless 0 -compression_level 1 -q:v ${q} -loop 0 -preset default -an "${outPath}"`
      await runLowPriority(cmd, 90_000)
      return existsSync(outPath) ? readFileSync(outPath) : null
    }

    let buf = await encode(preset)

    if (buf && buf.length > MAX_STICKER_BYTES) {
      buf = await encode({ fps: 10, size: 256, q: 22 })
    }

    if (!buf?.length) throw new Error('فشل تحويل الفيديو إلى ملصق')
    return addWebpExif(buf, packname, author, 512, 512)
  } finally {
    try { if (existsSync(inPath)) unlinkSync(inPath) } catch {}
    try { if (existsSync(outPath)) unlinkSync(outPath) } catch {}
  }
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

async function downloadTargetMedia(ctx, target) {
  if (!target) return null
  if (typeof target.download === 'function') return await target.download()
  if (typeof ctx.downloadMedia === 'function') return await ctx.downloadMedia(target)
  if (typeof ctx.sock?.downloadMediaMessage === 'function') {
    return await ctx.sock.downloadMediaMessage(target)
  }
  return null
}

function parseMetaArgs(rawText, defaultPack, defaultAuthor) {
  let text = String(rawText || '').trim()
  let crop = false

  if (/\b(crop|قص|مربع)\b/i.test(text)) {
    crop = true
    text = text.replace(/\b(crop|قص|مربع)\b/gi, '').trim()
  }

  if (!text) return { packname: defaultPack, author: defaultAuthor, crop }

  const parts = text.split(/[|/]/).map((s) => s.trim()).filter(Boolean)
  if (parts.length >= 2) {
    return { packname: parts[0], author: parts.slice(1).join(' '), crop }
  }
  return { packname: parts[0] || defaultPack, author: defaultAuthor, crop }
}

// ═══════════════════════════════════════════════════════════════
// أمر البوت: units/media/sticker.js
// ═══════════════════════════════════════════════════════════════

export default {
  id: 'media.sticker',
  category: 'media',
  description: {
    ar: 'تحويل الصور والفيديوهات القصيرة إلى ملصق بحقوق البوت (نسخة خفيفة)',
    en: 'Convert images and short videos into stickers with bot metadata (low CPU/RAM)'
  },
  triggers: {
    ar: ['ملصق', 'ستيكر', 'استيكر'],
    en: ['sticker', 's', 'stiker']
  },
  messages: {
    ar: {
      help: [
        '🎨 *صانع الملصقات (Sticker)*',
        '',
        '• رد على *صورة* أو *فيديو* (حتى 10 ثواني) بـ `{prefix}{cmd}`',
        '• *ملصق مربع (قص):* `{prefix}{cmd} قص`',
        '• *حقوق مخصصة:* `{prefix}{cmd} اسم الحزمة | المؤلف`'
      ].join('\n'),
      invalidMedia: '❌ لازم ترد على *صورة* أو *فيديو* أو تبعتهم مع الأمر.',
      downloadFail: '❌ فشل تحميل الوسائط، جرب تاني.',
      error: '❌ حصل خطأ: {err}'
    },
    en: {
      help: [
        '🎨 *Sticker Maker*',
        '',
        '• Reply to an *image* or *video* (up to 10s) with `{prefix}{cmd}`',
        '• *Square crop:* `{prefix}{cmd} crop`',
        '• *Custom rights:* `{prefix}{cmd} Pack Name | Author`'
      ].join('\n'),
      invalidMedia: '❌ Please reply to an *image* or *video*, or send one with the command.',
      downloadFail: '❌ Failed to download media, please try again.',
      error: '❌ Error: {err}'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 4
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 's' : 'ملصق')
    const quoted = ctx.quoted || ctx.msg?.quoted
    const selfMsg = ctx.msg || ctx.raw

    const qMsg = quoted?.message || quoted?.fakeObj?.message || {}
    const qType = quoted?.mtype || quoted?.type || ''

    const sMsg = selfMsg?.message || {}
    const sType = selfMsg?.mtype || selfMsg?.type || ''

    const quotedHasImage = Boolean(qMsg.imageMessage) || qType === 'imageMessage'
    const quotedHasVideo = Boolean(qMsg.videoMessage) || qType === 'videoMessage'
    const quotedHasSticker = Boolean(qMsg.stickerMessage) || qType === 'stickerMessage'

    const selfHasImage = Boolean(sMsg.imageMessage) || sType === 'imageMessage'
    const selfHasVideo = Boolean(sMsg.videoMessage) || sType === 'videoMessage'

    const target = (quotedHasImage || quotedHasVideo || quotedHasSticker)
      ? quoted
      : (selfHasImage || selfHasVideo)
        ? selfMsg
        : null

    if (!target) {
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))
    }

    const isImage = target === quoted ? quotedHasImage : selfHasImage
    const isVideo = target === quoted ? quotedHasVideo : selfHasVideo
    const isSticker = target === quoted && quotedHasSticker

    if (!isImage && !isVideo && !isSticker) {
      return await ctx.reply(ctx.t('invalidMedia'))
    }

    const defaultPack = ctx.config?.bot?.name || 'Rei Ayanami'
    const defaultAuthor = ctx.config?.owner?.name || ctx.config?.bot?.author || 'MAGI ⦂ UNIT-00'
    const rawText = String(ctx.text || ctx.args?.join(' ') || '').trim()
    const { packname, author, crop } = parseMetaArgs(rawText, defaultPack, defaultAuthor)

    try {
      await reactSafe(ctx, '⏳')

      const buffer = await downloadTargetMedia(ctx, target)
      if (!buffer?.length) {
        await reactSafe(ctx, '❌')
        return await ctx.reply(ctx.t('downloadFail'))
      }

      let stickerBuf
      if (isSticker) {
        stickerBuf = addWebpExif(buffer, packname, author)
      } else if (isImage) {
        stickerBuf = await imageToSticker(buffer, packname, author, crop)
      } else {
        stickerBuf = await enqueueVideo(() => videoToSticker(buffer, packname, author, crop))
      }

      const quotedRaw = ctx.raw || ctx.msg?.raw || undefined
      await ctx.sock.sendMessage(ctx.chat, { sticker: stickerBuf }, { quoted: quotedRaw })
      await reactSafe(ctx, '✅')
    } catch (err) {
      console.error('[STICKER ERROR]', err)
      await reactSafe(ctx, '❌')
      await ctx.reply(ctx.t('error', { err: err?.message || String(err) }))
    }
  }
}