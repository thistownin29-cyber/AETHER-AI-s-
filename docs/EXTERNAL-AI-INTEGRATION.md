# External AI integration boundaries

Status: opt-in compatibility work, not production authorization. No live Nemotron endpoint, Adnyeus text bridge, or ARTEX security scan was run during this change.

## Nemotron — implemented through AETHER Core

AETHER already has an OpenAI-compatible inference client for model catalogs and chat completions. Nemotron is exposed as an **explicit model selection** on that same server-managed path; it is not a second API key flow and is never an automatic fallback.

1. Run a Nemotron checkpoint behind an endpoint that supports `GET /v1/models` and `POST /v1/chat/completions` (or the equivalent configured catalog/chat URLs).
2. Set `AETHER_MODEL_BASE_URL` on the AETHER server. Use HTTPS for a remote host; HTTP is restricted to loopback by the existing configuration validation.
3. Optionally set `AETHER_NEMOTRON_MODEL_NAME` to the exact model ID returned by that catalog. If it is blank, the user must choose a model from the live Nemotron catalog.
4. Select **Nemotron · AETHER Core** in Chat, Labs, or saved provider preferences.

The Nemotron catalog filters out unrelated AETHER Core defaults and shows only Nemotron-identified entries, or the exact configured Nemotron ID. A missing model is an error rather than a silent substitution. `Auto` continues to use AETHER Core only. Nemotron requests use the existing chat validation, usage reservation, cost-rate mapping, and response handling.

Verify the checkpoint's license, hardware requirements, context limits, and endpoint compatibility before deployment. The large Nemotron models should not be assumed to run on ordinary consumer hardware.

## Adnyeus — implemented text-only local bridge

The official Adnyeus documentation describes a local text bridge at `127.0.0.1:17843/v1`. AETHER implements that documented API as an explicit **Adnyeus · local text bridge** provider. It does not integrate Adnyeus's desktop agent, files, Waypoint, MCP servers, or other device control.

Start the Adnyeus bridge yourself through its Settings → Integrations flow and create a key there. Keep that key in the AETHER server environment; do not paste it into chat or commit it. Then set:

```dotenv
ADNYEUS_SITE_URL=http://127.0.0.1:17843/v1
ADNYEUS_SITE_KEY=
```

AETHER uses `GET /v1/models` for the catalog/status check and `POST /v1/chat/completions` for generation. The request uses the fixed model name `adnyeus`, a server-held bearer key, at most 12 user/assistant messages, at most 3,000 bytes of text, and 1–512 output tokens. AETHER removes system/context messages before forwarding, does not send temperature, streaming, tools, or other unsupported fields, serializes calls in its process, and applies a 12-requests-per-minute account limit. Upstream authentication, rate-limit, busy, timeout, and malformed-response errors are mapped to safe AETHER errors.

`ADNYEUS_OLLAMA_URL` is optional and is only a read-only Ollama diagnostic; it is not required for the text bridge. A hosted AETHER server cannot reach your laptop through `127.0.0.1`. Use a same-host deployment or a private server-to-server tunnel; do not expose the local bridge publicly. Review the Adnyeus license before deployment. Desktop approval/review workflows remain separate from AETHER chat.

## ARTEX — deliberately excluded from general AI

ARTEX is described publicly as an autonomous penetration-testing platform, not a general text model or customer-service dependency. AETHER therefore rejects `artex` as a general provider and does not add scanning, exploitation, or customer-call actions.

Any future ARTEX use must be a separate, explicitly authorized security project with a defined owner, written scope and authorization, isolated infrastructure, and a defensive review process. It must remain outside general chat, company-call handling, and JARVIS outbound calls.

## Company calls and JARVIS

The company-call prototype remains mock-only and separate from JARVIS outbound calls. This integration does not add inbound call-center routes, real telephony, STT/LLM/TTS calls, or production authorization.

## Focused verification

```bash
node --test test/nemotron-provider.test.js test/adnyeus-provider.test.js test/external-ai.test.js
npm run check
```

The tests use mocked HTTP responses. They verify request routing and safety boundaries, not live provider availability or authenticated production persistence.
