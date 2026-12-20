import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const VIDEOS_DIR = path.join(ROOT_DIR, 'videos')
const VIDEO_EXT_RE = /\.(mp4|mov|mkv|webm|gif)$/i

const ACTIONS = Object.freeze({
  slap: {
    needsTarget: true,
    triggers: { ar: ['صفع', 'كف', 'قلم'], en: ['slap'] },
    captions: {
      ar: [
        '👋💥 @{sender} صفع @{target} كف لفّله وشه 180 درجة!',
        '👋🔥 @{sender} نزل على @{target} بكف محترم يسمّع لآخر الجروب!',
        '💥 @{sender} ادّى @{target} قلم يفوّقه من الغيبوبة!'
      ],
      en: [
        '👋💥 @{sender} slapped @{target} right into next week!',
        '👋🔥 @{sender} delivered a legendary slap to @{target}!'
      ]
    },
    self: {
      ar: '🤨 @{sender} عايز تصفع نفسك ليه يا عم؟ الدنيا مش مستاهلة!',
      en: '🤨 @{sender} why are you trying to slap yourself?'
    }
  },
  hug: {
    needsTarget: true,
    triggers: { ar: ['حضن', 'عناق'], en: ['hug'] },
    captions: {
      ar: [
        '🤗💙 @{sender} حضن @{target} حضن دافي يطبطب على الروح.',
        '🫂✨ @{sender} شد @{target} في حضن أخوي محترم!',
        '💙 @{sender} ادّى @{target} أحلى حضن في الجروب.'
      ],
      en: [
        '🤗💙 @{sender} gave @{target} a big warm hug!',
        '🫂✨ @{sender} wrapped @{target} in a cozy hug.'
      ]
    },
    self: {
      ar: '🫂 @{sender} حضن نفسه… حد يلحقه بحضن يا جماعة!',
      en: '🫂 @{sender} hugged themselves… someone send help!'
    }
  },
  pat: {
    needsTarget: true,
    triggers: { ar: ['طبطبة', 'طبطبه', 'مسح'], en: ['pat', 'headpat'] },
    captions: {
      ar: [
        '🫶✨ @{sender} بيطبطب على راس @{target}: معلش يا بطل هتعدّي.',
        '🤍 @{sender} طبطب على @{target} بكل هدوء ولطف.'
      ],
      en: [
        '🫶✨ @{sender} gently patted @{target} on the head.',
        '🤍 @{sender} gave @{target} comforting headpats.'
      ]
    },
    self: {
      ar: '🫶 @{sender} بيطبطب على نفسه… شاطر يا بطل!',
      en: '🫶 @{sender} patted their own head. Good job!'
    }
  },
  punch: {
    needsTarget: true,
    triggers: { ar: ['ضرب', 'بوكس', 'بونيه', 'لكمة'], en: ['punch', 'hit'] },
    captions: {
      ar: [
        '👊💥 @{sender} نزل على @{target} ببوكس طيّره بره الكوكب!',
        '🥊🔥 @{sender} ادّى @{target} بونيه في نص الوش!'
      ],
      en: [
        '👊💥 @{sender} landed a clean punch on @{target}!',
        '🥊🔥 @{sender} knocked @{target} out cold!'
      ]
    },
    self: {
      ar: '🥊 @{sender} بتضرب نفسك؟ استهدى بالله!',
      en: '🥊 @{sender} stop punching yourself!'
    }
  },
  kick: {
    needsTarget: true,
    triggers: { ar: ['رفس', 'شلوط', 'ركل'], en: ['kick'] },
    captions: {
      ar: [
        '🦶💥 @{sender} ادّى @{target} شلوط طلّعه بره الجروب!',
        '⚡🦶 @{sender} رفس @{target} رفسة أنمي أصلية!'
      ],
      en: [
        '🦶💥 @{sender} kicked @{target} straight across the room!',
        '⚡🦶 @{sender} delivered an anime-level kick to @{target}!'
      ]
    },
    self: {
      ar: '🦶 @{sender} هترفس نفسك إزاي يعني؟ ده مستحيل فيزيائياً!',
      en: '🦶 @{sender} how do you even kick yourself?'
    }
  },
  kill: {
    needsTarget: true,
    triggers: { ar: ['قتل', 'ذبح', 'قضاء'], en: ['kill', 'wasted'] },
    captions: {
      ar: [
        '⚔️💀 @{sender} قضى على @{target} نهائياً… البقاء لله!',
        '☠️🔥 @{sender} أنهى مسيرة @{target} بضربة واحدة!'
      ],
      en: [
        '⚔️💀 @{sender} completely obliterated @{target}! WASTED.',
        '☠️🔥 @{sender} ended @{target} in one strike!'
      ]
    },
    self: {
      ar: '💀 @{sender} لأ يا عم مش للدرجة دي، خليك معانا!',
      en: '💀 @{sender} hey, don’t do that to yourself!'
    }
  },
  bite: {
    needsTarget: true,
    triggers: { ar: ['عض', 'عضة', 'قرص'], en: ['bite'] },
    captions: {
      ar: [
        '🦷😈 @{sender} عضّ @{target} عضّة علّمت في إيده!',
        '💥🦷 @{sender} هجم على @{target} وعضّه بدون رحمة!'
      ],
      en: [
        '🦷😈 @{sender} bit @{target} out of nowhere!',
        '💥🦷 @{sender} chomped down on @{target}!'
      ]
    },
    self: {
      ar: '🦷 @{sender} عضّ نفسه بالغلط… ألف سلامة!',
      en: '🦷 @{sender} accidentally bit themselves!'
    }
  },
  dance: {
    needsTarget: false,
    triggers: { ar: ['رقص', 'ارقص', 'هز'], en: ['dance', 'vibe'] },
    captions: {
      ar: [
        '💃🕺 @{sender} دخل في مود الرقص ومحدش قادر يوقفه! 🔥',
        '🎶✨ @{sender} بيرقص ومبسوط آخر انبساط!'
      ],
      en: [
        '💃🕺 @{sender} is vibing and dancing nonstop! 🔥',
        '🎶✨ @{sender} just broke out the dance moves!'
      ]
    },
    withTarget: {
      ar: [
        '💃🕺 @{sender} و @{target} ولّعوا الجروب رقص! 🔥',
        '🎶✨ @{sender} سحب @{target} يرقصوا سوا!'
      ],
      en: [
        '💃🕺 @{sender} and @{target} are tearing up the dance floor! 🔥',
        '🎶✨ @{sender} pulled @{target} in for a dance!'
      ]
    }
  }
})

