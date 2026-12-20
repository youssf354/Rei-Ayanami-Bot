export default {
  id: 'group.kick',
  category: 'group',
  description: {
    ar: 'طرد عضو من الجروب بالمنشن أو الرد أو الرقم',
    en: 'Remove a member from the group via mention, reply, or number'
  },
  triggers: {
    ar: ['طرد', 'ازالة', 'إزالة', 'رفد'],
    en: ['kick', 'remove']
  },
  messages: {
    ar: {
      usage: 'منشن العضو أو رد على رسالته لاستخدام الأمر.\nمثال: `{prefix}طرد @العضو`',
      notFound: 'لم يتم العثور على هذا العضو داخل الجروب.',
      protected: 'لا يمكن طرد هذا المستخدم (البوت / المطور / مؤسس الجروب).',
      done: 'تم طرد @{num} من الجروب بنجاح.'
    },
    en: {
      usage: 'Mention a member or reply to their message.\nExample: `{prefix}kick @user`',
      notFound: 'Member not found in this group.',
      protected: 'Cannot kick this user (Bot / Owner / Group Creator).',
      done: 'Successfully removed @{num} from the group.'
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
    if (target.protectedReason) return await ctx.reply(ctx.t('protected'))

    await ctx.sock.groupParticipantsUpdate(ctx.chat, [target.jid], 'remove')
    ctx.kernel.caches.groups.del(ctx.chat)
    await ctx.reply(ctx.t('done', { num: target.number }), { mentions: [target.jid] })
  }
}