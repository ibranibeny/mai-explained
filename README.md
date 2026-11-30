# MAI, explained from zero

An animated, click-through learning deck about **Microsoft AI (MAI)** models — **MAI-Voice**, **MAI-Thinking**, **MAI-Transcribe**, **MAI-Image** and **MAI-Code** — from zero knowledge to architecture, configuration, production limits and cost.

**Live deck:** https://ibranibeny.github.io/mai-explained/

## What's inside (47 slides, 7 chapters)

| Chapter | Stage | Topics |
|---|---|---|
| 1 · What is MAI? | Understand | What a model is, who Microsoft AI is, the MAI family, where you meet it, 10 key words |
| 2 · MAI-Voice | Understand → Use | Text-to-speech, MAI-Voice-2.1 vs 2.1-Flash, voice names (incl. Indonesian), SSML styles with real audio, consent-based voice cloning, three ways to try it |
| 3 · MAI-Thinking | Understand → Build | Reasoning models, MAI-Thinking-1 at a glance, Mixture of Experts, how it was built, benchmarks, deploy and call, agents, nine gotchas |
| 4 · Architecture | Build | Azure building blocks, a live voice agent, design choices, a batch narration pipeline, security and preview limits |
| 5 · Cost | Use → Build | Three meters, list prices, three Contoso examples, live calculator (USD / IDR), eight cost levers |
| 6 · Demo: configure MAI | Use | Click-through simulations: Foundry project and keyless access, MAI-Voice, MAI-Transcribe-2, MAI-Thinking-1, MAI-Image, MAI-Code |
| 7 · Next steps | All | A 60-minute starter path, recap, sources and honesty notes |

## Present it

| Key | Action |
|---|---|
| → / Space / click | Next animation or slide |
| **P** | Play / stop the narration (MAI-Voice) |
| **L** | Switch the narration between **Bahasa Indonesia** and **English** |
| C | Narration captions on / off |
| N / O / F / ? | Speaker notes / overview / full screen / help |

The narration is a **synthetic voice** generated with **MAI-Voice-2.1** through Azure Speech in Microsoft Foundry, in two languages with the same persona: `id-ID-Grant` and `en-US-Grant` (style `educational`). Each click step has its own clip, so the deck presents itself and advances when a clip ends; captions show the script. The SSML slide and the demos also play real MAI-Voice samples.

## How the audio is made (keyless)

`.github/workflows/narrate.yml` runs `tools/narrate.py`, which reads `narration/clips.json`, calls MAI-Voice and commits the MP3 files to `audio/`. Sign-in uses **GitHub OIDC → Microsoft Entra ID workload identity federation**: no keys or secrets are stored anywhere.

One-time set-up:

1. In **Azure Cloud Shell** (Bash), signed in to the tenant that owns your Foundry resource:
   `curl -fsSL https://raw.githubusercontent.com/ibranibeny/mai-explained/main/tools/setup-azure.sh | bash`
   It creates a user-assigned managed identity, federated credentials for this repo's `main` branch (both the name-based and the ID-based subject GitHub can send) and the **Cognitive Services Speech User** role on the Foundry resource only, then prints a JSON value.
2. Save that value as the repository variable **`MAI_SPEECH`** (Settings → Secrets and variables → Actions → Variables).
3. Run the **Narrate with MAI-Voice** workflow. Later edits to `narration/` re-run it automatically; unchanged clips are skipped.

At list prices both narration tracks plus the samples are about 109,000 billable characters — roughly **US$2.40** for a full regeneration; unchanged clips are never re-generated.

## Sources

Every fact traces to Microsoft AI announcements, Microsoft Learn, the official MAI-Code repository and the Azure pricing pages (checked November 2026); the last slide lists them. Most MAI APIs are **public preview** — names, limits and prices can change. Demo screens are simplified simulations. Contoso is a fictional company.
