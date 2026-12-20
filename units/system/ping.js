import { defineUnit } from '../../magi/unit.js'
import { formatDuration } from '../../magi/socket.js'

export default defineUnit({
  id: 'system.ping',
  category: 'system',
  description: {
    ar: 'قياس سرعة استجابة البوت ونسبة التزامن',
    en: 'Check bot latency, uptime, and sync ratio'
  },
  triggers: {
    ar: ['بينج', 'بنج', 'سرعة', 'فحص'],
    en: ['ping', 'speed', 'status'],
    es: ['ping', 'estado'],
    id: ['ping', 'cek'],
    fr: ['ping', 'statut']
  },
  messages: {
    ar: {
      reply: 'الاستجابة: *{ms}ms*\nمدة التشغيل: *{uptime}*\nنسبة التزامن: *{sync}%*'
    },
    en: {
      reply: 'Latency: *{ms}ms*\nUptime: *{uptime}*\nSync Ratio: *{sync}%*'
    },
    es: {
      reply: 'Latencia: *{ms}ms*\nActividad: *{uptime}*\nSincronización: *{sync}%*'
    },
    id: {
      reply: 'Latensi: *{ms}ms*\nWaktu Aktif: *{uptime}*\nSinkronisasi: *{sync}%*'
    },
    fr: {
      reply: 'Latence: *{ms}ms*\nDisponibilité: *{uptime}*\nSynchronisation: *{sync}%*'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 2
  },
  async execute(ctx) {
    const start = performance.now()
    await ctx.react('⚡').catch(() => {})
    const ms = Math.max(1, Math.round(performance.now() - start))
    const uptime = formatDuration(Date.now() - ctx.kernel.startedAt)
    await ctx.reply(
      ctx.t('reply', {
        ms,
        uptime,
        sync: ctx.user.syncRatio
      })
    )
  }
})