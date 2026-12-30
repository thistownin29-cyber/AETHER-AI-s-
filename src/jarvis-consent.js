export function briefingConsentAllows({channel,consent,jobStatus}={}){
 if(!consent?.enabled||consent.revoked_at||consent.briefing_enabled!==true||jobStatus!=="processing")return false;
 if(channel==="voice")return Boolean(consent.verified_at&&consent.voice_provider==="twilio"&&consent.destination_encrypted);
 return channel==="in_app";
}
