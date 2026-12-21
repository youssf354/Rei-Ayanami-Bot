import { generateWAMessageFromContent, proto } from '@whiskeysockets/baileys'

export default {
  id: 'tools.lid',
  triggers: ['lid', 'myid', 'معرفي'],
  category: 'tools',
  access: {
    role: 'all',
    scope: 'all',
    cooldown: 3
  },
  messages: {
    ar: {
      title: '🆔 *معرّف الحساب (LID)*',
      found: '• *الـ LID:* `{lid}`\n• *المعرّف الكامل:* `{fullLid}`\n\nاضغط على زر النسخ بالأسفل وضعه في `config.js` داخل `owners`.',
      notFound: '⚠️ لم يتم العثور على الـ LID في الخاص.\nجرّب كتابة الأمر *`.lid`* داخل أي جروب موجود فيه البوت.',
      copyBtn: '📋 نسخ الـ LID',
      footer: 'MAGI | UNIT-00'
    },
    en: {
      title: '🆔 *Account Identifier (LID)*',
      found: '• *LID:* `{lid}`\n• *Full JID:* `{fullLid}`\n\nTap the copy button below and paste it into `owners` in `config.js`.',
      notFound: '⚠️ Could not resolve your LID in private chat.\nTry running *`.lid`* inside any group where the bot is present.',
      copyBtn: '📋 Copy LID',
      footer: 'MAGI | UNIT-00'
    }
  },

  async execute(ctx) {
    const { sock, chat, sender, raw, extractNumber, t } = ctx

    let fullLid = ''

    // 1) لو الرسالة جاية بـ @lid مباشرة (غالباً في الجروبات)
    if (sender?.endsWith('@lid')) {
      fullLid = sender
    } else if (raw?.key?.participantAlt?.endsWith('@lid')) {
      fullLid = raw.key.participantAlt
    } else if (raw?.key?.remoteJidAlt?.endsWith('@lid')) {
      fullLid = raw.key.remoteJidAlt
    } else {
      // 2) محاولة جلب الـ LID من الـ lidMapping في Baileys 7 (لو في الخاص)
      try {
        const mapped = await sock?.signalRepository?.lidMapping?.getLIDForPN?.(sender)
        if (mapped) fullLid = mapped
      } catch {}
    }

    const lidDigits = extractNumber(fullLid || '')

    if (!lidDigits) {
      return ctx.reply(t('notFound'))
    }

    const bodyText = `${t('title')}\n\n${t('found', { lid: lidDigits, fullLid })}`

    // إرسال رسالة تفاعلية مع زر نسخ (cta_copy)
    try {
      const msg = generateWAMessageFromContent(
        chat,
        {
          viewOnceMessage: {
            message: {
              interactiveMessage: proto.Message.InteractiveMessage.create({
                body: proto.Message.InteractiveMessage.Body.create({
                  text: bodyText
                }),
                footer: proto.Message.InteractiveMessage.Footer.create({
                  text: t('footer')
                }),
                nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
                  buttons: [
                    {
                      name: 'cta_copy',
                      buttonParamsJson: JSON.stringify({
                        display_text: t('copyBtn'),
                        copy_code: lidDigits
                      })
                    }
                  ]
                })
              })
            }
          }
        },
        { quoted: raw }
      )

      await sock.relayMessage(chat, msg.message, { messageId: msg.key.id })
    } catch {
      // Fallback لو الـ interactiveMessage ما اشتغلش
      await ctx.reply(bodyText)
    }
  }
}
