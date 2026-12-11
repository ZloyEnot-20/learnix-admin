/**
 * Learnix Platform Admin Telegram bot — delivers org owner credentials
 * after a one-time 6-digit confirmation code is entered.
 *
 * Run: npm run bot
 */
import "../config/mongoose.js"
import { env } from "../config/env.js"
import { OwnerClaim } from "../models/OwnerClaim.js"
import { PlatformUser } from "../models/PlatformUser.js"
import { Organization } from "../models/Organization.js"
import { sendMessage, esc } from "../services/telegram.service.js"
import { hashPassword } from "../utils/password.js"
import { generatePassword } from "../utils/generate.js"
import { provisionTenantAdmin } from "../services/tenantProvision.service.js"

const TOKEN = env.telegram.botToken
const CLAIM_CODE_RE = /^\d{6}$/

const BTN_ORG = "Men tashkilotman"
const BTN_ORG_RU = "Я представитель организации"
const BTN_ORG_LEGACY = "🏢 Men tashkilotman"

const ROLE_KEYBOARD = {
  keyboard: [[{ text: BTN_ORG }]],
  resize_keyboard: true,
  is_persistent: true,
}

const MAX_ATTEMPTS = 5
const ATTEMPT_WINDOW_MS = 60_000
const attempts = new Map()

function tooManyAttempts(chatId) {
  const now = Date.now()
  const rec = attempts.get(chatId)
  if (!rec || now - rec.windowStart > ATTEMPT_WINDOW_MS) {
    attempts.set(chatId, { count: 1, windowStart: now })
    return false
  }
  rec.count += 1
  return rec.count > MAX_ATTEMPTS
}

function resetAttempts(chatId) {
  attempts.delete(chatId)
}

function isOrgButton(text) {
  return text === BTN_ORG || text === BTN_ORG_RU || text === BTN_ORG_LEGACY
}

function resolveLang(languageCode) {
  if (!languageCode) return "uz"
  const code = String(languageCode).toLowerCase()
  if (code.startsWith("ru")) return "ru"
  return "uz"
}

async function redeemOwnerClaim(chatId, rawCode, lang = "uz") {
  const code = String(rawCode ?? "").replace(/\D/g, "")
  if (!CLAIM_CODE_RE.test(code)) {
    await sendMessage(
      chatId,
      lang === "ru"
        ? [
            "<b>Неверный формат кода</b>",
            "",
            "Код должен содержать 6 цифр.",
            "Пример: <code>048213</code>",
            "",
            "Проверьте код и отправьте его ещё раз.",
          ].join("\n")
        : [
            "<b>Noto'g'ri format</b>",
            "",
            "Kod 6 ta raqamdan iborat bo'lishi kerak.",
            "Misol: <code>048213</code>",
            "",
            "Tekshirib, qayta yuboring.",
          ].join("\n"),
    )
    return
  }

  const claim = await OwnerClaim.findOne({ code, usedAt: null }).select("+password")
  if (!claim) {
    await sendMessage(
      chatId,
      lang === "ru"
        ? "Код не найден или уже использован. Обратитесь к администратору платформы."
        : "Bunday kod topilmadi yoki allaqachon ishlatilgan. Platforma administratoriga murojaat qiling.",
    )
    return
  }
  if (new Date(claim.expiresAt).getTime() < Date.now()) {
    await sendMessage(
      chatId,
      lang === "ru"
        ? "Срок действия кода истёк. Запросите новый код у администратора платформы."
        : "Bu kodning muddati tugagan. Platformadan yangi kod so'rang.",
    )
    return
  }

  const [owner, org] = await Promise.all([
    PlatformUser.findById(claim.ownerId),
    Organization.findById(claim.orgId),
  ])
  if (!owner || owner.role !== "owner") {
    await sendMessage(
      chatId,
      lang === "ru"
        ? "Владелец организации не найден. Обратитесь к администратору платформы."
        : "Tashkilot egasi topilmadi. Platforma administratoriga murojaat qiling.",
    )
    return
  }

  // Issue password only at redeem — never keep plaintext on the claim (LX-240).
  const password = generatePassword()
  const passwordHash = await hashPassword(password)
  owner.passwordHash = passwordHash
  await owner.save()

  claim.usedAt = new Date()
  claim.usedByChatId = chatId
  claim.password = null
  await claim.save()

  resetAttempts(chatId)

  const login = (owner.login ?? owner.email?.split("@")[0] ?? "").toLowerCase()
  const email = owner.email?.trim().toLowerCase() ?? `${login}@learnix.local`

  try {
    await provisionTenantAdmin({
      orgId: claim.orgId,
      login,
      email,
      name: owner.name,
      plainPassword: password,
    })
  } catch (err) {
    console.error("[admin-bot] provisionTenantAdmin error:", err.message)
  }

  const orgLabel =
    org
      ? `${org.name} (${org.subdomain}.learnix)`
      : lang === "ru"
        ? "ваша организация"
        : "tashkilotingiz"

  await sendMessage(
    chatId,
    lang === "ru"
      ? [
          "<b>Данные для входа в организацию</b>",
          "",
          esc(orgLabel),
          esc(owner.name),
          `Логин: <code>${esc(login)}</code>`,
          `Пароль: <code>${esc(password)}</code>`,
          "",
          "Войдите на сайт с этими данными. Никому не сообщайте пароль.",
        ].join("\n")
      : [
          "<b>Tashkilot kirish ma'lumotlari</b>",
          "",
          esc(orgLabel),
          esc(owner.name),
          `Login: <code>${esc(login)}</code>`,
          `Parol: <code>${esc(password)}</code>`,
          "",
          "Saytga shu login va parol bilan kiring. Parolni hech kimga bermang.",
        ].join("\n"),
  )
}

