export default {
  id: 'group.setgroup',
  category: 'group',
  description: {
    ar: 'تغيير اسم أو وصف أو صورة الجروب',
    en: 'Change the group subject, description, or icon'
  },
  triggers: {
    ar: ['تغيير_الاسم', 'تغيير_الوصف', 'تغيير_الصورة'],
    en: ['setname', 'setdesc', 'setgpp']
  },
  messages: {
    ar: {
      needName: 'اكتب الاسم الجديد بعد الأمر.\nمثال: `{prefix}تغيير_الاسم اسم الجروب`',
      needDesc: 'اكتب الوصف الجديد بعد الأمر.\nمثال: `{prefix}تغيير_الوصف وصف الجروب`',
      needImg: 'أرسل صورة أو رد على صورة بالأمر `{prefix}تغيير_الصورة`.',
      nameDone: '✅ تم تغيير اسم الجروب إلى: *{name}*',
      descDone: '✅ تم تحديث وصف الجروب بنجاح.',
      imgDone: '✅ تم تحديث صورة الجروب بنجاح.',
      failed: 'تعذر تحديث بيانات الجروب.'
    },
    en: {
      needName: 'Provide the new group name.\nExample: `{prefix}setname New Name`',
      needDesc: 'Provide the new group description.\nExample: `{prefix}setdesc New Description`',
      needImg: 'Send or reply to an image with `{prefix}setgpp`.',
      nameDone: '✅ Group name updated to: *{name}*',
      descDone: '✅ Group description updated.',
      imgDone: '✅ Group icon updated.',
      failed: 'Failed to update group info.'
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

    try {
      if (cmd === 'تغيير_الاسم' || cmd === 'setname') {
        const name = ctx.text || ctx.quoted?.text || ''
        if (!name) return await ctx.reply(ctx.t('needName', { prefix: ctx.prefix }))
        await ctx.sock.groupUpdateSubject(ctx.chat, name)
        ctx.kernel.caches.groups.del(ctx.chat)
        return await ctx.reply(ctx.t('nameDone', { name }))
      }

      if (cmd === 'تغيير_الوصف' || cmd === 'setdesc') {
        const desc = ctx.text || ctx.quoted?.text || ''
        if (!desc) return await ctx.reply(ctx.t('needDesc', { prefix: ctx.prefix }))
        await ctx.sock.groupUpdateDescription(ctx.chat, desc)
        ctx.kernel.caches.groups.del(ctx.chat)
        return await ctx.reply(ctx.t('descDone'))
      }

      const target = ctx.media?.type === 'imageMessage'
        ? ctx.msg
        : ctx.quoted?.media?.type === 'imageMessage'
          ? ctx.quoted
          : null

      if (!target) return await ctx.reply(ctx.t('needImg', { prefix: ctx.prefix }))
      const buffer = await target.download()
      if (!buffer?.length) return await ctx.reply(ctx.t('failed'))

      await ctx.sock.updateProfilePicture(ctx.chat, buffer)
      await ctx.reply(ctx.t('imgDone'))
    } catch {
      await ctx.reply(ctx.t('failed'))
    }
  }
}