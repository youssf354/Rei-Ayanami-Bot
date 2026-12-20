export default {
  id: 'group.link',
  category: 'group',
  description: {
    ar: 'جلب رابط دعوة الجروب أو تغييره وإلغاء الرابط القديم',
    en: 'Get the group invite link or revoke and reset it'
  },
  triggers: {
    ar: ['رابط', 'لينك', 'تغيير_الرابط', 'تغيير_اللينك'],
    en: ['link', 'grouplink', 'revoke', 'resetlink']
  },
  messages: {
    ar: {
      link: '🔗 *رابط الجروب:*\nhttps://chat.whatsapp.com/{code}',
      revoked: '♻️ *تم إلغاء الرابط القديم وإنشاء رابط جديد:*\nhttps://chat.whatsapp.com/{code}',
      failed: 'تعذر جلب رابط الجروب، تأكد أن البوت مشرف.'
    },
    en: {
      link: '🔗 *Group Invite Link:*\nhttps://chat.whatsapp.com/{code}',
      revoked: '♻️ *Old link revoked. New invite link:*\nhttps://chat.whatsapp.com/{code}',
      failed: 'Failed to fetch group link. Make sure the bot is an admin.'
    }
  },
  access: {
    scope: 'group',
    role: 'admin',
    botAdmin: true,
    cooldown: 3
  },
  async execute(ctx) {
    const cmd = ctx.command.toLowerCase()
    const isRevoke = cmd === 'revoke' || cmd === 'resetlink' || cmd.startsWith('تغيير')

    try {
      const code = isRevoke
        ? await ctx.sock.groupRevokeInvite(ctx.chat)
        : await ctx.sock.groupInviteCode(ctx.chat)

      if (!code) return await ctx.reply(ctx.t('failed'))
      await ctx.reply(ctx.t(isRevoke ? 'revoked' : 'link', { code }))
    } catch {
      await ctx.reply(ctx.t('failed'))
    }
  }
}