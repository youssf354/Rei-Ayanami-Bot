import axios from 'axios'
import FormData from 'form-data'
import { fileTypeFromBuffer } from 'file-type'

const API_BASE_URL = (process.env.MULTI_DL_API_BASE || 'https://2b.exrproto.com/api').replace(/\/+$/, '')
const API_KEY = process.env.MULTI_DL_API_KEY || 'free_bot_2026'

const DUCK_PUBLIC_ENDPOINT = `${API_BASE_URL}/duck/public`
const DUCK_SEARCH_ENDPOINT = `${API_BASE_URL}/duck/search`
const REQUEST_TIMEOUT_MS = 140_000

// ═══════════════════════════════════════════════════════════════
// نظام الرفع المتعدد (Upload.Satoru -> 0x0.st -> Litterbox -> Catbox -> Uguu)
// ═══════════════════════════════════════════════════════════════

async function axiosRequest(config, retries = 1) {
  try {
    return await axios({
      ...config,
      timeout: 25_000,
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
      maxRedirects: 10
    })
  } catch (error) {
    const status = error?.response?.status
    const retryable =
      ['ECONNRESET', 'ECONNABORTED', 'ETIMEDOUT', 'EAI_AGAIN'].includes(error?.code) ||
      status === 429 ||
      (status >= 500 && status < 600)

    if (retryable && retries > 0) {
      return axiosRequest(config, retries - 1)
    }
    throw error
  }
}

async function uploadSatoru(buffer, filename, mime) {
  const form = new FormData()
  form.append('reqtype', 'fileupload')
  form.append('fileToUpload', buffer, { filename, contentType: mime })

  const response = await axiosRequest({
    method: 'POST',
    url: 'https://upload.satoru.click/user/api.php',
    data: form,
    headers: { ...form.getHeaders(), 'User-Agent': 'Mozilla/5.0' }
  })

  const result = typeof response.data === 'string' ? response.data.trim() : ''
  if (response.status === 200 && result.startsWith('https://upload.satoru.click/files/')) {
    return result
  }
  throw new Error('Upload.Satoru failed')
}

async function upload0x0(buffer, filename, mime) {
  const form = new FormData()
  form.append('file', buffer, { filename, contentType: mime })

  const response = await axiosRequest({
    method: 'POST',
    url: 'https://0x0.st',
    data: form,
    headers: { ...form.getHeaders(), 'User-Agent': 'Mozilla/5.0' }
  })

  const result = typeof response.data === 'string' ? response.data.trim() : ''
  if (response.status === 200 && result.startsWith('https://')) {
    return result
  }
  throw new Error('0x0.st failed')
}

async function uploadLitterbox(buffer, filename, mime) {
  const form = new FormData()
  form.append('reqtype', 'fileupload')
  form.append('time', '72h')
  form.append('fileToUpload', buffer, { filename, contentType: mime })

  const response = await axiosRequest({
    method: 'POST',
    url: 'https://litterbox.catbox.moe/resources/api.php',
    data: form,
    headers: {
      ...form.getHeaders(),
      'User-Agent': 'Mozilla/5.0',
      Origin: 'https://litterbox.catbox.moe',
      Referer: 'https://litterbox.catbox.moe/'
    }
  })

  const result = typeof response.data === 'string' ? response.data.trim() : ''
  if (response.status === 200 && result.startsWith('https://')) {
    return result
  }
  throw new Error('Litterbox failed')
}

async function uploadCatbox(buffer, filename, mime) {
  const form = new FormData()
  form.append('reqtype', 'fileupload')
  form.append('fileToUpload', buffer, { filename, contentType: mime })

  const response = await axiosRequest({
    method: 'POST',
    url: 'https://catbox.moe/user/api.php',
    data: form,
    headers: {
      ...form.getHeaders(),
      'User-Agent': 'Mozilla/5.0',
      Origin: 'https://catbox.moe',
      Referer: 'https://catbox.moe/'
    }
  })

  const result = typeof response.data === 'string' ? response.data.trim() : ''
  if (response.status === 200 && result.startsWith('https://')) {
    return result
  }
  throw new Error('Catbox failed')
}

async function uploadUguu(buffer, filename) {
  const form = new FormData()
  form.append('files[]', buffer, { filename })

  const response = await axiosRequest({
    method: 'POST',
    url: 'https://uguu.se/upload.php',
    data: form,
    headers: form.getHeaders()
  })

  const data = response.data
  if (data?.success && Array.isArray(data.files) && data.files.length) {
    return data.files[0].url
  }
  throw new Error('Uguu failed')
}

