# Company Calls: Local Prototype and Rollout Plan

## Status and scope

This is a **local, mocked prototype**, not a live phone service. It does not place or receive calls, contact a model provider, store a real caller, apply a database migration, configure a telephony account, or change production settings.

Files in this prototype:

- `src/company-calls.js`: provider-neutral call orchestration with injected adapters.
- `scripts/company-calls-demo.mjs`: deterministic mock scenarios.
- `test/company-calls.test.js`: focused orchestration and safety tests.

The prototype is deliberately not imported by `src/server.js`. There are no new public call webhooks or production routes.

## What each technology can contribute

| Technology | Appropriate role | Do not assume |
|---|---|---|
| Nemotron 3 Ultra | Optional reasoning model behind the conversation through a configured inference endpoint. A smaller or faster model may be better for real-time call latency. | It is available only as an explicit AETHER Core model selection after live catalog verification; it is not an Auto fallback or a customer-call requirement. |
| Adnyeus | Optional text-only local bridge for conversation, plus approval, review, audit, and rollback patterns for back-office actions. | It does not control files, desktop tools, MCP, or other devices and is not a 24/7 company phone service; the bridge requires a same-host deployment or private tunnel. |
| ARTEX | A separate, explicitly authorized security-testing project only. | It must not be placed in the customer-call, sales, support, or caller-data path. |
| AETHER JARVIS | Existing consent, quiet-hour, rate-limit, encrypted-destination, and optional Twilio outbound-call foundation. | It is not currently an inbound real-time call system and has no production end-to-end call verification. |

See [External AI integration boundaries](EXTERNAL-AI-INTEGRATION.md) for the implemented Nemotron path, the Adnyeus text-only bridge, and the ARTEX security boundary.

## Prototype behavior

The local service supports:

- AI identification at call start.
- FAQ responses while keeping the call active.
- Callback requests, with future-date validation and an injected scheduler.
- Triage and explicit human-request escalation.
- Deterministic escalation for sensitive requests, transactional actions, and emergency language.
- Warm transfer when an injected human is available.
- Queue fallback when no warm-transfer target is available.
- Explicit voicemail handoff.
- Route capabilities that prevent the JARVIS outbound route from being used as an inbound route.

The service keeps transcripts only in memory for the mock conversation. Public call snapshots contain status and sanitized events, not the raw transcript. Production retention and transcription require a separate privacy review.

## Proposed production architecture

```text
Company-owned phone number
        |
        v
Managed voice provider OR Twilio inbound webhook
        |
        v
Real-time audio adapter
        |
        v
Speech-to-text -> deterministic policy gate -> language model -> text-to-speech
        |
        +--> FAQ answer
        +--> callback task
        +--> approval-required action
        +--> warm human transfer
        +--> queue / answering service
        +--> voicemail
```

The policy gate must run independently of the model. Model output is untrusted and must not be allowed to bypass human approval, tenant isolation, or safety rules.

### Route options

| Route | Purpose | Current prototype status |
|---|---|---|
| `managed` | A managed voice-agent/CCaaS provider handles telephony and real-time audio; AETHER can provide business logic and integrations. | Mocked; fastest route for a pilot. |
| `twilio_custom` | Twilio inbound webhook and real-time audio streaming with custom STT, model, and TTS adapters. | Mocked; requires substantially more implementation and security work. |
| `jarvis_outbound` | Existing approved outbound JARVIS calls and future approved callbacks. | Existing foundation only; it cannot answer inbound calls and is not real-time in the current implementation. |

A managed provider is the lower-risk first pilot. A custom Twilio deployment should follow only if the company needs control that the managed provider does not offer.

## Human handoff flow

1. The caller explicitly requests a human, or policy requires escalation.
2. The service looks up an available human for the company and department.
3. If available, it requests a **warm transfer** on the existing call.
4. If nobody is available, it falls back to the configured queue or voicemail.
5. The human receives a short reason and summary. The prototype does not automatically send the full transcript.
6. If the company has no staffed queue or answering service, the call must go to voicemail or a scheduled callback. Software cannot create a human agent.

A warm transfer keeps the caller on the same call. It is different from placing a new outbound call to the caller or employee.

## Multi-company requirements

Before onboarding more than one company, add:

- A tenant/company identifier on every configuration, call, callback, and audit record.
- Separate company phone numbers, business rules, knowledge sources, human directories, and provider credentials.
- Tenant-scoped authorization checks on every route and adapter call.
- Per-tenant rate limits, spending caps, quiet hours, and escalation policies.
- Encryption and access controls for phone numbers, recordings, transcripts, and credentials.
- Retention, deletion, and audit policies that are reviewed for each jurisdiction.

Do not put one company's caller data or knowledge base into another company's model context.

## Safety, privacy, and compliance gates

- Identify the assistant as AI and never impersonate a human or spoof caller ID.
- Obtain applicable calling, recording, and transcription consent; requirements vary by jurisdiction.
- Do not represent the service as an emergency service. Emergency language must direct the caller to the appropriate local emergency service and offer human escalation.
- Require identity verification and human approval for refunds, purchases, account changes, disclosures, and other sensitive actions.
- Validate provider webhook signatures and replay protection before trusting call events.
- Apply rate limits, spending caps, bounded retries, and idempotency to paid telephony actions.
- Minimize call content in logs and notifications. Do not store credentials in source code, browser code, chat, or prototype output.
- Have the company owner review applicable calling and recording laws before launch.

## Existing JARVIS review

Implemented in the current repository:

- Per-user preferences and channel consent.
- Encrypted verified destinations, quiet hours, and call-frequency limits.
- Optional Twilio Verify and Programmable Voice outbound test calls.
- Scheduled briefing jobs with consent checks and delivery records.

Missing for company inbound calls:

- Inbound provider webhooks and signature/replay verification.
- Real-time audio streaming, STT, and TTS pipeline.
- Company/tenant configuration and isolation.
- Human availability directory, warm transfer, queue, and voicemail adapters.
- Callback scheduling for inbound callers.
- Production end-to-end call testing and monitoring.

The existing scheduler should remain disabled unless its owner separately authorizes and tests it. No Twilio credentials are needed for the local prototype.

## Phased rollout

1. **Local prototype:** complete with mock adapters and tests.
2. **Requirements and authorization:** select one company, define approved intents, human schedules, data retention, and calling/recording disclosures.
3. **Provider sandbox:** use a provider test environment and an owner-approved test number. No production number or credential is needed in chat.
4. **Managed pilot:** run one company with FAQ, callback, warm transfer, queue fallback, and voicemail scenarios.
5. **Custom Twilio pilot:** implement only if the managed route cannot meet the requirements; complete webhook, audio, security, and failover tests first.
6. **Multi-company rollout:** repeat tenant isolation, cost, privacy, and real-call tests for each company before enabling it.

## Run locally

```sh
node --test test/company-calls.test.js
node scripts/company-calls-demo.mjs
```

The demo prints mock events only. It does not make network requests or place calls.
