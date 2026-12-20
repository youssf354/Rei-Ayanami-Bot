export default {
  id: 'fun.ship',
  category: 'fun',
  description: {
    ar: 'اختيار شخصين عشوائياً من الجروب وحساب نسبة التوافق بينهم',
    en: 'Randomly ship two members from the group'
  },
  triggers: {
    ar: ['زوج', 'جوزني', 'تزويج', 'شيب'],
    en: ['ship', 'couple', 'pair']
  },
  messages: {
    ar: {
      notEnough: '❌ عدد الأعضاء في الجروب مش كفاية للتزويج.'
    },
    en: {
      notEnough: '❌ Not enough members in this group to ship.'
    }
  },
  access: {
    scope: 'group',
    role: 'user',
    cooldown: 5
  },
  async execute(ctx) {
    const participants = ctx.msg?.groupMetadata?.participants || []
    const botNum = ctx.extractNumber(ctx.sock?.user?.jid || ctx.sock?.user?.id || '')

    const pool = participants
      .map((p) => ctx.normalizeJid(p.id || p.jid || ''))
      .filter((jid) => jid && ctx.extractNumber(jid) !== botNum)

    if (pool.length < 2) {
      return await ctx.reply(ctx.t('notEnough'))
    }

    const firstIdx = Math.floor(Math.random() * pool.length)
    const userA = pool[firstIdx]
    let secondIdx = Math.floor(Math.random() * (pool.length - 1))
    if (secondIdx >= firstIdx) secondIdx++
    const userB = pool[secondIdx]

    const numA = ctx.extractNumber(userA)
    const numB = ctx.extractNumber(userB)
    const pct = Math.floor(Math.random() * 61) + 40 // 40% - 100%

    const text = ctx.lang === 'en'
      ? `💍 *Group Ship*\n\n💑 @${numA}  ❤️  @${numB}\n📊 *Match:* ${pct}%\n\n✨ Congratulations to the new couple!`
      : `💍 *تزويج عشوائي في الجروب*\n\n💑 @${numA}  ❤️  @${numB}\n📊 *نسبة التوافق:* ${pct}%\n\n✨ ألف مبروك للعروسين!`

    await ctx.reply(text, { mentions: [userA, userB] })
  }
}