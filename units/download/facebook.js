import { defineUnit } from '../../magi/unit.js'

const FB_REGEX = /https?:\/\/(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.watch|fb\.com)\/\S+/i

export default defineUnit({
  id: 'download.facebook',
  category: 'download',
  description: {
    ar: 'تحميل الفيديوهات من فيسبوك بأعلى جودة (HD)',
    en: 'Download videos from Facebook in HD quality'
  },
  access: {
    role: 'user',
    scope: 'all',
    cooldown: 5
  },
  actions: {
    hd: {
      triggers: {
        ar: ['فيسبوك', 'فيس', 'فب'],
        en: ['fb', 'facebook', 'fbdl']
      }
    },
    sd: {
      triggers: {
        ar: ['فيس_خفيف', 'فيسبوك_sd'],
        en: ['fbsd']
      }
    }
  },
  messages: {
    ar: {
      usage: '📘 *تحميل فيسبوك*\n\n• جودة عالية (HD): {prefix}{command} https://www.facebook.com/share/v/...\n• جودة خفيفة (SD): {prefix}فيس_خفيف https://www.facebook.com/share/v/...',
      invalidUrl: '❌ الرابط غير صحيح، ابعت رابط فيسبوك صالح.',
      failed: '❌ تعذّر التحميل من فيسبوك حالياً، تأكد أن الفيديو عام وجرّب مرة تانية.',
      caption: '📘 تم التحميل من فيسبوك'
    },
    en: {
      usage: '📘 *Facebook Downloader*\n\n• HD: {prefix}{command} https://www.facebook.com/share/v/...\n• SD: {prefix}fbsd https://www.facebook.com/share/v/...',
      invalidUrl: '❌ Invalid link. Please send a valid Facebook URL.',
      failed: '❌ Failed to download from Facebook. Make sure the video is public and try again.',
      caption: '📘 Downloaded from Facebook'
    }
  },
  async execute(ctx) {
    const rawInput = (ctx.text || ctx.quoted?.text || '').trim()
    if (!rawInput) {
      return ctx.reply(ctx.t('usage', { prefix: ctx.prefix, command: ctx.command }))
    }

    const match = rawInput.match(FB_REGEX)
    if (!match) {
      return ctx.reply(ctx.t('invalidUrl'))
    }

    const quality = ctx.action === 'sd' ? 'sd' : 'hd'
    const baseUrl = (ctx.config?.apis?.downloader || 'https://2b.exrproto.com').replace(/\/+$/, '')
    const apiKey = ctx.config?.apis?.downloaderKey || 'free_bot_2026'

    await ctx.react('⏳').catch(() => {})

    try {
      const endpoint =
        `${baseUrl}/api/facebook/public` +
        `?url=${encodeURIComponent(match[0])}` +
        `&type=${quality}` +
        `&api_key=${encodeURIComponent(apiKey)}`

      const res = await fetch(endpoint, { signal: AbortSignal.timeout(60_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)

      const data = await res.json()
      if (!data?.success || !data?.fileKey) {
        throw new Error(data?.error || 'Missing fileKey')
      }

      const mediaUrl = `${baseUrl}/api/facebook/download?file=${encodeURIComponent(data.fileKey)}`

      await ctx.sendMedia(mediaUrl, {
        type: 'video',
        caption: ctx.t('caption'),
        fileName: data.filename || 'facebook_video.mp4',
        mimetype: data.mime || 'video/mp4'
      })

      await ctx.react('✅').catch(() => {})
    } catch {
      await ctx.react('❌').catch(() => {})
      await ctx.reply(ctx.t('failed'))
    }
  }
})