const MOVES = Object.freeze({
  rock: { emoji: '🪨', ar: 'حجر', en: 'Rock', beats: 'scissors' },
  paper: { emoji: '📄', ar: 'ورقة', en: 'Paper', beats: 'rock' },
  scissors: { emoji: '✂️', ar: 'مقص', en: 'Scissors', beats: 'paper' }
})

const MOVE_KEYS = Object.keys(MOVES)

const MOVE_ALIASES = Object.freeze({
  // عربي
  حجر: 'rock',
  حجرة: 'rock',
  حجره: 'rock',
  طوبة: 'rock',
  طوبه: 'rock',
  صخرة: 'rock',
  صخره: 'rock',
  ورقة: 'paper',
  ورقه: 'paper',
  ورق: 'paper',
  مقص: 'scissors',
  // إنجليزي
  rock: 'rock',
  stone: 'rock',
  r: 'rock',
  paper: 'paper',
  p: 'paper',
  scissors: 'scissors',
  scissor: 'scissors',
  s: 'scissors'
})

const LINES = Object.freeze({
  ar: {
    win: [
      'كسبتني المرة دي، حظك عالي! 👏',
      'تمام يا بطل، الجولة دي ليك. 🏆',
      'شكلك قاري أفكاري… مبروك الفوز! 😎',
      'فوز مستحق، جرب تاني لو تقدر تكررها. 🔥'
    ],
    lose: [
      'راحت عليك! البوت كسب. 😎',
      'حاول تاني، الذكاء الاصطناعي مش سهل. 🤖',
      'اختيارك كان مكشوف أوي المرة دي! 😂',
      'خسرت الجولة، جاهز للانتقام؟ 💥'
    ],
    draw: [
      'تعادل! واضح إننا بنفكر زي بعض. 🤝',
      'نفس الاختيار بالظبط، العب تاني نكسر التعادل. ⚖️',
      'محدش كسب، جولة كمان! 🔄'
    ]
  },
  en: {
    win: [
      'You got me this time! Well played. 👏',
      'Fair play — this round is yours. 🏆',
      'Are you reading my code? Nice win! 😎',
      'Solid win. Bet you can’t do it twice! 🔥'
    ],
    lose: [
      'Better luck next time — bot takes the round! 😎',
      'Outsmarted by lines of code. 🤖',
      'Saw that move coming a mile away! 😂',
      'You lost this one — ready for a rematch? 💥'
    ],
    draw: [
      'It’s a tie! Great minds think alike. 🤝',
      'Exact same pick — play again to break it. ⚖️',
      'No winner yet, go for another round! 🔄'
    ]
  }
})

function resolveMove(raw) {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
  return MOVE_ALIASES[clean] || null
}

function pick(ctx, list) {
  if (typeof ctx.pickRandom === 'function') return ctx.pickRandom(list)
  return list[Math.floor(Math.random() * list.length)]
}

export default {
  id: 'fun.rps',
  category: 'fun',
  description: {
    ar: 'لعبة حجر ورقة مقص ضد البوت',
    en: 'Play Rock, Paper, Scissors against the bot'
  },
  triggers: {
    ar: ['حجر_ورقة_مقص', 'حجر', 'حجرة', 'ورقة', 'ورقه', 'مقص'],
    en: ['rps', 'rock', 'paper', 'scissors']
  },
  messages: {
    ar: {
      help: [
        '✊✋✌️ *لعبة حجر ورقة مقص*',
        '',
        '• العب مباشرة: `{prefix}حجر` أو `{prefix}ورقة` أو `{prefix}مقص`',
        '• أو اكتب: `{prefix}{cmd} حجر`'
      ].join('\n')
    },
    en: {
      help: [
        '✊✋✌️ *Rock, Paper, Scissors*',
        '',
        '• Play directly: `{prefix}rock`, `{prefix}paper`, or `{prefix}scissors`',
        '• Or type: `{prefix}{cmd} rock`'
      ].join('\n')
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 2
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 'rps' : 'حجر_ورقة_مقص')
    const userMove = resolveMove(ctx.command) || resolveMove(ctx.args?.[0])

    if (!userMove) {
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))
    }

    const botMove = pick(ctx, MOVE_KEYS)
    const u = MOVES[userMove]
    const b = MOVES[botMove]

    let outcome = 'lose'
    if (userMove === botMove) outcome = 'draw'
    else if (u.beats === botMove) outcome = 'win'

    const isEn = ctx.lang === 'en'
    const langKey = isEn ? 'en' : 'ar'
    const comment = pick(ctx, LINES[langKey][outcome])
    const userNum = ctx.extractNumber(ctx.sender)

    const statusLabel = isEn
      ? outcome === 'win' ? '🎉 *Result:* You Win!' : outcome === 'lose' ? '💀 *Result:* You Lose!' : '🤝 *Result:* Draw!'
      : outcome === 'win' ? '🎉 *النتيجة:* أنت كسبت!' : outcome === 'lose' ? '💀 *النتيجة:* أنت خسرت!' : '🤝 *النتيجة:* تعادل!'

    const text = isEn
      ? [
          '✊✋✌️ *Rock, Paper, Scissors*',
          '',
          `👤 @${userNum}: ${u.emoji} *${u.en}*`,
          `🤖 *Bot:* ${b.emoji} *${b.en}*`,
          '',
          statusLabel,
          `💬 ${comment}`
        ].join('\n')
      : [
          '✊✋✌️ *حجر ورقة مقص*',
          '',
          `👤 @${userNum}: ${u.emoji} *${u.ar}*`,
          `🤖 *البوت:* ${b.emoji} *${b.ar}*`,
          '',
          statusLabel,
          `💬 ${comment}`
        ].join('\n')

    await ctx.reply(text, { mentions: [ctx.sender] })
  }
}