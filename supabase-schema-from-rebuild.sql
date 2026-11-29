create extension if not exists vector with schema extensions;
create table public.gapfinder_workspaces (
 user_id uuid primary key references auth.users(id) on delete cascade,
 days integer not null default 5 check(days between 1 and 30),
 minutes integer not null default 120 check(minutes between 10 and 480),
 done jsonb not null default '[]'::jsonb,
 updated_at timestamptz not null default now()
);
create table public.gapfinder_documents (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 name text not null, kind text not null check(kind in ('Syllabus','Notes','Past paper')),
 content text not null, content_hash text not null, storage_path text not null,
 indexing_status text not null default 'pending' check(indexing_status in ('pending','indexing','ready','failed')),
 embedding_model text not null default 'Xenova/all-MiniLM-L6-v2',
 created_at timestamptz not null default now(), unique(id,user_id)
);
create index gapfinder_documents_owner on public.gapfinder_documents(user_id);
create table public.gapfinder_chunks (
 id uuid primary key default gen_random_uuid(), document_id uuid not null, user_id uuid not null references auth.users(id) on delete cascade,
 content text not null, section integer not null, page integer,
 embedding extensions.vector(384) not null,
 foreign key(document_id,user_id) references public.gapfinder_documents(id,user_id) on delete cascade
);
create index gapfinder_chunks_owner on public.gapfinder_chunks(user_id,document_id);
create index gapfinder_chunks_vector on public.gapfinder_chunks using hnsw(embedding extensions.vector_cosine_ops);
create table public.gapfinder_quizzes (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 questions jsonb not null,created_at timestamptz not null default now()
);
create index gapfinder_quizzes_owner on public.gapfinder_quizzes(user_id);
create table public.gapfinder_attempts (
 id uuid primary key default gen_random_uuid(), quiz_id uuid not null references public.gapfinder_quizzes(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 scores jsonb not null,feedback jsonb not null,created_at timestamptz not null default now(),unique(quiz_id,user_id)
);
create index gapfinder_attempts_owner on public.gapfinder_attempts(user_id);
alter table public.gapfinder_workspaces enable row level security;
alter table public.gapfinder_documents enable row level security;
alter table public.gapfinder_chunks enable row level security;
alter table public.gapfinder_quizzes enable row level security;
alter table public.gapfinder_attempts enable row level security;
create policy "Own workspace" on public.gapfinder_workspaces for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "Own documents" on public.gapfinder_documents for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "Own chunks" on public.gapfinder_chunks for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "Read own evaluated attempts" on public.gapfinder_attempts for select to authenticated using ((select auth.uid())=user_id);
-- Answer keys are server-only. No client grant or policy on quizzes.
revoke all on public.gapfinder_quizzes from anon,authenticated;
revoke all on public.gapfinder_attempts from anon,authenticated;
grant select on public.gapfinder_attempts to authenticated;
grant select,insert,update,delete on public.gapfinder_workspaces,public.gapfinder_documents,public.gapfinder_chunks to authenticated;
grant all on public.gapfinder_quizzes,public.gapfinder_attempts,public.gapfinder_workspaces,public.gapfinder_documents,public.gapfinder_chunks to service_role;
create function public.gapfinder_match_chunks(query_embedding extensions.vector(384),match_count integer default 5,match_threshold float default 0.25,filter_kind text default null,model_name text default 'Xenova/all-MiniLM-L6-v2')
returns table(id uuid,content text,source text,section integer,page integer,similarity float)
language sql stable security invoker set search_path=public,extensions as $$
 select c.id,c.content,d.name,c.section,c.page,1-(c.embedding <=> query_embedding) as similarity
 from public.gapfinder_chunks c join public.gapfinder_documents d on d.id=c.document_id
 where c.user_id=(select auth.uid()) and d.indexing_status='ready' and d.embedding_model=model_name
 and (filter_kind is null or d.kind=filter_kind) and 1-(c.embedding <=> query_embedding)>match_threshold
 order by c.embedding <=> query_embedding limit least(greatest(match_count,1),10)
$$;
revoke all on function public.gapfinder_match_chunks(extensions.vector,integer,float,text,text) from public;
grant execute on function public.gapfinder_match_chunks(extensions.vector,integer,float,text,text) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('gapfinder-materials','gapfinder-materials',false,2000000,array['text/plain','application/pdf','text/markdown']) on conflict(id) do nothing;
create policy "Read own study files" on storage.objects for select to authenticated using(bucket_id='gapfinder-materials' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "Upload own study files" on storage.objects for insert to authenticated with check(bucket_id='gapfinder-materials' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "Update own study files" on storage.objects for update to authenticated using(bucket_id='gapfinder-materials' and (storage.foldername(name))[1]=(select auth.uid())::text) with check(bucket_id='gapfinder-materials' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "Delete own study files" on storage.objects for delete to authenticated using(bucket_id='gapfinder-materials' and (storage.foldername(name))[1]=(select auth.uid())::text);
