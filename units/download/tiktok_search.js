import {
  generateWAMessageFromContent,
  prepareWAMessageMedia,
  proto
} from '@whiskeysockets/baileys'
import { defineUnit } from '../../magi/unit.js'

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

function formatNumber(n) {
  const num = Number(n) || 0
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`
  return String(num)
}

function formatDuration(sec) {
  const total = Math.max(0, Math.floor(Number(sec) || 0))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function truncate(str, max = 90) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim()
  if (!clean) return 'TikTok Video'
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

async function sendTikTokCarousel(ctx, query, items, count) {
  const isEn = ctx.lang === 'en'
  const dlCmd = isEn ? 'tiktok' : 'تيكتوك'
  const cards = []

  for (const item of items) {
    if (!item?.cover || !item?.url) continue
    try {
      const media = await prepareWAMessageMedia(
        { image: { url: item.cover } },
        { upload: ctx.sock.waUploadToServer }
      )

      const authorName = item.author?.nickname || item.author?.username || 'TikTok'
      const username = item.author?.username ? `@${item.author.username}` : ''
      const views = formatNumber(item.stats?.views)
      const likes = formatNumber(item.stats?.likes)
      const dur = formatDuration(item.duration)

      const bodyLines = [
        truncate(item.title, 100),
        '',
        `👤 ${authorName}${username ? ` (${username})` : ''}`,
        `⏱️ ${dur}  |  👁️ ${views}  |  ❤️ ${likes}`
      ]

      cards.push({
        header: proto.Message.InteractiveMessage.Header.fromObject({
          title: `🎵 ${authorName}`,
          hasMediaAttachment: true,
          imageMessage: media.imageMessage
        }),
        body: proto.Message.InteractiveMessage.Body.fromObject({
          text: bodyLines.join('\n')
        }),
        footer: proto.Message.InteractiveMessage.Footer.fromObject({
          text: ctx.config?.bot?.name || 'Rei Ayanami'
        }),
        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
          buttons: [
            {
              name: 'quick_reply',
              buttonParamsJson: JSON.stringify({
                display_text: isEn ? '📥 Download Video' : '📥 تحميل الفيديو',
                id: `${ctx.prefix}${dlCmd} ${item.url}`
              })
            },
            {
              name: 'cta_url',
              buttonParamsJson: JSON.stringify({
                display_text: isEn ? '🔗 Open on TikTok' : '🔗 فتح في تيك توك',
                url: item.url,
                merchant_url: item.url
              })
            },
            {
              name: 'quick_reply',
              buttonParamsJson: JSON.stringify({
                display_text: isEn ? '🔄 More Results' : '🔄 نتائج تانية',
                id: `${ctx.prefix}${ctx.command} ${query} ${count}`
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
  id: 'download.tiktok_search',
  category: 'download',
  description: {
    ar: 'البحث عن فيديوهات تيك توك وعرضها في كارسول مع زر التحميل المباشر',
    en: 'Search TikTok videos and display results in a carousel with direct download button'
  },
  access: {
    role: 'user',
    scope: 'all',
    cooldown: 6
  },
  actions: {
    default: {
      triggers: {
        ar: ['بحث_تيكتوك', 'تيك_بحث', 'تيكسيرش'],
        en: ['ttsearch', 'tiktoksearch', 'tts']
      }
    }
  },
  messages: {
    ar: {
      usage: '🎵 *بحث تيك توك*\n\n• مثال: {prefix}{command} anime edit\n• مع تحديد العدد (1-10): {prefix}{command} anime edit 8',
      noResults: '❌ لم يتم العثور على فيديوهات لهذا البحث.',
      failed: '❌ حدث خطأ أثناء البحث في تيك توك، جرّب مرة تانية.',
      searchHeader: '🔍 *نتائج بحث تيك توك:* {query}\n🎬 *العدد:* {count} فيديو',
      searchFooter: 'اسحب للتصفح واضغط تحميل لأي فيديو'
    },
    en: {
      usage: '🎵 *TikTok Search*\n\n• Example: {prefix}{command} anime edit\n• With count (1-10): {prefix}{command} anime edit 8',
      noResults: '❌ No TikTok videos found for this query.',
      failed: '❌ Failed to search TikTok right now. Please try again.',
      searchHeader: '🔍 *TikTok Search:* {query}\n🎬 *Results:* {count} videos',
      searchFooter: 'Swipe to browse and tap Download on any video'
    }
  },
  async execute(ctx) {
    const rawInput = (ctx.text || ctx.quoted?.text || '').trim()
    if (!rawInput) {
      return ctx.reply(ctx.t('usage', { prefix: ctx.prefix, command: ctx.command }))
    }

    const { query, count } = parseSearchInput(rawInput)
    const baseUrl = (ctx.config?.apis?.downloader || 'https://2b.exrproto.com').replace(/\/+$/, '')
    const apiKey = ctx.config?.apis?.downloaderKey || 'free_bot_2026'

    await ctx.react('⏳').catch(() => {})

    try {
      const fetchLimit = Math.min(30, count * 3)
      const endpoint =
        `${baseUrl}/api/tiktok-search/public` +
        `?q=${encodeURIComponent(query)}` +
        `&limit=${fetchLimit}` +
        `&api_key=${encodeURIComponent(apiKey)}`

      const res = await fetch(endpoint, { signal: AbortSignal.timeout(35_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)

      const data = await res.json()
      const results = Array.isArray(data?.results) ? data.results : []

      if (!data?.status || !results.length) {
        await ctx.react('❌').catch(() => {})
        return ctx.reply(ctx.t('noResults'))
      }

      const selected = shuffle(results).slice(0, count)
      const sent = await sendTikTokCarousel(ctx, query, selected, count)

      if (!sent) {
        throw new Error('Failed to build carousel')
      }

      await ctx.react('✅').catch(() => {})
    } catch {
      await ctx.react('❌').catch(() => {})
      await ctx.reply(ctx.t('failed'))
    }
  }
})