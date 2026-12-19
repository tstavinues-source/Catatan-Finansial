-- Nomor rekening versi aman (persetujuan Gmr 20 Des 2026).
-- Tabel terpisah dari data dompet/saldo: dashboard hanya mengambil
-- wallet_id + last4; nomor penuh hanya diambil saat user menekan
-- Lihat. Tabel ini tidak pernah di-query konektor MCP AuraFi dan
-- tidak masuk ekspor/backup (ekspor mengambil AuraState.data,
-- nomor rekening tidak pernah masuk ke sana).
-- Tidak ada kolom PIN/kata sandi bank — garis merah.

create table if not exists aurafi.wallet_account_numbers (
  wallet_id uuid primary key references aurafi.wallets (id) on delete cascade,
  user_id uuid not null default auth.uid(),
  account_number text not null
    check (account_number ~ '^[A-Za-z0-9 -]{4,24}$'),
  last4 text not null
    check (last4 ~ '^[A-Za-z0-9]{4}$'),
  updated_at timestamptz not null default now()
);

alter table aurafi.wallet_account_numbers enable row level security;

revoke all on aurafi.wallet_account_numbers from anon;
grant select, insert, update, delete
  on aurafi.wallet_account_numbers to authenticated;

drop policy if exists wallet_account_numbers_select on aurafi.wallet_account_numbers;
create policy wallet_account_numbers_select
  on aurafi.wallet_account_numbers
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists wallet_account_numbers_insert on aurafi.wallet_account_numbers;
create policy wallet_account_numbers_insert
  on aurafi.wallet_account_numbers
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists wallet_account_numbers_update on aurafi.wallet_account_numbers;
create policy wallet_account_numbers_update
  on aurafi.wallet_account_numbers
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists wallet_account_numbers_delete on aurafi.wallet_account_numbers;
create policy wallet_account_numbers_delete
  on aurafi.wallet_account_numbers
  for delete to authenticated
  using (auth.uid() = user_id);
