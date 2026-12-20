import crypto from 'node:crypto'

function calcStablePercent(idA, idB) {
  const pair = [String(idA), String(idB)].sort().join(':')
  const hash = crypto.createHash('md5').update(pair).digest()
  return hash.readUInt16BE(0) % 101
}

function makeBar(pct) {
  const filled = Math.round(pct / 10)
  return '❤️'.repeat(Math.min(filled, 10)) + '🖤'.repeat(Math.max(0, 10 - filled))
}

function getVerdict(pct, lang) {
  if (lang === 'en') {
    if (pct >= 90) return 'Soulmates! Book the wedding hall already.'
    if (pct >= 70) return 'Strong chemistry — great match!'
    if (pct >= 50) return 'Solid potential, just needs a little effort.'
    if (pct >= 30) return 'Could work, mostly as chaotic friends.'
    return 'Better stay far apart for everyone’s safety.'
  }
  if (pct >= 90) return 'توافق أسطوري! احجزوا القاعة من دلوقتي.'
  if (pct >= 70) return 'كيميا عالية جداً — لايقين على بعض.'
  if (pct >= 50) return 'في أمل كويس، بس محتاج شوية مجهود.'
  if (pct >= 30) return 'توافق متوسط — صحاب أحسن بكتير.'
  return 'الأفضل كل واحد يروح في طريق عشان السلامة العامة.'
}

export default {
  id: 'fun.love',
  category: 'fun',
  description: {
    ar: 'حساب نسبة التوافق بينك وبين شخص أو بين شخصين بالمنشن',
    en: 'Calculate compatibility percentage between you and someone or two mentioned users'
  },
  triggers: {
    ar: ['حب', 'توافق', 'نسبة_حب'],
    en: ['love', 'match', 'compat']
  },
  messages: {
    ar: {
      help: '💘 *مقياس التوافق*\n\n• منشن شخص أو رد على رسالته بـ `{prefix}{cmd}`\n• أو منشن شخصين: `{prefix}{cmd} @شخص1 @شخص2`',
      selfError: '😅 مينفعش تحسب التوافق مع نفسك، منشن حد تاني.'
    },
    en: {
      help: '💘 *Compatibility Meter*\n\n• Mention or reply to someone with `{prefix}{cmd}`\n• Or mention two people: `{prefix}{cmd} @user1 @user2`',
      selfError: '😅 You cannot test compatibility with yourself, mention someone else.'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 3
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 'love' : 'حب')
    const mentions = Array.isArray(ctx.mentions) ? [...new Set(ctx.mentions)] : []

    let userA = ctx.sender
    let userB = null

    if (mentions.length >= 2) {
      userA = mentions[0]
      userB = mentions[1]
    } else if (mentions.length === 1) {
      userB = mentions[0]
    } else if (ctx.quoted?.sender) {
      userB = ctx.quoted.sender
    } else {
      const target = ctx.resolveTarget?.(0)
      if (target?.jid) userB = target.jid
    }

    if (!userB) {
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))
    }

    const numA = ctx.extractNumber(userA)
    const numB = ctx.extractNumber(userB)
    if (!numB || numA === numB) {
      return await ctx.reply(ctx.t('selfError'))
    }

    const pct = calcStablePercent(numA, numB)
    const bar = makeBar(pct)
    const verdict = getVerdict(pct, ctx.lang)

    const text = ctx.lang === 'en'
      ? `💘 *Compatibility Test*\n\n👤 @${numA}  ×  @${numB}\n📊 *Score:* ${pct}%\n${bar}\n\n💬 ${verdict}`
      : `💘 *مقياس التوافق*\n\n👤 @${numA}  ×  @${numB}\n📊 *النسبة:* ${pct}%\n${bar}\n\n💬 ${verdict}`

    await ctx.reply(text, { mentions: [userA, userB] })
  }
}