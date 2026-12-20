const API_BASE = 'https://2b.exrproto.com/api/spotify'
const API_KEY = 'free_bot_2026'
const SPOTIFY_URL_REGEX = /https?:\/\/(?:open\.spotify\.com\/[^\s]+|spotify\.link\/[^\s]+)/i

function extractSpotifyUrl(text = '') {
  const match = String(text || '').match(SPOTIFY_URL_REGEX)
  return match ? match[0].trim() : ''
}

function formatBytes(bytes) {
  const num = Number(bytes || 0)
  if (!num) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(units.length - 1, Math.floor(Math.log(num) / Math.log(1024)))
  return `${(num / Math.pow(1024, i)).toFixed(2)} ${units[i]}`
}

async function fetchJson(url, timeoutMs = 90_000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return await res.json()
}

async function downloadFileBuffer(fileKey) {
  const url = `${API_BASE}/download?file=${encodeURIComponent(fileKey)}`
  const res = await fetch(url, { signal: AbortSignal.timeout(90_000) })
  if (!res.ok) throw new Error(`Download HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

export default {
  id: 'download.spotify',
  category: 'download',
  description: {
    ar: 'تحميل أغاني سبوتيفاي بالرابط بصيغة MP3',
    en: 'Download Spotify tracks by URL as MP3'
  },
  triggers: {
    ar: ['سبوتيفاي', 'سبوتفاي', 'اغنية', 'أغنية'],
    en: ['spotify', 'sp', 'spdl']
  },
  messages: {
    ar: {
      noUrl: '❌ يرجى إرسال رابط سبوتيفاي مع الأمر أو الرد على رسالة تحتوي على رابط.\nمثال: `{prefix}سبوتيفاي https://open.spotify.com/track/...`',
      failed: '❌ تعذر تحميل الأغنية، تأكد من صحة الرابط وحاول مجدداً.',
      trackCaption: [
        '🎧 *{title}*',
        '📦 *الحجم:* {size}',
        '',
        '⏳ جاري إرسال الملف الصوتي...'
      ].join('\n')
    },
    en: {
      noUrl: '❌ Please provide a Spotify URL or reply to a message containing one.\nExample: `{prefix}spotify https://open.spotify.com/track/...`',
      failed: '❌ Failed to download the track. Please check the link and try again.',
      trackCaption: [
        '🎧 *{title}*',
        '📦 *Size:* {size}',
        '',
        '⏳ Sending audio file...'
      ].join('\n')
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 5
  },
  async execute(ctx) {
    const url = extractSpotifyUrl(ctx.text) || extractSpotifyUrl(ctx.quoted?.text || '')
    if (!url) {
      return await ctx.reply(ctx.t('noUrl', { prefix: ctx.prefix }))
    }

    await ctx.react('⏳').catch(() => {})

    try {
      const apiUrl = `${API_BASE}/public?url=${encodeURIComponent(url)}&api_key=${API_KEY}`
      const data = await fetchJson(apiUrl)

      if (!data?.success || !data?.fileKey) {
        throw new Error(data?.message || 'Invalid API response')
      }

      const title = String(data.title || 'Spotify Track').trim()
      const size = formatBytes(data.size)
      const caption = ctx.t('trackCaption', { title, size })

      if (data.cover) {
        await ctx.send(
          {
            image: { url: data.cover },
            caption
          },
          { quoted: ctx.raw }
        ).catch(() => {})
      } else {
        await ctx.reply(caption).catch(() => {})
      }

      const buffer = await downloadFileBuffer(data.fileKey)

      await ctx.send(
        {
          audio: buffer,
          mimetype: data.mime || 'audio/mpeg',
          fileName: data.filename || `${title}.mp3`
        },
        { quoted: ctx.raw }
      )

      await ctx.react('✅').catch(() => {})
    } catch {
      await ctx.react('❌').catch(() => {})
      await ctx.reply(ctx.t('failed'))
    }
  }
}