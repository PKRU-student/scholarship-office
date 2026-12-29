-- ============================================================================
-- ระบบบัญชีทุนการศึกษา (Multi-User Scholarship Office Accounting)
-- วิธีติดตั้ง: คัดลอกทั้งหมดนี้ไปวางใน Supabase Dashboard -> SQL Editor แล้วกด Run ครั้งเดียว
-- ============================================================================

-- 1. Schema ส่วนตัวสำหรับเก็บรหัสผ่าน (ไม่เปิดให้เรียกจากภายนอกผ่าน Data API)
create schema if not exists private;

create table if not exists private.office_auth (
  id integer primary key default 1 check (id = 1),
  passcode_hash text not null,
  updated_at timestamptz not null default now()
);

alter table private.office_auth enable row level security;

-- ตั้งรหัสผ่านเริ่มต้นเป็น 1223 (เก็บแบบแฮช SHA-256 พร้อม Salt)
insert into private.office_auth (id, passcode_hash)
values (
  1,
  pg_catalog.encode(
    pg_catalog.sha256(pg_catalog.convert_to('sch_office_salt_2026:' || '1223', 'UTF8')),
    'hex'
  )
)
on conflict (id) do nothing;

-- ฟังก์ชันภายในสำหรับตรวจสอบรหัสผ่าน
create or replace function private.verify_pin(pin text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.office_auth oa
    where oa.id = 1
      and oa.passcode_hash = pg_catalog.encode(
        pg_catalog.sha256(
          pg_catalog.convert_to('sch_office_salt_2026:' || coalesce(pin, ''), 'UTF8')
        ),
        'hex'
      )
  );
$$;

revoke all on schema private from public;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on function private.verify_pin(text) from public, anon, authenticated;

-- ============================================================================
-- 2. ตารางข้อมูลหลักของสำนักงานทุนการศึกษา (เปิด RLS ป้องกันการเข้าถึงโดยตรง)
-- ============================================================================

create table if not exists public.office_settings (
  id integer primary key default 1 check (id = 1),
  office_name text not null default 'ระบบบัญชีทุนการศึกษา',
  org_sub text not null default 'สำนักงานฝ่ายทุนการศึกษา',
  updated_at timestamptz not null default now()
);

insert into public.office_settings (id, office_name, org_sub)
values (1, 'ระบบบัญชีทุนการศึกษา', 'สำนักงานฝ่ายทุนการศึกษา')
on conflict (id) do nothing;

