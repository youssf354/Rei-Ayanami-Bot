const ROASTS_AR = [
  'ذكاؤك عامل زي شبكة الـ Wi-Fi في الأسانسير… موجودة بالاسم بس.',
  'أنت لو دخلت مسابقة "أقل مجهود في الحياة"، هتخسر عشان كسلت تقدم.',
  'ثقتك في نفسك محتاجة تتدرس… خصوصاً إنها مبنية على ولا حاجة.',
  'كل ما تتكلم، مخي بيسمع صوت تصفير التلفزيون القديم.',
  'أنت الدليل الحي إن التحديث الأخير للذكاء اتأخر عند بعض الناس.',
  'لو الكسل كان رياضة أولمبية، كنت هتاخد الميدالية الفضية عشان مكسّل تطلع تاخد الدهبية.',
  'أفكارك دايماً خارج الصندوق… لدرجة إن الصندوق نفسه مش عايزها.',
  'ردودك سريعة جداً، بس للأسف مفيش فيها أي معلومة مفيدة.',
  'أنت زي إعلان اليوتيوب اللي مدته 5 ثواني… الكل مستني زرار Skip.',
  'ربنا يبارك فيك، بتعرف تحوّل أي موضوع بسيط لقصة ملهاش نهاية ولا معنى.',
  'أنت لو ركبت آلة الزمن، هترجع للماضي وتنسى أنت كنت رايح ليه.',
  'مخك عامل زي التابلت الصيني… بيهنج لو فتحت فيه فكرتين في نفس الوقت.',
  'أنت الشخص الوحيد اللي لما يقول "اسمعني بس"، الكل بيلبس السماعات.',
  'خططك في الحياة عاملة زي خطط الدايت يوم السبت… بتخلص الساعة 2 الضهر.',
  'أنت مش بتغلط في الكلام، أنت بس بتدي اللغة العربية إجازة مفتوحة.',
  'لو الصمت من ذهب، فأنت حرفياً أفقر واحد في الجروب.',
  'أنت زي الباسورد اللي بيتكتب في ورقة ويضيع… محدش فاهم ليه موجود بس عامل زحمة.',
  'كل ما تكتب "لحظة أفكر"، السيرفر بيدخل في وضع السكون.',
  'أنت عندك موهبة نادرة: بتقول كلام كتير جداً ومن غير ما تقول أي حاجة.',
  'لو كان فيه شهادة في "التفكير بعد فوات الأوان"، كنت هتطلع الأول على الدفعة.',
  'أنت عامل زي إشعار التحديث بتاع الويندوز… بتيجي في أسوأ وقت ممكن.',
  'ذوقك في الهزار محتاج إعادة ضبط مصنع.',
  'أنت لو اشتغلت في الأرصاد، هتقول الجو شمس والناس بتغرق بره.',
  'وجودك في النقاش زي حرف الـ P في كلمة Psychology… موجود بس ملوش صوت ولا لازمة.',
  'أنت مش متأخر في الفهم، أنت بس بتحب تستوعب النكتة تاني يوم الصبح.',
  'مخك شغال على باقة إنترنت خلصت من نص الشهر.',
  'أنت الشخص اللي بيقرأ "اضغط هنا" ويقف يسأل: أضغط فين؟',
  'كل ما تدخل الجروب، مستوى الذكاء العام بيحتاج إسعافات أولية.',
  'أنت زي البطارية اللي بتشحن لحد 99% وتقف… دايماً ناقصك حتة.',
  'لو الهبد كان بفلوس، كنت زمانك اشتريت واتساب وقفلت الجروب.',
  'أنت عندك قدرة خارقة إنك تاخد أبسط قرار في الدنيا وتختار غلط.',
  'كلامك عامل زي شروط الاستخدام… طويل ومحدش بيقرأه.',
  'أنت لو وقعت في حفرة، هتفضل تحت تفكر مين اللي حفرها بدل ما تطلع.',
  'أنت مش غامض، أنت بس محدش فاهم أنت عايز إيه.',
  'توقيتك في الردود أسطوري… دايماً بعد ما الموضوع يخلص بتلات ساعات.',
  'أنت زي القلم اللي مفيهوش حبر، بتشخبط وخلاص.',
  'لو كان فيه أوسكار لأكتر واحد بيقول "أنا كنت لسه هقول كده"، كنت هتاخده كل سنة.',
  'أنت محتاج كورس في "إزاي تسكت لما متبقاش عارف الإجابة".',
  'أنت زي الملف اللي اسمه New Folder (17)… محدش عارف جواه إيه ولا عايز يفتحه.',
  'مجهودك في الشرح عظيم، بس المشكلة إنك بتشرح غلط.',
  'أنت الشخص اللي بيكتب "هههه" وهو وشه عامل كده 😐.',
  'لو الأفكار الغريبة بتتباع، كنت هتعمل ثروة من أول رسالة.',
  'أنت عامل زي المنبه اللي بيرن الساعة 6 الصبح… الكل بيعملك Snooze.',
  'عندك موهبة تخلي أي نقاش جاد يقلب كوميديا من غير ما تقصد.',
  'أنت لو دخلت متاهة، هتتوه قبل ما تعدي البوابة.',
  'حظك في الحياة عامل زي شاحن الموبايل… مش بيشتغل غير بزاوية معينة.',
  'أنت بتفكرني بـ Internet Explorer… بتوصل متأخر بس واثق في نفسك.',
  'كل ما تقول "عندي فكرة جامدة"، الجروب كله بيستعد للكارثة.',
  'أنت مش بتضيع وقت، أنت بتحترف تضييعه بجودة 4K.',
  'بصراحة أنت شخص لا يُعوّض… لأن مفيش حد تاني هيعرف يعمل اللخبطة دي كلها.'
]

