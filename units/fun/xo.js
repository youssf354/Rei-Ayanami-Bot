const GAMES = new Map()
const GAME_TTL_MS = 2 * 60 * 1000 // دقيقتين خمول ثم مسح تلقائي من الرام
const MAX_ACTIVE_GAMES = 200

const NUM_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣']
const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
]

const SURRENDER_WORDS = new Set(['انسحاب', 'استسلام', 'الغاء', 'إلغاء', 'surrender', 'quit', 'cancel', 'nyerah'])
const JOIN_WORDS = new Set(['دخول', 'انضمام', 'العب', 'join'])

function renderBoard(board) {
  const cells = board.map((v, i) => (v === 'X' ? '❌' : v === 'O' ? '⭕' : NUM_EMOJIS[i]))
  return [
    `${cells[0]} ${cells[1]} ${cells[2]}`,
    `${cells[3]} ${cells[4]} ${cells[5]}`,
    `${cells[6]} ${cells[7]} ${cells[8]}`
  ].join('\n')
}

function checkWinner(board) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a]
    }
  }
  return null
}

function cleanupGame(chat) {
  const game = GAMES.get(chat)
  if (!game) return
  if (game.timer) clearTimeout(game.timer)
  GAMES.delete(chat)
}

function refreshTimer(chat, sock, lang) {
  const game = GAMES.get(chat)
  if (!game) return
  if (game.timer) clearTimeout(game.timer)

  game.timer = setTimeout(() => {
    const current = GAMES.get(chat)
    if (!current || current !== game) return
    GAMES.delete(chat)
    const msg = lang === 'en'
      ? '⏱️ *Tic-Tac-Toe* ended due to inactivity (2 minutes).'
      : '⏱️ انتهت لعبة *إكس أو* تلقائياً بسبب عدم اللعب لمدة دقيقتين.'
    sock?.sendMessage?.(chat, { text: msg }).catch(() => {})
  }, GAME_TTL_MS)

  game.timer.unref?.()
}

function enforceMaxGames() {
  if (GAMES.size < MAX_ACTIVE_GAMES) return
  const oldestChat = GAMES.keys().next().value
  if (oldestChat) cleanupGame(oldestChat)
}

async function handleMove(ctx, game, pos) {
  const sender = ctx.normalizeJid(ctx.sender)
  const expectedPlayer = game.turn === 'X' ? game.playerX : game.playerO

  if (sender !== expectedPlayer) {
    const waitNum = ctx.extractNumber(expectedPlayer)
    const msg = ctx.lang === 'en'
      ? `⏳ Not your turn! Waiting for @${waitNum}`
      : `⏳ مش دورك دلوقتي! الدور على @${waitNum}`
    await ctx.reply(msg, { mentions: [expectedPlayer] })
    return true
  }

  const idx = pos - 1
  if (game.board[idx]) {
    await ctx.reply(ctx.lang === 'en' ? '❌ That spot is already taken!' : '❌ الخانة دي محجوزة، اختار رقم تاني.')
    return true
  }

  game.board[idx] = game.turn
  game.moves++

  const winner = checkWinner(game.board)
  const boardStr = renderBoard(game.board)
  const numX = ctx.extractNumber(game.playerX)
  const numO = ctx.extractNumber(game.playerO)
  const mentions = [game.playerX, game.playerO]

  if (winner) {
    const winJid = winner === 'X' ? game.playerX : game.playerO
    const winNum = ctx.extractNumber(winJid)
    cleanupGame(ctx.chat)

    const text = ctx.lang === 'en'
      ? `🏆 *Tic-Tac-Toe — Winner!*\n\n${boardStr}\n\n🎉 @${winNum} (${winner === 'X' ? '❌' : '⭕'}) won the match!`
      : `🏆 *إكس أو — فوز!*\n\n${boardStr}\n\n🎉 مبروك @${winNum} (${winner === 'X' ? '❌' : '⭕'}) كسبت الجولة!`

    await ctx.reply(text, { mentions })
    return true
  }

  if (game.moves >= 9) {
    cleanupGame(ctx.chat)
    const text = ctx.lang === 'en'
      ? `🤝 *Tic-Tac-Toe — Draw!*\n\n${boardStr}\n\n⚖️ @${numX} vs @${numO} ended in a tie!`
      : `🤝 *إكس أو — تعادل!*\n\n${boardStr}\n\n⚖️ تعادل بين @${numX} و @${numO}!`

    await ctx.reply(text, { mentions })
    return true
  }

  game.turn = game.turn === 'X' ? 'O' : 'X'
  const nextJid = game.turn === 'X' ? game.playerX : game.playerO
  const nextNum = ctx.extractNumber(nextJid)
  const nextSymbol = game.turn === 'X' ? '❌' : '⭕'

  refreshTimer(ctx.chat, ctx.sock, ctx.lang)

  const text = ctx.lang === 'en'
    ? `🎮 *Tic-Tac-Toe*\n\n${boardStr}\n\n❌ @${numX}  vs  ⭕ @${numO}\n👉 *Turn:* @${nextNum} (${nextSymbol})\n_Send a number (1-9) or type "surrender"_`
    : `🎮 *لعبة إكس أو*\n\n${boardStr}\n\n❌ @${numX}  ضد  ⭕ @${numO}\n👉 *الدور على:* @${nextNum} (${nextSymbol})\n_اكتب رقم الخانة (1-9) أو "انسحاب"_`

  await ctx.reply(text, { mentions })
  return true
}

