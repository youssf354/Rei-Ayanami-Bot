import crypto from 'node:crypto'
import {
  proto,
  generateMessageIDV2,
  generateWAMessageFromContent
} from '@whiskeysockets/baileys'

const QUIZ_BANKS = {
  anime: {
    arTitle: 'تحدي الأنمي',
    enTitle: 'Anime Challenge',
    questions: [
      {
        q: 'مين صمّم نظام كمبيوتر MAGI في أنمي Evangelion؟',
        options: ['Gendo Ikari', 'Naoko Akagi', 'Misato Katsuragi', 'Ritsuko Akagi'],
        correct: 1,
        exp: 'الدكتورة Naoko Akagi هي اللي صمّمت MAGI وبنته على 3 جوانب من شخصيتها.'
      },
      {
        q: 'إيه اسم البطل الرئيسي في أنمي Attack on Titan؟',
        options: ['Levi Ackerman', 'Armin Arlert', 'Eren Yeager', 'Erwin Smith'],
        correct: 2,
        exp: 'Eren Yeager هو بطل القصة وحامل العملاق المهاجم.'
      },
      {
        q: 'في أنمي One Piece، إيه اسم فاكهة لوفي؟',
        options: ['Gomu Gomu / Hito Hito: Nika', 'Mera Mera no Mi', 'Ope Ope no Mi', 'Gura Gura no Mi'],
        correct: 0,
        exp: 'فاكهة المطاط اللي اتكشف لاحقاً إنها Hito Hito no Mi, Model: Nika.'
      },
      {
        q: 'كم عدد كرات التنين (Dragon Balls) المطلوبة لاستدعاء شينرون؟',
        options: ['5 كرات', '7 كرات', '9 كرات', '12 كرة'],
        correct: 1,
        exp: 'لازم تجمع الـ 7 كرات عشان تستدعي التنين شينرون.'
      },
      {
        q: 'إيه اسم الشينيغامي صاحب مذكرة لايت في Death Note؟',
        options: ['Rem', 'Ryuk', 'Gelus', 'Sidoh'],
        correct: 1,
        exp: 'Ryuk هو اللي رمى الـ Death Note في عالم البشر لأنه كان زهقان.'
      }
    ]
  },
  general: {
    arTitle: 'معلومات عامة',
    enTitle: 'General Knowledge',
    questions: [
      {
        q: 'ما هو أكبر كوكب في المجموعة الشمسية؟',
        options: ['زحل', 'المريخ', 'المشتري', 'نبتون'],
        correct: 2,
        exp: 'كوكب المشتري (Jupiter) هو أضخم كوكب في المجموعة الشمسية.'
      },
      {
        q: 'ما هي عاصمة اليابان؟',
        options: ['كيوتو', 'أوساكا', 'طوكيو', 'هيروشيما'],
        correct: 2,
        exp: 'طوكيو هي العاصمة الرسمية لليابان.'
      },
      {
        q: 'كم عدد ألوان قوس قزح؟',
        options: ['5 ألوان', '6 ألوان', '7 ألوان', '8 ألوان'],
        correct: 2,
        exp: 'قوس قزح بيتكون من 7 ألوان طيف رئيسية.'
      },
      {
        q: 'أي عنصر كيميائي رمزه (Au)؟',
        options: ['الفضة', 'الذهب', 'النحاس', 'الحديد'],
        correct: 1,
        exp: 'Au هو الرمز الكيميائي للذهب (من الكلمة اللاتينية Aurum).'
      },
      {
        q: 'ما هو أسرع حيوان بري في العالم؟',
        options: ['الأسد', 'الفهد الصياد (الشيتا)', 'الغزال', 'النمر'],
        correct: 1,
        exp: 'الفهد الصياد (Cheetah) بتوصل سرعته لأكتر من 110 كم/ساعة.'
      }
    ]
  },
  football: {
    arTitle: 'تحدي الكورة',
    enTitle: 'Football Quiz',
    questions: [
      {
        q: 'أكتر منتخب فاز بكأس العالم هو؟',
        options: ['ألمانيا', 'الأرجنتين', 'البرازيل', 'إيطاليا'],
        correct: 2,
        exp: 'البرازيل فازت بكأس العالم 5 مرات.'
      },
      {
        q: 'أكتر نادي فاز بدوري أبطال أوروبا؟',
        options: ['برشلونة', 'ميلان', 'بايرن ميونخ', 'ريال مدريد'],
        correct: 3,
        exp: 'ريال مدريد هو صاحب الرقم القياسي في دوري أبطال أوروبا.'
      },
      {
        q: 'أكتر منتخب فاز بكأس الأمم الأفريقية؟',
        options: ['الكاميرون', 'مصر', 'غانا', 'نيجيريا'],
        correct: 1,
        exp: 'منتخب مصر هو صاحب الرقم القياسي بـ 7 بطولات.'
      },
      {
        q: 'كم عدد لاعبي الفريق الواحد داخل الملعب؟',
        options: ['9 لاعبين', '10 لاعبين', '11 لاعب', '12 لاعب'],
        correct: 2,
        exp: 'كل فريق بيلعب بـ 11 لاعب (10 لاعبين + حارس مرمى).'
      },
      {
        q: 'مين أول لاعب عربي يفوز بجائزة هداف الدوري الإنجليزي؟',
        options: ['رياض محرز', 'محمد صلاح', 'أشرف حكيمي', 'عمر مرموش'],
        correct: 1,
        exp: 'محمد صلاح فاز بالحذاء الذهبي للدوري الإنجليزي مع ليفربول.'
      }
    ]
  }
}

