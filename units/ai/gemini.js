import axios from 'axios'

const API_URL = 'https://2b.exrproto.com/api/gemini/public'
const API_KEY = 'free_bot_2026'

const sessions = new Map()
const SESSION_TTL = 30 * 60 * 1000

function getSession(userId) {
  const entry = sessions.get(userId)
  if (!entry) return null
  if (Date.now() - entry.updatedAt > SESSION_TTL) {
    sessions.delete(userId)
    return null
  }
  return entry.sessionId
}

function setSession(userId, sessionId) {
  if (!sessionId) return
  sessions.set(userId, { sessionId, updatedAt: Date.now() })
  if (sessions.size > 500) {
    const oldest = sessions.keys().next().value
    if (oldest) sessions.delete(oldest)
  }
}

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

export default {
  id: 'ai.gemini',
  category: 'ai',
  description: {
    ar: 'الدردشة مع الذكاء الاصطناعي Gemini مع حفظ سياق المحادثة',
    en: 'Chat with Gemini AI with continuous conversation memory'
  },
  triggers: {
    ar: ['جيميني', 'بارد', 'ذكاء'],
    en: ['gemini', 'jemini', 'bard']
  },
  messages: {
    ar: {
      help: [
        '🤖 *الذكاء الاصطناعي Gemini*',
        '',
        '• *الاستخدام:* `{prefix}{cmd} <سؤالك>`',
        '• *مثال:* `{prefix}{cmd} ما هو التعلم العميق؟`',
        '• *محادثة جديدة:* `{prefix}{cmd} مسح`'
      ].join('\n'),
      cleared: '🗑️ تم مسح سياق المحادثة بنجاح، يمكنك البدء من جديد.',
      empty: '⚠️ لم يتم استلام رد من Gemini.',
      error: '❌ حدث خطأ: {err}'
    },
    en: {
      help: [
        '🤖 *Gemini AI*',
        '',
        '• *Usage:* `{prefix}{cmd} <your question>`',
        '• *Example:* `{prefix}{cmd} What is deep learning?`',
        '• *Reset chat:* `{prefix}{cmd} reset`'
      ].join('\n'),
      cleared: '🗑️ Conversation memory cleared.',
      empty: '⚠️ Empty response from Gemini.',
      error: '❌ Error: {err}'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 3
  },
  async execute(ctx) {
    const prompt = String(ctx.text || ctx.args?.join(' ') || '').trim()
    const cmd = ctx.command || (ctx.lang === 'en' ? 'gemini' : 'جيميني')

    if (!prompt) {
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))
    }

    if (/^(reset|clear|new|مسح|جديد)$/i.test(prompt)) {
      sessions.delete(ctx.sender)
      return await ctx.reply(ctx.t('cleared'))
    }

    await reactSafe(ctx, '⏳')

    try {
      const { data } = await axios.post(
        API_URL,
        {
          prompt,
          sessionId: getSession(ctx.sender)
        },
        {
          timeout: 45_000,
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': API_KEY
          }
        }
      )

      if (!data?.status || !data?.result) {
        await reactSafe(ctx, '❌')
        return await ctx.reply(ctx.t('empty'))
      }

      if (data.sessionId) setSession(ctx.sender, data.sessionId)

      await reactSafe(ctx, '✅')
      await sendChunked(ctx, data.result)
    } catch (err) {
      await reactSafe(ctx, '❌')
      const errMsg = err?.response?.data?.error || err?.message || 'Unknown error'
      await ctx.reply(ctx.t('error', { err: String(errMsg).slice(0, 200) }))
    }
  }
}
