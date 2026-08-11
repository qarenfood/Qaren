create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger user_profiles_updated_at
  before update on user_profiles
  for each row execute function set_updated_at();
