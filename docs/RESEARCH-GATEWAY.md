# Universal Research Gateway

## Status

The first production-oriented research gateway is implemented in AETHER. It is available from the AETHER Intelligence workspace and is automatically invoked for explicit source-oriented/current-information requests in chat when at least one provider key is configured.

## Direct financial data sources

- SEC EDGAR submissions and XBRL company facts are available through authenticated AETHER endpoints, using a declared `SEC_USER_AGENT` contact identity. See [Finance Lab](FINANCE-LAB.md).
- Finnhub is an optional market-data adapter for US stock quote snapshots and historical daily candles. Configure `FINNHUB_API_KEY` server-side; keys never go to the browser. This is request-driven data, not a streaming market terminal.

## Direct financial data source\n\nA separate authenticated endpoint exposes recent SEC EDGAR filings by US ticker in the Trading & Betting workspace:\n\n- `GET /api/finance/sec/status` reports whether the SEC contact User-Agent is configured.\n- `GET /api/finance/sec/:symbol` resolves the ticker using the SEC company directory and returns recent filing metadata with links to the original SEC filing documents.\n- Set `SEC_USER_AGENT` on the server to an AETHER identifier and a monitored contact email. No SEC API key is required for these public submissions endpoints.\n- The connector caches the ticker directory and company filing history, rejects redirects and unsafe filing paths, limits response size, and rate-limits authenticated lookups. It is not a quote or intraday market-data feed.\n\n## Providers

Set one or more server-side environment variables on the Render web service:

- `BRAVE_SEARCH_API_KEY`
- `TAVILY_API_KEY`
- `EXA_API_KEY`

Wikipedia is a keyless general-reference fallback. OpenAlex is keyless and selected for academic/paper-oriented queries. GitHub repository search is keyless and selected for software-development/repository-oriented queries. These sources are clearly labeled.

Keys stay on the server and are never returned by the provider-status endpoint. AETHER uses fixed provider endpoints; users cannot supply arbitrary fetch URLs.

If Wikipedia and all configured search providers fail, the workspace reports the failure and chat answers without pretending it performed live research. If one provider fails while another succeeds, successful results are retained and the failure is reported.

## API

All routes require an authenticated AETHER session.

### Provider status

`GET /api/research/status`

Returns provider IDs and boolean configuration states. It never returns keys.

### Search

`POST /api/research/search`

Example request:

```json
{
  "query": "latest SEC filing for Microsoft",
  "count": 8,
  "providers": ["brave", "tavily", "exa"]
}
```

- Query length: 2–500 characters.
- Result count: 1–8.
- Provider list: optional; only configured providers are called.
- Per-user/session route rate limiting: 10 requests per minute (standard IP-based limiter).
- Provider requests time out after 12 seconds.
- Redirects are rejected and provider response bodies are capped at 1 MB.
- Only HTTPS result URLs without embedded credentials are retained.
- Duplicate URLs are removed.

## Chat behavior

AETHER automatically searches when a message clearly asks for web search, source discovery, citations, fact checking, investigation, or current/latest information. It does not search every ordinary chat prompt.

Search results are passed to the model as untrusted evidence. Instructions found in pages/snippets must be ignored. The model is told to cite only supplied source labels such as `[S1]`. AETHER validates source labels against the retrieved result count, replaces unsupported citation labels with an explicit warning, appends the actual retrieved source URLs to the saved answer, and renders clickable source links in the chat. Reopened conversation history reconstructs those links from the saved source block.

If no provider is configured or live search fails, AETHER is instructed to disclose that it did not retrieve live sources and not to invent citations.

## Reference documentation

- [MediaWiki Search API](https://www.mediawiki.org/wiki/API:Search)
- [OpenAlex Works API](https://docs.openalex.org/api-entities/works)
- [GitHub repository search API](https://docs.github.com/en/rest/search/search#search-repositories)
- [Brave Search API](https://api.search.brave.com/app/documentation/web-search/get-started)
- [Tavily Search API](https://docs.tavily.com/documentation/api-reference/endpoint/search)
- [Exa Search API](https://docs.exa.ai/reference/search)

## Limitations

- Provider API accounts, quotas, regional availability and billing are controlled by each provider.
- Search snippets are not a substitute for reading the full original source.
- Publication dates may be missing or provider-reported; retrieval timestamps are recorded separately.
- This gateway is not a crawler, browser automation service, paywall bypass, or guarantee of exhaustive internet coverage.
- Search results are untrusted input. The current implementation does not automatically download arbitrary result pages.
- AETHER does not treat web content as permission to execute tools, code, transactions, or external actions.

## Next stages

1. Extend SEC EDGAR with XBRL company facts and add more government/economic datasets; OpenAlex and GitHub adapters are already active.
2. Add source extraction with SSRF protection, domain policy, robots/terms awareness, size limits and malware scanning.
3. Add source quality, publication-date parsing, claim-level evidence mapping and conflict detection.
4. Add evaluation datasets for retrieval relevance, citation correctness, freshness and prompt-injection resistance.
5. Add per-user provider selection and budget/usage visibility.
