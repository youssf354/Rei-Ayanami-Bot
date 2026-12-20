import {
  generateWAMessageFromContent,
  prepareWAMessageMedia,
  proto
} from '@whiskeysockets/baileys'
import { defineUnit } from '../../magi/unit.js'

const PIN_REGEX = /https?:\/\/(?:[a-z]{2}\.)?(?:pinterest\.[a-z.]+|pin\.it)\/\S+/i
const DEFAULT_CARDS = 6
const MAX_CARDS = 10

function shuffle(arr) {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function parseSearchInput(raw) {
  const parts = raw.trim().split(/\s+/)
  const last = parts[parts.length - 1]
  if (parts.length > 1 && /^\d+$/.test(last)) {
    const count = Math.min(MAX_CARDS, Math.max(1, parseInt(last, 10)))
    return { query: parts.slice(0, -1).join(' '), count }
  }
  return { query: raw.trim(), count: DEFAULT_CARDS }
}

async function fetchPinterestDownload(baseUrl, apiKey, pinUrl) {
  const qs = `url=${encodeURIComponent(pinUrl)}&api_key=${encodeURIComponent(apiKey)}`
  const endpoints = [
    `${baseUrl}/api/pinterest/public?${qs}`,
    `${baseUrl}/api/pinterest/info?${qs}`
  ]

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, { signal: AbortSignal.timeout(30_000) })
      if (!res.ok) continue
      const data = await res.json()
      if (data?.fileKey || data?.thumbnail) return data
    } catch {}
  }
  return null
}

async function sendPinterestCarousel(ctx, query, imageUrls) {
  const cards = []

  for (let i = 0; i < imageUrls.length; i++) {
    const imgUrl = imageUrls[i]
    try {
      const media = await prepareWAMessageMedia(
        { image: { url: imgUrl } },
        { upload: ctx.sock.waUploadToServer }
      )

      cards.push({
        header: proto.Message.InteractiveMessage.Header.fromObject({
          title: `📌 ${query}`,
          hasMediaAttachment: true,
          imageMessage: media.imageMessage
        }),
        body: proto.Message.InteractiveMessage.Body.fromObject({
          text: ctx.lang === 'en'
            ? `Result ${i + 1} of ${imageUrls.length}`
            : `النتيجة ${i + 1} من ${imageUrls.length}`
        }),
        footer: proto.Message.InteractiveMessage.Footer.fromObject({
          text: ctx.config?.bot?.name || 'Rei Ayanami'
        }),
        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
          buttons: [
            {
              name: 'cta_url',
              buttonParamsJson: JSON.stringify({
                display_text: ctx.lang === 'en' ? 'Open HD Image' : 'فتح الصورة بجودة أصلية',
                url: imgUrl,
                merchant_url: imgUrl
              })
            },
            {
              name: 'quick_reply',
              buttonParamsJson: JSON.stringify({
                display_text: ctx.lang === 'en' ? 'More Results' : 'صور تانية',
                id: `${ctx.prefix}${ctx.command} ${query} ${imageUrls.length}`
              })
            }
          ]
        })
      })
    } catch {}
  }

  if (!cards.length) return false

  const msg = generateWAMessageFromContent(
    ctx.chat,
    {
      viewOnceMessage: {
        message: {
          messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2
          },
          interactiveMessage: proto.Message.InteractiveMessage.fromObject({
            body: proto.Message.InteractiveMessage.Body.fromObject({
              text: ctx.t('searchHeader', { query, count: cards.length })
            }),
            footer: proto.Message.InteractiveMessage.Footer.fromObject({
              text: ctx.t('searchFooter')
            }),
            carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.fromObject({
              cards
            })
          })
        }
      }
    },
    { quoted: ctx.msg.raw || ctx.raw }
  )

  await ctx.sock.relayMessage(ctx.chat, msg.message, { messageId: msg.key.id })
  return true
}

