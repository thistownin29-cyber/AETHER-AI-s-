const authView=document.querySelector("#auth-view");
const workspaceView=document.querySelector("#workspace-view");
const form=document.querySelector("#auth-form");
const message=document.querySelector("#auth-message");
const submit=document.querySelector("#submit");
const submitLabel=document.querySelector("#submit-label");
const password=document.querySelector("#password");
const title=document.querySelector("#auth-title");
const subtitle=document.querySelector("#auth-subtitle");
const logoutButton=document.querySelector("#logout");
let mode="login";
let accessToken=null;

function showMessage(text,type="error"){message.textContent=text;message.className="message "+type;}
function setBusy(busy){submit.disabled=busy;submitLabel.textContent=busy?"Please wait…":mode==="login"?"Sign in securely":"Create my account";}
function setMode(next){
  mode=next;const login=mode==="login";
  document.querySelector("#login-tab").classList.toggle("active",login);
  document.querySelector("#register-tab").classList.toggle("active",!login);
  document.querySelector("#login-tab").setAttribute("aria-selected",String(login));
  document.querySelector("#register-tab").setAttribute("aria-selected",String(!login));
  title.textContent=login?"Welcome back.":"Create your account.";
  subtitle.textContent=login?"Sign in to continue to your workspace.":"Start building your private AI workspace.";
  password.autocomplete=login?"current-password":"new-password";
  showMessage("");setBusy(false);
}
function showWorkspace(user){
  authView.classList.add("hidden");workspaceView.classList.remove("hidden");logoutButton.classList.remove("hidden");
  document.querySelector("#account-email").textContent=user.email;
  document.querySelector("#avatar").textContent=(user.email?.[0]||"A").toUpperCase();
}
function showAuth(){accessToken=null;workspaceView.classList.add("hidden");authView.classList.remove("hidden");logoutButton.classList.add("hidden");}
async function api(path,options={}){
  const headers={"Content-Type":"application/json",...(options.headers||{})};
  if(accessToken)headers.Authorization="Bearer "+accessToken;
  const response=await fetch(path,{...options,headers,credentials:"same-origin"});
  if(response.status===204)return null;
  const data=await response.json().catch(()=>({error:"The server returned an unreadable response."}));
  if(!response.ok)throw new Error(data.error||"Request failed. Please try again.");
  return data;
}
async function restoreSession(){
  try{const data=await api("/api/auth/refresh",{method:"POST"});accessToken=data.accessToken;const profile=await api("/api/auth/me");showWorkspace(profile.user);}
  catch{showAuth();}
}
document.querySelector("#login-tab").addEventListener("click",()=>setMode("login"));
document.querySelector("#register-tab").addEventListener("click",()=>setMode("register"));
form.addEventListener("submit",async event=>{
  event.preventDefault();showMessage("");setBusy(true);
  const payload={email:form.elements.email.value.trim(),password:form.elements.password.value};
  try{
    const data=await api(mode==="login"?"/api/auth/login":"/api/auth/register",{method:"POST",body:JSON.stringify(payload)});
    accessToken=data.accessToken;showWorkspace(data.user);form.reset();
  }catch(error){showMessage(error.message);setBusy(false);}
});
logoutButton.addEventListener("click",async()=>{
  try{await api("/api/auth/logout",{method:"POST"});}catch{}
  showAuth();setMode("login");showMessage("You have been signed out.","success");
});
setMode("login");
restoreSession();
