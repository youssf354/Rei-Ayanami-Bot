const YT_REGEX = /https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?[^\s]+|shorts\/[^\s]+|live\/[^\s]+)|youtu\.be\/[^\s]+)/i

const VIDEO_QUALITIES = [
  { value: '720', badge: 'HD', ar: 'جودة عالية (الحد الأقصى)', en: 'High Definition (Max)' },
  { value: '480', badge: 'SD', ar: 'جودة متوسطة ومناسبة', en: 'Standard Definition' },
  { value: '360', badge: 'MQ', ar: 'حجم خفيف وجودة مقبولة', en: 'Medium Quality' },
  { value: '240', badge: 'LQ', ar: 'استهلاك بيانات منخفض', en: 'Low Data Usage' },
  { value: '144', badge: 'MIN', ar: 'أقل حجم ممكن', en: 'Smallest Size' }
]

const AUDIO_QUALITIES = [
  { value: '320', badge: 'MAX', ar: 'أعلى جودة صوت (320 kbps)', en: 'Highest Audio Quality (320 kbps)' },
  { value: '192', badge: 'HQ', ar: 'جودة صوت عالية (192 kbps)', en: 'High Audio Quality (192 kbps)' },
  { value: '128', badge: 'STD', ar: 'جودة صوت قياسية (128 kbps)', en: 'Standard Audio Quality (128 kbps)' },
  { value: '64', badge: 'LITE', ar: 'حجم صغير جداً (64 kbps)', en: 'Compact Size (64 kbps)' }
]

const VALID_VIDEO_Q = new Set(VIDEO_QUALITIES.map((q) => q.value))
const VALID_AUDIO_Q = new Set(AUDIO_QUALITIES.map((q) => q.value))

function getApiConfig(ctx) {
  return {
    baseUrl: (ctx.config.api?.baseUrl || 'https://2b.exrproto.com').replace(/\/+$/, ''),
    key: ctx.config.api?.key || 'free_bot_2026',
    timeoutMs: ctx.config.api?.timeoutMs || 45_000
  }
}

function resolveApiUrl(rawPath, baseUrl) {
  if (!rawPath) return null
  try {
    return new URL(rawPath, `${baseUrl}/`).href
  } catch {
    return null
  }
}

async function fetchJson(url, timeoutMs) {
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!res.ok) throw new Error(`HTTP_${res.status}`)
  return await res.json()
}

async function fetchThumbnail(urls) {
  for (const url of urls.filter(Boolean)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
      if (!res.ok) continue
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length > 0) return buf
    } catch {}
  }
  return null
}

function buildQualitySections(ctx, ytUrl) {
  const isEn = ctx.lang === 'en'
  return [
    {
      title: isEn ? '🎬 Video Quality (MP4)' : '🎬 جودات الفيديو (MP4)',
      highlight_label: '720p',
      rows: VIDEO_QUALITIES.map((q) => ({
        header: q.badge,
        title: isEn ? `🎬 Video ${q.value}p` : `🎬 فيديو ${q.value}p`,
        description: isEn ? q.en : q.ar,
        id: `${ctx.prefix}ytdl video ${q.value} ${ytUrl}`
      }))
    },
    {
      title: isEn ? '🎵 Audio Quality (MP3)' : '🎵 جودات الصوت (MP3)',
      highlight_label: '320k',
      rows: AUDIO_QUALITIES.map((q) => ({
        header: q.badge,
        title: isEn ? `🎵 Audio ${q.value} kbps` : `🎵 صوت ${q.value} kbps`,
        description: isEn ? q.en : q.ar,
        id: `${ctx.prefix}ytdl audio ${q.value} ${ytUrl}`
      }))
    }
  ]
}

