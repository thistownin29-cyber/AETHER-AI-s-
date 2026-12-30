# AETHER JARVIS MODE

## Product goal

AETHER JARVIS MODE is an opt-in proactive assistant that can deliver user-approved briefings, reminders, and alerts through app notifications, email/SMS (when configured), and real outbound voice calls. It must be customizable per account and disabled by default.

This document tracks implementation. Preferences and channel consent are present. Scheduled in-app briefings and optional Twilio Verify/Programmable Voice calling are implemented behind configuration and explicit consent; push, email, and SMS delivery remain unimplemented.

## Personalization

Store preferences per user, not globally:

- Assistant display name and personality preset (professional, friendly, concise, humorous, futuristic, or custom).
- Voice provider, voice ID, language, locale/accent, speaking rate, and tone where supported.
- Preferred channels: in-app, push, email, SMS, and voice call; each channel has its own explicit opt-in.
- Phone number in E.164 format, verification status, and consent timestamp/source.
- Local timezone, allowed calling days and time windows, quiet hours, and maximum calls per day/week.
- Briefing schedule and content categories; alert severity thresholds and digest preferences.
- Per-integration permissions and monitored resources, with revoke controls.
- Data retention and personalization controls.

Use safe defaults: all outbound channels off, no phone number required, no monitoring until the user connects and authorizes a source, and quiet hours enabled by default.

## User experience

1. User opens JARVIS settings and chooses personality, voice, language, and channels.
2. To enable phone calls, user enters their own number, verifies it with a one-time code, reviews the calling disclosure, and explicitly enables calls.
3. User chooses a schedule, quiet hours, frequency cap, and the categories AETHER may report.
4. A preview call/message is offered before recurring delivery is enabled.
5. A persistent pause/disable control and a simple STOP/unsubscribe path are available. Revoking consent immediately suppresses future jobs.

## Delivery architecture

- A scheduler creates due notification jobs using each user's timezone and preferences.
- A queue worker checks current consent, verified destination, quiet hours, frequency caps, permissions, and deduplication immediately before sending.
- A channel adapter dispatches through a configured provider. Keep the voice/SMS vendor behind an adapter so providers can be changed.
- Voice calls use text-to-speech or a supported realtime voice service; call scripts identify AETHER as an AI assistant and state why it is calling.
- Provider webhooks are signature-verified. Delivery state, provider IDs, timestamps, and failures are recorded without storing unnecessary call content.
- Retry only transient failures with bounded backoff and idempotency keys. Never retry after opt-out, revoked consent, or invalid destination.
- App notifications remain available without a phone provider. Voice calls require a separately configured telephony/voice provider account, credentials stored as server-side secrets, and applicable regional availability.

## Suggested data model

Add migrations (do not edit the initial schema in place) for:

- assistant_preferences: one row per user with personality, voice, locale, timezone, schedule, quiet hours, and frequency limits.
- notification_channel_consents: user, channel, destination, verified flag, consent status, consent timestamp, revoked timestamp, and audit metadata.
- notification_jobs: user, category, channel, scheduled time, status, idempotency key, and minimal payload/reference.
- notification_delivery_events: job, provider, provider message/call ID, status, timestamps, and sanitized error code.
- integration_permissions: user, integration/resource scope, granted permissions, granted/revoked timestamps.

Use foreign keys to the existing user table, indexes for due jobs and user history, and ownership checks on every route. Encrypt phone numbers and other sensitive destinations at rest; never return provider credentials to the browser.

## API surface to implement

- GET /api/jarvis/preferences
- PUT /api/jarvis/preferences
- GET /api/jarvis/consents
- POST /api/jarvis/phone/verification
- POST /api/jarvis/phone/verification/confirm
- POST /api/jarvis/consents
- DELETE /api/jarvis/consents/:channel
- POST /api/jarvis/preview
- GET /api/jarvis/deliveries

Every endpoint must require authentication. Validate enums, limits, timezone identifiers, phone format, and ownership. Consent changes and delivery actions must be audited.

## Safety, privacy, and compliance requirements

