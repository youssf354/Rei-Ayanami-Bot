const API_BASE = 'https://2b.exrproto.com/api/tiktok'
const API_KEY = 'free_bot_2026'
const TIKTOK_URL_REGEX = /https?:\/\/(?:(?:www|m|vm|vt)\.)?tiktok\.com\/[^\s]+/i

function extractTikTokUrl(text = '') {
  const match = String(text || '').match(TIKTOK_URL_REGEX)
  return match ? match[0].trim() : ''
}

function formatBytes(bytes) {
  const num = Number(bytes || 0)
  if (!num) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(units.length - 1, Math.floor(Math.log(num) / Math.log(1024)))
  return `${(num / Math.pow(1024, i)).toFixed(2)} ${units[i]}`
}

async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(25_000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return await res.json()
}

async function downloadFileBuffer(fileKey) {
  const url = `${API_BASE}/download?file=${encodeURIComponent(fileKey)}`
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) })
  if (!res.ok) throw new Error(`Download HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

export default {
  id: 'download.tiktok',
  category: 'download',
  description: {
    ar: 'تحميل فيديوهات وصوتيات تيك توك بدون علامة مائية',
    en: 'Download TikTok videos and audio without watermark'
  },
  triggers: {
    ar: ['تيكتوك', 'تيك', 'تيك_توك'],
    en: ['tiktok', 'tt', 'ttdl']
  },
  messages: {
    ar: {
      noUrl: '❌ يرجى إرسال رابط تيك توك مع الأمر أو الرد على رسالة تحتوي على رابط.\nمثال: `{prefix}تيكتوك https://vt.tiktok.com/...`',
      fetchingInfo: '⏳ جاري جلب تفاصيل الفيديو...',
      downloading: '⏳ جاري تحميل {type}...',
      failed: '❌ تعذر تحميل المحتوى، تأكد من صحة الرابط وحاول مجدداً.',
      videoLabel: '🎬 تحميل الفيديو',
      audioLabel: '🎵 تحميل الصوت',
      typeVideo: 'الفيديو',
      typeAudio: 'الصوت',
      cardTitle: '📱 تيك توك',
      infoBody: [
        '🎬 *العنوان:* {title}',
        '👤 *الناشر:* {author}',
        '',
        'اختر الصيغة المطلوبة من الأزرار بالأسفل 👇'
      ].join('\n'),
      caption: '🎬 *{title}*\n📦 الحجم: {size}'
    },
    en: {
      noUrl: '❌ Please provide a TikTok URL or reply to a message containing one.\nExample: `{prefix}tiktok https://vt.tiktok.com/...`',
      fetchingInfo: '⏳ Fetching video details...',
      downloading: '⏳ Downloading {type}...',
      failed: '❌ Failed to download media. Please check the link and try again.',
      videoLabel: '🎬 Download Video',
      audioLabel: '🎵 Download Audio',
      typeVideo: 'video',
      typeAudio: 'audio',
      cardTitle: '📱 TikTok',
      infoBody: [
        '🎬 *Title:* {title}',
        '👤 *Author:* {author}',
        '',
        'Choose the format from the buttons below 👇'
      ].join('\n'),
      caption: '🎬 *{title}*\n📦 Size: {size}'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 5
  },
  async execute(ctx) {
    const firstArg = String(ctx.args[0] || '').toLowerCase()
    const isDirectMode = firstArg === 'video' || firstArg === 'audio'
    const rawSource = isDirectMode ? ctx.args.slice(1).join(' ') : (ctx.text || ctx.quoted?.text || '')
    const url = extractTikTokUrl(rawSource) || extractTikTokUrl(ctx.quoted?.text || '')

    if (!url) {
      return await ctx.reply(ctx.t('noUrl', { prefix: ctx.prefix }))
    }

    if (isDirectMode) {
      await ctx.react('⏳').catch(() => {})
      try {
        const apiUrl = `${API_BASE}/public?url=${encodeURIComponent(url)}&type=${firstArg}&api_key=${API_KEY}`
        const data = await fetchJson(apiUrl)
        if (!data?.success || !data?.fileKey) {
          throw new Error(data?.message || 'Invalid API response')
        }

        const buffer = await downloadFileBuffer(data.fileKey)
        const title = String(data.title || 'TikTok').trim()
        const size = formatBytes(data.size || buffer.length)

        if (firstArg === 'audio') {
          await ctx.send(
            {
              audio: buffer,
              mimetype: data.mime || 'audio/mpeg',
              fileName: data.filename || 'tiktok.mp3'
            },
            { quoted: ctx.raw }
          )
        } else {
          await ctx.send(
            {
              video: buffer,
              mimetype: data.mime || 'video/mp4',
              fileName: data.filename || 'tiktok.mp4',
              caption: ctx.t('caption', { title, size })
            },
            { quoted: ctx.raw }
          )
        }

        await ctx.react('✅').catch(() => {})
      } catch {
        await ctx.react('❌').catch(() => {})
        await ctx.reply(ctx.t('failed'))
      }
      return
    }

    await ctx.react('⏳').catch(() => {})
    try {
      const infoUrl = `${API_BASE}/info?url=${encodeURIComponent(url)}&api_key=${API_KEY}`
      const info = await fetchJson(infoUrl).catch(() => null)
      const meta = info?.data || info || {}
      const title = String(meta.title || meta.desc || 'TikTok Video').trim()
      const author = String(meta.author?.nickname || meta.author?.unique_id || meta.author || 'TikTok').trim()
      const cover = meta.cover || meta.thumbnail || meta.origin_cover || null

      const card = ctx.interactive()
        .setTitle(ctx.t('cardTitle'))
        .setBody(ctx.t('infoBody', { title, author }))
        .addReply(ctx.t('videoLabel'), `${ctx.prefix}tiktok video ${url}`)
        .addReply(ctx.t('audioLabel'), `${ctx.prefix}tiktok audio ${url}`)

      if (cover) card.setImage(cover)

      await card.send(ctx.chat, { quoted: ctx.raw })
      await ctx.react('✅').catch(() => {})
    } catch {
      await ctx.react('❌').catch(() => {})
      await ctx.reply(ctx.t('failed'))
    }
  }
}