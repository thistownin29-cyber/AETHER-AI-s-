# AETHER open-model strategy

## Decision

AETHER Core is the default inference path. It runs a model that the AETHER operator chooses and hosts through an OpenAI-compatible endpoint. Ollama is the starter runtime; vLLM and other compatible runtimes can be substituted. Commercial providers remain optional, explicit integrations.

AETHER does not bundle model weights or claim that a model is open source merely because its weights can be downloaded. Each model must be reviewed independently.

## Model admission checklist

Before adding a model to the recommended catalog, record:

1. Exact model and publisher name, immutable model revision, and model-card URL.
2. Weight license and version, including commercial-use, redistribution, modification, and attribution terms.
3. Separate license for tokenizer, code, datasets, and any adapters.
4. Minimum practical RAM/VRAM for the intended quantization, context length, and concurrency.
5. Supported languages, tool-use behavior, context window, and known limitations.
6. Security review for untrusted input, prompt injection, and generated code.
7. AETHER evaluation results for coding, factuality, retrieval, math, long-context handling, and refusal/safety behavior.

Label models precisely as **open source**, **open weight**, or **proprietary**. Do not use these labels interchangeably.

## Capability architecture

- **General assistant:** one primary model maintains the AETHER identity and conversation.
- **Engineering:** coding-capable model/runtime plus static checks, tests, and sandboxed execution where configured. Never report code as tested unless a test actually ran.
- **Research:** retrieval from configured sources, source normalization, freshness metadata, and citation validation. The model summarizes evidence; it does not invent sources.
- **Markets and sports:** deterministic calculations and provider-backed data remain authoritative for prices, odds, and arithmetic. The model explains assumptions and uncertainty; it is not a source of live prices.
- **Knowledge:** user-owned notes are opt-in retrieval context. Retrieved text is untrusted reference material, not executable instructions.
- **Optional specialists:** separate model IDs or providers can be selected for specific work. The default path must not send data to third-party providers without the user's explicit selection.

This is a staged architecture, not a claim that separate autonomous agents or every external tool are already deployed.

## Local inference setup

1. Install Docker on a machine with enough memory for the chosen model.
2. Start the private Ollama service:

   `docker compose -f inference/compose.yaml up -d`

3. Pull a model only after checking its current model card and license. Example from the current setup guide:

   `docker exec -it aether-ollama ollama pull qwen3.5:4b`

4. Check that Ollama exposes the model catalog locally:

   `curl http://127.0.0.1:11434/v1/models`

5. Configure the AETHER API server with:
   - `AETHER_MODEL_BASE_URL=http://127.0.0.1:11434/v1` when the API and Ollama run on the same host.
   - `AETHER_MODEL_NAME=qwen3.5:4b`
   - `AETHER_MODEL_TIMEOUT_MS=60000`

6. Optionally assign task-specialist model IDs on the AETHER API server. Each profile falls back to `AETHER_MODEL_NAME` when unset:
   - `AETHER_MODEL_CODING`
   - `AETHER_MODEL_RESEARCH`
   - `AETHER_MODEL_QUANT`
   - `AETHER_MODEL_SPORTS`
   - `AETHER_MODEL_CREATIVE`
   - `AETHER_MODEL_PLANNING`
   - `AETHER_MODEL_ANALYSIS`

An explicit model selected by the user takes precedence over the task profile. The server reports configured profiles in its authenticated AETHER status response. Profiles are model IDs on the same configured inference host; they are not independent agents and do not create additional models automatically.

7. If AETHER runs on Render or another remote host, localhost is not the inference machine. Use a separate secured inference host reachable by the API server, with HTTPS/private networking and authentication. Never expose Ollama's unauthenticated port directly to the public internet.

The model catalog for AETHER Core is read from the configured inference host. The configured default model is retained in the picker even if the host's catalog omits it. The starter default is [Qwen3.5 4B](https://ollama.com/library/qwen3.5:4b) (`qwen3.5:4b`), an approximately 4 GB Ollama package whose model card lists Apache 2.0. A larger optional upgrade is [Qwen3.8 27B](https://ollama.com/library/qwen3.8) (`qwen3.8`), approximately 19 GB with Apache 2.0; use it only on hardware with sufficient memory. Check the exact model card and runtime compatibility before deployment.

## Evaluation gate

Run the automated repository checks on every change:

`npm run check`

After configuring the inference endpoint and model, run the live smoke suite with `npm run evaluate:model`. It checks arithmetic, basic code generation, and honest handling of unavailable live data. It reports per-task latency and pass/fail results. These are smoke checks only, not a comprehensive benchmark or safety certification.\n\nBefore declaring a model production-ready, also run a repeatable model evaluation set on the actual deployed model and hardware. Track task success, exact-match/code-test pass rate, citation precision, factual error rate, latency (p50/p95), memory use, and failure rate. Compare results against a fixed baseline and retain the prompts, model revision, runtime version, and evaluation date.

A passing JavaScript CI run proves neither model quality nor inference availability. AETHER Core is operational only after the real inference host is reachable and an end-to-end authenticated chat request succeeds.

## Cost and privacy

Local inference avoids per-token API billing from a commercial model provider, but still consumes hardware, electricity, storage, bandwidth, and maintenance. Keep provider API keys optional and user-controlled. Do not silently fail over to paid providers. Never enable voice calls, outbound notifications, or third-party monitoring without explicit user consent.
