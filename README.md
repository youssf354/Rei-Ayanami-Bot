<div align="center">

  <img src="./image/text.png" alt="Rei Ayanami — MAGI UNIT-00" width="650" style="border-radius: 16px;" />

  # 「 00 」 𝐑𝐞𝐢 𝐀𝐲𝐚𝐧𝐚𝐦𝐢 — 𝐌𝐀𝐆𝐈 // 𝐔𝐍𝐈𝐓-𝟎𝟎

  **Modular WhatsApp Multi-Device Bot · 100 Independent Sub-Bots · Meta A2UI v1.0 · Web & Telegram Installers**
  <br />
  **بوت واتساب متطور ومفتوح المصدر · 100 بوت فرعي مستقل · واجهات Meta AI التفاعلية · تنصيب من الويب وتليجرام**

  <br />

  <a href="#english">
    <img src="https://img.shields.io/badge/Language-English-1d4ed8?style=for-the-badge" alt="English" />
  </a>
  <a href="#arabic">
    <img src="https://img.shields.io/badge/اللغة-العربية-059669?style=for-the-badge" alt="العربية" />
  </a>

  <br />

  <a href="https://whatsapp.com/channel/0029Vb8We2VKrWR2Z9E5KQ1P">
    <img src="https://img.shields.io/badge/WhatsApp_Channel-قناة_الواتساب-25D366?style=for-the-badge&logo=whatsapp&logoColor=white" alt="WhatsApp Channel" />
  </a>
  <a href="https://t.me/proto_bt">
    <img src="https://img.shields.io/badge/Telegram_Channel-قناة_التليجرام-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Telegram Channel" />
  </a>

  <br />

  <a href="https://github.com/youssf354/Rei-Ayanami-Bot/stargazers">
    <img src="https://img.shields.io/github/stars/youssf354/Rei-Ayanami-Bot?style=for-the-badge&color=f59e0b&logo=github" alt="Stars" />
  </a>
  <a href="https://github.com/youssf354/Rei-Ayanami-Bot/network/members">
    <img src="https://img.shields.io/github/forks/youssf354/Rei-Ayanami-Bot?style=for-the-badge&color=3b82f6&logo=github" alt="Forks" />
  </a>
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Auth-SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/UI-A2UI_v1.0-0081FB?style=for-the-badge&logo=meta&logoColor=white" alt="A2UI" />

</div>

---

<a id="english"></a>

## 🌍 English Documentation

### ✨ Key Features

| Feature | Description |
| :--- | :--- |
| 🧠 **ReiKernel Core** | Modular event-driven architecture with automated RAM & `./tmp` maintenance. |
| 🤖 **100 Independent Sub-Bots** | SQLite-backed session store (`subunits.db`) — sub-bots remain online even if the main unit disconnects. |
| 🌐 **Web & Telegram Installers** | Pair new sub-bots via the built-in Web Panel or Telegram Bot with one-tap copyable pairing codes. |
| 📊 **Meta AI Native UI (A2UI v1.0)** | Live server charts (`.status`), interactive quizzes (`.quiz`), `Versus/Radar` battles (`.vs`), and dynamic `VIEWER_NAME` announcements (`.announce`). |
| 🛡️ **Smart Anti-Bot** | Detects and removes rogue bots automatically without false positives on regular WhatsApp Web users or your own sub-bots. |
| 🌍 **Full Bilingual (AR / EN)** | Native Arabic & English triggers and localized responses across all commands. |
| ⚡ **Owner & Dev Toolkit** | Remote command uploader (`.addcmd`), clean source archiver (`.myscript`), mass channel follow (`.follow`), and sub-bot manager (`.subbots`). |

### 🚀 Quick Start

```bash
# 1. Clone the repository
git clone [https://github.com/youssf354/Rei-Ayanami-Bot.git](https://github.com/youssf354/Rei-Ayanami-Bot.git)
cd Rei-Ayanami-Bot

# 2. Install dependencies
npm install

# 3. Configure the bot
# Edit config.js (owners, bot name, channel, web & telegram settings)

# 4. Run
node index.js
```