// خريطة عكسية سريعة من التريجر إلى اسم الحركة
const TRIGGER_TO_ACTION = Object.create(null)
const ALL_AR_TRIGGERS = []
const ALL_EN_TRIGGERS = []

for (const [key, def] of Object.entries(ACTIONS)) {
  for (const t of def.triggers.ar) {
    TRIGGER_TO_ACTION[t.toLowerCase()] = key
    ALL_AR_TRIGGERS.push(t)
  }
  for (const t of def.triggers.en) {
    TRIGGER_TO_ACTION[t.toLowerCase()] = key
    ALL_EN_TRIGGERS.push(t)
  }
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)]
}

function formatLine(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
}

async function resolveActionVideo(actionKey) {
  // 1) البحث عن مجلد فرعي مثل ./videos/slap/
  const subDir = path.join(VIDEOS_DIR, actionKey)
  try {
    const stat = await fsp.stat(subDir)
    if (stat.isDirectory()) {
      const files = (await fsp.readdir(subDir)).filter((f) => VIDEO_EXT_RE.test(f))
      if (files.length > 0) {
        return path.join(subDir, pickRandom(files))
      }
    }
  } catch {}

  // 2) البحث عن ملف مباشر مثل ./videos/slap.mp4
  for (const ext of ['.mp4', '.mov', '.mkv', '.webm', '.gif']) {
    const direct = path.join(VIDEOS_DIR, `${actionKey}${ext}`)
    if (fs.existsSync(direct)) return direct
  }

  return null
}

function resolveTargetJid(ctx) {
  const mentions = ctx.mentions?.length ? ctx.mentions : ctx.msg?.mentions || []
  if (mentions.length > 0) return mentions[0]
  const quotedSender = ctx.quoted?.sender || ctx.msg?.quoted?.sender
  if (quotedSender) return quotedSender
  return null
}

export default {
  id: 'fun.actions',
  category: 'fun',
  description: {
    ar: 'أوامر تفاعل أنمي بالفيديو (صفع، حضن، طبطبة، ضرب، رفس، قتل، عض، رقص)',
    en: 'Anime reaction video commands (slap, hug, pat, punch, kick, kill, bite, dance)'
  },
  triggers: {
    ar: ALL_AR_TRIGGERS,
    en: ALL_EN_TRIGGERS
  },
  messages: {
    ar: {
      needTarget: '⚠️ اعمل منشن للشخص أو رد على رسالته الأول!\nمثال: `{prefix}{cmd} @منشن`',
      missingFile: '❌ الفيديو الخاص بـ `{action}` مش موجود في مجلد `videos/`.\nحط ملف باسم `videos/{action}.mp4` أو مجلد `videos/{action}/`.'
    },
    en: {
      needTarget: '⚠️ Mention someone or reply to their message first!\nExample: `{prefix}{cmd} @user`',
      missingFile: '❌ Video for `{action}` was not found in `videos/`.\nAdd `videos/{action}.mp4` or a `videos/{action}/` folder.'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 3
  },
  async execute(ctx) {
    const cmd = String(ctx.command || '').trim().toLowerCase()
    const actionKey = TRIGGER_TO_ACTION[cmd]
    if (!actionKey) return

    const action = ACTIONS[actionKey]
    const lang = ctx.lang === 'en' ? 'en' : 'ar'
    const senderJid = ctx.sender
    const senderNum = ctx.extractNumber(senderJid)
    const targetJid = resolveTargetJid(ctx)

    if (action.needsTarget && !targetJid) {
      return await ctx.reply(ctx.t('needTarget', { prefix: ctx.prefix, cmd: ctx.command }))
    }

    const targetNum = targetJid ? ctx.extractNumber(targetJid) : ''
    const isSelf = Boolean(targetJid && senderNum && targetNum && senderNum === targetNum)

    if (action.needsTarget && isSelf && action.self) {
      const selfText = formatLine(action.self[lang], { sender: senderNum })
      return await ctx.reply(selfText, { mentions: [senderJid] })
    }

    const videoPath = await resolveActionVideo(actionKey)
    if (!videoPath) {
      return await ctx.reply(ctx.t('missingFile', { action: actionKey }))
    }

    let caption = ''
    const mentions = [senderJid]

    if (targetJid && !isSelf) {
      mentions.push(targetJid)
      const pool = action.withTarget ? action.withTarget[lang] : action.captions[lang]
      caption = formatLine(pickRandom(pool), { sender: senderNum, target: targetNum })
    } else {
      caption = formatLine(pickRandom(action.captions[lang]), { sender: senderNum, target: targetNum })
    }

    const quotedRaw = ctx.raw || ctx.msg?.raw || undefined

    await ctx.sock.sendMessage(
      ctx.chat,
      {
        video: { url: videoPath },
        gifPlayback: true,
        caption,
        mentions
      },
      { quoted: quotedRaw }
    )
  }
}