-- Nhận giấc ngủ từ Apple Health qua app Phím tắt trên iPhone. Chạy lại nhiều lần cũng được.
-- Phím tắt không đăng nhập, chỉ có một khoá riêng: khoá này ghi được giấc ngủ vào đúng một dòng
-- của chủ khoá, không đọc và không sửa được gì khác. Bảng chỉ lưu mã băm của khoá.
create table if not exists public.gymos_health (
  user_id uuid primary key references auth.users on delete cascade,
  key_hash bytea not null unique,
  samples text,
  received_at timestamptz
);

alter table public.gymos_health enable row level security;
revoke all on public.gymos_health from public, anon, authenticated;
grant select (user_id, samples, received_at), delete on public.gymos_health to authenticated;

drop policy if exists "Chỉ chủ sở hữu" on public.gymos_health;
create policy "Chỉ chủ sở hữu" on public.gymos_health
  for all to authenticated
  using ((select auth.uid()) = user_id);

-- Tạo khoá mới cho người đang đăng nhập; khoá cũ hết dùng được.
create or replace function public.gymos_health_key() returns text
language plpgsql security definer set search_path = '' as $$
declare
  new_key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then
    raise exception 'Chưa đăng nhập';
  end if;
  insert into public.gymos_health (user_id, key_hash)
  values (auth.uid(), sha256(convert_to(new_key, 'UTF8')))
  on conflict (user_id) do update set key_hash = excluded.key_hash;
  return new_key;
end $$;

-- Phím tắt gọi hàm này. Câu trả về hiện trong thông báo trên iPhone.
create or replace function public.gymos_health_send(key text, sleep text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if length(sleep) > 200000 then
    return 'Dữ liệu quá dài, hãy lấy ít ngày hơn';
  end if;
  update public.gymos_health
  set samples = coalesce(gymos_health_send.sleep, ''), received_at = clock_timestamp()
  where key_hash = sha256(convert_to(gymos_health_send.key, 'UTF8'));
  if not found then
    return 'Khoá không đúng, hãy chép lại khoá trong GymOS';
  end if;
  if coalesce(sleep, '') = '' then
    return 'Đã kết nối GymOS nhưng không thấy giấc ngủ nào';
  end if;
  return 'GymOS đã nhận giấc ngủ';
end $$;

revoke execute on function public.gymos_health_key() from public, anon;
grant execute on function public.gymos_health_key() to authenticated;
revoke execute on function public.gymos_health_send(text, text) from public;
grant execute on function public.gymos_health_send(text, text) to anon, authenticated;