function shuffle(arr) {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export default {
  id: 'fun.quiz',
  category: 'fun',
  description: {
    ar: 'لعبة كويز ومسابقات تفاعلية في رسالة واحدة (أنمي، عام، كورة)',
    en: 'Interactive multi-question quiz in a single message (anime, general, football)'
  },
  triggers: {
    ar: ['كويز', 'مسابقة', 'اسئلة', 'أسئلة'],
    en: ['quiz', 'trivia']
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 5
  },
  async execute(ctx) {
    const arg = String(ctx.args?.[0] || '').trim().toLowerCase()
    let bankKey = 'general'

    if (['anime', 'انمي', 'أنمي'].includes(arg)) bankKey = 'anime'
    else if (['football', 'soccer', 'كورة', 'كوره', 'كرة'].includes(arg)) bankKey = 'football'
    else if (['general', 'عام', 'عامة', 'معلومات'].includes(arg)) bankKey = 'general'
    else {
      const keys = Object.keys(QUIZ_BANKS)
      bankKey = keys[Math.floor(Math.random() * keys.length)]
    }

    const bank = QUIZ_BANKS[bankKey]
    const isEn = ctx.lang === 'en'
    const selected = shuffle(bank.questions).slice(0, 5)

    const payload = {
      __typename: 'GenAIUnifiedResponse',
      response_id: crypto.randomUUID(),
      sections: [
        {
          __typename: 'GenAIUnifiedResponseSection',
          view_model: {
            __typename: 'GenAISingleLayoutViewModel',
            primitive: {
              __typename: 'GenAIQuizPrimitive',
              title: isEn ? bank.enTitle : bank.arTitle,
              subject: ctx.config?.bot?.name || 'Rei Ayanami',
              questions: selected.map((item) => ({
                __typename: 'GenAIQuizQuestion',
                question: { __typename: 'GenAIStudyMarkdownText', text: item.q },
                options: item.options.map((opt) => ({
                  __typename: 'GenAIStudyMarkdownText',
                  text: opt
                })),
                correct_indices: [item.correct],
                explanation: { __typename: 'GenAIStudyMarkdownText', text: item.exp }
              }))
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