import {test,expect} from "@playwright/test";
import {mkdtemp,mkdir,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {mockAetherApi,openPreviewConversation} from "./fixtures.js";

function json(route,body,status=200){
 return route.fulfill({status,contentType:"application/json",body:JSON.stringify(body)});
}

test("failed provider verification clears the key and keeps the error actionable",async({page})=>{
 await mockAetherApi(page);
 const requests=[];
 await page.route("**/api/providers",async route=>{
  if(route.request().method()!=="POST")return json(route,{providers:[]});
  requests.push(JSON.parse(route.request().postData()||"{}"));
  return json(route,{error:"The provider reports that its billing or usage quota is exhausted. Your key has not been saved.",code:"PROVIDER_BILLING_EXHAUSTED"},402);
 });
 await page.goto("/");
 await page.locator("#workspace-view").waitFor({state:"visible"});
 await page.locator("#sidebar-more-toggle").click();
 await page.locator('#sidebar-more-menu [data-section="connections-section"]').click();
 await page.locator("#provider-key").fill("test-only-provider-key");
 await page.locator("#provider-consent").check();
 await page.locator('#provider-form button[type="submit"]').click();
 await expect(page.locator("#provider-key")).toHaveValue("");
 await expect(page.locator("#provider-status")).toContainText("billing or usage quota");
 await expect(page.locator("#provider-status")).toHaveClass(/error/);
 await expect(page.locator('#provider-form button[type="submit"]')).toBeEnabled();
 expect(requests).toHaveLength(1);
 expect(requests[0].apiKey).toBe("test-only-provider-key");

 // Exercise the client-side consent guard too, independently of native validation.
 await page.locator("#provider-form").evaluate(form=>{form.noValidate=true;});
 await page.locator("#provider-key").fill("test-only-provider-key");
 await page.locator("#provider-consent").uncheck();
 await page.locator('#provider-form button[type="submit"]').click();
 await expect(page.locator("#provider-key")).toHaveValue("");
 await expect(page.locator("#provider-status")).toContainText("approve this provider connection");
 expect(requests).toHaveLength(1);
});

test("provider authentication recovery opens AI Connections without losing the draft",async({page})=>{
 await mockAetherApi(page,{withConversation:false});
 await page.route("**/api/chat",async route=>json(route,{error:"The provider rejected its API key. Reconnect a valid key in AI Connections.",code:"PROVIDER_AUTH_FAILED"},502));
 await page.goto("/");
 await openPreviewConversation(page,{withConversation:false});
 const message="Keep this draft through provider recovery.";
 await page.locator("#chat-input").fill(message);
 await page.locator("#send-chat").click();
 await expect(page.locator("#chat-setup-link")).toHaveText("Manage provider ↗");
 await expect(page.locator("#chat-input")).toHaveValue(message);
 await page.locator("#chat-setup-link").click();
 await expect(page.locator("#connections-section")).toBeVisible();
 await expect(page.locator("#chat-input")).toHaveValue(message);
});

test("Obsidian folder import parses frontmatter and skips duplicate titles",async({page})=>{
 const folder=await mkdtemp(join(tmpdir(),"aether-vault-"));
 const project=join(folder,"Obsidian","Projects");
 await mkdir(project,{recursive:true});
 await writeFile(join(project,"alpha.md"),"---\r\ntitle: \"Alpha note\"\r\n---\r\n\r\nDuplicate body\r\n");
 await writeFile(join(project,"beta.md"),"---\r\ntitle: Beta note\r\n---\r\n\r\nSee [[Alpha note]].\r\n");
 try{
  await mockAetherApi(page);
  const existing={id:"existing-note",title:"Alpha note",content:"Existing body",created_at:"2026-12-30T12:00:00.000Z",updated_at:"2026-12-30T12:00:00.000Z"};
  const posted=[];
  await page.route("**/api/knowledge",async route=>{
   if(route.request().method()==="GET")return json(route,{notes:[existing]});
   if(route.request().method()==="POST"){
    const body=JSON.parse(route.request().postData()||"{}");
    posted.push(body);
    return json(route,{note:{id:"imported-"+posted.length,...body,created_at:"2026-12-30T12:01:00.000Z",updated_at:"2026-12-30T12:01:00.000Z"}},201);
   }
   return route.fallback();
  });
  await page.goto("/");
  await page.locator("#workspace-view").waitFor({state:"visible"});
  await page.locator("#sidebar-more-toggle").click();
  await page.locator('#sidebar-more-menu [data-section="intelligence-section"]').click();
  await expect(page.locator("#vault-status")).toHaveText("Cloud vault synced. Your notes are saved to your account.");
  await expect(page.locator("#vault-folder-import")).toHaveAttribute("webkitdirectory","");
  await page.locator("#vault-folder-import").setInputFiles(folder);
  await expect(page.locator("#vault-status")).toContainText("1 Markdown note imported");
  await expect(page.locator("#vault-status")).toContainText("1 duplicate");
  expect(posted).toHaveLength(1);
  expect(posted[0]).toEqual({title:"Beta note",content:"See [[Alpha note]]."});
  await expect(page.locator("#vault-list .vault-note")).toHaveCount(2);
  const notes=await page.evaluate(()=>JSON.parse(localStorage.getItem("aether:design@example.com:knowledge-vault")||"[]"));
  expect(notes.map(note=>note.title).sort()).toEqual(["Alpha note","Beta note"]);
 }finally{
  await rm(folder,{recursive:true,force:true});
 }
});
