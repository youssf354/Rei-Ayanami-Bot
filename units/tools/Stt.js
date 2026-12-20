import { downloadMediaMessage } from '@whiskeysockets/baileys'

const API_BASE = 'https://2b.exrproto.com/api/stt'
const API_KEY = 'free_bot_2026'
const AUDIO_URL_REGEX = /https?:\/\/[^\s]+/i

function extractUrl(text = '') {
  const match = String(text || '').match(AUDIO_URL_REGEX)
  return match ? match[0].trim() : ''
}

function extractLang(args = []) {
  const first = String(args[0] || '').trim().toLowerCase()
  if (/^[a-z]{2,3}$/.test(first)) return first
  return ''
}

function cleanMimeType(mime = '') {
  const clean = String(mime || '').split(';')[0].trim().toLowerCase()
  return clean.startsWith('audio/') ? clean : 'audio/ogg'
}

async function getQuotedAudioBuffer(ctx) {
  const target = ctx.quoted || ctx.msg
  if (!target) return null

  const mime =
    target.mimetype ||
    target.mime ||
    target.media?.mimetype ||
    target.msg?.mimetype ||
    target.message?.audioMessage?.mimetype ||
    ''

  const isAudio = Boolean(
    mime.startsWith('audio/') ||
    target.type === 'audioMessage' ||
    target.mtype === 'audioMessage' ||
    target.media?.type === 'audioMessage' ||
    target.isAudio
  )

  if (!isAudio) return null

  let buffer = null

  try {
    if (typeof target.download === 'function') {
      buffer = await target.download()
    } else if (typeof ctx.downloadMedia === 'function') {
      buffer = await ctx.downloadMedia(target)
    } else if (typeof ctx.download === 'function') {
      buffer = await ctx.download(target)
    }
  } catch {}

  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    try {
      const rawMsg = target.raw || target.fakeObj || (target.message ? target : null)
      if (rawMsg) {
        buffer = await downloadMediaMessage(
          rawMsg,
          'buffer',
          {},
          { reuploadRequest: ctx.sock.updateMediaMessage }
        )
      }
    } catch {}
  }

  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) return null
  return { buffer, mime: cleanMimeType(mime) }
}

export default {
  id: 'tools.stt',
  category: 'tools',
  description: {
    ar: 'تحويل الرسائل الصوتية والملفات الصوتية إلى نص مكتوب',
    en: 'Convert voice notes and audio files into written text'
  },
  triggers: {
    ar: ['تفريغ', 'نص', 'صوت_لنص', 'استخراج_نص'],
    en: ['stt', 'transcribe', 'voice2text']
  },
  messages: {
    ar: {
      noAudio: '❌ يرجى الرد على رسالة صوتية (فويس) أو إرسال رابط ملف صوتي.\nمثال: `{prefix}تفريغ` بالرد على فويس.',
      empty: '⚠️ لم يتم التعرف على أي كلام واضح في الملف الصوتي.',
      failed: '❌ تعذر تحويل الصوت إلى نص، حاول مجدداً.',
      result: '📝 *النص المستخرج:*\n\n{text}'
    },
    en: {
      noAudio: '❌ Please reply to a voice note/audio message or provide an audio URL.\nExample: reply with `{prefix}stt`.',
      empty: '⚠️ No clear speech was detected in the audio.',
      failed: '❌ Failed to transcribe the audio. Please try again.',
      result: '📝 *Transcribed Text:*\n\n{text}'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 5
  },
  async execute(ctx) {
    const lang = extractLang(ctx.args)
    const audioUrl = extractUrl(ctx.text) || extractUrl(ctx.quoted?.text || '')

    await ctx.react('⏳').catch(() => {})

    try {
      const params = new URLSearchParams({ api_key: API_KEY })
      if (lang) params.set('lang', lang)

      let res
      if (audioUrl) {
        params.set('url', audioUrl)
        res = await fetch(`${API_BASE}/public?${params.toString()}`, {
          signal: AbortSignal.timeout(60_000)
        })
      } else {
        const audioData = await getQuotedAudioBuffer(ctx)
        if (!audioData) {
          await ctx.react('❌').catch(() => {})
          return await ctx.reply(ctx.t('noAudio', { prefix: ctx.prefix }))
        }

        res = await fetch(`${API_BASE}/public?${params.toString()}`, {
          method: 'POST',
          headers: {
            'Content-Type': audioData.mime,
            'Content-Length': String(audioData.buffer.length)
          },
          body: audioData.buffer,
          signal: AbortSignal.timeout(60_000)
        })
      }

      const data = await res.json().catch(() => ({}))

      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `HTTP ${res.status}`)
      }

      const text = String(data.text || '').trim()
      if (!text) {
        await ctx.react('⚠️').catch(() => {})
        return await ctx.reply(ctx.t('empty'))
      }

      await ctx.reply(ctx.t('result', { text }))
      await ctx.react('✅').catch(() => {})
    } catch (err) {
      console.error('[STT Error]', err)
      await ctx.react('❌').catch(() => {})
      await ctx.reply(ctx.t('failed'))
    }
  }
}