const ROASTS_EN = [
  'You have the confidence of someone who has never checked the instructions once.',
  'Your Wi-Fi signal has more stability than your daily plans.',
  'If procrastination were an Olympic sport, you’d still show up late for the medal.',
  'You’re like a software update — everyone clicks "Remind me tomorrow".',
  'Your ideas are so out of the box that even the box filed a restraining order.',
  'You bring everyone so much joy… mostly when you finally stop typing.',
  'Your brain has 47 tabs open, 46 are frozen, and you have no idea where the music is coming from.',
  'You’re the human equivalent of a "Terms and Conditions" page — nobody reads it, they just scroll past.',
  'If common sense were a superpower, you’d definitely be a civilian.',
  'You don’t just miss the point; you take a scenic detour around it.',
  'Your logic is like a broken pencil — completely pointless.',
  'You’re like a cloud. When you disappear, it’s a much nicer day.',
  'You have a rare talent for turning a two-minute task into a three-day documentary.',
  'Your comeback game is still buffering on 2G.',
  'You’re the reason shampoo bottles still need instructions.',
  'If overthinking burned calories, you’d be an athlete by now — yet here we are.',
  'You’re like the "Skip Intro" button that refuses to show up.',
  'Your memory is like RAM — cleared the second you walk into another room.',
  'You argue like someone who only read the headline and skipped the article.',
  'You’re not late to the conversation; you’re just running on Internet Explorer time.',
  'Your sense of direction could get you lost in a straight hallway.',
  'You have the energy of a phone at 1% battery refusing to plug in.',
  'You’re like a group project partner who shows up on presentation day asking what the topic is.',
  'Your jokes are like expired milk — better left unopened.',
  'You speak with 100% confidence and 0% accuracy. Truly inspiring.',
  'You’re the human version of "typing..." for five minutes just to send "ok".',
  'If silence is golden, you’re currently filing for bankruptcy.',
  'You’re like a pop-up ad — nobody asked for you, and everyone’s looking for the X.',
  'Your plans have the lifespan of a New Year’s resolution.',
  'You’re living proof that autocorrect can’t fix everything.',
  'You’re like a charger that only works if you hold it at a 47-degree angle.',
  'You’re not mysterious; people just genuinely have no idea what you’re talking about.',
  'Your multitasking skills consist of doing three things wrong at the exact same time.',
  'You’re like a lighthouse in a desert — bright, loud, and completely unhelpful.',
  'You have the comedic timing of a smoke detector at 3 AM.',
  'You’re the kind of person who would trip over a wireless connection.',
  'Your brain runs on Power Saving Mode 24/7.',
  'You’re like an unskippable 15-second ad before a 10-second video.',
  'You don’t make mistakes; you create "unexpected plot twists" for everyone else.',
  'Honestly, you’re one of a kind — and the universe wisely stopped at one.'
]

export default {
  id: 'fun.roast',
  category: 'fun',
  description: {
    ar: 'قصف جبهة كوميدي خفيف لعضو في الجروب',
    en: 'Send a lighthearted, clean roast to a mentioned user'
  },
  triggers: {
    ar: ['قصف', 'اقصف', 'قصف_جبهة'],
    en: ['roast', 'burn']
  },
  messages: {
    ar: {
      help: '🔥 *قصف جبهة*\n\nمنشن شخص أو رد على رسالته بـ `{prefix}{cmd}`',
      botProtected: '😎 عايز تقصف البوت؟ جرب حد على قدك الأول.'
    },
    en: {
      help: '🔥 *Roast*\n\nMention or reply to someone with `{prefix}{cmd}`',
      botProtected: '😎 Trying to roast the bot? Pick someone your own size.'
    }
  },
  access: {
    scope: 'all',
    role: 'user',
    cooldown: 4
  },
  async execute(ctx) {
    const cmd = ctx.command || (ctx.lang === 'en' ? 'roast' : 'قصف')
    const targetJid = ctx.mentions?.[0] || ctx.quoted?.sender || ctx.resolveTarget?.(0)?.jid

    if (!targetJid) {
      return await ctx.reply(ctx.t('help', { prefix: ctx.prefix, cmd }))
    }

    const botNum = ctx.extractNumber(ctx.sock?.user?.jid || ctx.sock?.user?.id || '')
    const targetNum = ctx.extractNumber(targetJid)
    if (botNum && targetNum === botNum) {
      return await ctx.reply(ctx.t('botProtected'))
    }

    const list = ctx.lang === 'en' ? ROASTS_EN : ROASTS_AR
    const line = ctx.pickRandom(list)

    const text = `🔥 @${targetNum}\n\n${line}`
    await ctx.reply(text, { mentions: [targetJid] })
  }
}