export default {
  id: 'group.info',
  category: 'group',
  description: {
    ar: 'عرض معلومات وإحصائيات الجروب الحالية',
    en: 'Display current group information and statistics'
  },
  triggers: {
    ar: ['معلومات_الجروب', 'جروب', 'الجروب'],
    en: ['groupinfo', 'ginfo']
  },
  messages: {
    ar: {
      failed: 'تعذر جلب معلومات الجروب.',
      none: 'لا يوجد وصف',
      on: 'مفعّل',
      off: 'معطّل',
      body: [
        '📋 *معلومات الجروب:*',
        '• *الاسم:* {name}',
        '• *المعرّف:* `{id}`',
        '• *عدد الأعضاء:* {members}',
        '• *عدد المشرفين:* {admins}',
        '• *الحالة:* {announce}',
        '• *منع الروابط:* {antilink} | *واتساب:* {antiwa} | *قنوات:* {antichannel}',
        '• *الترحيب:* {welcome} | *المكتومين:* {muted}',
        '',
        '📝 *الوصف:*',
        '{desc}'
      ].join('\n'),
      open: 'مفتوح للجميع',
      closed: 'للمشرفين فقط'
    },
    en: {
      failed: 'Failed to fetch group metadata.',
      none: 'No description',
      on: 'ON',
      off: 'OFF',
      body: [
        '📋 *Group Info:*',
        '• *Name:* {name}',
        '• *ID:* `{id}`',
        '• *Members:* {members}',
        '• *Admins:* {admins}',
        '• *Chat:* {announce}',
        '• *Anti-Link:* {antilink} | *WA:* {antiwa} | *Channels:* {antichannel}',
        '• *Welcome:* {welcome} | *Muted:* {muted}',
        '',
        '📝 *Description:*',
        '{desc}'
      ].join('\n'),
      open: 'Open to all',
      closed: 'Admins only'
    }
  },
  access: {
    scope: 'group',
    role: 'user',
    botAdmin: false,
    cooldown: 4
  },
  async execute(ctx) {
    const meta = ctx.msg.groupMetadata || await ctx.sock.groupMetadata(ctx.chat).catch(() => null)
    if (!meta) return await ctx.reply(ctx.t('failed'))

    const participants = meta.participants || []
    const admins = participants.filter((p) => p.admin === 'admin' || p.admin === 'superadmin').length
    const on = ctx.t('on')
    const off = ctx.t('off')

    const text = ctx.t('body', {
      name: meta.subject || '-',
      id: meta.id || ctx.chat,
      members: participants.length,
      admins,
      announce: meta.announce ? ctx.t('closed') : ctx.t('open'),
      antilink: ctx.chatData.antilink ? on : off,
      antiwa: ctx.chatData.antiwa ? on : off,
      antichannel: ctx.chatData.antichannel ? on : off,
      welcome: ctx.chatData.welcome ? on : off,
      muted: Array.isArray(ctx.chatData.muted) ? ctx.chatData.muted.length : 0,
      desc: (meta.desc || '').trim() || ctx.t('none')
    })

    const ppUrl = await ctx.sock.profilePictureUrl(ctx.chat, 'image').catch(() => null)
    if (ppUrl) {
      return await ctx.send({ image: { url: ppUrl }, caption: text }, { quoted: ctx.raw })
    }
    await ctx.reply(text)
  }
}