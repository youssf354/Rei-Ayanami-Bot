export default {
  id: 'group.tagall',
  category: 'group',
  description: {
    ar: 'منشن جماعي لكل أعضاء الجروب (ظاهر أو مخفي)',
    en: 'Mention all group members (visible or hidden tag)'
  },
  triggers: {
    ar: ['تاغ', 'منشن', 'مخفي', 'الكل'],
    en: ['tagall', 'hidetag', 'everyone']
  },
  messages: {
    ar: {
      defaultMsg: 'تنبيه للجميع.',
      header: '📢 *نداء جماعي* ({count} عضو)'
    },
    en: {
      defaultMsg: 'Attention everyone.',
      header: '📢 *Group Announcement* ({count} members)'
    }
  },
  access: {
    scope: 'group',
    role: 'admin',
    botAdmin: false,
    cooldown: 5
  },
  async execute(ctx) {
    const meta = ctx.msg.groupMetadata || await ctx.sock.groupMetadata(ctx.chat).catch(() => null)
    const participants = meta?.participants || []
    const mentions = participants
      .map((p) => ctx.normalizeJid(p.id || p.jid || ''))
      .filter(Boolean)

    if (!mentions.length) return

    const body = ctx.text || ctx.quoted?.text || ctx.t('defaultMsg')
    const cmd = ctx.command.toLowerCase()
    const isHidden = cmd === 'مخفي' || cmd === 'hidetag'

    if (isHidden) {
      return await ctx.send(
        { text: body, mentions },
        { raw: true, quoted: ctx.quoted?.raw || ctx.raw }
      )
    }

    const lines = [
      ctx.t('header', { count: mentions.length }),
      body,
      '',
      ...mentions.map((jid) => `• @${ctx.extractNumber(jid)}`)
    ]

    await ctx.send({ text: lines.join('\n'), mentions }, { quoted: ctx.raw })
  }
}