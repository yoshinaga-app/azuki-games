# あずきのいたずら大作戦（azuki-runner）

三人称視点コース型ランナー。スワイプでレーン移動・ジャンプ・スライディングし、
物を壊してコンボを伸ばし、障害物でマイナス、あずきフィーバーで暴れ回る30秒ゲーム。

## 現在の状態（暫定）

試作は単一HTML（画像・音声などを内蔵）として、以下に配置している。

```text
apps/web/public/games/azuki-runner/index.html
```

アプリ本体はこのHTMLを iframe で表示する（`/games/azuki-runner/index.html`）。

## 移行方針

1. まずはこの形で公開し、反応を見る。
2. 次に `packages/game-sdk` の `GameModule` インターフェースに沿って
   TypeScript で書き直し、この `games/azuki-runner/` 配下にソースを置く。
3. スコア送信は `GameContext.submitScore` 経由で `/api/scores` に送る。
   （試作HTML単体ではスコア送信は未接続）
