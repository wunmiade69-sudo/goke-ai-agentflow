import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Activity, AlertCircle, Check, CheckCircle2, Clock3, FileText, Flag, Globe, LoaderCircle, Plus, RefreshCw, Search, Shield, ShieldAlert, ShieldCheck, Users, X } from 'lucide-react';
import { supabase } from './lib/supabase';
import './community-operations.css';
import WhatsAppGroupsPanel from './WhatsAppGroupsPanel';
import CommunityMissionsPanel from './CommunityMissionsPanel';
import XEngagementPanel from './XEngagementPanel';
import TelegramCommandMenu from './TelegramCommandMenu';


type Space={id:string;channel_id:string;platform_space_id:string|null;space_type:string;display_name:string;status:string;tracking_enabled:boolean;last_event_at:string|null;created_at:string};
type Policy={organization_id:string;community_id:string;enabled:boolean;track_members:boolean;welcome_new_members:boolean;publish_posts:boolean;reply_comments:boolean;detect_spam:boolean;delete_spam:boolean;restrict_members:boolean;create_campaigns:boolean;award_points:boolean;verification_enabled:boolean;auto_delete_spam:boolean;auto_restrict_spammers:boolean;block_suspicious_links:boolean;approval_required_actions:string[];updated_by?:string|null};
type Member={id:string;community_id:string;username:string|null;display_name:string|null;external_member_id:string;membership_status:string;first_seen_at:string;last_seen_at:string;last_activity_at:string|null;activity_count:number};
type EventRow={id:string;community_id:string;event_type:string;occurred_at:string};
type Campaign={id:string;community_id:string;title:string;description:string;campaign_type:string;status:string;created_at:string};
type Task={id:string;campaign_id:string;title:string;points:number};
type Participation={id:string;campaign_id:string;task_id:string;member_id:string;status:string;submission:Record<string,unknown>;submitted_at:string|null;campaignTitle:string;communityId:string;taskTitle:string;points:number;memberName:string};
type CaseRow={id:string;community_id:string;member_id:string|null;content_excerpt:string|null;detection_type:string;confidence:number|null;status:string;created_at:string;memberName:string};
type ActionJob={id:string;community_id:string;action_type:string;status:string;error_message:string|null;created_at:string};
const fallbackPolicy=(org:string,id:string):Policy=>({organization_id:org,community_id:id,enabled:true,track_members:true,welcome_new_members:false,publish_posts:false,reply_comments:false,detect_spam:true,delete_spam:false,restrict_members:false,create_campaigns:false,award_points:false,verification_enabled:false,auto_delete_spam:false,auto_restrict_spammers:false,block_suspicious_links:false,approval_required_actions:['publish_post','reply_comment','delete_spam','restrict_member','create_campaign','award_reward']});
const dateText=(v?:string|null)=>v?new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'}).format(new Date(v)):'—';
const words=(v:string)=>v.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const numberText=(v:number)=>new Intl.NumberFormat().format(v);

