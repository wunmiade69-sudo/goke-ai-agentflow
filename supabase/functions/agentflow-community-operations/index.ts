import { createClient } from "npm:@supabase/supabase-js@2";
const url=Deno.env.get("SUPABASE_URL")??"",raw=Deno.env.get("SUPABASE_SECRET_KEYS")??"{}";
let secrets:Record<string,string>={};try{secrets=JSON.parse(raw);}catch{secrets={};}
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??secrets.default??"";
if(!url||!key)throw new Error("Supabase server credentials are not configured.");
const admin=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json; charset=utf-8"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return json({ok:false,error:"Method not allowed."},405);
 try{
  const token=(req.headers.get("authorization")??"").replace(/^Bearer\s+/i,"").trim();
  if(!token)return json({ok:false,error:"Sign in to continue."},401);
  const {data:userData,error:authError}=await admin.auth.getUser(token),user=userData.user;
  if(authError||!user)return json({ok:false,error:"Your session could not be verified."},401);
  const body=await req.json().catch(()=>({})),org=body?.organizationId,participation=body?.participationId,decision=body?.decision;
  const note=typeof body?.note==="string"?body.note.trim().slice(0,500):"";
  if(!uuid(org)||!uuid(participation)||!["verify","reject"].includes(decision))return json({ok:false,error:"Invalid community review request."},400);
  const {data:member,error:memberError}=await admin.from("organization_members").select("role").eq("organization_id",org).eq("user_id",user.id).maybeSingle();
  if(memberError||!member||!["owner","admin"].includes(String(member.role)))return json({ok:false,error:"Only this business's owner or administrator can review submissions."},403);
  const {data,error}=await admin.rpc("agentflow_review_community_participation",{p_organization_id:org,p_participation_id:participation,p_decision:decision,p_reviewer_id:user.id,p_review_note:note||null});
  if(error){console.error("Community review RPC failed:",error.code??"unknown");const message=error.message.includes("already reviewed")?"This submission has already been reviewed.":error.message.includes("not found")?"The submission could not be found in this business.":"The submission could not be reviewed. Check the Phase 3 database migration.";return json({ok:false,error:message},409);}
  return json({ok:true,...((data&&typeof data==="object")?data:{})});
 }catch(e){console.error("Community operations request failed:",e instanceof Error?e.message:"unknown");return json({ok:false,error:"The community operation could not be completed."},500);}
});
