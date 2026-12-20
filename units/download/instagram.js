const API_BASE = 'https://2b.exrproto.com/api/instagram'
const API_KEY = 'free_bot_2026'
const IG_URL_REGEX = /https?:\/\/(?:www\.)?(?:instagram\.com|instagr\.am)\/[^\s]+/i
const MAX_CAROUSEL_CARDS = 10

function extractInstagramUrl(text = '') {
  const match = String(text || '').match(IG_URL_REGEX)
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
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return await res.json()
}

function detectVideoFromBuffer(buf) {
  if (!buf || buf.length < 12) return false
  // MP4 / MOV: 'ftyp' في البايت 4..8
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') return true
  // WebM / MKV: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return true
  return false
}

async function downloadMediaFile(item) {
  const fileKey = typeof item === 'string' ? item : item?.fileKey
  const url = `${API_BASE}/download?file=${encodeURIComponent(fileKey)}`
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) })
  if (!res.ok) throw new Error(`Download HTTP ${res.status}`)

  const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  const buffer = Buffer.from(await res.arrayBuffer())

  const hintType = String(item?.type || '').toLowerCase()
  const hintMime = String(item?.mime || item?.mimetype || contentType || '').toLowerCase()
  const hintName = String(item?.filename || item?.fileKey || '').toLowerCase()

  const isVideo =
    item?.isVideo === true ||
    hintType === 'video' ||
    hintMime.startsWith('video/') ||
    /\.(mp4|mov|mkv|webm)(\?|$)/i.test(hintName) ||
    detectVideoFromBuffer(buffer)

  const mimetype = isVideo
    ? (hintMime.startsWith('video/') ? hintMime : 'video/mp4')
    : (hintMime.startsWith('image/') ? hintMime : 'image/jpeg')

  return {
    buffer,
    isVideo,
    mimetype,
    size: Number(item?.size || buffer.length),
    filename: item?.filename || (isVideo ? 'instagram.mp4' : 'instagram.jpg')
  }
}

function collectCarouselItems(info) {
  const raw = []
  if (Array.isArray(info?.items)) raw.push(...info.items)
  if (Array.isArray(info?.media)) raw.push(...info.media)
  if (Array.isArray(info?.photos)) raw.push(...info.photos)
  if (Array.isArray(info?.videos)) {
    raw.push(...info.videos.map((v) => (typeof v === 'object' ? { ...v, type: 'video' } : { fileKey: v, type: 'video' })))
  }

  const seen = new Set()
  const unique = []
  for (const item of raw) {
    const key = typeof item === 'string' ? item : item?.fileKey
    if (!key || seen.has(key)) continue
    seen.add(key)
    unique.push(typeof item === 'string' ? { fileKey: item } : item)
  }
  return unique
}

