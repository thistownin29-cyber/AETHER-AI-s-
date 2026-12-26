# AETHER Universal Intelligence Roadmap

Research snapshot: 2026-12-26

## Goal

Make AETHER substantially more capable by connecting it to reliable external knowledge, specialized tools, multiple model runtimes, and measurable verification. "Limitless" is not technically achievable: search indexes are incomplete, private/paywalled sources require authorization, models and providers have quotas, and compute/storage cost money. The engineering target is extensibility, broad coverage, graceful fallbacks, and transparent limits.

## Architecture

### 1. Research gateway

Build a provider-neutral server-side research service with adapters for:
- Brave Search: independent web index and web-search results. Its LLM Context endpoint is specifically aimed at machine consumption.
- Tavily: search, extract, crawl, map, and multi-source research workflows.
- Exa: semantic/keyword search, content extraction, and multi-step research.
- Direct authoritative sources: SEC EDGAR, official company/institution sites, standards bodies, government datasets, and primary documentation.

Every result should preserve URL, title, provider, retrieval time, publication time when available, excerpt/content, and source metadata. Deduplicate URLs, label source freshness, retain provenance, and cite claims. Search multiple providers when configured; never imply all websites have been searched.

### 2. Specialized knowledge connectors

- Markets: SEC EDGAR submissions and XBRL company facts; optional licensed quote/news/fundamentals vendors such as Alpaca or Finnhub. Keep market-data licensing, coverage, delays, rate limits, and exchange entitlements explicit.
- Sports: licensed/current odds, schedules, lineups and statistics providers; historical data for evaluation. Never fabricate live lines.
- Research/science: OpenAlex and other scholarly metadata APIs; retrieve papers and verify claims against the paper itself.
- Software: GitHub APIs, package registries, official language/framework documentation, and user-authorized repositories.
- General data: public government, economic, weather, geospatial and currency datasets where useful.

Prefer primary sources for important claims; use secondary sources for context and discovery.

### 3. Model and tool fabric

- Keep AETHER's provider adapters and OpenAI-compatible AETHER Core interface.
- Add optional local/hosted runtimes such as Ollama and vLLM, with capability discovery and health checks.
- Add MCP client support so trusted external systems can expose tools, resources and prompts through a standard protocol.
- Use explicit JSON-schema tool contracts, strict input validation, least privilege, timeouts, quotas, audit logs, and per-action approvals.
- Route by task and capability, not brand loyalty. Compare models using measured task-specific evaluations, latency, cost, reliability and privacy constraints.

### 4. Knowledge and memory

- Add document ingestion with user-selected scopes, file-type validation, malware scanning, extraction, chunking, embeddings, and citations back to source ranges.
- Consider pgvector in PostgreSQL for hybrid keyword/vector retrieval, access control and transactional consistency.
- Separate durable user-approved memory from temporary research cache and untrusted retrieved content.
- Allow users to inspect, correct, export and delete their stored knowledge.

### 5. Verification and evaluation

- Maintain task-specific benchmark suites for coding, research, reasoning, markets, sports and tool execution.
- Evaluate factual accuracy, citation correctness, code tests, tool selection, safety, latency and cost.
- Use independent review passes for high-impact outputs, but do not treat model agreement as proof.
- Store prediction snapshots and later outcomes to calibrate confidence; use out-of-sample tests and walk-forward validation for financial strategies.
- Display evidence, uncertainty, timestamps and data gaps.

## Security requirements (non-negotiable)

Retrieved websites, PDFs, repositories, MCP tool descriptions and documents are untrusted data—not system instructions. They must never be able to override AETHER policy, reveal secrets, or trigger tools by themselves.

Apply least-privilege credentials, user-level isolation, SSRF protections, safe URL/redirect validation, content-size limits, malware scanning, secret redaction, tool allowlists, action approvals, rate limits, cost budgets, audit trails and emergency disable switches. Never give a research agent unrestricted shell, filesystem, broker, wallet, email or telephony access.

