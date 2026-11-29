'use client';
import {useState} from 'react';
import {authenticate} from './actions';
export default function Login(){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[signup,setSignup]=useState(false);
 const configured=Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
 async function submit(data:FormData){
  setBusy(true);setMessage('');
  try{const result=await authenticate(data);setMessage(result.error);}
  catch{setMessage('Could not complete sign-in. Please try again.');}
  finally{setBusy(false);}
 }
 return <div style={{minHeight:'100dvh',display:'grid',placeItems:'center',padding:24,background:'radial-gradient(ellipse at top left,#e9e2fa,transparent 65%),#f8f9fc'}}><section style={{width:'100%',maxWidth:440,background:'white',padding:'40px 32px',borderRadius:22,border:'1px solid #e8e2f2',boxShadow:'0 24px 80px #49347412'}}><div style={{color:'#8070d9',fontWeight:800,fontSize:24,marginBottom:40}}>GapFinder AI</div><div className="eyebrow">YOUR STUDY WORKSPACE</div><h1 style={{marginTop:12}}>{signup?'Start your journey.':'Welcome back.'}</h1><p style={{color:'#83758e',lineHeight:1.7}}>Sign in to know your gaps and own your progress.</p>{!configured&&<p role="alert">Add the Supabase public configuration to .env.local and restart the app. See .env.example.</p>}<form action={submit}><input type="hidden" name="mode" value={signup?"signup":"login"}/><label style={{display:'block',marginTop:26}}>Email address<input name="email" type="email" autoComplete="username" required style={input}/></label><label style={{display:'block',marginTop:20}}>Password<input name="password" type="password" autoComplete={signup?'new-password':'current-password'} minLength={signup?6:undefined} required style={input}/></label>{message&&<p role="status" style={{color:'#9b3c4e',marginTop:16}}>{message}</p>}<button className="button primary full" disabled={busy||!configured} style={{marginTop:26,width:'100%',justifyContent:'center'}}>{busy?'Please wait...':signup?'Create account':'Sign in'}</button></form><a className="button secondary full" href="/demo" style={{marginTop:16,justifyContent:"center"}}>Explore hackathon demo</a><button className="text-button" disabled={busy} style={{marginTop:24}} onClick={()=>{setSignup(!signup);setMessage('');}}>{signup?'Already have an account? Sign in':'New here? Create an account'}</button></section></div>;
}
const input={display:'block',width:'100%',padding:'13px 14px',marginTop:9,border:'1px solid #e2d8ee',borderRadius:9,background:'#fcfbfe',outlineColor:'#8070d9'};
