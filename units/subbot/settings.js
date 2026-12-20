import { defineUnit } from '../../magi/unit.js'
import { getSubBotMode, setSubBotMode } from '../../magi/subbotSettings.js'

const MODE_ALIASES = {
  all: 'all',
  public: 'all',
  everyone: 'all',
  عام: 'all',
  الجميع: 'all',
  الكل: 'all',
  admin: 'admin',
  admins: 'admin',
  ادمن: 'admin',
  أدمن: 'admin',
  المشرفين: 'admin',
  owner: 'owner',
  self: 'owner',
  private: 'owner',
  مالك: 'owner',
  المالك: 'owner',
  خاص: 'owner'
}

export default defineUnit({
  id: 'subbot.settings',
  category: 'subbot',
  description: {
    ar: 'تخصيص صلاحيات استخدام البوت الفرعي (للجميع، للأدمن فقط، أو للمالك فقط)',
    en: 'Customize sub-bot access mode (everyone, group admins only, or owner only)'
  },
  access: {
    role: 'user',
    scope: 'any',
    cooldown: 3
  },
  actions: {
    config: {
      triggers: {
        ar: ['تخصيص', 'وضع_البوت', 'اعدادات_البوت'],
        en: ['botmode', 'subconfig', 'submode']
      }
    }
  },
  messages: {
    ar: {
      subOnly: '⚠️ هذا الأمر مخصص للبوتات الفرعية فقط.',
      ownerOnly: '⛔ هذا الأمر متاح لصاحب هذا البوت الفرعي فقط.',
      title: 'إعدادات البوت الفرعي',
      body: '⚙️ *الوضع الحالي للبوت (+{phone}):* {modeLabel}\n\nاختر من يمكنه استخدام أوامر هذا البوت:',
      btnAll: '🌐 للجميع',
      btnAdmin: '🛡️ للأدمن فقط',
      btnOwner: '👑 للمالك فقط',
      modeAll: '🌐 متاح للجميع',
      modeAdmin: '🛡️ للأدمن فقط (في الجروبات)',
      modeOwner: '👑 للمالك فقط',
      invalidMode: '❌ وضع غير معروف.\nالأوضاع المتاحة: `الجميع` ، `ادمن` ، `مالك`',
      updated: '✅ تم تحديث وضع البوت الفرعي (*+{phone}*) بنجاح!\n\n⚙️ *الوضع الجديد:* {modeLabel}'
    },
    en: {
      subOnly: '⚠️ This command only works on sub-bots.',
      ownerOnly: '⛔ Only the owner of this sub-bot can change its settings.',
      title: 'Sub-Bot Settings',
      body: '⚙️ *Current mode for (+{phone}):* {modeLabel}\n\nChoose who is allowed to use this sub-bot:',
      btnAll: '🌐 Everyone',
      btnAdmin: '🛡️ Admins Only',
      btnOwner: '👑 Owner Only',
      modeAll: '🌐 Everyone (Public)',
      modeAdmin: '🛡️ Admins Only (in groups)',
      modeOwner: '👑 Owner Only',
      invalidMode: '❌ Unknown mode.\nAvailable modes: `all`, `admin`, `owner`',
      updated: '✅ Sub-bot mode for (*+{phone}*) updated successfully!\n\n⚙️ *New Mode:* {modeLabel}'
    }
  },
  async execute(ctx) {
    if (!ctx.isSubUnit) {
      return ctx.reply(ctx.t('subOnly'))
    }

    if (!ctx.isSubOwner && !ctx.isOwner) {
      return ctx.reply(ctx.t('ownerOnly'))
    }

    const phone = String(ctx.sock?.subUnitPhone || '').replace(/\D/g, '')
    const modeLabelMap = {
      all: ctx.t('modeAll'),
      admin: ctx.t('modeAdmin'),
      owner: ctx.t('modeOwner')
    }

    const rawArg = String(ctx.args[0] || '').trim().toLowerCase()
    if (!rawArg) {
      const current = getSubBotMode(phone)
      try {
        return await ctx.interactive()
          .setTitle(ctx.t('title'))
          .setBody(ctx.t('body', { phone, modeLabel: modeLabelMap[current] }))
          .addReply(ctx.t('btnAll'), `${ctx.prefix}${ctx.command} all`)
          .addReply(ctx.t('btnAdmin'), `${ctx.prefix}${ctx.command} admin`)
          .addReply(ctx.t('btnOwner'), `${ctx.prefix}${ctx.command} owner`)
          .send(ctx.chat, { quoted: ctx.msg })
      } catch {
        return ctx.reply(ctx.t('body', { phone, modeLabel: modeLabelMap[current] }))
      }
    }

    const targetMode = MODE_ALIASES[rawArg]
    if (!targetMode) {
      return ctx.reply(ctx.t('invalidMode'))
    }

    setSubBotMode(phone, targetMode)
    return ctx.reply(ctx.t('updated', { phone, modeLabel: modeLabelMap[targetMode] }))
  }
})