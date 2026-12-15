import type { GameDefinition } from '@azuki-games/game-sdk';

export const games: GameDefinition[] = [
  {
    id: 'azuki-runner',
    title: 'あずきのいたずら大作戦',
    description:
      '部屋を走り回って物を壊しまくろう。コンボを伸ばして、あずきフィーバーで暴走だ！',
    image: '/images/azuki-sleeping.svg',
    published: true,
  },
  {
    id: 'coming-soon-1',
    title: '準備中',
    description: '次のゲームを考え中。お楽しみに。',
    published: false,
  },
  {
    id: 'coming-soon-2',
    title: '準備中',
    description: 'あずきの新しいいたずらが増える予定。',
    published: false,
  },
];
