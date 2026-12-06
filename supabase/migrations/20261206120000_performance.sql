-- Ytelse: indekser for fremmednøkler og varme spørringer, raskere tilgangsregler.

-- 1) Indeks for hver fremmednøkkel som mangler en (brukes ved join, filtrering og sletting).
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname,
           string_agg(quote_ident(a.attname), ', ' order by k.ord) as cols
    from pg_constraint c
    join lateral unnest(c.conkey) with ordinality k(attnum, ord) on true
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace
      and not exists (
        select 1 from pg_index i
        where i.indrelid = c.conrelid
          and (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] = c.conkey)
    group by c.conrelid, c.conname
  loop
    execute format('create index if not exists %I on %s (%s)', left(r.conname, 55) || '_idx', r.tbl, r.cols);
  end loop;
end $$;

-- 2) Indekser for de vanligste oppslagene i live-visning, rangering og feed.
create index if not exists entries_meet_event_idx on entries (meet_event_id);
create index if not exists results_meet_event_idx on results (meet_event_id, status);
create index if not exists follows_user_type_idx on follows (user_id, target_type);
create index if not exists meets_status_date_idx on meets (status, start_date);
create index if not exists posts_club_created_idx on posts (as_club_id, created_at desc);

-- 3) Regn ut innlogget bruker én gang per spørring, ikke én gang per rad.
do $$
declare p record; q text; w text; sql text;
begin
  for p in select * from pg_policies where schemaname = 'public' loop
    q := p.qual; w := p.with_check;
    q := regexp_replace(q, '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g');
    w := regexp_replace(w, '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g');
    q := regexp_replace(q, '(?<!SELECT )is_nls_admin\(\)', '(select is_nls_admin())', 'g');
    w := regexp_replace(w, '(?<!SELECT )is_nls_admin\(\)', '(select is_nls_admin())', 'g');
    if q is distinct from p.qual or w is distinct from p.with_check then
      sql := format('alter policy %I on public.%I', p.policyname, p.tablename);
      if q is not null then sql := sql || format(' using (%s)', q); end if;
      if w is not null then sql := sql || format(' with check (%s)', w); end if;
      execute sql;
    end if;
  end loop;
end $$;

-- 4) Skriveregler som også gjaldt lesing, deles i insert/update/delete,
--    så lesing bare vurderer én regel.
do $$
declare p record; c text;
begin
  for p in
    select * from pg_policies pp
    where pp.schemaname = 'public' and pp.cmd = 'ALL'
      and exists (select 1 from pg_policies o where o.schemaname = 'public' and o.tablename = pp.tablename
                  and o.policyname <> pp.policyname and o.cmd = 'SELECT')
  loop
    foreach c in array array['insert', 'update', 'delete'] loop
      execute format('create policy %I on public.%I for %s %s %s',
        p.policyname || '_' || c, p.tablename, c,
        case when c = 'insert' then '' else format('using (%s)', p.qual) end,
        case when c = 'delete' then '' else format('with check (%s)', coalesce(p.with_check, p.qual)) end);
    end loop;
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

analyze;
