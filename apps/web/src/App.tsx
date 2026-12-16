import { useEffect, useState } from 'react';
import { games } from './games';

type Route =
  | { name: 'home' }
  | { name: 'play'; gameId: string }
  | { name: 'ranking'; gameId?: string };

function parseRoute(): Route {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash.startsWith('/play/')) {
    return { name: 'play', gameId: hash.slice('/play/'.length) };
  }
  if (hash === '/ranking') return { name: 'ranking' };
  if (hash.startsWith('/ranking/')) {
    return { name: 'ranking', gameId: hash.slice('/ranking/'.length) };
  }
  return { name: 'home' };
}

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parseRoute);
  useEffect(() => {
    const onChange = () => setRoute(parseRoute());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export default function App() {
  const route = useRoute();

  if (route.name === 'play') {
    return <PlayPage gameId={route.gameId} />;
  }
  if (route.name === 'ranking') {
    return <RankingPage initialGameId={route.gameId} />;
  }
  return <HomePage />;
}

function HomePage() {
  return (
    <main className="page">
      <header className="hero">
        <img
          className="hero-image"
          src="/images/azuki-sleeping.svg"
          alt="ピンクのベッドでペンギンのぬいぐるみと眠るあずき"
        />
        <div className="hero-text">
          <h1>あずきゲームズ</h1>
          <p>飼い犬あずきの、いたずらゲーム集。</p>
        </div>
      </header>

      <section aria-label="ゲーム一覧">
        <h2>ゲームを選んでね</h2>
        <div className="game-list">
          {games.map((game) => (
            <article key={game.id} className="game-card">
              {game.image ? (
                <img className="game-card-image" src={game.image} alt="" />
              ) : (
                <div className="game-card-image game-card-placeholder" aria-hidden="true">
                  🐾
                </div>
              )}
              <div className="game-card-body">
                <h3>{game.title}</h3>
                <p>{game.description}</p>
                {game.published ? (
                  <a className="button" href={`#/play/${game.id}`}>
                    あそぶ
                  </a>
                ) : (
                  <span className="button button-disabled">準備中</span>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      <nav className="footer-nav">
        <a href="#/ranking">ランキングを見る</a>
      </nav>
    </main>
  );
}

function PlayPage({ gameId }: { gameId: string }) {
  const game = games.find((g) => g.id === gameId && g.published);

  if (!game) {
    return (
      <main className="page">
        <p>このゲームはまだ遊べません。</p>
        <a className="button" href="#/">
          ゲーム選択へ戻る
        </a>
      </main>
    );
  }

  return (
    <main className="play-page">
      <div className="play-bar">
        <a href="#/">← ゲーム選択</a>
        <span>{game.title}</span>
        <a href={`#/ranking/${game.id}`}>ランキング</a>
      </div>
      <iframe
        className="game-frame"
        src={`/games/${game.id}/index.html`}
        title={game.title}
        allow="autoplay; fullscreen"
      />
    </main>
  );
}

interface RankingEntry {
  nickname: string;
  score: number;
  maxCombo: number;
  createdAt: string;
}

function RankingPage({ initialGameId }: { initialGameId?: string }) {
  const publishedGames = games.filter((g) => g.published);
  const [gameId, setGameId] = useState<string>(
    publishedGames.some((g) => g.id === initialGameId)
      ? (initialGameId as string)
      : publishedGames[0]?.id ?? 'azuki-runner',
  );
  const currentGame = publishedGames.find((g) => g.id === gameId);
  const [entries, setEntries] = useState<RankingEntry[] | null>(null);
  const [message, setMessage] = useState<string>('読み込み中…');

  useEffect(() => {
    let cancelled = false;
    setEntries(null);
    setMessage('読み込み中…');
    fetch(`/api/rankings/${gameId}`)
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !data || !Array.isArray(data.entries)) {
          setEntries([]);
          setMessage(
            data?.error === 'database_not_configured'
              ? 'ランキングはまだ準備中です（データベース未設定）。'
              : 'ランキングを取得できませんでした。',
          );
          return;
        }
        setEntries(data.entries);
        setMessage(data.entries.length === 0 ? 'まだ記録がありません。' : '');
      })
      .catch(() => {
        if (cancelled) return;
        setEntries([]);
        setMessage('ランキングを取得できませんでした。');
      });
    return () => {
      cancelled = true;
    };
  }, [gameId]);

  return (
    <main className="page">
      <h1>ランキング</h1>
      <div className="ranking-tabs" role="tablist" aria-label="ゲーム選択">
        {publishedGames.map((g) => (
          <button
            key={g.id}
            type="button"
            role="tab"
            aria-selected={g.id === gameId}
            className={g.id === gameId ? 'ranking-tab ranking-tab-active' : 'ranking-tab'}
            onClick={() => setGameId(g.id)}
          >
            {g.title}
          </button>
        ))}
      </div>
      <p className="ranking-game-name">{currentGame?.title}</p>
      {message && <p className="notice">{message}</p>}
      {entries && entries.length > 0 && (
        <ol className="ranking-list">
          {entries.map((entry, index) => (
            <li key={`${entry.nickname}-${entry.createdAt}-${index}`}>
              <span className="ranking-rank">{index + 1}</span>
              <span className="ranking-nickname">{entry.nickname}</span>
              <span className="ranking-score">{entry.score.toLocaleString()}点</span>
              <span className="ranking-combo">最大{entry.maxCombo}コンボ</span>
            </li>
          ))}
        </ol>
      )}
      <nav className="footer-nav">
        <a href="#/">ゲーム選択へ戻る</a>
      </nav>
    </main>
  );
}
