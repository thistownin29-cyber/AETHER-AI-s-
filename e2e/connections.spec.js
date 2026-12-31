import {test,expect} from "@playwright/test";
import {mockAetherApi} from "./fixtures.js";

function json(route,body,status=200){return route.fulfill({status,contentType:"application/json",body:JSON.stringify(body)});}
const scopes=["design:meta:read","design:content:read"];

test("Canva callback opens connections and renders only safe design/page metadata",async({page})=>{
 await mockAetherApi(page);
 const preferenceWrites=[];
 await page.route("**/api/canva/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/canva/status")return json(route,{canva:{configured:true,encryptionConfigured:true,redirectUri:"http://127.0.0.1:3000/api/canva/callback",connected:true,contextEnabled:true,reason:null,requestedScopes:scopes,scopes,capabilities:{designMetadata:true,pageMetadata:true,rawTextExtraction:false},hostConnector:{availableToServer:false}}});
  if(path==="/api/canva/designs")return json(route,{designs:[{id:"DA_launch",title:"Launch deck",designTypes:["presentation"],pageCount:2,updatedAt:"2026-01-01T00:00:00.000Z",viewUrl:"https://www.canva.com/design/launch"}],source:"Canva Connect API"});
  if(path==="/api/canva/designs/DA_launch/pages")return json(route,{designId:"DA_launch",pages:[{id:"page-1",pageNumber:1,designType:"presentation",dimensions:{width:1920,height:1080}}]});
  if(path==="/api/canva/context"&&route.request().method()==="PUT"){preferenceWrites.push(route.request().postDataJSON());return json(route,{canva:{contextEnabled:preferenceWrites.at(-1).enabled}});}
  return json(route,{error:"Unexpected Canva fixture"},503);
 });
 await page.goto("/?canva=connected#connections-section");
 await expect(page.locator("#workspace-view")).toBeVisible();
 await expect(page.locator("#connections-section")).toBeVisible();
 await expect(page.locator("#canva-connection-status")).toContainText("Connected");
 await expect(page.locator("#canva-context-enabled")).toBeChecked();
 await page.locator("#canva-load-designs").click();
 await expect(page.locator("#canva-design-list")).toContainText("Launch deck");
 await expect(page.locator("#canva-design-list a")).toHaveAttribute("href","https://www.canva.com/design/launch");
 expect(await page.locator("#canva-design-list").textContent()).not.toMatch(/document-export|private-signature/);
 await page.locator(".canva-pages-button").click();
 await expect(page.locator("#canva-page-list")).toContainText("Page 1");
 await expect(page.locator("#canva-page-list")).toContainText("preview metadata only");
 await page.locator("#canva-context-enabled").uncheck();
 await expect(page.locator("#canva-status")).toContainText("sharing is off");
 expect(preferenceWrites).toEqual([{enabled:false}]);
});

test("unconfigured Canva status is honest and does not enable connection controls",async({page})=>{
 await mockAetherApi(page);
 await page.goto("/");
 await page.locator("#workspace-view").waitFor({state:"visible"});
 await page.locator("#sidebar-more-toggle").click();
 await page.locator('#sidebar-more-menu [data-section="connections-section"]').click();
 await expect(page.locator("#canva-connection-status")).toContainText("Server setup required");
 await expect(page.locator("#canva-connect")).toBeDisabled();
 await expect(page.locator("#canva-context-enabled")).toBeDisabled();
 await expect(page.locator("#canva-connection-status")).toContainText("separate");
});
