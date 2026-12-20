const ON_WORDS = new Set(['on', '1', 'true', 'enable', 'تفعيل', 'تشغيل', 'نعم'])
const OFF_WORDS = new Set(['off', '0', 'false', 'disable', 'ايقاف', 'إيقاف', 'تعطيل', 'لا'])

function resolveToggle(current, arg) {
  const val = String(arg || '').toLowerCase()
  if (ON_WORDS.has(val)) return true
  if (OFF_WORDS.has(val)) return false
  return !current
}

export default {
  id: 'group.settings',
  category: 'group',
  description: {
    ar: 'فتح/قفل الجروب والتحكم في منع الروابط وروابط واتساب وإعادة التوجيه من القنوات والترحيب',
    en: 'Lock/unlock group and toggle antilink, anti-WhatsApp links, anti-channel forwards, and welcome'
  },
  triggers: {
    ar: ['فتح', 'قفل', 'اعدادات', 'إعدادات', 'روابط', 'منع_واتس', 'منع_قنوات', 'ترحيب', 'اشعارات', 'إشعارات', 'مشرفين'],
    en: ['open', 'unlock', 'close', 'lock', 'settings', 'groupset', 'antilink', 'antiwa', 'antichannel', 'welcome', 'detect', 'adminonly']
  },
  messages: {
    ar: {
      opened: 'تم *فتح* الجروب — يمكن لجميع الأعضاء الإرسال الآن.',
      closed: 'تم *قفل* الجروب — الإرسال مقتصر على المشرفين فقط.',
      toggled: 'تم تحديث *{feature}*: *{state}*',
      on: 'مفعّل ✅',
      off: 'معطّل ❌',
      panel: [
        '⚙️ *إعدادات الجروب:*',
        '• منع كل الروابط (`{prefix}روابط`): {antilink}',
        '• منع روابط واتساب (`{prefix}منع_واتس`): {antiwa}',
        '• منع توجيه القنوات (`{prefix}منع_قنوات`): {antichannel}',
        '• الترحيب والمغادرة (`{prefix}ترحيب`): {welcome}',
        '• إشعارات الإشراف (`{prefix}اشعارات`): {detect}',
        '• وضع المشرفين فقط (`{prefix}مشرفين`): {adminOnly}',
        '• الأعضاء المكتومين: *{muted}*',
        '• اللغة: *{lang}*',
        '',
        '• للتحكم في الشات: `{prefix}فتح` / `{prefix}قفل`'
      ].join('\n'),
      features: {
        antilink: 'منع كل الروابط',
        antiwa: 'منع روابط واتساب',
        antichannel: 'منع إعادة التوجيه من القنوات',
        welcome: 'الترحيب والمغادرة',
        detect: 'إشعارات الإشراف',
        adminOnly: 'وضع المشرفين فقط'
      }
    },
    en: {
      opened: 'Group *opened* — all members can send messages now.',
      closed: 'Group *closed* — only admins can send messages now.',
      toggled: 'Updated *{feature}*: *{state}*',
      on: 'ON ✅',
      off: 'OFF ❌',
      panel: [
        '⚙️ *Group Settings:*',
        '• Anti-Link All (`{prefix}antilink`): {antilink}',
        '• Anti-WhatsApp Links (`{prefix}antiwa`): {antiwa}',
        '• Anti-Channel Forward (`{prefix}antichannel`): {antichannel}',
        '• Welcome / Bye (`{prefix}welcome`): {welcome}',
        '• Admin Alerts (`{prefix}detect`): {detect}',
        '• Admin-Only Mode (`{prefix}adminonly`): {adminOnly}',
        '• Muted Members: *{muted}*',
        '• Language: *{lang}*',
        '',
        '• Chat Lock: `{prefix}open` / `{prefix}close`'
      ].join('\n'),
      features: {
        antilink: 'Anti-Link (All)',
        antiwa: 'Anti-WhatsApp Links',
        antichannel: 'Anti-Channel Forwards',
        welcome: 'Welcome / Bye',
        detect: 'Admin Alerts',
        adminOnly: 'Admin-Only Mode'
      }
    }
  },
  access: {
    scope: 'group',
    role: 'admin',
    botAdmin: false,
    cooldown: 2
  },
  async execute(ctx) {
    const cmd = ctx.command.toLowerCase()

    if (cmd === 'فتح' || cmd === 'open' || cmd === 'unlock') {
      if (!ctx.isBotAdmin) return await ctx.reply(ctx.i18n.translate(ctx.lang, 'guard.botAdmin'))
      await ctx.sock.groupSettingUpdate(ctx.chat, 'not_announcement')
      return await ctx.reply(ctx.t('opened'))
    }

    if (cmd === 'قفل' || cmd === 'close' || cmd === 'lock') {
      if (!ctx.isBotAdmin) return await ctx.reply(ctx.i18n.translate(ctx.lang, 'guard.botAdmin'))
      await ctx.sock.groupSettingUpdate(ctx.chat, 'announcement')
      return await ctx.reply(ctx.t('closed'))
    }

    const featureMap = {
      روابط: 'antilink',
      antilink: 'antilink',
      منع_واتس: 'antiwa',
      antiwa: 'antiwa',
      منع_قنوات: 'antichannel',
      antichannel: 'antichannel',
      ترحيب: 'welcome',
      welcome: 'welcome',
      اشعارات: 'detect',
      إشعارات: 'detect',
      detect: 'detect',
      مشرفين: 'adminOnly',
      adminonly: 'adminOnly'
    }

    const field = featureMap[cmd]
    if (field) {
      if (['antilink', 'antiwa', 'antichannel'].includes(field) && !ctx.isBotAdmin) {
        return await ctx.reply(ctx.i18n.translate(ctx.lang, 'guard.botAdmin'))
      }
      const next = resolveToggle(Boolean(ctx.chatData[field]), ctx.args[0])
      ctx.chatData[field] = next
      return await ctx.reply(
        ctx.t('toggled', {
          feature: ctx.t(`features.${field}`),
          state: next ? ctx.t('on') : ctx.t('off')
        })
      )
    }

    const on = ctx.t('on')
    const off = ctx.t('off')
    await ctx.reply(
      ctx.t('panel', {
        prefix: ctx.prefix,
        antilink: ctx.chatData.antilink ? on : off,
        antiwa: ctx.chatData.antiwa ? on : off,
        antichannel: ctx.chatData.antichannel ? on : off,
        welcome: ctx.chatData.welcome ? on : off,
        detect: ctx.chatData.detect ? on : off,
        adminOnly: ctx.chatData.adminOnly ? on : off,
        muted: Array.isArray(ctx.chatData.muted) ? ctx.chatData.muted.length : 0,
        lang: ctx.chatData.lang || ctx.config.languages.default
      })
    )
  }
}