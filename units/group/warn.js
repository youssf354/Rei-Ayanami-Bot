const MAX_WARNS = 3

export default {
  id: 'group.warn',
  category: 'group',
  description: {
    ar: 'إعطاء تحذير لعضو (3 تحذيرات = طرد تلقائي) أو إزالة تحذير',
    en: 'Warn a member (3 warnings = auto-kick) or clear warnings'
  },
  triggers: {
    ar: ['تحذير', 'انذار', 'إنذار', 'حذف_تحذير', 'تحذيرات'],
    en: ['warn', 'unwarn', 'warns']
  },
  messages: {
    ar: {
      usage: 'منشن العضو أو رد على رسالته.\n• `{prefix}تحذير @العضو [السبب]`\n• `{prefix}حذف_تحذير @العضو`\n• `{prefix}تحذيرات @العضو`',
      cannotAdmin: 'لا يمكن تحذير مشرف أو مطور.',
      warned: '⚠️ تم توجيه تحذير إلى @{num} (*{count}/{max}*).\n{reasonLine}',
      reasonPrefix: 'السبب: *{reason}*',
      kicked: '🚫 وصل @{num} إلى *{max}/{max}* تحذيرات؛ تم طرده من الجروب تلقائياً.',
      cleared: '✅ تم مسح تحذيرات @{num}.',
      count: '📊 عدد تحذيرات @{num}: *{count}/{max}*'
    },
    en: {
      usage: 'Mention a member or reply to their message.\n• `{prefix}warn @user [reason]`\n• `{prefix}unwarn @user`\n• `{prefix}warns @user`',
      cannotAdmin: 'Cannot warn an admin or bot owner.',
      warned: '⚠️ Warned @{num} (*{count}/{max}*).\n{reasonLine}',
      reasonPrefix: 'Reason: *{reason}*',
      kicked: '🚫 @{num} reached *{max}/{max}* warnings and was automatically removed.',
      cleared: '✅ Cleared warnings for @{num}.',
      count: '📊 Warnings for @{num}: *{count}/{max}*'
    }
  },
  access: {
    scope: 'group',
    role: 'admin',
    botAdmin: true,
    cooldown: 2
  },
  async execute(ctx) {
    const target = ctx.resolveTarget()
    if (!target) return await ctx.reply(ctx.t('usage', { prefix: ctx.prefix }))

    if (!ctx.chatData.warns || typeof ctx.chatData.warns !== 'object') {
      ctx.chatData.warns = {}
    }

    const key = target.jid
    const cmd = ctx.command.toLowerCase()

    if (cmd === 'تحذيرات' || cmd === 'warns') {
      const count = Number(ctx.chatData.warns[key] || 0)
      return await ctx.reply(ctx.t('count', { num: target.number, count, max: MAX_WARNS }), {
        mentions: [target.jid]
      })
    }

    if (cmd === 'حذف_تحذير' || cmd === 'unwarn') {
      delete ctx.chatData.warns[key]
      return await ctx.reply(ctx.t('cleared', { num: target.number }), {
        mentions: [target.jid]
      })
    }

    if (target.isAdmin || target.protectedReason) {
      return await ctx.reply(ctx.t('cannotAdmin'))
    }

    const nextCount = Number(ctx.chatData.warns[key] || 0) + 1
    if (nextCount >= MAX_WARNS) {
      delete ctx.chatData.warns[key]
      await ctx.sock.groupParticipantsUpdate(ctx.chat, [target.jid], 'remove').catch(() => {})
      ctx.kernel.caches.groups.del(ctx.chat)
      return await ctx.reply(ctx.t('kicked', { num: target.number, max: MAX_WARNS }), {
        mentions: [target.jid]
      })
    }

    ctx.chatData.warns[key] = nextCount
    const reason = ctx.text.replace(/@\d+/g, '').trim()
    const reasonLine = reason ? ctx.t('reasonPrefix', { reason }) : ''

    await ctx.reply(
      ctx.t('warned', { num: target.number, count: nextCount, max: MAX_WARNS, reasonLine }).trim(),
      { mentions: [target.jid] }
    )
  }
}