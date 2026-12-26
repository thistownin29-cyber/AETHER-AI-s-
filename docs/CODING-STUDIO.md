# AETHER Coding Studio

## Current capabilities

- Browser-local project and file editing with import/export.
- HTML, CSS and JavaScript preview inside a sandboxed iframe with a restrictive Content Security Policy. The preview has no network connections and cannot submit forms or access the parent page.
- AI-assisted explanation, complete-file generation, debugging, security review and test planning using the account's selected model/provider.
- Python, shell, Rust, SQL and other files can be edited and exported. They are not executed by the browser preview.
- AI suggestions are reviewed and applied only after the user confirms.

## Protecting source context

Before a coding request is sent to the selected AI provider, the client:
- Refuses to send files with sensitive names such as .env files, private-key files, common credential JSON files, and secrets YAML/JSON files.
- Omits sensitive-named files from additional project context.
- Redacts common private-key blocks, common API-token prefixes, bearer tokens, and common key/secret/password assignments from source snippets.

This is defense in depth, not a guarantee that every possible secret format is detected. Do not put credentials in source files. Keep secrets in server-side environment variables or a secret manager, and rotate any credential that may have been exposed.

## Runtime boundary

The current browser preview is only for HTML/CSS/JavaScript. It is not a general-purpose Python, Bash, SQL, Rust, or PowerShell execution environment. Do not execute untrusted source code in the AETHER web server process.

A general-purpose remote runner needs a separately configured isolated execution service, strict network egress policy, runtime allow-list, per-user rate limits, CPU/memory/time/output budgets, safe file transfer, cleanup and explicit per-run user confirmation. A Render Sandbox integration is a possible beta path, but it requires a Render API key with sandbox lifecycle and execution permissions, workspace access, and may incur metered usage. No sandbox is provisioned or charged by the current Coding Studio.