async function uploadImageForEdit(buffer) {
  const detected = await fileTypeFromBuffer(buffer)
  const ext = detected?.ext || 'jpg'
  const mime = detected?.mime || 'image/jpeg'
  const filename = `duck_${Date.now()}.${ext}`

  const uploaders = [
    { name: 'Upload.Satoru', fn: () => uploadSatoru(buffer, filename, mime) },
    { name: '0x0.st', fn: () => upload0x0(buffer, filename, mime) },
    { name: 'Litterbox', fn: () => uploadLitterbox(buffer, filename, mime) },
    { name: 'Catbox', fn: () => uploadCatbox(buffer, filename, mime) },
    { name: 'Uguu', fn: () => uploadUguu(buffer, filename) }
  ]

  for (const uploader of uploaders) {
    try {
      return await uploader.fn()
    } catch {}
  }

  throw new Error('فشل رفع الصورة على جميع سيرفرات الرفع')
}

// ═══════════════════════════════════════════════════════════════
// الاتصال بـ 2B Duck API
// ═══════════════════════════════════════════════════════════════

async function callDuckApi(prompt, imageBuffer = null) {
  const finalPrompt = prompt || 'حول هذه الصورة إلى نسخة فنية'

  if (imageBuffer && imageBuffer.length > 0) {
    const uploadedUrl = await uploadImageForEdit(imageBuffer)
    const url = new URL(DUCK_SEARCH_ENDPOINT)
    url.searchParams.set('q', finalPrompt)
    url.searchParams.set('prompt', finalPrompt)
    url.searchParams.set('image', uploadedUrl)
    url.searchParams.set('url', uploadedUrl)
    url.searchParams.set('imageUrl', uploadedUrl)
    url.searchParams.set('api_key', API_KEY)

    const response = await axios.get(url.toString(), {
      timeout: REQUEST_TIMEOUT_MS,
      headers: { 'x-api-key': API_KEY },
      validateStatus: () => true
    })

    const data = response.data
    if (response.status < 200 || response.status >= 300 || data?.status === false) {
      throw new Error(data?.error || data?.message || 'API error')
    }
    return data
  }

  const url = new URL(DUCK_PUBLIC_ENDPOINT)
  url.searchParams.set('prompt', finalPrompt)
  url.searchParams.set('q', finalPrompt)
  url.searchParams.set('api_key', API_KEY)

  const response = await axios.get(url.toString(), {
    timeout: REQUEST_TIMEOUT_MS,
    headers: { 'x-api-key': API_KEY },
    validateStatus: () => true
  })

  const data = response.data
  if (response.status < 200 || response.status >= 300 || data?.status === false) {
    throw new Error(data?.error || data?.message || 'API error')
  }
  return data
}

function extractImageOnly(apiRes) {
  const payload = apiRes?.data && typeof apiRes.data === 'object' ? apiRes.data : apiRes

  const candidates = [
    payload?.result,
    payload?.image,
    payload?.url,
    apiRes?.result,
    apiRes?.image,
    apiRes?.url
  ].filter((v) => typeof v === 'string' && v.trim())

  for (const val of candidates) {
    const clean = val.trim()
    if (clean.startsWith('data:image/')) {
      const base64 = clean.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
      return { type: 'image', buffer: Buffer.from(base64, 'base64') }
    }
    if (
      /^https?:\/\//i.test(clean) &&
      (apiRes?.type === 'image' || payload?.type === 'image' || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(clean))
    ) {
      return { type: 'imageUrl', url: clean }
    }
  }

  // لو رجع نص أو أي حاجة غير صورة نرجّع null عشان يرد بإن فيه مشكلة في الـ API
  return null
}

async function reactSafe(ctx, emoji) {
  try {
    if (typeof ctx.react === 'function') return await ctx.react(emoji)
    const key = ctx.raw?.key || ctx.msg?.key
    if (ctx.sock && key) {
      await ctx.sock.sendMessage(ctx.chat, { react: { text: emoji, key } })
    }
  } catch {}
}

