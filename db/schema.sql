-- Neon (PostgreSQL) スキーマ
-- Neon コンソールの SQL Editor でこのファイルを実行する。

create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  anonymous_id text not null unique,
  nickname text not null default 'あずきファン',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists games (
  id text primary key,
  title text not null,
  description text not null default '',
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  game_id text not null references games(id) on delete cascade,
  score integer not null check (score >= 0),
  max_combo integer not null default 0 check (max_combo >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists scores_game_score_idx
  on scores (game_id, score desc, created_at asc);

insert into games (id, title, description)
values (
  'azuki-runner',
  'あずきのいたずら大作戦',
  '三人称視点コース型ランナー。物を壊してコンボ、あずきフィーバーで暴れ回ろう。'
)
on conflict (id) do update
set title = excluded.title,
    description = excluded.description;

insert into games (id, title, description)
values (
  'azuki-shooter',
  'あずきシューター',
  'ライドで5つのエリアを巡る長押し連射シューティング。'
)
on conflict (id) do update
set title = excluded.title,
    description = excluded.description;

insert into games (id, title, description)
values (
  'azuki-tsumitsumi',
  'あずきつみつみ',
  '犬種を合体させて大きく育てる落下パズル。'
)
on conflict (id) do update
set title = excluded.title,
    description = excluded.description;

insert into games (id, title, description)
values (
  'azuki-rhythm',
  'あずきリズム',
  'ジャズバー風スネアリズムゲーム。'
)
on conflict (id) do update
set title = excluded.title,
    description = excluded.description;

insert into games (id, title, description)
values (
  'azuki-roguelite',
  'あずきのぷにぷに大冒険',
  'ヴァンサバ系ローグライトRPG。'
)
on conflict (id) do update
set title = excluded.title,
    description = excluded.description;
