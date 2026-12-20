export default {
  id: 'group.promote',
  category: 'group',
  description: {
    ar: 'ترقية عضو إلى مشرف في الجروب',
    en: 'Promote a group member to admin'
  },
  triggers: {
    ar: ['ترقية', 'رفع', 'ادمن', 'أدمن'],
    en: ['promote', 'admin']
  },
  messages: {
    ar: {
      usage: 'منشن العضو أو رد على رسالته لترقيته.\nمثال: `{prefix}ترقية @العضو`',
      notFound: 'لم يتم العثور على هذا العضو داخل الجروب.',
      already: 'هذا العضو مشرف بالفعل.',
      done: 'تمت ترقية @{num} إلى مشرف.'
    },
    en: {
      usage: 'Mention a member or reply to their message.\nExample: `{prefix}promote @user`',
      notFound: 'Member not found in this group.',
      already: 'This member is already an admin.',
      done: 'Promoted @{num} to group admin.'
    }
  },
  access: {
    scope: 'group',
    role: 'admin',
    botAdmin: true,
    cooldown: 3
  },
  async execute(ctx) {
    const target = ctx.resolveTarget()
    if (!target) return await ctx.reply(ctx.t('usage', { prefix: ctx.prefix }))
    if (!target.participant) return await ctx.reply(ctx.t('notFound'))
    if (target.isAdmin) return await ctx.reply(ctx.t('already'))

    await ctx.sock.groupParticipantsUpdate(ctx.chat, [target.jid], 'promote')
    ctx.kernel.caches.groups.del(ctx.chat)
    await ctx.reply(ctx.t('done', { num: target.number }), { mentions: [target.jid] })
  }
}