export default {
  id: 'fun.xo',
  category: 'fun',
  description: {
    ar: 'لعبة إكس أو (Tic-Tac-Toe) بين عضوين في الجروب',
    en: 'Play Tic-Tac-Toe (X/O) between two group members'
  },
  triggers: {
    ar: ['اكس_او', 'إكس_أو', 'اكس', 'تيك_تاك'],
    en: ['xo', 'ttt', 'tictactoe']
  },
  messages: {
    ar: {
      help: '🎮 *لعبة إكس أو*\n\n• تحدي مباشر: `{prefix}{cmd} @شخص` (أو رد عليه)\n• غرفة مفتوحة: `{prefix}{cmd}` وأي حد يكتب `دخول`',
      alreadyRunning: '⚠️ فيه لعبة إكس أو شغالة بالفعل في الجروب ده.',
      selfError: '😅 مينفعش تلعب ضد نفسك، منشن حد تاني أو افتح غرفة مفتوحة بـ `{prefix}{cmd}`.',
      botError: '🤖 مش بلعب ضد البشر، اختار عضو من الجروب.'
    },
    en: {
      help: '🎮 *Tic-Tac-Toe*\n\n• Direct challenge: `{prefix}{cmd} @user` (or reply)\n• Open room: `{prefix}{cmd}` and anyone types `join`',
      alreadyRunning: '⚠️ There is already an active Tic-Tac-Toe game in this group.',
      selfError: '😅 You cannot play against yourself. Mention someone or open a room with `{prefix}{cmd}`.',
      botError: '🤖 Pick a human member from the group.'
    }
  },
  access: {
    scope: 'group',
    role: 'user',
    cooldown: 3
  },
  hooks: {
    async passive(ctx) {
      if (!ctx.isGroup) return false
      const game = GAMES.get(ctx.chat)
      if (!game) return false

      const rawText = String(ctx.msg?.text || '').trim().toLowerCase()
      if (!rawText) return false

      const sender = ctx.normalizeJid(ctx.sender)

      // انضمام لغرفة مفتوحة
      if (game.status === 'waiting' && JOIN_WORDS.has(rawText)) {
        if (sender === game.playerX) return false
        game.playerO = sender
        game.status = 'playing'
        refreshTimer(ctx.chat, ctx.sock, ctx.lang)

        const numX = ctx.extractNumber(game.playerX)
        const numO = ctx.extractNumber(game.playerO)
        const boardStr = renderBoard(game.board)

        const text = ctx.lang === 'en'
          ? `🎮 *Tic-Tac-Toe Started!*\n\n${boardStr}\n\n❌ @${numX}  vs  ⭕ @${numO}\n👉 *Turn:* @${numX} (❌)\n_Send a number (1-9) to play_`
          : `🎮 *بدأت لعبة إكس أو!*\n\n${boardStr}\n\n❌ @${numX}  ضد  ⭕ @${numO}\n👉 *الدور على:* @${numX} (❌)\n_اكتب رقم الخانة (1-9) للعب_`

        await ctx.reply(text, { mentions: [game.playerX, game.playerO] })
        return true
      }

      // انسحاب أحد اللاعبين
      if (SURRENDER_WORDS.has(rawText)) {
        if (sender !== game.playerX && sender !== game.playerO) return false
        const other = sender === game.playerX ? game.playerO : game.playerX
        cleanupGame(ctx.chat)

        if (!other) {
          await ctx.reply(ctx.lang === 'en' ? '🛑 Game room cancelled.' : '🛑 تم إلغاء غرفة إكس أو.')
          return true
        }

        const loserNum = ctx.extractNumber(sender)
        const winnerNum = ctx.extractNumber(other)
        const text = ctx.lang === 'en'
          ? `🏳️ @${loserNum} surrendered!\n🏆 @${winnerNum} wins the match!`
          : `🏳️ انسحب @${loserNum}!\n🏆 الفائز هو @${winnerNum}!`

        await ctx.reply(text, { mentions: [sender, other] })
        return true
      }

      // حركة رقمية 1-9
      if (game.status === 'playing' && /^[1-9]$/.test(rawText)) {
        if (sender !== game.playerX && sender !== game.playerO) return false
        return await handleMove(ctx, game, Number(rawText))
      }

      return false
    }
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 'xo' : 'اكس_او')
    const sender = ctx.normalizeJid(ctx.sender)
    const arg = String(ctx.args?.[0] || '').trim().toLowerCase()
    const existing = GAMES.get(ctx.chat)

    // إلغاء اللعبة بالأمر (لأحد اللاعبين أو الأدمن)
    if (existing && SURRENDER_WORDS.has(arg)) {
      if (sender === existing.playerX || sender === existing.playerO || ctx.isAdmin || ctx.isOwner) {
        cleanupGame(ctx.chat)
        return await ctx.reply(ctx.lang === 'en' ? '🛑 Tic-Tac-Toe game cancelled.' : '🛑 تم إنهاء لعبة إكس أو.')
      }
      return
    }

    // لعب حركة عبر الأمر مباشرة (.xo 5)
    if (existing && existing.status === 'playing' && /^[1-9]$/.test(arg)) {
      if (sender === existing.playerX || sender === existing.playerO) {
        await handleMove(ctx, existing, Number(arg))
        return
      }
    }

    // الانضمام لغرفة مفتوحة عبر الأمر (.xo)
    if (existing) {
      if (existing.status === 'waiting' && sender !== existing.playerX) {
        existing.playerO = sender
        existing.status = 'playing'
        refreshTimer(ctx.chat, ctx.sock, ctx.lang)

        const numX = ctx.extractNumber(existing.playerX)
        const numO = ctx.extractNumber(existing.playerO)
        const boardStr = renderBoard(existing.board)

        const text = ctx.lang === 'en'
          ? `🎮 *Tic-Tac-Toe Started!*\n\n${boardStr}\n\n❌ @${numX}  vs  ⭕ @${numO}\n👉 *Turn:* @${numX} (❌)`
          : `🎮 *بدأت لعبة إكس أو!*\n\n${boardStr}\n\n❌ @${numX}  ضد  ⭕ @${numO}\n👉 *الدور على:* @${numX} (❌)`

        return await ctx.reply(text, { mentions: [existing.playerX, existing.playerO] })
      }
      return await ctx.reply(ctx.t('alreadyRunning'))
    }

    // تحديد الخصم لو فيه منشن أو رد
    const targetJid = ctx.mentions?.[0] || ctx.quoted?.sender || ctx.resolveTarget?.(0)?.jid || null
    const botNum = ctx.extractNumber(ctx.sock?.user?.jid || ctx.sock?.user?.id || '')

    if (targetJid) {
      const cleanTarget = ctx.normalizeJid(targetJid)
      const targetNum = ctx.extractNumber(cleanTarget)

      if (cleanTarget === sender) {
        return await ctx.reply(ctx.t('selfError', { prefix: ctx.prefix, cmd }))
      }
      if (botNum && targetNum === botNum) {
        return await ctx.reply(ctx.t('botError'))
      }

      enforceMaxGames()
      const game = {
        status: 'playing',
        playerX: sender,
        playerO: cleanTarget,
        board: Array(9).fill(null),
        turn: 'X',
        moves: 0,
        timer: null
      }
      GAMES.set(ctx.chat, game)
      refreshTimer(ctx.chat, ctx.sock, ctx.lang)

      const numX = ctx.extractNumber(sender)
      const boardStr = renderBoard(game.board)
      const text = ctx.lang === 'en'
        ? `🎮 *Tic-Tac-Toe Started!*\n\n${boardStr}\n\n❌ @${numX}  vs  ⭕ @${targetNum}\n👉 *Turn:* @${numX} (❌)\n_Send a number (1-9) to play_`
        : `🎮 *بدأت لعبة إكس أو!*\n\n${boardStr}\n\n❌ @${numX}  ضد  ⭕ @${targetNum}\n👉 *الدور على:* @${numX} (❌)\n_اكتب رقم الخانة (1-9) للعب_`

      return await ctx.reply(text, { mentions: [sender, cleanTarget] })
    }

    // فتح غرفة مفتوحة
    enforceMaxGames()
    const game = {
      status: 'waiting',
      playerX: sender,
      playerO: null,
      board: Array(9).fill(null),
      turn: 'X',
      moves: 0,
      timer: null
    }
    GAMES.set(ctx.chat, game)
    refreshTimer(ctx.chat, ctx.sock, ctx.lang)

    const numX = ctx.extractNumber(sender)
    const text = ctx.lang === 'en'
      ? `🎮 *Tic-Tac-Toe Room Open!*\n\n❌ *Host:* @${numX}\n⏳ Waiting for an opponent...\n_Type \`join\` or \`${ctx.prefix}${cmd}\` to join!_`
      : `🎮 *غرفة إكس أو مفتوحة!*\n\n❌ *اللاعب الأول:* @${numX}\n⏳ في انتظار لاعب تاني...\n_اكتب \`دخول\` أو \`${ctx.prefix}${cmd}\` عشان تلعب!_`

    await ctx.reply(text, { mentions: [sender] })
  }
}