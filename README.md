<div align="center">

<img src="web/icon.svg" width="64" alt="">

# Satark · सतर्क · ସତର୍କ

### A trusted second opinion, in the ten seconds before you pay.

![Round 1](https://img.shields.io/badge/iQOO_Builders_Cup-Round_1-B3261E)
![Track](https://img.shields.io/badge/track-FinTech_%26_Commerce-1F1C17)
![Tests](https://img.shields.io/badge/engine_tests-28%2F28-2C6A4C)
![False alarms](https://img.shields.io/badge/false_alarms-0%2F11-2C6A4C)
![Languages](https://img.shields.io/badge/languages-EN_·_HI_·_OD-875C0C)

**Team Sheeshmahal** · Tanisha Choudhary (lead) · Manas Ranjan

</div>

---

## 📱 The moment Satark is built for

Maa gets an SMS: *"Your account will be blocked today. Update KYC: bit.ly/…"*. First she panics, then she doubts. That doubt is where scams win. In 2025, Indians lost **₹22,495 crore** to cyber fraud across 28 lakh cases (MHA data).

Satark answers the doubt in one plain sentence, gives three reasons she can check herself, and tells her what to do next: **call her son, report on 1930, don't pay.** It works in English, Hindi and Odia, and runs on the phone.

<p align="center">
  <img src="docs/home.png" width="200" alt="Home screen">
  <img src="docs/verdict.png" width="200" alt="Scam verdict">
  <img src="docs/odia.png" width="200" alt="Verdict in Odia">
  <img src="docs/family.png" width="200" alt="What her son sees">
</p>

## ✅ What works in this prototype (`web/`)

| | Feature | How |
|---|---|---|
| 🛡️ | **Rules engine** that decides Scam / Be careful / No scam signs | `engine.js`: 21 signals and 4 UPI checks, all in the page |
| 🔍 | **Lookalike senders**, e.g. `VM-SBlNKB` posing as SBI | Edit distance after swapping look-alike letters (l→I, 0→O) |
| 💳 | **UPI decoder** for "scan to receive" QRs, collect requests, AutoPay mandates | Parses the `upi://` link: who gets paid, how much, how often |
| 📷 | **QR from a photo or screenshot** | jsQR, in the page; live camera on Chrome for Android |
| 🗣️ | **Hindi, English and Odia**, read aloud where the phone has that voice | Every sentence written by us (`strings.js`), never generated |
| 👪 | **Family loop**: "Call Rahul" shows what lands on his phone | |
| 🔒 | **Nothing uploaded** | No backend. Checks take a few milliseconds. |

Open `web/index.html` in any browser, no build step. On a phone, the app fills the screen.

## 🧪 Tested, including the messages that should *not* be flagged

```bash
node tests/engine.test.js
# 28/28 correct · false alarms on safe messages: 0/11
```

The 28 messages cover fake KYC, "digital arrest", "new number, send money", lottery fees, customs fees, task jobs, tax-refund phishing, Hindi and Hinglish scams, and 11 genuine messages: bank debits, OTPs, Amazon deliveries, a son saying "call me today". A shield that cries wolf gets uninstalled, so false alarms count as failures.

## 🧠 How a check works

```mermaid
flowchart LR
    A["📩 SMS · 🖼️ screenshot<br/>📷 QR · 🎙️ voice"] --> B["Read<br/>OCR · speech · UPI parser"]
    B --> C{"Rules<br/>hard proof?"}
    C -- "yes" --> S["🔴 This is a scam"]
    C -- "only warnings" --> W["🟠 Be careful"]
    C -- "nothing" --> N["🟢 No scam signs found"]
    S & W & N --> D["On-device LLM<br/>adds context (app)"]
    D --> E["Screen · voice · vibration<br/>Call Rahul · Report on 1930"]
```

- **Rules decide; the model only explains.** "Scam" always comes from hard proof: a lookalike bank sender, a KYC link, an OTP request, a QR that pays instead of receiving.
- **Warnings never shout on their own.** The word "today" alone flags nothing. It only counts next to another sign.
- **"No scam signs found"**, never "safe". Satark doesn't promise what it can't check.

## 🛠️ Round 2: the Android app (16 to 20 Dec)

```mermaid
flowchart TB
    subgraph Phone["📱 Everything inside the phone · airplane mode works"]
      direction LR
      I1["Share sheet"] & I2["Quick Settings tile"] & I3["Incoming SMS alert"] --> R["Read<br/>ML Kit OCR · ML Kit barcode<br/>whisper.cpp"]
      R --> K["Rules engine<br/>(this engine, in Kotlin)"]
      K --> L["Gemma 3 1B (4-bit)<br/>MediaPipe LLM Inference"]
      L --> O["Verdict screen · TTS · haptics<br/>Call trusted person · Room history"]
    end
```

| Day | Tanisha | Manas |
|---|---|---|
| 16 Dec | Kotlin + Compose shell, permissions, share sheet | Gemma 3 1B running in MediaPipe, tokens/s benchmark |
| 17 Dec | Port the rules engine and these 28 tests to Kotlin | Explanation prompts, Hindi and Odia output |
| 18 Dec | QR scanning (CameraX + ML Kit), screenshot OCR | whisper.cpp on Android, "Say it" |
| 19 Dec | Trusted-person call, SMS alerts, Room history | Battery, heat and latency profiling; 200-message test set |
| 20 Dec | Demo video, APK release, README | |

**Done means:** the APK installs, all four ways in work in airplane mode, and we publish measured time to verdict, tokens/s, battery and temperature.

## 📂 Files

```
web/index.html      page + phone frame (the app fills the screen on phones)
web/app.js          screens: home, scan, say, screenshot, checking, verdict, call, family, report
web/engine.js       rules engine + UPI decoder
web/strings.js      every sentence, in EN / HI / OD, plus the sample messages
tests/              28-message engine test
```

All samples are synthetic, written from public scam advisories. In a real emergency, call the cyber-crime helpline **1930** or report at cybercrime.gov.in.

MIT licence. Fonts: Tiro Devanagari Hindi, Mukta, Noto Sans Oriya (SIL OFL). Icons: Phosphor (MIT). QR decoding: jsQR (Apache 2.0).