export default defineUnit({
  id: 'download.pinterest',
  category: 'download',
  description: {
    ar: 'تحميل صور وفيديوهات بنترست أو البحث وعرض النتائج في كارسول',
    en: 'Download Pinterest media or search and display results in a carousel'
  },
  access: {
    role: 'user',
    scope: 'all',
    cooldown: 5
  },
  actions: {
    default: {
      triggers: {
        ar: ['بنترست', 'بنترس', 'بنتريست', 'بينتر'],
        en: ['pin', 'pinterest', 'pindl']
      }
    }
  },
  messages: {
    ar: {
      usage: '📌 *بنترست*\n\n• للبحث: {prefix}{command} خلفيات أنمي 6\n• للتحميل: {prefix}{command} https://pin.it/...',
      noResults: '❌ لم يتم العثور على صور لهذا البحث.',
      failedDownload: '❌ تعذّر التحميل من بنترست حالياً، جرّب رابط تاني.',
      failedSearch: '❌ حدث خطأ أثناء البحث في بنترست.',
      caption: '📌 تم التحميل من بنترست',
      searchHeader: '🔍 *نتائج بحث بنترست:* {query}\n📸 *العدد:* {count} صور',
      searchFooter: 'اسحب يمين ويسار للتصفح'
    },
    en: {
      usage: '📌 *Pinterest*\n\n• Search: {prefix}{command} anime wallpaper 6\n• Download: {prefix}{command} https://pin.it/...',
      noResults: '❌ No images found for this query.',
      failedDownload: '❌ Failed to download from Pinterest. Try another link.',
      failedSearch: '❌ Failed to search Pinterest right now.',
      caption: '📌 Downloaded from Pinterest',
      searchHeader: '🔍 *Pinterest Search:* {query}\n📸 *Results:* {count} images',
      searchFooter: 'Swipe left or right to browse'
    }
  },
  async execute(ctx) {
    const rawInput = (ctx.text || ctx.quoted?.text || '').trim()
    if (!rawInput) {
      return ctx.reply(ctx.t('usage', { prefix: ctx.prefix, command: ctx.command }))
    }

    await ctx.react('⏳').catch(() => {})
    const baseUrl = (ctx.config?.apis?.downloader || 'https://2b.exrproto.com').replace(/\/+$/, '')
    const apiKey = ctx.config?.apis?.downloaderKey || 'free_bot_2026'
    const linkMatch = rawInput.match(PIN_REGEX)

    // 1) التحميل من رابط بنترست
    if (linkMatch) {
      try {
        const data = await fetchPinterestDownload(baseUrl, apiKey, linkMatch[0])
        if (!data) throw new Error('No Pinterest data')

        const mediaUrl = data.fileKey
          ? `${baseUrl}/api/pinterest/download?file=${encodeURIComponent(data.fileKey)}`
          : `${baseUrl}${data.thumbnail}`

        const isVideo =
          String(data.type || '').toLowerCase() === 'video' ||
          String(data.mime || '').startsWith('video/')

        const caption = data.title && data.title !== 'Pinterest Image'
          ? `📌 *${data.title}*`
          : ctx.t('caption')

        await ctx.sendMedia(mediaUrl, {
          type: isVideo ? 'video' : 'image',
          caption,
          fileName: data.filename || undefined,
          mimetype: data.mime || undefined
        })
        await ctx.react('✅').catch(() => {})
      } catch {
        await ctx.react('❌').catch(() => {})
        await ctx.reply(ctx.t('failedDownload'))
      }
      return
    }

    // 2) البحث وعرض النتائج كـ Carousel
    const { query, count } = parseSearchInput(rawInput)
    try {
      const fetchLimit = Math.min(30, count * 3)
      const res = await fetch(
        `${baseUrl}/api/pinterest/search?q=${encodeURIComponent(query)}&limit=${fetchLimit}&api_key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(25_000) }
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const allImages = Array.isArray(json?.images) ? json.images : []

      if (!allImages.length) {
        await ctx.react('❌').catch(() => {})
        return ctx.reply(ctx.t('noResults'))
      }

      const selected = shuffle(allImages).slice(0, count)
      const sentCarousel = await sendPinterestCarousel(ctx, query, selected)

      if (!sentCarousel) {
        await ctx.sendMedia(selected[0], {
          type: 'image',
          caption: `📌 *${query}*`
        })
      }

      await ctx.react('✅').catch(() => {})
    } catch {
      await ctx.react('❌').catch(() => {})
      await ctx.reply(ctx.t('failedSearch'))
    }
  }
})