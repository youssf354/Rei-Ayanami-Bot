import fs from 'node:fs'
import path from 'node:path'

const MENU_IMAGES = {
  default: './image/menu.png',
  system: './image/system.png',
  group: './image/group.png',
  download: './image/download.png',
  owner: './image/owner.png',
  tools: './image/tools.png',
  ai: './image/ai.png',
  fun: './image/fun.png',
  media: './image/media.png'
}

const CATEGORY_META = {
  system: { icon: '⚙️', ar: 'أوامر النظام', en: 'System Commands', order: 1 },
  group: { icon: '👥', ar: 'إدارة المجموعات', en: 'Group Management', order: 2 },
  download: { icon: '📥', ar: 'التحميلات', en: 'Downloads', order: 3 },
  media: { icon: '🎨', ar: 'الوسائط والملصقات', en: 'Media & Stickers', order: 4 },
  tools: { icon: '🛠️', ar: 'الأدوات', en: 'Tools', order: 5 },
  ai: { icon: '🤖', ar: 'الذكاء الاصطناعي', en: 'AI & Smart', order: 6 },
  fun: { icon: '🎮', ar: 'الألعاب والتسلية', en: 'Games & Fun', order: 7 },
  owner: { icon: '👑', ar: 'أوامر المطور', en: 'Owner Controls', order: 99 }
}

