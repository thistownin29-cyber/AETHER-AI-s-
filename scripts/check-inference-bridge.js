import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const [base,remote,caddy,envExample,gitignore,windowsSetup,shellSetup,core,client,providers,config,utils]=await Promise.all([
 readFile(join(root,"inference/compose.yaml"),"utf8"),
 readFile(join(root,"inference/remote-tunnel.compose.yaml"),"utf8"),
 readFile(join(root,"inference/Caddyfile"),"utf8"),
 readFile(join(root,"inference/.env.example"),"utf8"),
 readFile(join(root,".gitignore"),"utf8"),
 readFile(join(root,"inference/start-aether-inference.ps1"),"utf8"),
 readFile(join(root,"inference/start-aether-inference.sh"),"utf8"),
 readFile(join(root,"src/aether-core.js"),"utf8"),
 readFile(join(root,"src/aether-core-client.js"),"utf8"),
 readFile(join(root,"src/providers.js"),"utf8"),
 readFile(join(root,"src/config.js"),"utf8"),
 readFile(join(root,"src/aether-core-utils.js"),"utf8")
]);
const anthropicVersions=[...providers.matchAll(/anthropic-version["']?\]?\s*(?::|=)\s*["']([^"']+)["']/g)].map(match=>match[1]);
const checks=[
 [base.includes('"127.0.0.1:11434:11434"'),"Ollama must bind to loopback only."],
 [remote.includes("cloudflare/cloudflared")&&remote.includes("- tunnel")&&remote.includes("- --no-autoupdate")&&remote.includes("- --url")&&remote.includes("- http://caddy:8080"),"Quick Tunnel must forward to the internal Caddy proxy."],
 [remote.includes("AETHER_TUNNEL_TOKEN")&&remote.includes("depends_on:")&&remote.includes("- ollama"),"Tunnel proxy must require the configured token and Ollama service."],
 [!remote.includes("ports:"),"The remote tunnel stack must not publish a public host port."],
 [caddy.includes('@unauthorized not header Authorization "Bearer {$AETHER_TUNNEL_TOKEN}"'),"Caddy must enforce the bearer token."],
 [caddy.includes('respond @unauthorized "Unauthorized" 401'),"Unauthorized requests must receive HTTP 401."],
 [caddy.includes("reverse_proxy ollama:11434"),"Caddy must proxy to Ollama over the internal Docker network."],
 [envExample.includes("AETHER_TUNNEL_TOKEN=replace-with-a-random-64-character-hex-token"),"The secret template must not contain a real credential."],
 [gitignore.split(/\r?\n/).includes(".env"),"Local .env secrets must be ignored by Git."],
 [windowsSetup.includes("RandomNumberGenerator")&&windowsSetup.includes("New-Object byte[] 32")&&windowsSetup.includes("ollama pull qwen3.5:4b"),"Windows setup must generate a cryptographic token and install the starter model."],
 [windowsSetup.includes("logs -f cloudflared")&&!windowsSetup.includes("Write-Host $token"),"Windows setup must show tunnel logs without printing the secret token."],
 [shellSetup.includes("openssl rand -hex 32")&&shellSetup.includes("/dev/urandom")&&shellSetup.includes("ollama pull qwen3.5:4b"),"macOS/Linux setup must generate a cryptographic token and install the starter model."],
 [shellSetup.includes("logs -f cloudflared")&&!shellSetup.includes("echo \"$TOKEN\""),"macOS/Linux setup must show tunnel logs without printing the secret token."],
 [client.includes('redirect:"error"')&&client.includes("readJsonLimited(response,1_000_000)")&&client.includes("readJsonLimited(response,4_000_000)")&&providers.includes('redirect:"error"')&&providers.includes('fetch(target.url,{method:"GET",headers:target.headers,signal:AbortSignal.timeout(15000),redirect:"error"})'),"Inference and external-provider requests must reject redirects so authorization headers cannot be forwarded to another host."],
 [anthropicVersions.length===3&&anthropicVersions.every(version=>version==="2023-06-01"),"All three Anthropic API call sites must use anthropic-version 2023-06-01."],
 [config.includes("isSecureAetherModelUrl")&&utils.includes('url.protocol==="https:"')&&utils.includes("localHost"),"Remote inference endpoints must use HTTPS; plain HTTP is allowed only for loopback development."]
];
const failures=checks.filter(([ok])=>!ok).map(([,message])=>message);
if(failures.length){
 for(const failure of failures)console.error("Inference bridge security check failed: "+failure);
 process.exit(1);
}
console.log("Inference bridge security checks passed: loopback-only Ollama, token-protected Caddy, HTTP 401 on unauthorized access, private Docker routing, no public host port, ignored local secrets, token-safe setup, redirect-resistant provider credentials, bounded inference response bodies, and HTTPS-only remote inference.");
