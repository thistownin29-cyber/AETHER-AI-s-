# AETHER AI — Engineering Roadmap

This roadmap describes the intended product direction. A feature is not considered complete until its backend behavior, permissions, error handling, accessibility, and automated tests are in place.

## Product principles

- AETHER keeps its own identity while using a familiar, high-quality AI workspace layout.
- Private by default: provider credentials are encrypted; integrations require explicit user authorization.
- No arbitrary third-party code executes inside the main application process.
- Plugins declare their permissions, data access, network destinations, and actions before a user enables them.
- Every external action is attributable, revocable, and logged.
- Provider availability and cost are disclosed; AETHER does not bypass provider billing or limits.

## Delivery phases

### 1. Reliability and security foundation
- Fix chat persistence on provider failures and preserve retryable drafts.
- Add UI-to-DOM contract checks and expand API integration tests.
- Verify session rotation, logout, ownership checks, rate limits, request validation, and credential encryption.
- Add health/readiness checks, structured logs, database migration tracking, and backup/restore drills.
- Run browser-based smoke tests against a staging deployment before production promotion.

### 2. Core AI workspace
- Conversation search, rename, archive, pin, export, and reliable history loading.
- Streaming responses, stop generation, retry, edit/resend, copy, and message feedback.
- Provider/model discovery from each user's connected account rather than hard-coded assumptions.
- Per-user model preferences, fallback rules, usage visibility, and cost controls.
- File/image input and multimodal response support with clear limits.

### 3. Personalization
- Themes, accent colors, typography, density, sidebar width, and configurable navigation.
- Custom assistant profiles with instructions, default models, response styles, and per-workspace settings.
- Keyboard shortcuts, accessibility preferences, and mobile/desktop layout presets.
- Settings sync across devices, with safe defaults and reset controls.

### 4. Plugin platform
- A versioned plugin manifest with identity, publisher, version, compatibility, permissions, actions, and lifecycle hooks.
- A catalog with install, configure, enable/disable, update, uninstall, and permission review.
- Per-user OAuth/API credential vault; secrets never returned to the browser.
- Least-privilege scopes, per-action approval for sensitive operations, audit events, revocation, and uninstall cleanup.
- Sandboxed execution in isolated workers with timeouts, quotas, egress restrictions, and signed packages.
- Initial integrations selected by product priority (for example Google Drive, Gmail, Calendar, Slack, Notion, GitHub, and web search).

### 5. JARVIS and automation
- Reliable queue-backed workers instead of relying on a web process timer.
- Explicit per-channel consent, verification, quiet hours, call limits, cancellation, and delivery receipts.
- User-authored automations with preview, approval, pause, and audit history.
- No calls, messages, monitoring, or external changes without explicit authorization.

### 6. Quantitative research and finance integrations\n- Upgrade the local finance lab into a tested market-data workspace with source timestamps, provider attribution, stale-data warnings and normalized instruments.\n- Add robust event-driven backtesting, walk-forward validation, benchmark comparisons, parameter-sensitivity checks, drawdown and exposure analytics.\n- Add portfolio-level paper accounting, fees, slippage, funding, dividends, borrow costs, corporate actions and exportable audit trails.\n- Add sports-odds ingestion only through authorized providers; normalize markets and outcomes, calculate overround, and preserve source timestamps.\n- Any broker or sportsbook execution remains a separate opt-in integration with least-privilege scopes, paper-first testing, per-action approval, risk limits, audit trails and a global kill switch.\n\n## 7. Operations and release quality
- Automated unit, integration, security, accessibility, and browser end-to-end tests.
- Staging environment and migration gates before production deploys.
- Dependency lockfile, vulnerability scanning, error monitoring, metrics, and rollback procedure.
- Documented incident response, data export/deletion, and privacy controls.

## Definition of done

A release is complete only when CI passes, database migrations are applied, the deployed health endpoint is healthy, browser smoke tests pass on desktop and mobile, core flows are verified with test accounts, and no unresolved critical/high-severity issue remains. A Render deployment marked live alone is not sufficient.
