export function buildPrompt(fields={},template="research"){
 const templates={
  research:{role:"a rigorous research analyst",output:"A concise brief with verified claims, assumptions, uncertainties, and source labels."},
  writing:{role:"a thoughtful writing partner",output:"A polished draft with a clear structure and the requested tone."},
  coding:{role:"a careful code reviewer",output:"Findings ordered by severity, with concrete fixes and security implications."},
  planning:{role:"a practical execution planner",output:"Prioritized steps, dependencies, risks, and measurable next actions."}
 };
 const spec=templates[template]||templates.research;
 const clean=(value,fallback="Not provided")=>String(value||"").trim()||fallback;
 return [
  "ROLE\nYou are "+spec.role+".",
  "OBJECTIVE\n"+clean(fields.goal,"Accomplish the user's requested task."),
  "AUDIENCE\n"+clean(fields.audience,"A general technical audience."),
  "CONTEXT\n"+clean(fields.context,"No additional context supplied."),
  "REQUIRED OUTPUT\n"+spec.output,
  "CONSTRAINTS\n"+clean(fields.constraints,"Be accurate, identify uncertainty, and do not invent facts or capabilities.")
 ].join("\n\n");
}

export function optimizePrompt(text){
 const task=String(text||"").trim();
 if(!task)return "";
 return [
  "ROLE\nAct as a precise, candid specialist. Separate verified facts from assumptions.",
  "TASK\n"+task,
  "PROCESS\nClarify missing information only when essential. Check constraints and likely failure modes before answering.",
  "OUTPUT\nReturn a structured, usable answer. State uncertainty and never invent sources, tests, tools, or completed actions."
 ].join("\n\n");
}

export function escapeHtml(value){
 return String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\"/g,"&quot;").replace(/'/g,"&#39;");
}

function highlightKeywords(text){
 return text.replace(/\b(const|let|var|function|return|if|else|for|while|class|import|export|from|async|await|def|elif|print|public|private|static|void|int|string|bool|SELECT|INSERT|UPDATE|DELETE|WHERE|FROM|CREATE|TABLE)\b/g,'<span class="labs-code-keyword">$1</span>');
}

export function highlightCode(code){
 const source=String(code||"");
 if(!source)return '<span class="labs-code-comment">No code loaded.</span>';
 const token=/(\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)/g;
 let result="",cursor=0;
 for(const match of source.matchAll(token)){
  const index=match.index;
  result+=highlightKeywords(escapeHtml(source.slice(cursor,index)));
  const value=match[0],kind=value.startsWith("/*")||value.startsWith("//")||value.startsWith("#")?"comment":"string";
  result+=`<span class="labs-code-${kind}">${escapeHtml(value)}</span>`;
  cursor=index+value.length;
 }
 result+=highlightKeywords(escapeHtml(source.slice(cursor)));
 return result;
}

export function evaluateWorkflowCondition(condition,input,keyword=""){
 if(condition==="nonempty")return String(input||"").trim().length>0;
 if(condition==="contains")return String(input||"").toLowerCase().includes(String(keyword||"").trim().toLowerCase());
 return true;
}