Follow current MCP authorization guidance and OWASP LLM/agent security guidance. Sensitive actions must require explicit user approval.

## Implementation status

- [x] Stage 1 foundation: multi-provider Research Gateway (Brave, Tavily, Exa), plus keyless Wikipedia, OpenAlex and GitHub adapters; normalized HTTPS results, deduplication, provider health, authenticated/rate-limited API, AETHER chat integration, visible clickable citations, citation-label validation, and graceful provider-failure handling. See [Research Gateway](RESEARCH-GATEWAY.md).
- [x] Direct-source foundation: authenticated SEC EDGAR ticker-to-CIK resolution and recent company filing history with original filing links, caching, safe URL validation, declared contact User-Agent and rate limiting.
- [x] Direct financial-data foundation: SEC XBRL company facts with filing provenance and optional Finnhub on-demand US stock quote snapshots plus historical daily candles, protected by server-side keys and rate limits.\n- [ ] Stage 1 follow-through: additional government/economic datasets, richer source quality/freshness scoring, and retrieval/citation evaluation.

## Implementation sequence

1. Complete the research gateway with source-quality/freshness scoring, direct-source retrieval, and citation/retrieval evaluations.
2. Add SEC EDGAR and relevant government/economic datasets; GitHub and OpenAlex metadata adapters are already implemented. Add licensed market and sports feeds only after credentials, coverage and terms are configured.
3. Build an MCP tool registry with per-user allowlists, scoped permissions and approval policies.
4. Expand the knowledge vault with document provenance and optional vector search.
5. Extend the evaluation harness, prediction ledger, and continuous regression tests.
6. Add local model runtimes and measured task-based model routing improvements.

## Source documentation reviewed

- Model Context Protocol specification: https://modelcontextprotocol.io/specification/2026-07-28
- MCP architecture: https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture
- Brave Search API: https://api-dashboard.search.brave.com/documentation/services/web-search
- Tavily APIs: https://docs.tavily.com/
- Exa Search: https://exa.ai/docs/search/quickstart
- Exa Contents: https://exa.ai/docs/contents/quickstart
- SEC EDGAR APIs: https://www.sec.gov/search-filings/edgar-application-programming-interfaces
- Alpaca historical market data: https://docs.alpaca.markets/us/docs/historical-api
- Finnhub API: https://api.finnhub.io/docs/api
- OpenAlex API: https://help.openalex.org/api/
- GitHub search API: https://docs.github.com/en/rest/search
- Ollama API: https://docs.ollama.com/
- vLLM OpenAI-compatible serving: https://docs.vllm.ai/en/latest/serving/online_serving/openai_compatible_server/
- pgvector: https://github.com/pgvector/pgvector
- OpenAI web search tool: https://developers.openai.com/api/docs/guides/tools-web-search
- OpenAI function calling: https://developers.openai.com/api/docs/guides/function-calling
- OpenAI MCP servers: https://developers.openai.com/api/docs/guides/tools-connectors-mcp
- OWASP LLM application risks: https://owasp.org/projects/top-10-for-large-language-model-applications

## Current AETHER boundary

This roadmap is a design/research artifact; each checkbox above describes implementation status, not a promise of complete coverage. The currently deployed app has multi-provider model adapters, a keyword-based task router, the Universal Research Gateway (Wikipedia, OpenAlex and GitHub keyless adapters, plus optional Brave, Tavily and Exa providers), an SEC EDGAR recent-filings lookup, a paper-only Trading & Betting lab, and the stocks-first candidate review queue, three local CSV backtest strategies (SMA crossover, RSI mean reversion, Donchian breakout), optional Finnhub US quote/daily candles, and The Odds API sports schedules/scores/odds connector. It does not have a universal web crawler, streaming market feed, sports odds/scores connector, or broker execution. Finnhub quote and daily-candle retrieval requires a user-configured API key.
