export default {
  id: 'group.mute',
  category: 'group',
  description: {
    ar: 'كتم عضو (حذف رسائله تلقائياً) أو فك كتمه',
    en: 'Mute a member (auto-delete messages) or unmute them'
  },
  triggers: {
    ar: ['كتم', 'فك_كتم', 'الغاء_كتم', 'إلغاء_كتم'],
    en: ['mute', 'unmute']
  },
  messages: {
    ar: {
      usage: 'منشن العضو أو رد على رسالته.\n• `{prefix}كتم @العضو`\n• `{prefix}فك_كتم @العضو`',
      cannotAdmin: 'لا يمكن كتم مشرف أو مطور.',
      muted: 'تم كتم @{num}؛ سيتم حذف رسائله تلقائياً.',
      unmuted: 'تم فك الكتم عن @{num}.',
      notMuted: 'هذا العضو غير مكتوم.'
    },
    en: {
      usage: 'Mention a member or reply to their message.\n• `{prefix}mute @user`\n• `{prefix}unmute @user`',
      cannotAdmin: 'Cannot mute an admin or bot owner.',
      muted: 'Muted @{num}; their messages will be auto-deleted.',
      unmuted: 'Unmuted @{num}.',
      notMuted: 'This member is not muted.'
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

    if (!Array.isArray(ctx.chatData.muted)) ctx.chatData.muted = []
    const cmd = ctx.command.toLowerCase()
    const isUnmute = cmd === 'unmute' || cmd.startsWith('فك') || cmd.startsWith('الغاء') || cmd.startsWith('إلغاء')

    if (isUnmute) {
      const before = ctx.chatData.muted.length
      ctx.chatData.muted = ctx.chatData.muted.filter((id) => !target.ids.includes(id))
      if (ctx.chatData.muted.length === before) return await ctx.reply(ctx.t('notMuted'))
      return await ctx.reply(ctx.t('unmuted', { num: target.number }), { mentions: [target.jid] })
    }

    if (target.isAdmin || target.protectedReason) {
      return await ctx.reply(ctx.t('cannotAdmin'))
    }

    for (const id of target.ids) {
      if (!ctx.chatData.muted.includes(id)) ctx.chatData.muted.push(id)
    }

    await ctx.reply(ctx.t('muted', { num: target.number }), { mentions: [target.jid] })
  }
}