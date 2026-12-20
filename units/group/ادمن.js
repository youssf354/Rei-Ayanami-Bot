export default {
  id: 'group.admins',
  category: 'group',
  description: {
    ar: 'عرض ومنشن قائمة مشرفي الجروب',
    en: 'List and mention all group admins'
  },
  triggers: {
    ar: ['المشرفين', 'الادمن', 'الأدمن'],
    en: ['admins', 'staff']
  },
  messages: {
    ar: {
      header: '🛡️ *مشرفو الجروب* ({count}):',
      empty: 'لا يوجد مشرفون.'
    },
    en: {
      header: '🛡️ *Group Admins* ({count}):',
      empty: 'No admins found.'
    }
  },
  access: {
    scope: 'group',
    role: 'user',
    botAdmin: false,
    cooldown: 5
  },
  async execute(ctx) {
    const meta = ctx.msg.groupMetadata || await ctx.sock.groupMetadata(ctx.chat).catch(() => null)
    const admins = (meta?.participants || [])
      .filter((p) => p.admin === 'admin' || p.admin === 'superadmin')
      .map((p) => ctx.normalizeJid(p.id || p.jid || ''))
      .filter(Boolean)

    if (!admins.length) return await ctx.reply(ctx.t('empty'))

    const lines = [
      ctx.t('header', { count: admins.length }),
      ...admins.map((jid, i) => `${i + 1}. @${ctx.extractNumber(jid)}`)
    ]

    await ctx.send({ text: lines.join('\n'), mentions: admins }, { quoted: ctx.raw })
  }
}