create table if not exists public.scholarship_funds (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create index if not exists scholarship_funds_name_idx
  on public.scholarship_funds (name);

create table if not exists public.scholarship_accounts (
  id text primary key,
  name text not null,
  opening_balance numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);

insert into public.scholarship_accounts (id, name, opening_balance) values
  ('acc_bank_main', 'บัญชีธนาคารกองทุนทุนการศึกษา', 0),
  ('acc_cash_office', 'เงินสดในสำนักงาน', 0),
  ('acc_qr_donate', 'บัญชีรับบริจาค QR Code', 0)
on conflict (id) do nothing;

create table if not exists public.scholarship_transactions (
  id text primary key,
  tx_type text not null check (tx_type in ('donor_in', 'student_out')),
  tx_date date not null,
  doc_no text not null default '',
  fund_id text not null references public.scholarship_funds(id) on update cascade on delete restrict,
  account_id text not null references public.scholarship_accounts(id) on update cascade on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  donor_name text not null default '',
  donor_detail text not null default '',
  disburse_title text not null default '',
  disburse_note text not null default '',
  note text not null default '',
  verified_at text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists scholarship_transactions_date_idx
  on public.scholarship_transactions (tx_date desc);
create index if not exists scholarship_transactions_fund_idx
  on public.scholarship_transactions (fund_id);
create index if not exists scholarship_transactions_account_idx
  on public.scholarship_transactions (account_id);
create index if not exists scholarship_transactions_doc_no_idx
  on public.scholarship_transactions (doc_no);

create table if not exists public.scholarship_files (
  id text primary key,
  tx_id text references public.scholarship_transactions(id) on update cascade on delete set null,
  name text not null,
  category text not null default 'other',
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists scholarship_files_tx_idx
  on public.scholarship_files (tx_id);
create index if not exists scholarship_files_created_idx
  on public.scholarship_files (created_at desc);

create table if not exists public.scholarship_file_contents (
  file_id text primary key references public.scholarship_files(id) on delete cascade,
  data_base64 text not null,
  created_at timestamptz not null default now()
);

-- ปิดการเข้าถึงตารางโดยตรงจากภายนอก (ต้องผ่านฟังก์ชันที่ตรวจรหัสผ่านเท่านั้น)
alter table public.office_settings enable row level security;
alter table public.scholarship_funds enable row level security;
alter table public.scholarship_accounts enable row level security;
alter table public.scholarship_transactions enable row level security;
alter table public.scholarship_files enable row level security;
alter table public.scholarship_file_contents enable row level security;

revoke all on
  public.office_settings,
  public.scholarship_funds,
  public.scholarship_accounts,
  public.scholarship_transactions,
  public.scholarship_files,
  public.scholarship_file_contents
from anon, authenticated;

-- ล้าง Policy เก่า (ถ้าเคยรันไว้ก่อนหน้า)
drop policy if exists "passcode select office_settings" on public.office_settings;
drop policy if exists "passcode insert office_settings" on public.office_settings;
drop policy if exists "passcode update office_settings" on public.office_settings;
drop policy if exists "passcode select funds" on public.scholarship_funds;
drop policy if exists "passcode insert funds" on public.scholarship_funds;
drop policy if exists "passcode update funds" on public.scholarship_funds;
drop policy if exists "passcode delete funds" on public.scholarship_funds;
drop policy if exists "passcode select accounts" on public.scholarship_accounts;
drop policy if exists "passcode insert accounts" on public.scholarship_accounts;
drop policy if exists "passcode update accounts" on public.scholarship_accounts;
drop policy if exists "passcode delete accounts" on public.scholarship_accounts;
drop policy if exists "passcode select transactions" on public.scholarship_transactions;
drop policy if exists "passcode insert transactions" on public.scholarship_transactions;
drop policy if exists "passcode update transactions" on public.scholarship_transactions;
drop policy if exists "passcode delete transactions" on public.scholarship_transactions;
drop policy if exists "passcode select files" on public.scholarship_files;
drop policy if exists "passcode insert files" on public.scholarship_files;
drop policy if exists "passcode update files" on public.scholarship_files;
drop policy if exists "passcode delete files" on public.scholarship_files;
drop policy if exists "passcode select file_contents" on public.scholarship_file_contents;
drop policy if exists "passcode insert file_contents" on public.scholarship_file_contents;
drop policy if exists "passcode update file_contents" on public.scholarship_file_contents;
drop policy if exists "passcode delete file_contents" on public.scholarship_file_contents;
drop function if exists public.verify_office_passcode();
drop function if exists private.has_valid_passcode();

-- ============================================================================
-- 3. ฟังก์ชัน API สำหรับหน้าเว็บ (ส่งรหัสผ่านทาง JSON Body ไม่มีปัญหา CORS)
-- ============================================================================

create or replace function public.verify_office_passcode(pin text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.verify_pin(pin);
$$;

create or replace function public.office_get_all(pin text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_settings jsonb;
  v_funds jsonb;
  v_accounts jsonb;
  v_txs jsonb;
  v_files jsonb;
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  select pg_catalog.jsonb_build_object(
    'office_name', s.office_name,
    'org_sub', s.org_sub
  )
  into v_settings
  from public.office_settings s
  where s.id = 1;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object('id', f.id, 'name', f.name)
      order by f.created_at asc
    ),
    '[]'::jsonb
  )
  into v_funds
  from public.scholarship_funds f;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', a.id,
        'name', a.name,
        'opening_balance', a.opening_balance
      )
      order by a.created_at asc
    ),
    '[]'::jsonb
  )
  into v_accounts
  from public.scholarship_accounts a;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', t.id,
        'tx_type', t.tx_type,
        'tx_date', t.tx_date,
        'doc_no', t.doc_no,
        'fund_id', t.fund_id,
        'account_id', t.account_id,
        'amount', t.amount,
        'donor_name', t.donor_name,
        'donor_detail', t.donor_detail,
        'disburse_title', t.disburse_title,
        'disburse_note', t.disburse_note,
        'note', t.note,
        'verified_at', t.verified_at
      )
      order by t.tx_date desc, t.created_at desc
    ),
    '[]'::jsonb
  )
  into v_txs
  from public.scholarship_transactions t;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', fl.id,
        'tx_id', fl.tx_id,
        'name', fl.name,
        'category', fl.category,
        'mime_type', fl.mime_type,
        'size_bytes', fl.size_bytes,
        'note', fl.note,
        'created_at', fl.created_at
      )
      order by fl.created_at desc
    ),
    '[]'::jsonb
  )
  into v_files
  from public.scholarship_files fl;

  return pg_catalog.jsonb_build_object(
    'settings', coalesce(v_settings, pg_catalog.jsonb_build_object('office_name', 'ระบบบัญชีทุนการศึกษา', 'org_sub', '')),
    'funds', v_funds,
    'accounts', v_accounts,
    'transactions', v_txs,
    'files', v_files
  );