export default {
  id: 'download.instagram',
  category: 'download',
  description: {
    ar: 'تحميل فيديوهات وريلز وصور إنستجرام بجودة عالية (يدعم الكاروسيل المختلط)',
    en: 'Download Instagram videos, reels, and photos in high quality (supports mixed carousels)'
  },
  triggers: {
    ar: ['انستا', 'انستجرام', 'انستقرام', 'انستغرام'],
    en: ['instagram', 'ig', 'insta', 'igdl']
  },
  messages: {
    ar: {
      noUrl: '❌ يرجى إرسال رابط إنستجرام مع الأمر أو الرد على رسالة تحتوي على رابط.\nمثال: `{prefix}انستا https://www.instagram.com/reel/...`',
      failed: '❌ تعذر تحميل المحتوى، تأكد أن الحساب عام والرابط صحيح ثم حاول مجدداً.',
      videoCaption: '📸 *{title}*\n📦 الحجم: {size}',
      videoItemCaption: '🎬 *{title}* ({index}/{total})\n📦 الحجم: {size}',
      photoCaption: '📸 *{title}*\n🖼️ عدد الصور: {count}',
      carouselBody: '📸 *{title}*\n🖼️ عدد الصور: {count}',
      cardTitle: 'صورة {index} من {total}',
      openPost: '🔗 فتح المنشور'
    },
    en: {
      noUrl: '❌ Please provide an Instagram URL or reply to a message containing one.\nExample: `{prefix}instagram https://www.instagram.com/reel/...`',
      failed: '❌ Failed to download media. Make sure the account is public and the link is valid.',
      videoCaption: '📸 *{title}*\n📦 Size: {size}',
      videoItemCaption: '🎬 *{title}* ({index}/{total})\n📦 Size: {size}',
      photoCaption: '📸 *{title}*\n🖼️ Photos: {count}',
      carouselBody: '📸 *{title}*\n🖼️ Photos: {count}',
      cardTitle: 'Photo {index} of {total}',
      openPost: '🔗 Open Post'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 5
  },
  async execute(ctx) {
    const url = extractInstagramUrl(ctx.text) || extractInstagramUrl(ctx.quoted?.text || '')
    if (!url) {
      return await ctx.reply(ctx.t('noUrl', { prefix: ctx.prefix }))
    }

    await ctx.react('⏳').catch(() => {})

    try {
      const infoUrl = `${API_BASE}/info?url=${encodeURIComponent(url)}&api_key=${API_KEY}`
      const info = await fetchJson(infoUrl).catch(() => null)
      const carouselItems = info ? collectCarouselItems(info) : []

      if (info?.type === 'carousel' || carouselItems.length > 0) {
        if (!carouselItems.length) throw new Error('No media found')

        const title = String(info.title || 'Instagram').trim()
        const downloaded = await Promise.all(carouselItems.map((item) => downloadMediaFile(item)))

        const photos = downloaded.filter((m) => !m.isVideo)
        const videos = downloaded.filter((m) => m.isVideo)
        let quotedUsed = false

        // 1) إرسال الصور (صورة مفردة أو كاروسيل)
        if (photos.length === 1) {
          await ctx.send(
            {
              image: photos[0].buffer,
              mimetype: photos[0].mimetype,
              caption: ctx.t('photoCaption', { title, count: 1 })
            },
            { quoted: ctx.raw }
          )
          quotedUsed = true
        } else if (photos.length > 1) {
          for (let start = 0; start < photos.length; start += MAX_CAROUSEL_CARDS) {
            const chunk = photos.slice(start, start + MAX_CAROUSEL_CARDS)
            const carousel = ctx.interactive()
              .setBody(ctx.t('carouselBody', { title, count: photos.length }))

            chunk.forEach((photo, idx) => {
              const globalIndex = start + idx + 1
              carousel.addCard({
                title: ctx.t('cardTitle', { index: globalIndex, total: photos.length }),
                body: title,
                image: photo.buffer,
                buttons: [
                  {
                    type: 'url',
                    label: ctx.t('openPost'),
                    url
                  }
                ]
              })
            })

            await carousel.send(ctx.chat, { quoted: !quotedUsed ? ctx.raw : undefined })
            quotedUsed = true
          }
        }

        // 2) إرسال الفيديوهات بشكل منفصل كفيديوهات حقيقية
        for (let i = 0; i < videos.length; i++) {
          const vid = videos[i]
          const caption = videos.length === 1
            ? ctx.t('videoCaption', { title, size: formatBytes(vid.size) })
            : ctx.t('videoItemCaption', {
                title,
                index: i + 1,
                total: videos.length,
                size: formatBytes(vid.size)
              })

          await ctx.send(
            {
              video: vid.buffer,
              mimetype: vid.mimetype,
              fileName: vid.filename,
              caption
            },
            { quoted: !quotedUsed ? ctx.raw : undefined }
          )
          quotedUsed = true
        }

        await ctx.react('✅').catch(() => {})
        return
      }

      const publicUrl = `${API_BASE}/public?url=${encodeURIComponent(url)}&api_key=${API_KEY}`
      const data = await fetchJson(publicUrl)

      if (data?.fileKey) {
        const media = await downloadMediaFile(data)
        const title = String(data.title || info?.title || 'Instagram').trim()
        const size = formatBytes(data.size || media.buffer.length)

        if (media.isVideo) {
          await ctx.send(
            {
              video: media.buffer,
              mimetype: media.mimetype,
              fileName: media.filename,
              caption: ctx.t('videoCaption', { title, size })
            },
            { quoted: ctx.raw }
          )
        } else {
          await ctx.send(
            {
              image: media.buffer,
              mimetype: media.mimetype,
              caption: ctx.t('photoCaption', { title, count: 1 })
            },
            { quoted: ctx.raw }
          )
        }

        await ctx.react('✅').catch(() => {})
        return
      }

      throw new Error(data?.message || 'Unsupported response')
    } catch {
      await ctx.react('❌').catch(() => {})
      await ctx.reply(ctx.t('failed'))
    }
  }
}