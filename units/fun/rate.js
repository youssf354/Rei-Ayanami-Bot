function makeBar(pct) {
  const filled = Math.round(pct / 10)
  return '🟦'.repeat(Math.min(filled, 10)) + '⬜'.repeat(Math.max(0, 10 - filled))
}

export default {
  id: 'fun.rate',
  category: 'fun',
  description: {
    ar: 'تقييم نسبة أي صفة ليك أو لشخص بالمنشن (مثلاً: نسبة الذكاء @فلان)',
    en: 'Rate any trait for yourself or a mentioned user (e.g. rate luck @user)'
  },
  triggers: {
    ar: ['نسبة', 'نسبه', 'تقييم', 'قياس'],
    en: ['rate', 'meter', 'howmuch']
  },
  messages: {
    ar: {
      help: '📊 *مقياس النسبة*\n\nاكتب الصفة بعد الأمر:\n• `{prefix}{cmd} الذكاء`\n• `{prefix}{cmd} الحظ @شخص`'
    },
    en: {
      help: '📊 *Trait Meter*\n\nWrite a trait after the command:\n• `{prefix}{cmd} luck`\n• `{prefix}{cmd} IQ @user`'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 3
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 'rate' : 'نسبة')
    const targetJid = ctx.mentions?.[0] || ctx.quoted?.sender || ctx.sender
    const targetNum = ctx.extractNumber(targetJid)

    const trait = String(ctx.text || '')
      .replace(/@\d+/g, '')
      .trim()

    if (!trait) {
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))
    }

    const pct = Math.floor(Math.random() * 101)
    const bar = makeBar(pct)

    const text = ctx.lang === 'en'
      ? `📊 *Rating Meter*\n\n👤 *Target:* @${targetNum}\n🏷️ *Trait:* ${trait}\n📈 *Score:* ${pct}%\n${bar}`
      : `📊 *مقياس النسبة*\n\n👤 *الشخص:* @${targetNum}\n🏷️ *الصفة:* ${trait}\n📈 *النسبة:* ${pct}%\n${bar}`

    await ctx.reply(text, { mentions: [targetJid] })
  }
}