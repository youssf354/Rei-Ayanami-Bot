import crypto from 'node:crypto'
import {
  proto,
  generateMessageIDV2,
  generateWAMessageFromContent
} from '@whiskeysockets/baileys'

function makeDeclarativeSection(name, catalog, components, model = null, palette = null) {
  const surfaceId = `s_${crypto.randomBytes(3).toString('hex')}`
  return {
    __typename: 'GenAIUnifiedResponseSection',
    view_model: {
      __typename: 'GenAISingleLayoutViewModel',
      primitive: {
        __typename: 'GenAIDeclarativeUIPrimitive',
        format: 'a2ui/1.0',
        version: 2,
        uuid: crypto.randomUUID(),
        is_streaming: 0,
        fallback_text: `MAGI Showcase · ${name}`,
        ui_json: JSON.stringify([
          {
            version: '1.0',
            createSurface: {
              surfaceId,
              catalogId: `https://meta.ai/a2ui/catalogs/meta_ai/v${catalog}/catalog.json`,
              ...(palette ? { metadata: { extensions: { palette } } } : {})
            }
          },
          ...(model ? [{ version: '1.0', updateDataModel: { surfaceId, path: '/', value: model } }] : []),
          { version: '1.0', updateComponents: { surfaceId, components } }
        ])
      }
    }
  }
}

function buildChartsSections() {
  return [
    makeDeclarativeSection('Charts & Metrics', 5, [
      { id: 'root', component: 'Column', children: ['h', 'stats', 'chart', 'radar', 'bars', 'rings', 'scale', 'break'] },
      { id: 'h', component: 'Header', title: 'Charts & Analytics', subtitle: 'Chart · Radar · Bars · Rings · Scale' },
      { id: 'stats', component: 'Stats', layout: 'grid', items: [
        { label: 'Active', value: '50' },
        { label: 'Uptime', value: '99.8%' }
      ] },
      { id: 'chart', component: 'Chart', kind: 'line', labels: ['Mon', 'Tue', 'Wed', 'Thu'], series: [
        { name: 'Commands', values: [12, 28, 22, 41] }
      ] },
      { id: 'radar', component: 'Radar', axes: ['Speed', 'Power', 'Stability', 'UX'], series: [
        { name: 'UNIT-00', values: [9, 8, 10, 9] }
      ], max: 10 },
      { id: 'bars', component: 'Bars', style: 'thick', items: [
        { label: 'Alpha', value: 8, max: 10 },
        { label: 'Beta', value: 6, max: 10 }
      ] },
      { id: 'rings', component: 'Rings', items: [
        { label: 'RAM', value: 4, max: 10 },
        { label: 'Slots', value: 5, max: 10 }
      ] },
      { id: 'scale', component: 'Scale', label: 'Load Level', value: 65, min: 0, zones: [
        { label: 'Low', to: 40 },
        { label: 'Mid', to: 70 },
        { label: 'High', to: 100 }
      ], style: 'mono' },
      { id: 'break', component: 'Breakdown', legend: true, parts: [
        { label: 'Active', value: 68 },
        { label: 'Idle', value: 32 }
      ] }
    ])
  ]
}

function buildControlsSections() {
  return [
    makeDeclarativeSection('Interactive Controls', 1, [
      { id: 'root', component: 'Column', children: ['t', 'picker', 'box', 'note', 'field', 'slider', 'bar', 'tabs', 'btn', 'call'] },
      { id: 't', component: 'Text', text: 'Interactive Controls', variant: 'h2' },
      {
        id: 'picker',
        component: 'ChoicePicker',
        value: { '@path': '/mode' },
        label: 'Mode',
        variant: 'mutuallyExclusive',
        displayStyle: 'chips',
        options: [
          { label: 'Status', value: 'حالة' },
          { label: 'Menu', value: 'اوامر' }
        ]
      },
      { id: 'box', component: 'CheckBox', value: { '@path': '/show' }, label: 'Show details' },
      { id: 'note', component: 'Text', text: 'Details are visible!', visible: { '@path': '/show' } },
      { id: 'field', component: 'TextField', value: { '@path': '/qty' }, variant: 'number', label: 'Quantity' },
      { id: 'slider', component: 'Slider', value: { '@path': '/lvl' }, label: 'Level', min: 0, max: 100, steps: 10 },
      { id: 'bar', component: 'ProgressBar', label: 'Progress', value: 75, max: 100 },
      { id: 'tabs', component: 'Tabs', tabs: [{ title: 'Tab 1', child: 'p1' }, { title: 'Tab 2', child: 'p2' }] },
      { id: 'p1', component: 'Text', text: 'First tab content' },
      { id: 'p2', component: 'Text', text: 'Second tab content' },
      {
        id: 'btn',
        component: 'Button',
        variant: 'primary',
        child: 'btn_lbl',
        action: { event: { name: 'sendPrompt', context: { prompt: { '@call': 'formatString', args: { value: '.${/mode}' } } } } }
      },
      { id: 'btn_lbl', component: 'Text', text: 'Run Selected Command' },
      { id: 'call', component: 'Callout', text: 'All interactive controls ready', tone: 'positive' }
    ], { mode: ['حالة'], show: true, qty: 42, lvl: 60 })
  ]
}

