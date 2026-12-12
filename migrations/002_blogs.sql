create table blogs (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references users(id) on delete cascade,
  title text not null,
  body text not null,
  image text,
  created_at timestamptz not null default now()
);
create index blogs_recent on blogs (created_at desc, id);
