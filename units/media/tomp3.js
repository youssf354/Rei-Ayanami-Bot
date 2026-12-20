import { downloadContentFromMessage } from '@whiskeysockets/baileys'
import { randomBytes } from 'node:crypto'
import { exec } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFileSync, unlinkSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const execAsync = promisify(exec)
const IS_LINUX = process.platform === 'linux'

let mp3Queue = Promise.resolve()
function enqueue(task) {
  const run = mp3Queue.then(task, task)
  mp3Queue = run.catch(() => {})
  return run
}

function runLowPriority(cmd, timeout = 90_000) {
  const finalCmd = IS_LINUX ? `nice -n 19 ${cmd}` : cmd
  return execAsync(finalCmd, { timeout, maxBuffer: 2 * 1024 * 1024 })
}

function extractStickerAudio(quoted) {
  const qMsg = quoted?.raw?.message || quoted?.message || quoted?.fakeObj?.message || {}
  const st =
    qMsg.stickerMessage ||
    qMsg.audioStickerMessage?.message?.stickerMessage ||
    (quoted?.type === 'stickerMessage' ? quoted.content : null)
  return st?.audioMessage || qMsg.audioStickerMessage?.audioMessage || null
}

async function downloadAudioMsg(audioMsg) {
  const stream = await downloadContentFromMessage(audioMsg, 'audio')
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  return Buffer.concat(chunks)
}

async function convertToMp3(inputBuffer) {
  const id = `${Date.now()}_${randomBytes(3).toString('hex')}`
  const inPath = join(tmpdir(), `aud_in_${id}.bin`)
  const outPath = join(tmpdir(), `aud_out_${id}.mp3`)

  writeFileSync(inPath, inputBuffer)

  try {
    const cmd = `ffmpeg -y -threads 1 -i "${inPath}" -vn -c:a libmp3lame -b:a 128k -ar 44100 "${outPath}"`
    await runLowPriority(cmd, 90_000)

    if (!existsSync(outPath)) throw new Error('فشل استخراج الصوت')
    return readFileSync(outPath)
  } finally {
    try { if (existsSync(inPath)) unlinkSync(inPath) } catch {}
    try { if (existsSync(outPath)) unlinkSync(outPath) } catch {}
  }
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

export default {
  id: 'media.tomp3',
  category: 'media',
  description: {
    ar: 'استخراج الصوت بصيغة MP3 من أي فيديو أو فويس أو ملصق بصوت',
    en: 'Extract MP3 audio from any video, voice note, or audio sticker'
  },
  triggers: {
    ar: ['لصوت', 'صوت', 'ام_بي_ثري'],
    en: ['tomp3', 'toaudio', 'mp3']
  },
  messages: {
    ar: {
      help: '🎵 رد على أي *فيديو* أو *فويس* أو *ملصق بصوت* بـ `{prefix}{cmd}` لتحويله لملف صوتي MP3.',
      invalidMedia: '❌ لازم ترد على *فيديو* أو *صوت* أو *ملصق بصوت*.',
      noStickerAudio: '❌ الملصق ده مفيهوش صوت.',
      downloadFail: '❌ فشل تحميل الوسائط، جرب تاني.',
      error: '❌ حصل خطأ: {err}'
    },
    en: {
      help: '🎵 Reply to any *video*, *voice note*, or *audio sticker* with `{prefix}{cmd}` to extract MP3.',
      invalidMedia: '❌ Please reply to a *video*, *audio*, or *audio sticker*.',
      noStickerAudio: '❌ This sticker does not contain audio.',
      downloadFail: '❌ Failed to download media.',
      error: '❌ Error: {err}'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 5
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 'tomp3' : 'لصوت')
    const quoted = ctx.quoted || ctx.msg?.quoted
    if (!quoted) return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))

    const qMsg = quoted.raw?.message || quoted.message || quoted.fakeObj?.message || {}
    const qType = quoted.mtype || quoted.type || ''

    const isVideoOrAudio =
      Boolean(qMsg.videoMessage || qMsg.audioMessage) ||
      qType === 'videoMessage' ||
      qType === 'audioMessage'
    const isSticker =
      Boolean(qMsg.stickerMessage || qMsg.audioStickerMessage) ||
      qType === 'stickerMessage'

    if (!isVideoOrAudio && !isSticker) {
      return await ctx.reply(ctx.t('invalidMedia'))
    }

    try {
      let sourceBuf = null

      if (isSticker) {
        const audioMsg = extractStickerAudio(quoted)
        if (!audioMsg || !(audioMsg.url || audioMsg.directPath)) {
          return await ctx.reply(ctx.t('noStickerAudio'))
        }
        await reactSafe(ctx, '⏳')
        sourceBuf = await downloadAudioMsg(audioMsg)
      } else {
        await reactSafe(ctx, '⏳')
        sourceBuf = await downloadQuoted(ctx, quoted)
      }

      if (!sourceBuf?.length) {
        await reactSafe(ctx, '❌')
        return await ctx.reply(ctx.t('downloadFail'))
      }

      const mp3Buf = await enqueue(() => convertToMp3(sourceBuf))
      const quotedRaw = ctx.raw || ctx.msg?.raw || undefined

      await ctx.sock.sendMessage(
        ctx.chat,
        { audio: mp3Buf, mimetype: 'audio/mpeg', ptt: false },
        { quoted: quotedRaw }
      )
      await reactSafe(ctx, '✅')
    } catch (err) {
      console.error('[TOMP3 ERROR]', err)
      await reactSafe(ctx, '❌')
      await ctx.reply(ctx.t('error', { err: err?.message || String(err) }))
    }
  }
}