export default {
  id: 'download.youtube',
  category: 'download',
  description: {
    ar: 'عرض تفاصيل فيديو يوتيوب بالصورة واختيار جودة الفيديو أو الصوت من القائمة',
    en: 'Display YouTube video preview with a quality selector menu for video and audio'
  },
  triggers: {
    ar: ['يوتيوب', 'فيديو', 'يوتيوب_فيديو', 'يوتيوب_صوت'],
    en: ['yt', 'youtube', 'ytmp4', 'ytmp3', 'ytdl']
  },
  messages: {
    ar: {
      usage: 'ابعت رابط يوتيوب مع الأمر أو رد على رسالة فيها رابط.\nمثال: `{prefix}يوتيوب https://youtu.be/...`',
      failed: 'تعذر جلب الفيديو من السيرفر حالياً، حاول مرة أخرى أو جرّب جودة مختلفة.',
      cardTitle: '🎬 تحميل يوتيوب',
      listButton: '📥 اختر الجودة والصيغة',
      cardBody: [
        '*{title}*',
        '👤 *القناة:* {uploader}',
        '{extraLines}',
        '',
        'اضغط على الزر بالأسفل لاختيار جودة الفيديو أو الصوت 👇'
      ].join('\n'),
      videoCaption: '🎬 *{title}*\n📺 *الجودة:* {quality}p',
      fallbackHint: 'للتحميل المباشر:\n• فيديو: `{prefix}ytdl video 720 {url}`\n• صوت: `{prefix}ytdl audio 320 {url}`'
    },
    en: {
      usage: 'Send or reply to a YouTube link.\nExample: `{prefix}yt https://youtu.be/...`',
      failed: 'Failed to fetch this media from the API. Try again or pick another quality.',
      cardTitle: '🎬 YouTube Downloader',
      listButton: '📥 Select Format & Quality',
      cardBody: [
        '*{title}*',
        '👤 *Channel:* {uploader}',
        '{extraLines}',
        '',
        'Tap the button below to choose video or audio quality 👇'
      ].join('\n'),
      videoCaption: '🎬 *{title}*\n📺 *Quality:* {quality}p',
      fallbackHint: 'Direct commands:\n• Video: `{prefix}ytdl video 720 {url}`\n• Audio: `{prefix}ytdl audio 320 {url}`'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 4
  },
  async execute(ctx) {
    const sourceText = ctx.text || ctx.quoted?.text || ''
    const match = sourceText.match(YT_REGEX)
    if (!match) return await ctx.reply(ctx.t('usage', { prefix: ctx.prefix }))

    const ytUrl = match[0]
    const api = getApiConfig(ctx)
    const cmd = ctx.command.toLowerCase()

    const isDirectDl = cmd === 'ytdl' || cmd === 'ytmp4' || cmd === 'ytmp3' || cmd === 'يوتيوب_فيديو' || cmd === 'يوتيوب_صوت'

    ctx.react('⏳').catch(() => {})

    try {
      // 1) العرض التفاعلي بالصورة + قائمة single_select عبر interactiveMessage
      if (!isDirectDl) {
        const infoUrl = `${api.baseUrl}/api/youtube/info?url=${encodeURIComponent(ytUrl)}&api_key=${encodeURIComponent(api.key)}`
        const info = await fetchJson(infoUrl, api.timeoutMs)
        if (!info?.title) return await ctx.reply(ctx.t('failed'))

        const extras = []
        if (info.duration && info.duration !== '0:00') {
          extras.push(ctx.lang === 'en' ? `⏱️ *Duration:* ${info.duration}` : `⏱️ *المدة:* ${info.duration}`)
        }
        if (Number(info.views) > 0) {
          extras.push(
            ctx.lang === 'en'
              ? `👁️ *Views:* ${Number(info.views).toLocaleString()}`
              : `👁️ *المشاهدات:* ${Number(info.views).toLocaleString()}`
          )
        }

        const body = ctx.t('cardBody', {
          title: info.title,
          uploader: info.uploader || '-',
          extraLines: extras.join('\n')
        }).replace(/\n{3,}/g, '\n\n')

        const thumb = await fetchThumbnail([info.thumbnail, info.thumbnailFallback])
        const sections = buildQualitySections(ctx, ytUrl)
        const listTitle = ctx.t('listButton')

        try {
          const card = ctx.interactive()
            .setTitle(ctx.t('cardTitle'))
            .setBody(body)
            .addList(listTitle, sections)

          if (thumb) card.setImage(thumb)

          await card.send(ctx.chat, { quoted: ctx.raw })
          ctx.react('✅').catch(() => {})
          return
        } catch {
          const fallbackText = `${body}\n\n${ctx.t('fallbackHint', { prefix: ctx.prefix, url: ytUrl })}`
          if (thumb) {
            await ctx.send({ image: thumb, caption: fallbackText }, { quoted: ctx.raw })
          } else {
            await ctx.reply(fallbackText)
          }
          return
        }
      }

      // 2) تنفيذ التحميل حسب الصيغة والجودة المختارة من القائمة
      let mediaType = 'video'
      let quality = '720'

      if (cmd === 'ytdl') {
        const rawType = String(ctx.args[0] || '').toLowerCase()
        const rawQuality = String(ctx.args[1] || '').replace(/\D/g, '')
        mediaType = rawType === 'audio' ? 'audio' : 'video'
        if (mediaType === 'audio') {
          quality = VALID_AUDIO_Q.has(rawQuality) ? rawQuality : '320'
        } else {
          quality = VALID_VIDEO_Q.has(rawQuality) ? rawQuality : '720'
        }
      } else if (cmd === 'ytmp3' || cmd === 'يوتيوب_صوت') {
        mediaType = 'audio'
        const customQ = ctx.args.find((a) => VALID_AUDIO_Q.has(String(a).replace(/\D/g, '')))
        quality = customQ ? String(customQ).replace(/\D/g, '') : '320'
      } else {
        mediaType = 'video'
        const customQ = ctx.args.find((a) => VALID_VIDEO_Q.has(String(a).replace(/\D/g, '')))
        quality = customQ ? String(customQ).replace(/\D/g, '') : '720'
      }

      const isAudio = mediaType === 'audio'
      const params = new URLSearchParams({
        url: ytUrl,
        type: mediaType,
        quality,
        api_key: api.key
      })

      const endpoint = `${api.baseUrl}/api/youtube/public?${params.toString()}`
      const data = await fetchJson(endpoint, api.timeoutMs)
      if (!data?.success) return await ctx.reply(ctx.t('failed'))

      const fileKey = data.file || data.fileKey
      const candidates = [
        resolveApiUrl(data.directUrl || data.url, api.baseUrl),
        fileKey ? `${api.baseUrl}/api/youtube/download?file=${encodeURIComponent(fileKey)}` : null,
        resolveApiUrl(data.sourceUrl, api.baseUrl)
      ].filter(Boolean)

      if (!candidates.length) return await ctx.reply(ctx.t('failed'))

      const mime = data.mime || (isAudio ? 'audio/mpeg' : 'video/mp4')
      const title = data.title || 'YouTube'
      const fileName = data.filename || `${title}.${isAudio ? 'mp3' : 'mp4'}`
      const resolvedQuality = data.quality || quality
      const caption = ctx.t('videoCaption', { title, quality: resolvedQuality })

      let sent = false
      for (const mediaUrl of candidates) {
        try {
          const payload = isAudio
            ? { audio: { url: mediaUrl }, mimetype: mime, fileName }
            : { video: { url: mediaUrl }, mimetype: mime, fileName, caption }

          await ctx.send(payload, { quoted: ctx.raw, raw: true })
          sent = true
          break
        } catch {}
      }

      if (!sent) return await ctx.reply(ctx.t('failed'))
      ctx.react('✅').catch(() => {})
    } catch {
      ctx.react('❌').catch(() => {})
      await ctx.reply(ctx.t('failed'))
    }
  }
}