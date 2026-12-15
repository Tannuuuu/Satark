<div align="center">

# Satark · सतर्क

### A trusted second opinion, in the ten seconds before you pay.

**Team Sheeshmahal** · Tanisha Choudhary (lead) · Manas Ranjan
iQOO Builders Cup, India Edition · FinTech &amp; Commerce

</div>

A scary SMS, a "scan to receive money" QR, or a caller claiming to be the police brings panic, then doubt. Satark answers the doubt in plain words: **is this a scam, why, and what to do next**. Next steps include calling your son, reporting on 1930 and blocking the sender. Satark runs entirely on the phone.

## What's in this repo

| Folder | What it is | Status |
|---|---|---|
| [`web/`](web/) | Round 1 interactive prototype. The real rules engine and UPI decoder run in the page. | ✅ Live |
| `android/` | The Kotlin app: share sheet, QR scanning, OCR, voice and on-device LLM | 🛠️ Round 2 (16 to 20 Dec) |

## Try the prototype

Open `web/index.html` in a browser (no build step), or use the live link. Pick a sample scam or paste your own SMS or `upi://` link.

```
engine.js    rules engine + UPI decoder: decides Scam / Be careful / Looks safe
strings.js   every sentence, written by us in English, Hindi and Odia
app.js       the phone UI: home, scan, say it, verdict, family alert, report
```

## How a check works

```mermaid
flowchart LR
    A["SMS · screenshot · QR · voice"] --> B["Read<br/>OCR · speech · UPI parser"]
    B --> C["Rules<br/>hard proof vs warnings"]
    C --> D["On-device LLM<br/>adds context (app)"]
    D --> E["Verdict<br/>1 sentence · 3 reasons · next step"]
    E --> F["Screen · voice · vibration · family alert"]
```

- **Rules decide, the model explains.** A "Scam" verdict always comes from hard evidence, such as a lookalike bank sender, a KYC link, an OTP request, or a QR that pays instead of receiving. When Satark is unsure, it says "Be careful", never "Looks safe".
- **Every sentence is written by humans** in all three languages. The model never invents the warning text.
- **Nothing leaves the phone.** There is no backend.

## Stack (Android app, Round 2)

Kotlin · Jetpack Compose · ML Kit (text recognition, barcode) · CameraX · MediaPipe LLM Inference (Gemma 3 1B, 4-bit) · whisper.cpp (Android SpeechRecognizer as fallback) · Android TTS · Room. No server.

## Data

All samples are synthetic, written from public scam advisories. In a real emergency, call the cyber-crime helpline **1930** or report at cybercrime.gov.in.