function resolveMenuImage(category, cfg) {
  const candidates = [
    category ? MENU_IMAGES[category] : null,
    MENU_IMAGES.default,
    cfg?.appearance?.bootImage
  ].filter(Boolean)

  for (const raw of candidates) {
    if (/^https?:\/\//i.test(raw)) return raw
    const full = path.resolve(process.cwd(), raw)
    if (fs.existsSync(full)) return full
  }
  return null
}

function resolveSenderMention(ctx) {
  const participants = ctx.msg?.groupMetadata?.participants || []
  const senderClean = ctx.normalizeJid(ctx.sender)
  const senderDigits = ctx.extractNumber(senderClean)

  const matched = participants.find((p) => {
    const pid = ctx.normalizeJid(p.id || '')
    const pjid = ctx.normalizeJid(p.jid || '')
    const plid = ctx.normalizeJid(p.lid || '')
    return (
      pid === senderClean ||
      pjid === senderClean ||
      plid === senderClean ||
      ctx.extractNumber(pid) === senderDigits ||
      ctx.extractNumber(pjid) === senderDigits ||
      ctx.extractNumber(plid) === senderDigits
    )
  })

  const candidates = [matched?.jid, matched?.id, ctx.sender]
    .map((j) => ctx.normalizeJid(j || ''))
    .filter(Boolean)

  const pnJid = candidates.find((j) => j.endsWith('@s.whatsapp.net'))
  const jid = pnJid || candidates[0] || ctx.sender
  return {
    jid,
    tag: ctx.extractNumber(jid) || ctx.senderNumber
  }
}

function groupUnitsByCategory(ctx) {
  const units = ctx.loader?.getAllUnits ? ctx.loader.getAllUnits() : []
  const rawMap = new Map()
  let totalVisible = 0

  for (const unit of units) {
    if (unit.hidden || unit.disabled) continue
    if (unit.access?.role === 'owner' && !ctx.isOwner) continue

    const cat = String(unit.category || 'general').toLowerCase()
    if (!rawMap.has(cat)) rawMap.set(cat, [])
    rawMap.get(cat).push(unit)
    totalVisible++
  }

  const sortedEntries = [...rawMap.entries()].sort((a, b) => {
    const orderA = CATEGORY_META[a[0]]?.order ?? 50
    const orderB = CATEGORY_META[b[0]]?.order ?? 50
    if (orderA !== orderB) return orderA - orderB
    return a[0].localeCompare(b[0])
  })

  return { grouped: new Map(sortedEntries), totalVisible }
}

function getCategoryLabel(cat, lang) {
  const meta = CATEGORY_META[cat]
  if (meta) {
    return {
      icon: meta.icon,
      name: lang === 'en' ? meta.en : meta.ar
    }
  }
  const fallbackName = cat.charAt(0).toUpperCase() + cat.slice(1)
  return { icon: '📂', name: fallbackName }
}

function extractLangTriggers(unit, lang) {
  const other = lang === 'en' ? 'ar' : 'en'
  const preferred = []
  const fallback = []

  for (const actionDef of Object.values(unit.actions || {})) {
    const triggers = actionDef?.triggers || {}
    if (Array.isArray(triggers[lang])) preferred.push(...triggers[lang])
    if (Array.isArray(triggers.any)) preferred.push(...triggers.any)
    if (Array.isArray(triggers[other])) fallback.push(...triggers[other])
  }

  const cleanPreferred = [...new Set(preferred.map((s) => String(s).trim()).filter(Boolean))]
  if (cleanPreferred.length > 0) return cleanPreferred

  const cleanFallback = [...new Set(fallback.map((s) => String(s).trim()).filter(Boolean))]
  if (cleanFallback.length > 0) return cleanFallback

  const tail = String(unit.id || '').split('.').pop()
  return tail ? [tail] : []
}

function buildCategorySections(ctx, grouped, lang) {
  const isEn = lang === 'en'
  const rows = [...grouped.entries()].map(([cat, list]) => {
    const { icon, name } = getCategoryLabel(cat, lang)
    return {
      header: `${list.length}`,
      title: `${icon} ${name}`,
      description: isEn
        ? `View ${list.length} command(s) in ${name}`
        : `عرض ${list.length} أمر في قسم ${name}`,
      id: `${ctx.prefix}menu ${cat}`
    }
  })

  return [
    {
      title: isEn ? '📂 Available Categories' : '📂 الأقسام المتاحة',
      rows
    }
  ]
}

export default {
  id: 'system.menu',
  category: 'system',
  description: {
    ar: 'عرض القائمة الرئيسية للبوت وتصفح الأقسام والأوامر المتاحة',
    en: 'Display the main bot menu and browse available command categories'
  },
  triggers: {
    ar: ['اوامر', 'أوامر', 'القائمة', 'قائمة', 'منيو'],
    en: ['menu', 'help', 'commands']
  },
  messages: {
    ar: {
      mainTitle: '📋 القائمة الرئيسية',
      listBtn: '📂 اختر القسم',
      otherCatBtn: '📂 تصفح قسم آخر',
      notFound: '❌ القسم `{cat}` غير موجود أو لا يحتوي على أوامر متاحة لك.',
      noDesc: 'بدون وصف',
      mainBody: [
        'أهلاً بك @{user} 👋',
        '',
        '🤖 *البوت:* {botName}',
        '📦 *إجمالي الأوامر:* {total}',
        '🗂️ *عدد الأقسام:* {cats}',
        '⏱️ *مدة التشغيل:* {uptime}',
        '🌐 *اللغة الحالية:* العربية',
        '',
        'اختر القسم المطلوب من القائمة بالأسفل 👇'
      ].join('\n'),
      catBody: [
        '┌─── {icon} *{catName}* ({count}) ───┐',
        '',
        '{commands}',
        '',
        '└─────────────────────────────┘',
        '💡 اكتب البادئة ثم اسم الأمر، مثال: `{prefix}{example}`'
      ].join('\n')
    },
    en: {
      mainTitle: '📋 Main Menu',
      listBtn: '📂 Select Category',
      otherCatBtn: '📂 Browse Another Category',
      notFound: '❌ Category `{cat}` was not found or has no accessible commands.',
      noDesc: 'No description',
      mainBody: [
        'Welcome @{user} 👋',
        '',
        '🤖 *Bot:* {botName}',
        '📦 *Total Commands:* {total}',
        '🗂️ *Categories:* {cats}',
        '⏱️ *Uptime:* {uptime}',
        '🌐 *Language:* English',
        '',
        'Choose a category from the list below 👇'
      ].join('\n'),
      catBody: [
        '┌─── {icon} *{catName}* ({count}) ───┐',
        '',
        '{commands}',
        '',
        '└─────────────────────────────┘',
        '💡 Type the prefix followed by the command, e.g.: `{prefix}{example}`'
      ].join('\n')
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 3
  },
  async execute(ctx) {
    const lang = ctx.lang || 'ar'
    const isEn = lang === 'en'
    const { grouped, totalVisible } = groupUnitsByCategory(ctx)
    const sections = buildCategorySections(ctx, grouped, lang)
    const requestedCat = String(ctx.args[0] || '').trim().toLowerCase()
    const mention = resolveSenderMention(ctx)

    if (requestedCat) {
      const units = grouped.get(requestedCat)
      if (!units?.length) {
        return await ctx.reply(ctx.t('notFound', { cat: requestedCat }))
      }

      const { icon, name } = getCategoryLabel(requestedCat, lang)
      let exampleCmd = ''

      const lines = units.map((unit) => {
        const names = extractLangTriggers(unit, lang)
        const mainCmd = names[0] || unit.id
        if (!exampleCmd && mainCmd) exampleCmd = mainCmd

        const extras = names.slice(1, 3).map((n) => `${ctx.prefix}${n}`).join(' ، ')
        const desc = (isEn ? unit.description?.en : unit.description?.ar) ||
          unit.description?.ar ||
          unit.description?.en ||
          ctx.t('noDesc')

        const cmdLine = extras
          ? `• *${ctx.prefix}${mainCmd}* _(${extras})_`
          : `• *${ctx.prefix}${mainCmd}*`

        return `${cmdLine}\n  ↳ ${desc}`
      })

      const body = ctx.t('catBody', {
        icon,
        catName: name,
        count: units.length,
        commands: lines.join('\n'),
        prefix: ctx.prefix,
        example: exampleCmd || 'menu'
      })

      const img = resolveMenuImage(requestedCat, ctx.config)
      const card = ctx.interactive()
        .setTitle(`${icon} ${name}`)
        .setBody(body)
        .setContextInfo({ mentionedJid: [mention.jid] })
        .addList(ctx.t('otherCatBtn'), sections)

      if (img) card.setImage(img)

      await card.send(ctx.chat, { quoted: ctx.raw })
      return
    }

    const uptime = ctx.formatDuration(Date.now() - (ctx.kernel?.startedAt || Date.now()))

    const body = ctx.t('mainBody', {
      user: mention.tag,
      botName: ctx.config.bot?.name || 'MAGI',
      total: totalVisible,
      cats: grouped.size,
      uptime
    })

    const img = resolveMenuImage(null, ctx.config)
    const card = ctx.interactive()
      .setTitle(ctx.t('mainTitle'))
      .setBody(body)
      .setContextInfo({ mentionedJid: [mention.jid] })
      .addList(ctx.t('listBtn'), sections)

    if (img) card.setImage(img)

    await card.send(ctx.chat, { quoted: ctx.raw })
  }
}