end;
$$;

create or replace function public.office_save_settings(pin text, p_office_name text, p_org_sub text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  insert into public.office_settings (id, office_name, org_sub, updated_at)
  values (1, coalesce(nullif(p_office_name, ''), 'ระบบบัญชีทุนการศึกษา'), coalesce(p_org_sub, ''), pg_catalog.now())
  on conflict (id) do update set
    office_name = excluded.office_name,
    org_sub = excluded.org_sub,
    updated_at = pg_catalog.now();
end;
$$;

create or replace function public.office_upsert_fund(pin text, p_id text, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  insert into public.scholarship_funds (id, name)
  values (p_id, p_name)
  on conflict (id) do update set
    name = excluded.name;
end;
$$;

create or replace function public.office_delete_fund(pin text, p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  delete from public.scholarship_files
  where tx_id in (select id from public.scholarship_transactions where fund_id = p_id);

  delete from public.scholarship_transactions where fund_id = p_id;
  delete from public.scholarship_funds where id = p_id;
end;
$$;

create or replace function public.office_upsert_account(pin text, p_id text, p_name text, p_opening numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  insert into public.scholarship_accounts (id, name, opening_balance)
  values (p_id, p_name, coalesce(p_opening, 0))
  on conflict (id) do update set
    name = excluded.name,
    opening_balance = excluded.opening_balance;
end;
$$;

create or replace function public.office_delete_account(pin text, p_id text, p_fallback_id text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  if p_fallback_id is not null and p_fallback_id <> '' then
    update public.scholarship_transactions
    set account_id = p_fallback_id,
        updated_at = pg_catalog.now()
    where account_id = p_id;
  end if;

  delete from public.scholarship_accounts where id = p_id;
end;
$$;

create or replace function public.office_upsert_tx(pin text, p_tx jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  insert into public.scholarship_transactions (
    id, tx_type, tx_date, doc_no, fund_id, account_id, amount,
    donor_name, donor_detail, disburse_title, disburse_note, note, verified_at, updated_at
  )
  values (
    p_tx->>'id',
    p_tx->>'tx_type',
    (p_tx->>'tx_date')::date,
    coalesce(p_tx->>'doc_no', ''),
    p_tx->>'fund_id',
    p_tx->>'account_id',
    (p_tx->>'amount')::numeric(14,2),
    coalesce(p_tx->>'donor_name', ''),
    coalesce(p_tx->>'donor_detail', ''),
    coalesce(p_tx->>'disburse_title', ''),
    coalesce(p_tx->>'disburse_note', ''),
    coalesce(p_tx->>'note', ''),
    coalesce(p_tx->>'verified_at', ''),
    pg_catalog.now()
  )
  on conflict (id) do update set
    tx_type = excluded.tx_type,
    tx_date = excluded.tx_date,
    doc_no = excluded.doc_no,
    fund_id = excluded.fund_id,
    account_id = excluded.account_id,
    amount = excluded.amount,
    donor_name = excluded.donor_name,
    donor_detail = excluded.donor_detail,
    disburse_title = excluded.disburse_title,
    disburse_note = excluded.disburse_note,
    note = excluded.note,
    verified_at = excluded.verified_at,
    updated_at = pg_catalog.now();
end;
$$;

create or replace function public.office_delete_tx(pin text, p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  delete from public.scholarship_files where tx_id = p_id;
  delete from public.scholarship_transactions where id = p_id;
end;
$$;

create or replace function public.office_upload_file(pin text, p_file jsonb, p_data_base64 text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  insert into public.scholarship_files (id, tx_id, name, category, mime_type, size_bytes, note, created_at)
  values (
    p_file->>'id',
    case
      when nullif(p_file->>'tx_id', '') is not null
        and exists (select 1 from public.scholarship_transactions st where st.id = p_file->>'tx_id')
      then p_file->>'tx_id'
      else null
    end,
    p_file->>'name',
    coalesce(nullif(p_file->>'category', ''), 'other'),
    coalesce(nullif(p_file->>'mime_type', ''), 'application/octet-stream'),
    coalesce((p_file->>'size_bytes')::bigint, 0),
    coalesce(p_file->>'note', ''),
    coalesce(nullif(p_file->>'created_at', '')::timestamptz, pg_catalog.now())
  )
  on conflict (id) do update set
    tx_id = excluded.tx_id,
    name = excluded.name,
    category = excluded.category,
    mime_type = excluded.mime_type,
    size_bytes = excluded.size_bytes,
    note = excluded.note;

  insert into public.scholarship_file_contents (file_id, data_base64)
  values (p_file->>'id', p_data_base64)
  on conflict (file_id) do update set
    data_base64 = excluded.data_base64;
end;
$$;

create or replace function public.office_get_file_data(pin text, p_file_id text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_data text;
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  select fc.data_base64
  into v_data
  from public.scholarship_file_contents fc
  where fc.file_id = p_file_id;

  return v_data;
end;
$$;

create or replace function public.office_delete_file(pin text, p_file_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  delete from public.scholarship_files where id = p_file_id;
end;
$$;

create or replace function public.office_replace_all(pin text, p_bundle jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
begin
  if not private.verify_pin(pin) then
    raise exception 'รหัสผ่านไม่ถูกต้อง' using errcode = '28000';
  end if;

  delete from public.scholarship_file_contents where file_id is not null;
  delete from public.scholarship_files where id is not null;
  delete from public.scholarship_transactions where id is not null;
  delete from public.scholarship_funds where id is not null;
  delete from public.scholarship_accounts where id is not null;

  insert into public.office_settings (id, office_name, org_sub, updated_at)
  values (
    1,
    coalesce(nullif(p_bundle->>'office_name', ''), 'ระบบบัญชีทุนการศึกษา'),
    coalesce(p_bundle->>'org_sub', ''),
    pg_catalog.now()
  )
  on conflict (id) do update set
    office_name = excluded.office_name,
    org_sub = excluded.org_sub,
    updated_at = pg_catalog.now();

  if pg_catalog.jsonb_typeof(p_bundle->'funds') = 'array' then
    for v_item in select * from pg_catalog.jsonb_array_elements(p_bundle->'funds') loop
      insert into public.scholarship_funds (id, name)
      values (v_item->>'id', v_item->>'name')
      on conflict (id) do update set name = excluded.name;
    end loop;
  end if;

  if pg_catalog.jsonb_typeof(p_bundle->'accounts') = 'array' then
    for v_item in select * from pg_catalog.jsonb_array_elements(p_bundle->'accounts') loop
      insert into public.scholarship_accounts (id, name, opening_balance)
      values (v_item->>'id', v_item->>'name', coalesce((v_item->>'opening_balance')::numeric(14,2), 0))
      on conflict (id) do update set
        name = excluded.name,
        opening_balance = excluded.opening_balance;
    end loop;
  end if;

  if pg_catalog.jsonb_typeof(p_bundle->'transactions') = 'array' then
    for v_item in select * from pg_catalog.jsonb_array_elements(p_bundle->'transactions') loop
      insert into public.scholarship_transactions (
        id, tx_type, tx_date, doc_no, fund_id, account_id, amount,
        donor_name, donor_detail, disburse_title, disburse_note, note, verified_at, updated_at
      )
      values (
        v_item->>'id',
        v_item->>'tx_type',
        (v_item->>'tx_date')::date,
        coalesce(v_item->>'doc_no', ''),
        v_item->>'fund_id',
        v_item->>'account_id',
        (v_item->>'amount')::numeric(14,2),
        coalesce(v_item->>'donor_name', ''),
        coalesce(v_item->>'donor_detail', ''),
        coalesce(v_item->>'disburse_title', ''),
        coalesce(v_item->>'disburse_note', ''),
        coalesce(v_item->>'note', ''),
        coalesce(v_item->>'verified_at', ''),
        pg_catalog.now()
      )
      on conflict (id) do update set
        tx_type = excluded.tx_type,
        tx_date = excluded.tx_date,
        doc_no = excluded.doc_no,
        fund_id = excluded.fund_id,
        account_id = excluded.account_id,
        amount = excluded.amount,
        donor_name = excluded.donor_name,
        donor_detail = excluded.donor_detail,
        disburse_title = excluded.disburse_title,
        disburse_note = excluded.disburse_note,
        note = excluded.note,
        verified_at = excluded.verified_at,
        updated_at = pg_catalog.now();
    end loop;
  end if;
end;
$$;

grant usage on schema public to anon, authenticated;
grant execute on function
  public.verify_office_passcode(text),
  public.office_get_all(text),
  public.office_save_settings(text, text, text),
  public.office_upsert_fund(text, text, text),
  public.office_delete_fund(text, text),
  public.office_upsert_account(text, text, text, numeric),
  public.office_delete_account(text, text, text),
  public.office_upsert_tx(text, jsonb),
  public.office_delete_tx(text, text),
  public.office_upload_file(text, jsonb, text),
  public.office_get_file_data(text, text),
  public.office_delete_file(text, text),
  public.office_replace_all(text, jsonb)
to anon, authenticated;