function buildCardsSections() {
  return [
    makeDeclarativeSection('Cards & Layouts', 5, [
      { id: 'root', component: 'Column', children: ['h', 'hero', 'tbl', 'rank', 'vs', 'tl', 'cal', 'map', 'rec'] },
      { id: 'h', component: 'Header', title: 'Cards & Data Layouts', subtitle: 'Table · Ranking · Versus · Timeline · Map' },
      { id: 'hero', component: 'Hero', value: '100', unit: '%', label: 'Ready for Launch' },
      { id: 'tbl', component: 'Table', layout: 'even', columns: ['Tier', 'Bots'], rows: [
        { cells: ['Standard', '50'] },
        { cells: ['Max Limit', '100'] }
      ] },
      { id: 'rank', component: 'Ranking', max: 100, items: [
        { label: 'UNIT-00', value: 98, text: '98' },
        { label: 'UNIT-01', value: 85, text: '85' }
      ] },
      { id: 'vs', component: 'Versus', left: { name: 'Rei' }, right: { name: 'Asuka' }, rows: [
        { label: 'Sync', left: '95', right: '88', leftValue: 95, rightValue: 88, winner: 'left' }
      ] },
      { id: 'tl', component: 'Timeline', marker: 'dot', items: [
        { title: 'Build', time: 'Done', state: 'done' },
        { title: 'Testing', time: 'Now', state: 'current' },
        { title: 'Launch', time: 'Next', state: 'upcoming' }
      ] },
      { id: 'cal', component: 'Calendar', year: 2026, month: 12, today: 20, firstDay: 'monday', days: [
        { day: 20, dots: 1, highlighted: true }
      ] },
      { id: 'map', component: 'Map', height: 'short', places: [
        { name: 'Cairo', latitude: 30.0444, longitude: 31.2357 }
      ] },
      { id: 'rec', component: 'Receipt', lines: [
        { label: 'Core Engine', amount: 'Free', kind: 'item' },
        { label: 'A2UI Pack', amount: 'Active', kind: 'total' }
      ] }
    ])
  ]
}

function buildQuizSections() {
  return [
    {
      __typename: 'GenAIUnifiedResponseSection',
      view_model: {
        __typename: 'GenAISingleLayoutViewModel',
        primitive: {
          __typename: 'GenAIQuizPrimitive',
          title: 'Demo Quiz',
          subject: 'MAGI',
          questions: [
            {
              __typename: 'GenAIQuizQuestion',
              question: { __typename: 'GenAIStudyMarkdownText', text: '2 + 2 = ?' },
              options: [
                { __typename: 'GenAIStudyMarkdownText', text: '3' },
                { __typename: 'GenAIStudyMarkdownText', text: '4' },
                { __typename: 'GenAIStudyMarkdownText', text: '5' }
              ],
              correct_indices: [1],
              explanation: { __typename: 'GenAIStudyMarkdownText', text: '2 + 2 = 4' }
            }
          ]
        }
      }
    },
    makeDeclarativeSection('Flashcard', 4, [
      { id: 'root', component: 'Column', children: ['fc'] },
      { id: 'fc', component: 'Flashcard', front: 'اضغط لقلب البطاقة (Flashcard)', back: 'ميزة البطاقات التعليمية شغالة 100%!' }
    ])
  ]
}

