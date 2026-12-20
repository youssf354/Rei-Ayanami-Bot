const DETECTED_PORT = Number(
  process.env.SERVER_PORT ||
  process.env.PORT ||
  process.env.ALLOCATION_PORT ||
  3000
)

export const config = {
  bot: {
    name: 'Rei Ayanami',
    unitCode: '00',
    tag: '「 00 」',
    footer: 'MAGI | UNIT-00',
    browser: ['Rei-Unit00', 'Chrome', '120.0.0'],
    customPairingCode: 'REI00BOT'
  },
  owners: [
    '104467110334576@lid',
    '201208165133'
  ],
  prefixes: ['.', '!', '/'],
  wakeWords: ['rei', 'ري'],
  languages: {
    default: 'ar',
    supported: ['ar', 'en']
  },
  api: {
    baseUrl: 'https://2b.exrproto.com',
    key: 'free_bot_2026',
    timeoutMs: 45_000
  },
  buttons: {
    quickReply: 'interactive',  
    singleSelect: 'interactive' 
  },
  appearance: {
    autoFrame: true,
    header: '「 00 」 𝐑𝐞𝐢 𝐀𝐲𝐚𝐧𝐚𝐦𝐢',
    divider: '───────────────',
    footer: '𝙼𝙰𝙶𝙸 ⦂ 𝚄𝙽𝙸𝚃-𝟶𝟶',
    bootImage: './image/text.png',
    pairImage: './image/text.png',
    replyCard: {
      enabled: true,
      title: 'Rei Ayanami | UNIT-00',
      subtitle: 'MAGI System',
      sourceUrl: 'https://github.com',
      thumbnail: './image/rei.png'
    }
  },
  channel: {
    enabled: true,
    jid: '120363411230730060@newsletter',
    name: 'Rei Ayanami | UNIT-00',
    url: 'https://whatsapp.com/channel/0029Vb8We2VKrWR2Z9E5KQ1P',
    mediaAnnotations: true
  },
  session: {
    mainDir: './sessions/main',
    subDir: './sessions/subunits',
    backupDir: './sessions/backups',
    maxBackups: 3,
    backupIntervalMs: 10 * 60 * 1000,
    preKeyMaxAgeMs: 24 * 60 * 60 * 1000
  },
  subunits: {
    max: 100,
    maxConcurrentPairings: 3
  },
  web: {
    enabled: true,
    port: DETECTED_PORT,
    host: '0.0.0.0'
  },
  telegram: {
    enabled: true,
    token: process.env.TELEGRAM_BOT_TOKEN || ''
  },
  public: {
    cooldownSeconds: 3,
    rejectCalls: true,
    autoRead: false,
    markOnlineOnConnect: true,
    notifySelfOnBoot: true
  }
}

export default config