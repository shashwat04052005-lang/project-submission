'use server';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {serverSupabase} from '../../lib/supabase/server';

export async function authenticate(form:FormData):Promise<{error:string}>{
 const email=String(form.get('email')||'').trim();
 const password=String(form.get('password')||'');
 if(!email||!password)return {error:'Enter your email and password.'};
 const client=await serverSupabase();
 const {data,error}=form.get('mode')==='signup'
  ?await client.auth.signUp({email,password})
  :await client.auth.signInWithPassword({email,password});
 if(error)return {error:error.message};
 if(!data.session)return {error:'Your account requires confirmation. Email confirmation must be disabled in Supabase to sign in immediately.'};
 revalidatePath('/','layout');
 redirect('/');
}
