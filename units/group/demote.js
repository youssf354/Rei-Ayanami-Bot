export default {
  id: 'group.demote',
  category: 'group',
  description: {
    ar: 'سحب الإشراف من مشرف في الجروب',
    en: 'Demote an admin to regular member'
  },
  triggers: {
    ar: ['تخفيض', 'اعفاء', 'إعفاء', 'تنزيل'],
    en: ['demote', 'unadmin']
  },
  messages: {
    ar: {
      usage: 'منشن المشرف أو رد على رسالته لسحب الإشراف.\nمثال: `{prefix}تخفيض @المشرف`',
      notFound: 'لم يتم العثور على هذا العضو داخل الجروب.',
      notAdmin: 'هذا العضو ليس مشرفاً أصلاً.',
      protected: 'لا يمكن سحب الإشراف من مؤسس الجروب أو البوت أو المطور.',
      done: 'تم سحب الإشراف من @{num}.'
    },
    en: {
      usage: 'Mention an admin or reply to their message.\nExample: `{prefix}demote @admin`',
      notFound: 'Member not found in this group.',
      notAdmin: 'This member is not an admin.',
      protected: 'Cannot demote the group creator, bot, or owner.',
      done: 'Demoted @{num} from admin.'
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
    if (!target.isAdmin) return await ctx.reply(ctx.t('notAdmin'))
    if (target.protectedReason) return await ctx.reply(ctx.t('protected'))

    await ctx.sock.groupParticipantsUpdate(ctx.chat, [target.jid], 'demote')
    ctx.kernel.caches.groups.del(ctx.chat)
    await ctx.reply(ctx.t('done', { num: target.number }), { mentions: [target.jid] })
  }
}