function buildViewerSection() {
  return [
    {
      __typename: 'GenAIUnifiedResponseSection',
      view_model: {
        __typename: 'GenAISingleLayoutViewModel',
        primitive: {
          __typename: 'GenAIMarkdownTextUXPrimitive',
          text: '👋 أهلاً يا {{viewer}}صديقي{{/viewer}}!\nدي ميزة **VIEWER_NAME** — كل شخص بيشوف الرسالة دي مكتوبة باسمه هو على موبايله.',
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

async function relayUnified(ctx, sections) {
  const payload = {
    __typename: 'GenAIUnifiedResponse',
    response_id: crypto.randomUUID(),
    sections
  }

  const msgContent = proto.Message.fromObject({
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          unifiedResponse: { data: Buffer.from(JSON.stringify(payload), 'utf8') },
          contextInfo: {
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: {
              botName: 'Meta AI',
              botJid: '13135550002@s.whatsapp.net',
              creatorName: ''
            },
            pairedMediaType: 0,
            forwardOrigin: 4,
            botMessageSharingInfo: { botEntryPointOrigin: 1, forwardScore: 1 }
          }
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

export default {
  id: 'tools.a2uidemo',
  category: 'tools',
  description: {
    ar: 'عرض وتجربة جميع مميزات الواجهات التفاعلية (رسوم بيانية، أزرار، كروت، كويز، اسم ديناميكي)',
    en: 'Preview all interactive A2UI features (charts, controls, cards, quiz, dynamic viewer name)'
  },
  triggers: {
    ar: ['واجهة', 'واجهات', 'تفاعلي', 'عرض_واجهة'],
    en: ['a2ui', 'ui', 'uidemo']
  },
  messages: {
    ar: {
      help: [
        '✨ *معرض مميزات الواجهات التفاعلية (A2UI)*',
        '',
        'اختر القسم اللي عايز تجربه:',
        '• `{prefix}{cmd} رسوم` — الرسوم البيانية والإحصائيات (Chart, Radar, Bars, Rings)',
        '• `{prefix}{cmd} تحكم` — الأزرار، التبويبات، السلايدر، والـ CheckBox',
        '• `{prefix}{cmd} كروت` — الجداول، الترتيب، المقارنات، الخريطة، والتقويم',
        '• `{prefix}{cmd} كويز` — المسابقة التفاعلية والبطاقات التعليمية',
        '• `{prefix}{cmd} اسم` — ميزة الاسم الديناميكي (VIEWER_NAME)',
        '• `{prefix}{cmd} الكل` — تشغيل كل المميزات معاً'
      ].join('\n')
    },
    en: {
      help: [
        '✨ *Interactive A2UI Features Showcase*',
        '',
        'Choose a category to preview:',
        '• `{prefix}{cmd} charts` — Chart, Radar, Bars, Rings, Scale',
        '• `{prefix}{cmd} controls` — Buttons, Tabs, Slider, CheckBox',
        '• `{prefix}{cmd} cards` — Table, Ranking, Versus, Timeline, Map',
        '• `{prefix}{cmd} quiz` — Interactive Quiz & Flashcard',
        '• `{prefix}{cmd} viewer` — Dynamic VIEWER_NAME',
        '• `{prefix}{cmd} all` — Preview everything together'
      ].join('\n')
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 5
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 'a2ui' : 'واجهة')
    const arg = String(ctx.args?.[0] || '').trim().toLowerCase()

    if (!arg) {
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))
    }

    let sections = []
    if (['charts', 'chart', 'رسوم', 'بياني'].includes(arg)) {
      sections = buildChartsSections()
    } else if (['controls', 'buttons', 'تحكم', 'ازرار', 'أزرار'].includes(arg)) {
      sections = buildControlsSections()
    } else if (['cards', 'layouts', 'كروت', 'جداول'].includes(arg)) {
      sections = buildCardsSections()
    } else if (['quiz', 'كويز', 'مسابقة'].includes(arg)) {
      sections = buildQuizSections()
    } else if (['viewer', 'name', 'اسم', 'منشن'].includes(arg)) {
      sections = buildViewerSection()
    } else if (['all', 'الكل', 'كل'].includes(arg)) {
      sections = [
        ...buildViewerSection(),
        ...buildChartsSections(),
        ...buildControlsSections(),
        ...buildCardsSections(),
        ...buildQuizSections()
      ]
    } else {
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))
    }

    await relayUnified(ctx, sections)
  }
}