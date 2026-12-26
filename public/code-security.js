export function isSensitiveFile(name){
 const value=String(name||"").replace(/\\\\/g,"/");
 return /(^|\\/)(?:\\.env(?:\\..*)?|id_rsa|id_ed25519|credentials(?:\\.json)?|secrets?\\.(?:json|ya?ml))$/i.test(value)||/\\.(?:pem|key|p12|pfx)$/i.test(value);
}
export function redactSecrets(source){
 return String(source)
  .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\\s\\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,"[REDACTED PRIVATE KEY]")
  .replace(/\\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\\b/g,"[REDACTED TOKEN]")
  .replace(/(\\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|password|secret)\\b\\s*[:=]\\s*)(["'])[^"']{8,}\\2/gi,"$1$2[REDACTED]$2")
  .replace(/(\\bBearer\\s+)[A-Za-z0-9._~-]{20,}/gi,"$1[REDACTED]");
}
