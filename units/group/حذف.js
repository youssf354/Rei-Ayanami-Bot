export default {
  id: 'group.delete',
  category: 'group',
  description: {
    ar: 'حذف أي رسالة في الجروب بالرد عليها',
    en: 'Delete any message in the group by replying to it'
  },
  triggers: {
    ar: ['حذف', 'مسح'],
    en: ['del', 'delete']
  },
  messages: {
    ar: {
      usage: 'رد على الرسالة اللي عايز تحذفها بالأمر `{prefix}حذف`.',
      failed: 'تعذر حذف الرسالة.'
    },
    en: {
      usage: 'Reply to the message you want to delete with `{prefix}del`.',
      failed: 'Failed to delete the message.'
    }
  },
  access: {
    scope: 'group',
    role: 'admin',
    botAdmin: true,
    cooldown: 2
  },
  async execute(ctx) {
    if (!ctx.quoted) return await ctx.reply(ctx.t('usage', { prefix: ctx.prefix }))

    const key = ctx.quoted.raw?.key || {
      remoteJid: ctx.chat,
      fromMe: Boolean(ctx.quoted.fromMe),
      id: ctx.quoted.id,
      participant: ctx.quoted.sender
    }

    try {
      await ctx.sock.sendMessage(ctx.chat, { delete: key })
    } catch {
      await ctx.reply(ctx.t('failed'))
    }
  }
}