- Disabled by default. Never call or message a user without channel-specific, informed, recorded consent.
- Verify control of a phone number before enabling calls.
- Respect quiet hours, local law, carrier rules, provider policies, and applicable consent/telemarketing requirements in the user's jurisdiction. Do not assume one country's rules apply globally.
- Identify the caller as an AI assistant; do not impersonate a human or spoof caller ID.
- Provide opt-out in settings and a supported STOP/voice opt-out flow; process opt-outs promptly and suppress queued jobs.
- Apply strict per-user and global rate limits, spending caps, and abuse detection. "Unlimited chat" must not mean unlimited paid phone calls.
- Do not place emergency calls or represent the assistant as an emergency service.
- Do not record calls by default. If recording/transcription is later added, require separate disclosure and consent and define retention/deletion controls.
- Minimize content in notifications; avoid exposing sensitive information on lock screens.
- Require explicit, scoped authorization for every connected data source. Provide revoke and disconnect controls.
- Protect webhook endpoints with provider signature validation, replay protection, and secret rotation.

## Rollout sequence

1. Build preference and consent settings UI plus database migrations.
2. Implement in-app scheduled briefings/reminders first; test timezone and quiet-hour behavior.
3. Add a provider-neutral outbound telephony adapter and verification flow.
4. Twilio Verify and Programmable Voice adapters are implemented behind optional server-side configuration. Enable them only after the owner provisions a Twilio account, configures its Verify service and voice-enabled caller ID, reviews destination-country pricing and compliance, and tests with an authorized number.
5. Add voice previews, delivery history, opt-out handling, monitoring, and cost controls.
6. Run end-to-end tests with verified test numbers before enabling production calls.

## Implementation status

Implemented in the repository:
- Per-user preferences API and responsive settings UI for assistant name, personality, voice preferences, locale, speaking rate, timezone, briefing preferences, quiet hours, call frequency caps, and update categories.
- Per-channel consent records, safe defaults, in-app consent enable/disable, and cancellation of pending jobs when consent is revoked.
- Optional Twilio Verify phone-number verification, encrypted E.164 destination storage, explicit voice-call consent, quiet-hour and frequency checks, a user-initiated test call using Twilio Programmable Voice, and a private recent-delivery history endpoint/UI. All Twilio credentials are server-side environment secrets.
- Database migration `db/jarvis-schema.sql` for preferences, consent, notification jobs, and delivery-event records.
- Scheduled daily briefings to the opted-in in-app activity feed and (when Twilio is configured) verified voice numbers. Briefings use recent AETHER conversation history and the user’s selected categories/personality; jobs are deduplicated and processed with database row locking.

Still not implemented or activated:
- Push/email delivery adapters and SMS notification delivery beyond phone verification.
- Provider status webhooks and end-to-end production call testing. Scheduled in-app briefings require in-app consent, an enabled schedule, and a configured, reachable AETHER Core model (Auto select; external providers are not used automatically). Scheduled phone briefings additionally require Twilio configuration and an enabled, verified voice channel. Neither has been end-to-end tested in production.
- Integration monitoring and production end-to-end tests.

Do not advertise external notifications or calls as available until configured and tested end to end. Apply `db/jarvis-schema.sql` after the two existing schema files before using these routes.


### Twilio environment configuration

Set these server-side variables in the hosting platform only (never in browser code or Git). Apply all three SQL schemas first, then set `JARVIS_SCHEDULER_ENABLED=true` to start scheduled jobs:
- `TWILIO_ACCOUNT_SID`
- `TWILIO_API_KEY_SID` (create a scoped API key in Twilio Console)
- `TWILIO_API_KEY_SECRET`
- `TWILIO_VERIFY_SERVICE_SID`
- `TWILIO_CALLER_ID` (E.164 voice-enabled Twilio number)

The existing `CREDENTIAL_ENCRYPTION_KEY` is also required to encrypt verified phone destinations. Apply the JARVIS migration after the two original SQL schemas. A user must request an SMS verification code, confirm it, explicitly enable voice-call consent, and manually request a test call. Scheduled in-app and voice briefings run from the application worker every 30 seconds when configured and opted in. They summarize recent AETHER conversations using the configured AETHER Core model (Auto select); they do not yet include external calendar, news, or weather integrations. Production end-to-end testing is still required. Calls are subject to provider charges and regional restrictions.