async function handleUpdate(update) {
  const msg = update.message
  if (!msg?.text) return

  const chatId = msg.chat.id
  const text = msg.text.trim()
  const lang = resolveLang(msg.from?.language_code)

  if (text === "/start") {
    await sendMessage(
      chatId,
      lang === "ru"
        ? [
            "<b>Learnix Platform</b>",
            "",
            "Нажмите «Я представитель организации» ниже, затем отправьте 6-значный код подтверждения,",
            "который вы получили при создании организации.",
            "Логин и пароль придут в этот чат.",
          ].join("\n")
        : [
            "<b>Learnix Platform</b>",
            "",
            "Pastdagi «Men tashkilotman» tugmasini bosing, so'ng tashkilot yaratilganda berilgan",
            "6 xonali tasdiqlash kodini yuboring.",
            "Login va parol shu chatga keladi.",
          ].join("\n"),
      { reply_markup: ROLE_KEYBOARD },
    )
    return
  }

  if (isOrgButton(text)) {
    await sendMessage(
      chatId,
      lang === "ru"
        ? [
            "<b>Организация</b>",
            "",
            "Отправьте 6-значный код подтверждения от администратора платформы.",
            "Пример: <code>048213</code>",
          ].join("\n")
        : [
            "<b>Tashkilot</b>",
            "",
            "Platforma administratoridan olgan 6 xonali tasdiqlash kodini yuboring.",
            "Misol: <code>048213</code>",
          ].join("\n"),
      { reply_markup: ROLE_KEYBOARD },
    )
    return
  }

  if (text === "/help" || text === "/yordam") {
    await sendMessage(
      chatId,
      lang === "ru"
        ? "Отправьте 6-значный код подтверждения, чтобы получить данные для входа."
        : "Kirish ma'lumotlarini olish uchun 6 xonali tasdiqlash kodini yuboring.",
    )
    return
  }

  if (tooManyAttempts(chatId)) {
    await sendMessage(
      chatId,
      lang === "ru"
        ? "Слишком много попыток. Подождите минуту и попробуйте снова."
        : "Juda ko'p urinish. Bir daqiqadan so'ng qayta urinib ko'ring.",
    )
    return
  }

  await redeemOwnerClaim(chatId, text, lang)
}

async function poll() {
  if (!TOKEN) {
    console.error("[platform-bot] TELEGRAM_BOT_TOKEN is not set")
    process.exit(1)
  }

  let offset = 0
  console.log("[platform-bot] polling started")

  while (true) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${TOKEN}/getUpdates`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ offset, timeout: 30 }),
      })
      const data = await res.json()
      if (!data.ok) {
        console.error("[platform-bot] getUpdates failed:", data.description)
        await new Promise((r) => setTimeout(r, 5000))
        continue
      }
      for (const update of data.result) {
        offset = update.update_id + 1
        handleUpdate(update).catch((err) => console.error("[platform-bot] handle error:", err.message))
      }
    } catch (err) {
      console.error("[platform-bot] poll error:", err.message)
      await new Promise((r) => setTimeout(r, 5000))
    }
  }
}

poll()
