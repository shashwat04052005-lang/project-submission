import {redirect} from 'next/navigation';
import {serverSupabase} from '../lib/supabase/server';
import Workspace from './workspace';
export const dynamic='force-dynamic';
export default async function Page(){
 if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)redirect('/login');
 const supabase=await serverSupabase();const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');return <Workspace email={user.email||'Student'}/>;
}
