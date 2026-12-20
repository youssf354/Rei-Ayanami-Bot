import crypto from 'node:crypto'
import {
  proto,
  generateMessageIDV2,
  generateWAMessageFromContent
} from '@whiskeysockets/baileys'

export default {
  id: 'group.announce',
  category: 'group',
  description: {
    ar: 'إرسال إعلان سحري في الجروب يظهر مكتوباً باسم كل عضو على موبايله تلقائياً',
    en: 'Send a dynamic group announcement personalized with each viewer’s own name'
  },
  triggers: {
    ar: ['اعلان', 'إعلان', 'نداء_سحري', 'تنبيه'],
    en: ['announce', 'broadcast', 'notice']
  },
  messages: {
    ar: {
      groupOnly: '❌ الأمر ده شغال في الجروبات بس.',
      adminOnly: '❌ الأمر ده لمشرفين الجروب أو المطور بس.',
      noText: '⚠️ اكتب نص الإعلان بعد الأمر أو رد على رسالة.\nمثال: `{prefix}{cmd} يا جماعة المسابقة هتبدأ الساعة 9!`'
    },
    en: {
      groupOnly: '❌ This command only works in groups.',
      adminOnly: '❌ Only group admins or bot owners can use this command.',
      noText: '⚠️ Provide an announcement message or reply to one.\nExample: `{prefix}{cmd} Event starts at 9 PM!`'
    }
  },
  access: {
    scope: 'group',
    role: 'admin',
    cooldown: 5
  },
  async execute(ctx) {
    if (!ctx.isGroup && !ctx.chat?.endsWith('@g.us')) {
      return await ctx.reply(ctx.t('groupOnly'))
    }
    if (!ctx.isOwner && !ctx.isAdmin) {
      return await ctx.reply(ctx.t('adminOnly'))
    }

    const cmd = ctx.command || (ctx.lang === 'en' ? 'announce' : 'اعلان')
    const rawText = String(ctx.text || ctx.quoted?.text || '').trim()
    if (!rawText) {
      return await ctx.reply(ctx.t('noText', { prefix: ctx.prefix, cmd }))
    }

    const isEn = ctx.lang === 'en'
    const formatted = isEn
      ? `📢 *Important Notice for {{viewer}}friend{{/viewer}}!*\n\n${rawText}`
      : `📢 *تنبيه مهم ليك يا {{viewer}}بطل{{/viewer}}!*\n\n${rawText}`

    const payload = {
      __typename: 'GenAIUnifiedResponse',
      response_id: crypto.randomUUID(),
      sections: [
        {
          __typename: 'GenAIUnifiedResponseSection',
          view_model: {
            __typename: 'GenAISingleLayoutViewModel',
            primitive: {
              __typename: 'GenAIMarkdownTextUXPrimitive',
              text: formatted,
              inline_entities: [
                {
                  __typename: 'GenAITextInlineEntity',
                  key: 'viewer',
                  metadata: {
                    __typename: 'GenAIClientResolvedValueItem',
                    value_type: 'VIEWER_NAME'
                  }
                }
              ]
            }
          }
        }
      ]
    }

    const msgContent = proto.Message.fromObject({
      botForwardedMessage: {
        message: {
          richResponseMessage: {
            messageType: 1,
            unifiedResponse: { data: Buffer.from(JSON.stringify(payload), 'utf8') },
            contextInfo: { isForwarded: true, forwardOrigin: 4 }
          }
        }
      }
    })

    const built = generateWAMessageFromContent(ctx.chat, msgContent, {
      userJid: ctx.sock.user?.jid || ctx.sender,
      messageId: generateMessageIDV2(ctx.sock.user?.id)
    })

    await ctx.sock.relayMessage(ctx.chat, built.message, { messageId: built.key.id })
  }
}