# あずきゲームズ

飼い犬あずきをモデルにした、ミニゲーム集アプリ。
1つのアプリの中でゲームを選んで遊べる形を目指すモノレポ。

## 構成

```text
azuki-games/
├─ apps/
│  └─ web/                 # アプリ本体（React + Vite + TypeScript）
│     ├─ src/              # ゲーム選択・プレイ・ランキング画面
│     ├─ functions/        # Cloudflare Pages Functions（API）
│     │  └─ api/
│     │     ├─ scores.ts               # POST /api/scores
│     │     └─ rankings/[gameId].ts    # GET  /api/rankings/:gameId
│     └─ public/
│        ├─ games/azuki-runner/index.html  # 試作ゲーム（単一HTML・暫定）
│        └─ images/                        # あずきの画像
├─ games/
│  └─ azuki-runner/        # ゲームごとのドキュメント／将来のソース置き場
├─ packages/
│  └─ game-sdk/            # ゲームとアプリ本体の共通インターフェース
└─ db/
   └─ schema.sql           # Neon (PostgreSQL) のスキーマ
```

- フロントエンド＋API: Cloudflare Workers（Static Assets + Worker）
- 設定: ルートの `wrangler.jsonc` と `src/worker.ts`
- DB: Neon（PostgreSQL）。ユーザー・スコア・ランキングを保存
- 将来: 同じWebアプリを Capacitor で包んで iOS / Android アプリ化する想定

## ローカル開発（VS Code）

前提: Node.js 20以上。

```bash
npm install
npm run dev
```

表示されたURL（通常 http://localhost:5173）をブラウザで開く。
VS Code + Copilot で編集する場合は、このフォルダをワークスペースとして開く。

ビルド確認:

```bash
npm run build
```

API（Worker）も含めてローカルで動かす場合は Wrangler を使う。

```bash
npm run build
npx wrangler dev
```

このときルートの `.dev.vars` に以下を書く（コミットしない）。

```text
DATABASE_URL=postgresql://...
```

## Neon のセットアップ

1. Neon でプロジェクトを作成する。
2. SQL Editor で `db/schema.sql` を実行する。
3. 接続文字列（`DATABASE_URL`）を控える。**GitHubにコミットしない。**

## Cloudflare のセットアップ

現在のCloudflareダッシュボードでは、新規Git連携アプリはWorkersとして作成される。
このリポジトリはWorkers形式（Static Assets + API Worker）に対応済み。

1. Cloudflare ダッシュボードの **Workers & Pages** → **Create application** →
   **From Git repository** → **Continue with GitHub** から
   `yoshinaga-app/azuki-games` を選ぶ。
2. 設定:
   - Project name: `azuki-games`
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Root directory の指定は不要（ルートの `wrangler.jsonc` が
     `apps/web/dist` を静的アセットとして配信する）
3. 環境変数（Secret）に `DATABASE_URL` を登録する
   （Neonの接続文字列。リポジトリには入れない）。
4. デプロイ後、`https://azuki-games.<アカウント>.workers.dev` で公開される。
   以後は `main` への push で自動デプロイされる。

## ゲームの追加方法

1. `games/<game-id>/` にゲームのドキュメント（と将来のソース）を置く。
2. `apps/web/src/games.ts` の一覧に `GameDefinition` を追加する。
3. 暫定方式（単一HTML）なら
   `apps/web/public/games/<game-id>/index.html` に置くと iframe で表示される。
4. 本実装では `packages/game-sdk` の `GameModule` を実装し、
   アプリ本体から遅延読み込みする形へ移行する。
5. ランキング対象にする場合は `db/schema.sql` の `games` テーブルにも行を追加する。

## API

### スコア送信

```http
POST /api/scores
Content-Type: application/json

{
  "gameId": "azuki-runner",
  "anonymousId": "端末ごとの匿名ID",
  "nickname": "よしなが",
  "score": 12345,
  "maxCombo": 42
}
```

### ランキング取得

```http
GET /api/rankings/azuki-runner
```

`DATABASE_URL` が未設定の場合、APIは `503` と
`{ "error": "database_not_configured" }` を返し、画面側は
「ランキングはまだ準備中です」と表示する。

## 現在の状態

- ゲーム選択画面、プレイ画面（試作HTMLの iframe 表示）、ランキング画面
- スコア保存・ランキング取得API（Neon接続）
- 認証は未実装。まずは匿名ID＋ニックネームで運用する想定
- 試作ゲーム単体からのスコア送信は未接続（TypeScript化のタイミングで接続）
