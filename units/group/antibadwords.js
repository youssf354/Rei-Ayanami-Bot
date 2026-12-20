import { defineUnit } from '../../magi/unit.js'

export default defineUnit({
  id: 'group.antibadwords',
  category: 'group',
  description: {
    ar: 'تفعيل أو تعطيل منع الشتائم والألفاظ البذيئة وإدارة الكلمات المخصصة للجروب',
    en: 'Enable or disable anti-badwords protection and manage custom blocked words'
  },
  access: {
    role: 'admin',
    scope: 'group',
    botAdmin: true,
    cooldown: 3
  },
  actions: {
    toggle: {
      triggers: {
        ar: ['منع_الشتائم', 'منع_الشتايم', 'مضاد_الشتائم'],
        en: ['antibadwords', 'antiprofanity']
      }
    },
    add: {
      triggers: {
        ar: ['اضف_كلمة', 'منع_كلمة'],
        en: ['addbadword', 'blockword']
      }
    },
    remove: {
      triggers: {
        ar: ['حذف_كلمة', 'سماح_بكلمة'],
        en: ['delbadword', 'unblockword']
      }
    },
    list: {
      triggers: {
        ar: ['الكلمات_الممنوعة', 'قائمة_الكلمات'],
        en: ['badwords', 'blockedwords']
      }
    }
  },
  messages: {
    ar: {
      usageToggle: 'استخدم: {prefix}{command} تشغيل | ايقاف\nالحالة الحالية: {status}',
      on: '✅ تم تفعيل نظام منع الشتائم في هذا الجروب.',
      off: '❌ تم تعطيل نظام منع الشتائم في هذا الجروب.',
      statusOn: 'مفعّل ✅',
      statusOff: 'معطّل ❌',
      usageAdd: 'اكتب الكلمة المراد منعها.\nمثال: {prefix}{command} كلمة',
      usageRemove: 'اكتب الكلمة المراد إزالتها من القائمة المخصصة.\nمثال: {prefix}{command} كلمة',
      added: '✅ تمت إضافة "{word}" إلى قائمة الكلمات الممنوعة في الجروب.',
      exists: '⚠️ الكلمة "{word}" موجودة بالفعل في القائمة.',
      removed: '✅ تمت إزالة "{word}" من قائمة الكلمات الممنوعة.',
      notFound: '⚠️ الكلمة "{word}" غير موجودة في القائمة المخصصة.',
      emptyList: 'لا توجد كلمات مخصصة مضافة لهذا الجروب (القاموس الأساسي يعمل تلقائياً عند التفعيل).',
      listHeader: '🚫 *الكلمات المخصصة الممنوعة في الجروب ({count}):*\n{words}'
    },
    en: {
      usageToggle: 'Usage: {prefix}{command} on | off\nCurrent status: {status}',
      on: '✅ Anti-badwords protection enabled for this group.',
      off: '❌ Anti-badwords protection disabled for this group.',
      statusOn: 'Enabled ✅',
      statusOff: 'Disabled ❌',
      usageAdd: 'Provide a word to block.\nExample: {prefix}{command} word',
      usageRemove: 'Provide a word to unblock.\nExample: {prefix}{command} word',
      added: '✅ Added "{word}" to this group\'s blocked words.',
      exists: '⚠️ "{word}" is already in the blocked list.',
      removed: '✅ Removed "{word}" from this group\'s blocked words.',
      notFound: '⚠️ "{word}" was not found in the custom list.',
      emptyList: 'No custom blocked words set for this group (the built-in dictionary still applies when enabled).',
      listHeader: '🚫 *Custom blocked words ({count}):*\n{words}'
    }
  },
  async execute(ctx) {
    const chatData = ctx.chatData
    if (!Array.isArray(chatData.customBadwords)) {
      chatData.customBadwords = []
    }

    if (ctx.action === 'toggle') {
      const arg = String(ctx.args[0] || '').toLowerCase()
      if (['on', 'enable', '1', 'تشغيل', 'تفعيل', 'فتح'].includes(arg)) {
        chatData.antibadwords = true
        return ctx.reply(ctx.t('on'))
      }
      if (['off', 'disable', '0', 'ايقاف', 'إيقاف', 'تعطيل', 'قفل'].includes(arg)) {
        chatData.antibadwords = false
        return ctx.reply(ctx.t('off'))
      }
      const status = chatData.antibadwords ? ctx.t('statusOn') : ctx.t('statusOff')
      return ctx.reply(ctx.t('usageToggle', { prefix: ctx.prefix, command: ctx.command, status }))
    }

    if (ctx.action === 'add') {
      const word = String(ctx.text || '').trim()
      if (!word) {
        return ctx.reply(ctx.t('usageAdd', { prefix: ctx.prefix, command: ctx.command }))
      }
      const exists = chatData.customBadwords.some((w) => w.toLowerCase() === word.toLowerCase())
      if (exists) {
        return ctx.reply(ctx.t('exists', { word }))
      }
      chatData.customBadwords.push(word)
      return ctx.reply(ctx.t('added', { word }))
    }

    if (ctx.action === 'remove') {
      const word = String(ctx.text || '').trim()
      if (!word) {
        return ctx.reply(ctx.t('usageRemove', { prefix: ctx.prefix, command: ctx.command }))
      }
      const idx = chatData.customBadwords.findIndex((w) => w.toLowerCase() === word.toLowerCase())
      if (idx === -1) {
        return ctx.reply(ctx.t('notFound', { word }))
      }
      chatData.customBadwords.splice(idx, 1)
      return ctx.reply(ctx.t('removed', { word }))
    }

    if (ctx.action === 'list') {
      if (!chatData.customBadwords.length) {
        return ctx.reply(ctx.t('emptyList'))
      }
      const words = chatData.customBadwords.map((w, i) => `${i + 1}. ${w}`).join('\n')
      return ctx.reply(ctx.t('listHeader', { count: chatData.customBadwords.length, words }))
    }
  }
})