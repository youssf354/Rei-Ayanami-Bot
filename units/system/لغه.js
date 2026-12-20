import { defineUnit } from '../../magi/unit.js'

const LANG_ALIASES = {
  ar: 'ar',
  arabic: 'ar',
  عربي: 'ar',
  عربية: 'ar',
  en: 'en',
  english: 'en',
  انجليزي: 'en',
  إنجليزي: 'en'
}

export default defineUnit({
  id: 'system.lang',
  category: 'system',
  description: {
    ar: 'تغيير لغة البوت بين العربية والإنجليزية (للمستخدم أو للجروب)',
    en: 'Switch bot language between Arabic and English (personal or group)'
  },
  triggers: {
    ar: ['لغة', 'اللغة'],
    en: ['lang', 'language']
  },
  messages: {
    ar: {
      usage: 'اللغة الحالية: *{current}*\n\nلتغيير لغتك:\n• `{prefix}لغة ar` (العربية)\n• `{prefix}لغة en` (English)\n\nلتغيير لغة الجروب (للمشرفين):\n• `{prefix}لغة جروب ar`\n• `{prefix}لغة جروب en`',
      userUpdated: 'تم تعيين لغتك إلى: *العربية (ar)*',
      groupUpdated: 'تم تعيين لغة الجروب إلى: *العربية (ar)*',
      adminOnly: 'تغيير لغة الجروب مخصص للمشرفين فقط.'
    },
    en: {
      usage: 'Current language: *{current}*\n\nChange your language:\n• `{prefix}lang ar` (Arabic)\n• `{prefix}lang en` (English)\n\nChange group language (admins):\n• `{prefix}lang group ar`\n• `{prefix}lang group en`',
      userUpdated: 'Your language has been set to: *English (en)*',
      groupUpdated: 'Group language has been set to: *English (en)*',
      adminOnly: 'Only group admins can change the group language.'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 2
  },
  async execute(ctx) {
    const first = (ctx.args[0] || '').toLowerCase()
    const isGroupTarget = ['group', 'chat', 'جروب', 'مجموعة'].includes(first)
    const rawLang = isGroupTarget ? (ctx.args[1] || '').toLowerCase() : first
    const target = LANG_ALIASES[rawLang]

    if (!target) {
      return await ctx.reply(
        ctx.t('usage', {
          current: ctx.lang === 'ar' ? 'العربية (ar)' : 'English (en)',
          prefix: ctx.prefix
        })
      )
    }

    if (isGroupTarget) {
      if (!ctx.isGroup) return await ctx.reply(ctx.i18n.translate(ctx.lang, 'guard.groupOnly'))
      if (!ctx.isAdmin && !ctx.isOwner) return await ctx.reply(ctx.t('adminOnly'))
      ctx.chatData.lang = target
      return await ctx.reply(ctx.t('groupUpdated', { lang: target }).replace(/.*/, (m) =>
        target === 'ar'
          ? 'تم تعيين لغة الجروب إلى: *العربية (ar)*'
          : 'Group language has been set to: *English (en)*'
      ))
    }

    ctx.user.lang = target
    const confirm = target === 'ar'
      ? 'تم تعيين لغتك إلى: *العربية (ar)*'
      : 'Your language has been set to: *English (en)*'
    await ctx.reply(confirm)
  }
})