> **Tip:** Set `TELEGRAM_BOT_TOKEN` in your hosting panel's Environment Variables and set `telegram.enabled: true` in `config.js` to enable the Telegram installer securely.

### 📂 Project Structure

```text
Rei-Ayanami-Bot/
├── index.js          # ReiKernel entry point & lifecycle manager
├── config.js         # Global bot, owners, channel, web & telegram config
├── magi/             # Core subsystems (authStore, subunits, socket, dispatcher, web, telegram)
├── units/            # Modular commands (owner, group, fun, tools, media, download, ai, system)
├── image/            # Menu & boot visuals
└── videos/           # Local reaction clips
```

---

<a id="arabic"></a>

<div dir="rtl">

## 🇪🇬 التوثيق باللغة العربية

### ✨ أبرز المميزات

| الميزة | الوصف |
| :--- | :--- |
| 🧠 **نواة ReiKernel** | بنية معيارية سريعة مع صيانة تلقائية للرام والملفات المؤقتة (`./tmp`). |
| 🤖 **100 بوت فرعي مستقل** | إدارة جلسات عبر **SQLite** (`subunits.db`) — البوتات الفرعية تفضل شغالة حتى لو البوت الأساسي فصل. |
| 🌐 **تنصيب من الويب وتليجرام** | ربط سريع برقم الهاتف مع كود ربط جاهز للنسخ بضغطة واحدة. |
| 📊 **واجهات Meta AI التفاعلية (A2UI)** | داشبورد بالرسوم البيانية (`.حالة`)، مسابقات تفاعلية (`.كويز`)، مقارنات (`.مقارنة`)، وإعلانات بالاسم الديناميكي (`.اعلان`). |
| 🛡️ **مضاد بوتات ذكي (Anti-Bot)** | يطرد البوتات الغريبة تلقائياً بدون طرد مستخدمي واتساب ويب أو البوتات الفرعية. |
| 🌍 **دعم كامل للعربي والإنجليزي** | جميع الأوامر والردود تدعم اللغتين تلقائياً. |
| ⚡ **أدوات مطورين متكاملة** | إضافة أوامر من واتساب (`.اضافة`)، نسخ السكريبت (`.سكريبتي`)، متابعة قناة بكل البوتات (`.متابعة`)، وإدارة الفرعيات (`.بوتات`). |

### 🚀 طريقة التشغيل السريع

```bash
# 1. تحميل الريبو
git clone [https://github.com/youssf354/Rei-Ayanami-Bot.git](https://github.com/youssf354/Rei-Ayanami-Bot.git)
cd Rei-Ayanami-Bot

# 2. تثبيت المكتبات
npm install

# 3. تعديل الإعدادات
# افتح config.js وعدّل أرقام المطورين (owners) وبيانات البوت والقناة

# 4. تشغيل البوت
node index.js
```

> **ملاحظة:** لتفعيل بوت التليجرام بأمان، ضيف متغير البيئة `TELEGRAM_BOT_TOKEN` في إعدادات الاستضافة وخلّي `telegram.enabled: true` في `config.js`.

</div>

---

<div align="center">

  ### 💬 Channels & Updates · القنوات والتحديثات

  <a href="https://whatsapp.com/channel/0029Vb8We2VKrWR2Z9E5KQ1P">
    <img src="https://img.shields.io/badge/WhatsApp_Channel-قناة_الواتساب-25D366?style=for-the-badge&logo=whatsapp&logoColor=white" />
  </a>
  <a href="https://t.me/proto_bt">
    <img src="https://img.shields.io/badge/Telegram_Channel-قناة_التليجرام-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" />
  </a>
  <a href="https://github.com/youssf354/Rei-Ayanami-Bot/issues">
    <img src="https://img.shields.io/badge/Report_Bug-الإبلاغ_عن_مشكلة-dc2626?style=for-the-badge&logo=github&logoColor=white" />
  </a>

  <br /><br />
  <sub>Developed with ⚡ by <a href="https://github.com/youssf354"><b>youssf354</b></a> — <b>MAGI // UNIT-00</b></sub>

</div>
