alter table assets
  add column if not exists status text not null default 'active';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'assets_status_check'
  ) then
    alter table assets
      add constraint assets_status_check
      check (status in ('active', 'archived', 'deleted'));
  end if;
end $$;

create index if not exists idx_assets_status on assets(status);
