import axios from 'axios'

const API_URL = 'https://2b.exrproto.com/api/deepseek/public'
const API_KEY = 'free_bot_2026'

async function reactSafe(ctx, emoji) {
  try {
    if (typeof ctx.react === 'function') return await ctx.react(emoji)
    const key = ctx.raw?.key || ctx.msg?.key
    if (ctx.sock && key) {
      await ctx.sock.sendMessage(ctx.chat, { react: { text: emoji, key } })
    }
  } catch {}
}

async function sendChunked(ctx, text) {
  const MAX = 3800
  if (text.length <= MAX) {
    return await ctx.reply(text)
  }

  const parts = []
  let rest = text
  while (rest.length > 0) {
    let chunk = rest.slice(0, MAX)
    const nl = chunk.lastIndexOf('\n')
    if (nl > MAX / 2) chunk = chunk.slice(0, nl)
    parts.push(chunk)
    rest = rest.slice(chunk.length)
  }

  for (let i = 0; i < parts.length; i++) {
    const header = `📄 *(${i + 1}/${parts.length})*\n\n`
    if (i === 0) {
      await ctx.reply(header + parts[i])
    } else if (ctx.sock) {
      await ctx.sock.sendMessage(ctx.chat, { text: header + parts[i] })
    } else {
      await ctx.reply(header + parts[i])
    }
  }
}

function extractReply(data) {
  if (!data) return ''
  if (typeof data === 'string') return data.trim()

  const payload = data.data && typeof data.data === 'object' ? data.data : data
  const candidates = [
    payload.reply,
    payload.response,
    payload.answer,
    payload.result,
    payload.text,
    payload.content,
    data.reply,
    data.response,
    data.answer,
    data.result,
    data.text
  ]

  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim().replace(/\*\*(.+?)\*\*/g, '*$1*')
    }
  }
  return ''
}

export default {
  id: 'ai.deepseek',
  category: 'ai',
  description: {
    ar: 'الدردشة مع الذكاء الاصطناعي DeepSeek',
    en: 'Chat with DeepSeek AI'
  },
  triggers: {
    ar: ['ديبسيك', 'ديب', 'سيك'],
    en: ['deepseek', 'ds']
  },
  messages: {
    ar: {
      help: [
        '🧠 *الذكاء الاصطناعي DeepSeek*',
        '',
        '• *الاستخدام:* `{prefix}{cmd} <سؤالك>`',
        '• *مثال:* `{prefix}{cmd} اكتب لي كود بايثون لحاسبة بسيطة`'
      ].join('\n'),
      empty: '⚠️ لم يتم استلام رد من DeepSeek.',
      error: '❌ حدث خطأ في الـ API: {err}'
    },
    en: {
      help: [
        '🧠 *DeepSeek AI*',
        '',
        '• *Usage:* `{prefix}{cmd} <your question>`',
        '• *Example:* `{prefix}{cmd} Write a simple Python calculator`'
      ].join('\n'),
      empty: '⚠️ Empty response from DeepSeek.',
      error: '❌ API Error: {err}'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 3
  },
  async execute(ctx) {
    const message = String(ctx.text || ctx.args?.join(' ') || '').trim()
    const cmd = ctx.command || (ctx.lang === 'en' ? 'deepseek' : 'ديبسيك')

    if (!message) {
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))
    }

    await reactSafe(ctx, '⏳')

    try {
      const { data } = await axios.get(API_URL, {
        params: {
          message,
          q: message,
          api_key: API_KEY
        },
        timeout: 60_000,
        headers: {
          'x-api-key': API_KEY
        }
      })

      if (data?.success === false || data?.status === false) {
        await reactSafe(ctx, '❌')
        return await ctx.reply(ctx.t('error', { err: data?.error || ctx.t('empty') }))
      }

      const reply = extractReply(data)
      if (!reply) {
        await reactSafe(ctx, '❌')
        return await ctx.reply(ctx.t('empty'))
      }

      await reactSafe(ctx, '✅')
      await sendChunked(ctx, reply)
    } catch (err) {
      await reactSafe(ctx, '❌')
      const errMsg = err?.response?.data?.error || err?.message || 'Unknown error'
      await ctx.reply(ctx.t('error', { err: String(errMsg).slice(0, 200) }))
    }
  }
}