async function getInputImageBuffer(ctx) {
  const tryDownload = async (target) => {
    if (!target) return null
    const mime = target.mimetype || target.mime || target.mediaType || ''
    const hasImage =
      /image/i.test(String(mime)) ||
      Boolean(target.message?.imageMessage) ||
      target.type === 'imageMessage'

    if (!hasImage) return null
    if (typeof target.download === 'function') return await target.download()
    if (typeof ctx.downloadMedia === 'function') return await ctx.downloadMedia(target)
    if (typeof ctx.sock?.downloadMediaMessage === 'function') {
      return await ctx.sock.downloadMediaMessage(target)
    }
    return null
  }

  try {
    const quoted = ctx.quoted || ctx.msg?.quoted
    const qBuf = await tryDownload(quoted)
    if (qBuf?.length) return qBuf
  } catch {}

  try {
    const directBuf = await tryDownload(ctx.msg || ctx.raw)
    if (directBuf?.length) return directBuf
  } catch {}

  return null
}

export default {
  id: 'ai.duck',
  category: 'ai',
  description: {
    ar: 'إنشاء وتعديل الصور بالذكاء الاصطناعي عبر Duck AI',
    en: 'Generate and edit images using Duck AI'
  },
  triggers: {
    ar: ['نانو', 'بطة', 'تعديل', 'تخيل'],
    en: ['duck', 'duckai', 'nano', 'edit']
  },
  messages: {
    ar: {
      help: [
        '🎨 *Duck.ai - إنشاء وتعديل الصور*',
        '',
        '*📸 إنشاء صورة:*',
        '`{prefix}{cmd} قطة على قوس قزح`',
        '',
        '*✏️ تعديل صورة:*',
        'اعمل Reply على صورة + `{prefix}{cmd} حولها لأبيض وأسود`'
      ].join('\n'),
      waitGen: '🎨 *جاري إنشاء الصورة...*\n⏱️ قد يستغرق ثواني',
      waitEdit: '🎨 *جاري تعديل الصورة...*\n⏱️ قد يستغرق ثواني',
      caption: '🎨 *{prompt}*\n\n✧ 𝑷𝑹𝑶𝑻𝑶𝑻𝒀𝑷𝑬',
      apiProblem: '❌ في مشكلة في الـ API حالياً، حاول تاني بعد شوية.',
      error: '❌ {err}'
    },
    en: {
      help: [
        '🎨 *Duck.ai - Generate & Edit Images*',
        '',
        '*📸 Generate:*',
        '`{prefix}{cmd} a cat on a rainbow`',
        '',
        '*✏️ Edit:*',
        'Reply to an image + `{prefix}{cmd} make it black and white`'
      ].join('\n'),
      waitGen: '🎨 *Generating image...*\n⏱️ This may take a few seconds',
      waitEdit: '🎨 *Editing image...*\n⏱️ This may take a few seconds',
      caption: '🎨 *{prompt}*\n\n✧ 𝑷𝑹𝑶𝑻𝑶𝑻𝒀𝑷𝑬',
      apiProblem: '❌ There is currently an issue with the API, please try again later.',
      error: '❌ {err}'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 5
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 'duck' : 'نانو')
    let prompt = String(ctx.text || ctx.args?.join(' ') || '').trim()
    const imageBuffer = await getInputImageBuffer(ctx)

    if (!prompt && !imageBuffer) {
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))
    }

    if (!prompt) prompt = 'حول هذه الصورة إلى نسخة فنية'

    await reactSafe(ctx, '🎨')
    const wait = await ctx.reply(ctx.t(imageBuffer ? 'waitEdit' : 'waitGen'))

    try {
      const apiRes = await callDuckApi(prompt, imageBuffer)
      if (wait?.key && ctx.sock) {
        await ctx.sock.sendMessage(ctx.chat, { delete: wait.key }).catch(() => {})
      }

      const extracted = extractImageOnly(apiRes)

      // لو رجّع نص بدل صورة -> في مشكلة في الـ API
      if (!extracted) {
        await reactSafe(ctx, '❌')
        return await ctx.reply(ctx.t('apiProblem'))
      }

      const caption = ctx.t('caption', { prompt: prompt.slice(0, 100) })

      if (extracted.type === 'image') {
        await ctx.sock.sendMessage(
          ctx.chat,
          { image: extracted.buffer, caption },
          { quoted: ctx.raw || ctx.msg }
        )
      } else {
        await ctx.sock.sendMessage(
          ctx.chat,
          { image: { url: extracted.url }, caption },
          { quoted: ctx.raw || ctx.msg }
        )
      }

      await reactSafe(ctx, '✅')
    } catch (e) {
      console.error('[Duck.ai API]', e?.message || e)
      if (wait?.key && ctx.sock) {
        await ctx.sock.sendMessage(ctx.chat, { delete: wait.key }).catch(() => {})
      }
      await reactSafe(ctx, '❌')
      await ctx.reply(ctx.t('apiProblem'))
    }
  }
}