export default function CommunityOperations({organizationId,role,currentUserId}:{organizationId:string;role:string;currentUserId:string}){
 const [loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false),[saving,setSaving]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [spaces,setSpaces]=useState<Space[]>([]),[policies,setPolicies]=useState<Policy[]>([]),[members,setMembers]=useState<Member[]>([]),[events,setEvents]=useState<EventRow[]>([]);
 const [campaigns,setCampaigns]=useState<Campaign[]>([]),[reviews,setReviews]=useState<Participation[]>([]),[cases,setCases]=useState<CaseRow[]>([]),[jobs,setJobs]=useState<ActionJob[]>([]);
 const [communityId,setCommunityId]=useState(''),[tab,setTab]=useState<'overview'|'campaigns'|'reviews'|'moderation'>('overview');
 const [search,setSearch]=useState(''),[formOpen,setFormOpen]=useState(false),[reviewing,setReviewing]=useState('');
 const [draft,setDraft]=useState({communityId:'',title:'',description:'',points:'10'});

 const load=useCallback(async(quiet=false)=>{
  quiet?setRefreshing(true):setLoading(true);setError('');
  const results=await Promise.all([
   supabase.from('community_spaces').select('id,channel_id,platform_space_id,space_type,display_name,status,tracking_enabled,last_event_at,created_at').eq('organization_id',organizationId).order('created_at',{ascending:false}).limit(200),
   supabase.from('community_channel_policies').select('*').eq('organization_id',organizationId).limit(200),
   supabase.from('community_members').select('id,community_id,username,display_name,external_member_id,membership_status,first_seen_at,last_seen_at,last_activity_at,activity_count').eq('organization_id',organizationId).order('last_activity_at',{ascending:false}).limit(1000),
   supabase.from('community_member_events').select('id,community_id,event_type,occurred_at').eq('organization_id',organizationId).order('occurred_at',{ascending:false}).limit(1000),
   supabase.from('community_campaigns').select('id,community_id,title,description,campaign_type,status,created_at').eq('organization_id',organizationId).order('created_at',{ascending:false}).limit(200),
   supabase.from('community_tasks').select('id,campaign_id,title,points').eq('organization_id',organizationId).limit(500),
   supabase.from('community_participations').select('id,campaign_id,task_id,member_id,status,submission,submitted_at,created_at').eq('organization_id',organizationId).order('created_at',{ascending:false}).limit(300),
   supabase.from('community_moderation_cases').select('id,community_id,member_id,content_excerpt,detection_type,confidence,status,created_at').eq('organization_id',organizationId).order('created_at',{ascending:false}).limit(300),
   supabase.from('community_action_jobs').select('id,community_id,action_type,status,error_message,created_at').eq('organization_id',organizationId).order('created_at',{ascending:false}).limit(300)
  ]);
  const failed=results.find(x=>x.error);if(failed?.error){setError(failed.error.message||'Community records could not be loaded. Check the Phase 1 migration and admin access.');setLoading(false);setRefreshing(false);return;}
  const nextSpaces=(results[0].data??[]) as Space[],nextMembers=(results[2].data??[]) as Member[],nextCampaigns=(results[4].data??[]) as Campaign[],nextTasks=(results[5].data??[]) as Task[];
  const taskMap=new Map(nextTasks.map(x=>[x.id,x])),campaignMap=new Map(nextCampaigns.map(x=>[x.id,x])),memberMap=new Map(nextMembers.map(x=>[x.id,x]));
  const nextReviews=((results[6].data??[]) as any[]).map((x):Participation|null=>{
   const task=taskMap.get(x.task_id),campaign=campaignMap.get(x.campaign_id),member=memberMap.get(x.member_id);if(!task||!campaign)return null;
   return {...x,campaignTitle:campaign.title,communityId:campaign.community_id,taskTitle:task.title,points:task.points,memberName:member?.display_name||member?.username||member?.external_member_id||'Observed member'};
  }).filter((x):x is Participation=>Boolean(x));
  const nextCases=((results[7].data??[]) as any[]).map((x):CaseRow=>({...x,memberName:x.member_id?(memberMap.get(x.member_id)?.display_name||memberMap.get(x.member_id)?.username||'Observed member'):'Unknown member'}));
  setSpaces(nextSpaces);setPolicies((results[1].data??[]) as Policy[]);setMembers(nextMembers);setEvents((results[3].data??[]) as EventRow[]);
  setCampaigns(nextCampaigns);setReviews(nextReviews);setCases(nextCases);setJobs((results[8].data??[]) as ActionJob[]);
  setCommunityId(old=>nextSpaces.some(x=>x.id===old)?old:nextSpaces[0]?.id??'');
  setDraft(old=>({...old,communityId:nextSpaces.some(x=>x.id===old.communityId)?old.communityId:nextSpaces[0]?.id??''}));
  setLoading(false);setRefreshing(false);
 },[organizationId]);
 useEffect(()=>{void load();},[load]);

 const selected=spaces.find(x=>x.id===communityId),policy=policies.find(x=>x.community_id===communityId)??(communityId?fallbackPolicy(organizationId,communityId):null);
 const week=Date.now()-7*86400000,month=Date.now()-30*86400000;
 const active=useMemo(()=>members.filter(x=>x.last_activity_at&&new Date(x.last_activity_at).getTime()>=week&&!['left','banned'].includes(x.membership_status)).length,[members,week]);
 const eventsThisWeek=events.filter(x=>new Date(x.occurred_at).getTime()>=week);
 const pendingReviews=reviews.filter(x=>x.status==='pending_review'),openCases=cases.filter(x=>['open','needs_review'].includes(x.status));
 const displayedMembers=members.filter(x=>x.community_id===communityId&&[x.display_name,x.username,x.external_member_id].some(v=>String(v??'').toLowerCase().includes(search.toLowerCase())));

 async function savePolicy(key:keyof Policy,value:boolean){
  if(!selected||!policy||saving)return;setSaving(true);setError('');setNotice('');
  const next={...policy,[key]:value,updated_by:currentUserId,updated_at:new Date().toISOString()};
  const {error:e}=await supabase.from('community_channel_policies').upsert(next,{onConflict:'community_id'});
  if(e)setError('Could not save the permission: '+e.message);else{setPolicies(old=>[...old.filter(x=>x.community_id!==communityId),next]);setNotice('Community permission saved.');}
  setSaving(false);
 }
 async function createCampaign(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!draft.communityId||draft.title.trim().length<3||saving)return;
  const campaignPolicy=policies.find(x=>x.community_id===draft.communityId)??fallbackPolicy(organizationId,draft.communityId);
  if(!campaignPolicy.enabled||!campaignPolicy.create_campaigns){setError('Enable the campaign-creation permission for this community before saving a draft.');return;}
  const points=Number(draft.points);
  if(!Number.isInteger(points)||points<0||points>1000000){setError('Enter a whole-number reward between 0 and 1,000,000 points.');return;}
  setSaving(true);setError('');setNotice('');
  const {data:campaign,error:e}=await supabase.from('community_campaigns').insert({organization_id:organizationId,community_id:draft.communityId,title:draft.title.trim(),description:draft.description.trim(),campaign_type:'challenge',status:'draft',rules:{source:'community_operations_dashboard',requires_manual_review:true},reward_description:points>0?String(points)+' points after approval':null,created_by:currentUserId}).select('id').single();
  if(e||!campaign){setError('Campaign draft was not saved: '+(e?.message||'No campaign ID returned.'));setSaving(false);return;}
  const {error:taskError}=await supabase.from('community_tasks').insert({organization_id:organizationId,campaign_id:campaign.id,task_key:'dashboard-'+crypto.randomUUID().slice(0,12),title:draft.title.trim(),description:draft.description.trim(),task_type:'submit_proof',verification_method:'admin_review',points,config:{submission_type:'text_or_link',manual_review:true}});
  if(taskError){await supabase.from('community_campaigns').delete().eq('id',campaign.id).eq('organization_id',organizationId);setError('Task save failed; unused campaign draft removed. '+taskError.message);}
  else{setDraft(x=>({...x,title:'',description:'',points:'10'}));setFormOpen(false);setNotice('Campaign and proof task saved as a draft. It has not been published to Telegram.');await load(true);}
  setSaving(false);
 }
 async function review(item:Participation,decision:'verify'|'reject'){
  if(reviewing)return;const note=decision==='reject'?(window.prompt('Optional rejection reason:')??''):'';
  if(decision==='reject'&&!window.confirm('Reject this member submission?'))return;
  setReviewing(item.id);setError('');setNotice('');
  const {data,error:e}=await supabase.functions.invoke('agentflow-community-operations',{body:{action:'review_participation',organizationId,participationId:item.id,decision,note}});
  if(e||data?.ok===false||data?.error)setError(data?.error||e?.message||'The submission could not be reviewed.');
  else{setNotice(decision==='verify'?(data?.pointsAwarded?'Submission verified. '+data.pointsAwarded+' points were recorded once.':'Submission verified. Points were not awarded because the points permission is off.'):'Submission rejected. No points were awarded.');await load(true);}
  setReviewing('');
 }
 async function moderate(item:CaseRow,status:'needs_review'|'dismissed'){
  if(status==='dismissed'&&!window.confirm('Dismiss this case? The original Telegram message will not be deleted.'))return;
  const {error:e}=await supabase.from('community_moderation_cases').update({status,reviewed_by:currentUserId,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('organization_id',organizationId).eq('id',item.id);
  if(e)setError('Moderation case could not be updated: '+e.message);else{setNotice(status==='dismissed'?'Case dismissed. The original message was not deleted.':'Case remains in the review queue. Telegram deletion requires the bot permission and separate operator approval.');await load(true);}
 }

 if(role!=='owner'&&role!=='admin')return <section className="panel"><div className="community-empty"><Shield size={28}/><h2>Administrator access required</h2><p>Community Operations includes member analytics, moderation and reward reviews. Ask your business owner or admin to grant access.</p></div></section>;
 if(loading)return <section className="panel community-loading"><LoaderCircle className="community-spin" size={22}/><span>Loading community activity…</span></section>;
 if(error&&!spaces.length)return <section className="panel"><div className="community-empty"><AlertCircle size={24}/><h2>Community data is not available</h2><p>{error}</p><button className="button ghost small" onClick={()=>void load()}>Try again <RefreshCw size={14}/></button></div></section>;
 return <div className="community-page">
  <div className="community-heading"><div><div className="eyebrow">COMMUNITY OPERATIONS</div><h1>Understand activity. Run better communities.</h1><p>Review observed member activity, configure safeguards, prepare campaigns and audit recorded actions.</p></div><button className="button ghost" onClick={()=>void load(true)} disabled={refreshing}><RefreshCw size={15} className={refreshing?'community-spin':''}/> Refresh data</button></div>
  {error&&<div className="notice error"><AlertCircle size={16}/><span>{error}</span></div>}
  <TelegramCommandMenu />
  <XEngagementPanel organizationId={organizationId} role={role} currentUserId={currentUserId} />
  <WhatsAppGroupsPanel organizationId={organizationId} role={role} currentUserId={currentUserId} />
  <CommunityMissionsPanel organizationId={organizationId} role={role} currentUserId={currentUserId} />
  
  {notice&&<div className="notice success"><CheckCircle2 size={16}/><span>{notice}</span><button className="community-close" onClick={()=>setNotice('')} aria-label="Close notice"><X size={14}/></button></div>}
  <div className="community-metrics">
   <div className="community-metric"><span>Connected communities</span><strong>{numberText(spaces.filter(x=>x.status==='active').length)}</strong><small>{spaces.length} registered</small><Globe size={19}/></div>
   <div className="community-metric"><span>Observed members</span><strong>{numberText(members.filter(x=>!['left','banned'].includes(x.membership_status)).length)}</strong><small>Not a full member export</small><Users size={19}/></div>
   <div className="community-metric"><span>Active in 7 days</span><strong>{numberText(active)}</strong><small>{numberText(eventsThisWeek.length)} observed events</small><Activity size={19}/></div>
   <div className="community-metric"><span>Needs review</span><strong>{numberText(pendingReviews.length+openCases.length)}</strong><small>{pendingReviews.length} submissions · {openCases.length} cases</small><ShieldAlert size={19}/></div>
  </div>
  <div className="community-toolbar">
   <div className="community-tabs" role="tablist" aria-label="Community sections">{([['overview','Overview'],['campaigns','Campaigns'],['reviews','Member reviews'],['moderation','Moderation & audit']] as const).map(([value,label])=><button key={value} role="tab" aria-selected={tab===value} className={tab===value?'active':''} onClick={()=>setTab(value)}>{label}</button>)}</div>
   <label className="community-select-label">Community<select value={communityId} onChange={e=>setCommunityId(e.target.value)}>{spaces.map(x=><option key={x.id} value={x.id}>{x.display_name} · {words(x.space_type)}</option>)}</select></label>
  </div>
  {!spaces.length?<section className="panel"><div className="community-empty"><Users size={28}/><h2>No communities registered yet</h2><p>Connect a Telegram group or channel, an eligible WhatsApp Group, or an X account. A community appears here after the platform connection and first supported activity event.</p></div></section>:<>
   {tab==='overview'&&selected&&policy&&<div className="community-columns">
    <section className="panel community-panel"><div className="community-panel-heading"><div><div className="eyebrow">CONNECTED SPACE</div><h2>{selected.display_name}</h2><p>{words(selected.space_type)} · {selected.platform_space_id||'Platform ID not provided'}</p></div><span className={'community-status '+selected.status}>{words(selected.status)}</span></div>
     <div className="community-submetrics"><div><span>Observed members</span><strong>{numberText(members.filter(x=>x.community_id===communityId).length)}</strong></div><div><span>Joined in 30 days</span><strong>{numberText(events.filter(x=>x.community_id===communityId&&x.event_type==='member_joined'&&new Date(x.occurred_at).getTime()>=month).length)}</strong></div><div><span>Active in 7 days</span><strong>{numberText(members.filter(x=>x.community_id===communityId&&x.last_activity_at&&new Date(x.last_activity_at).getTime()>=week).length)}</strong></div></div>
     <div className="community-member-head"><div><strong>Observed member activity</strong><small>Member records exist only for activity delivered to the bot.</small></div><div className="community-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a member"/></div></div>
     <div className="community-member-list">{displayedMembers.slice(0,12).map(x=><div className="community-member-row" key={x.id}><div className="community-avatar">{(x.display_name||x.username||'?').slice(0,1).toUpperCase()}</div><div className="grow"><strong>{x.display_name||(x.username?'@'+x.username:'Telegram member')}</strong><small>{x.username?'@'+x.username+' · ':''}{numberText(Number(x.activity_count))} observed messages · Last active {dateText(x.last_activity_at)}</small></div><span className="community-member-status">{words(x.membership_status)}</span></div>)}{!displayedMembers.length&&<p className="community-muted-empty">No member activity observed for this community yet.</p>}</div>
    </section>
    <section className="panel community-panel"><div className="community-panel-heading"><div><div className="eyebrow">COMMUNITY SAFEGUARDS</div><h2>Channel permissions</h2><p>Permissions are saved per community. Verification applies to Telegram groups and channel join requests; automatic moderation is limited to high-confidence signals.</p></div><ShieldCheck size={21}/></div>
     <div className="community-policy-list">{([
      ['enabled','Enable community operator','Master switch for policy-controlled features'],
      ['track_members','Track observed member activity','Only events delivered to the connected bot'],
      ['welcome_new_members','Welcome new members','Send a welcome message on join events'],
      ['publish_posts','Allow post publishing','Posting requires separate operator approval'],
      ['reply_comments','Allow replies to comments','Only eligible addressed messages and discussion threads'],
      ['detect_spam','Detect suspicious activity','Flags repeated messages, flooding, scam patterns and suspicious links'],
      ['verification_enabled','Verify new Telegram members','Challenge new group members and channel join requests with math, reasoning or an image puzzle'],
      ['block_suspicious_links','Flag suspicious links','Create a moderation case when a member posts multiple links'],
      ['auto_restrict_spammers','Auto-restrict high-confidence flooders','Temporarily mute repeat flooders for 10 minutes; also enable Allow member restrictions'],
      ['delete_spam','Allow approved spam deletion','Required permission for message deletion'],
      ['auto_delete_spam','Auto-delete high-confidence spam','Deletes only high-confidence spam when spam deletion is also allowed'],
      ['restrict_members','Allow member restrictions','Controls whether member restrictions are permitted'],
      ['create_campaigns','Allow campaign creation','The builder saves drafts; it does not publish'],
      ['award_points','Allow verified task points','Points are recorded only after admin review']
     ] as [keyof Policy,string,string][]).filter(([key])=>selected.space_type!=='whatsapp_group'||!['verification_enabled','block_suspicious_links','auto_restrict_spammers','auto_delete_spam'].includes(key)).map(([key,title,description])=><label className="community-toggle" key={key}><span><strong>{title}</strong><small>{description}</small></span><input type="checkbox" checked={Boolean(policy[key])} disabled={saving} onChange={e=>void savePolicy(key,e.target.checked)}/></label>)}</div>
     <div className="community-policy-note"><Shield size={15}/><span>A permission does not bypass bot rights, API restrictions, subscription limits or required approvals.</span></div>
    </section>
   </div>}
   {tab==='campaigns'&&<section className="panel community-panel"><div className="community-panel-heading"><div><div className="eyebrow">CAMPAIGN BUILDER</div><h2>Prepare a community challenge</h2><p>Save a draft challenge with a proof-based task. It is not published automatically.</p></div><button className="button primary small" onClick={()=>setFormOpen(x=>!x)}><Plus size={14}/> New draft</button></div>
    {formOpen&&<form className="community-campaign-form" onSubmit={createCampaign}>
     <label>Community<select value={draft.communityId} onChange={e=>setDraft({...draft,communityId:e.target.value})} required>{spaces.map(x=><option key={x.id} value={x.id}>{x.display_name}</option>)}</select></label>
     <label>Campaign / task title<input value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} minLength={3} maxLength={180} placeholder="e.g. Share a product feedback post" required/></label>
     <label>Instructions<textarea value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})} rows={3} maxLength={2000} placeholder="Explain what members need to do and what proof to submit."/></label>
     <label>Points after successful review<input type="number" min="0" max="1000000" step="1" value={draft.points} onChange={e=>setDraft({...draft,points:e.target.value})} required/><small>Submitting proof does not award points. An owner/admin verifies it first.</small></label>
     <div className="community-form-actions"><button type="button" className="button ghost small" onClick={()=>setFormOpen(false)}>Cancel</button><button className="button primary small" disabled={saving}>{saving?'Saving draft…':'Save campaign draft'}</button></div>
    </form>}
    <div className="community-campaign-list">{campaigns.map(x=><article className="community-campaign-row" key={x.id}><div className="community-campaign-icon"><Flag size={17}/></div><div className="grow"><strong>{x.title}</strong><small>{spaces.find(s=>s.id===x.community_id)?.display_name||'Community'} · {words(x.campaign_type)} · {dateText(x.created_at)}</small><p>{x.description||'No instructions added.'}</p></div><span className={'community-status '+x.status}>{words(x.status)}</span></article>)}{!campaigns.length&&<div className="community-muted-empty">No campaigns created yet. Start with a draft challenge.</div>}</div>
   </section>}
   {tab==='reviews'&&<section className="panel community-panel"><div className="community-panel-heading"><div><div className="eyebrow">PARTICIPATION REVIEW</div><h2>Member submissions</h2><p>Only verified submissions can earn points. A unique ledger key prevents duplicate awards.</p></div><span className="community-count">{pendingReviews.filter(x=>!communityId||x.communityId===communityId).length} pending</span></div>
    {pendingReviews.filter(x=>!communityId||x.communityId===communityId).map(x=><article className="community-review-row" key={x.id}><div className="community-review-icon"><FileText size={18}/></div><div className="grow"><strong>{x.memberName}</strong><small>{x.campaignTitle} · {x.taskTitle} · Submitted {dateText(x.submitted_at)}</small><p>{String(x.submission?.proof??x.submission?.text??x.submission?.url??'Member submitted a proof item.')}</p><small>{x.points} points after approval</small></div><div className="community-review-actions"><button className="button approve small" onClick={()=>void review(x,'verify')} disabled={reviewing===x.id}>{reviewing===x.id?'Saving…':<><Check size={14}/> Verify</>}</button><button className="button reject small" onClick={()=>void review(x,'reject')} disabled={reviewing===x.id}>Reject</button></div></article>)}
    {!pendingReviews.some(x=>!communityId||x.communityId===communityId)&&<div className="community-muted-empty">No pending submissions for this community.</div>}
   </section>}
   {tab==='moderation'&&<div className="community-moderation-layout">
    <section className="panel community-panel"><div className="community-panel-heading"><div><div className="eyebrow">MODERATION QUEUE</div><h2>Flagged activity</h2><p>Cases are review signals, not proof of wrongdoing. Dismissing a case does not delete content.</p></div><span className="community-count">{openCases.filter(x=>x.community_id===communityId).length} open</span></div>
     {openCases.filter(x=>x.community_id===communityId).map(x=><article className="community-moderation-row" key={x.id}><div className="community-warning-icon"><Flag size={17}/></div><div className="grow"><strong>{words(x.detection_type)} · {x.memberName}</strong><small>{dateText(x.created_at)} · Confidence {x.confidence==null?'not scored':String(Math.round(x.confidence*100))+'%'}</small><p>{x.content_excerpt||'No message excerpt was stored.'}</p></div><div className="community-review-actions"><button className="button ghost small" onClick={()=>void moderate(x,'needs_review')}>Keep open</button><button className="button reject small" onClick={()=>void moderate(x,'dismissed')}>Dismiss</button></div></article>)}
     {!openCases.some(x=>x.community_id===communityId)&&<div className="community-muted-empty">No open moderation cases for this community.</div>}
    </section>
    <section className="panel community-panel"><div className="community-panel-heading"><div><div className="eyebrow">ACTION HISTORY</div><h2>Operator actions</h2><p>Shows the status recorded for each action job.</p></div><Clock3 size={20}/></div>
     {jobs.filter(x=>x.community_id===communityId).slice(0,12).map(x=><div className="community-action-row" key={x.id}><div className="community-action-dot"><CheckCircle2 size={15}/></div><div className="grow"><strong>{words(x.action_type)}</strong><small>{dateText(x.created_at)} · {words(x.status)}</small>{x.error_message&&<small className="community-error-text">{x.error_message}</small>}</div><span className={'community-status '+x.status}>{words(x.status)}</span></div>)}
     {!jobs.some(x=>x.community_id===communityId)&&<div className="community-muted-empty">No action jobs recorded.</div>}
    </section>
   </div>}
  </>}
  <div className="community-footnote"><Shield size={14}/><span>Analytics reflect activity the platform delivers to Goke. Telegram and X do not provide a complete member export through these integrations. Sensitive actions remain explicitly approved; Goke does not automatically hide, delete or restrict X content.</span></div>
 </div>;
}
