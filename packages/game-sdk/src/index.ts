/**
 * ゲームとアプリ本体（シェル）の共通インターフェース。
 *
 * 新しいゲームはこの GameModule を実装し、アプリ本体から
 * 遅延読み込み（dynamic import）される想定。
 * 現在の azuki-runner は試作HTMLを iframe で表示する暫定方式で、
 * 将来このインターフェースに沿って TypeScript 化する。
 */

export interface ScoreResult {
  gameId: string;
  score: number;
  maxCombo?: number;
  metadata?: Record<string, unknown>;
}

export interface GameContext {
  /** ゲームID（例: "azuki-runner"） */
  gameId: string;
  /** 匿名ユーザーID（端末ごとに発行） */
  anonymousId: string;
  /** ニックネーム */
  nickname: string;
  /** 音量 0〜1 */
  volume: number;
  /** スコアをサーバーへ送信する */
  submitScore: (result: ScoreResult) => Promise<void>;
  /** ゲーム選択画面へ戻る */
  exitToHome: () => void;
}

export interface GameModule {
  /** ゲームを container の中に表示して開始する */
  mount: (container: HTMLElement, context: GameContext) => void;
  /** イベントリスナーやタイマーを片付ける */
  destroy: () => void;
  /** 一時停止（画面遷移・タブ非表示時など） */
  pause?: () => void;
  /** 再開 */
  resume?: () => void;
}

export interface GameDefinition {
  id: string;
  title: string;
  description: string;
  /** カード画像のパス */
  image?: string;
  /** 公開中かどうか（false は「準備中」表示） */
  published: boolean;
}
