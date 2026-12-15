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
    id: 'azuki-shooter',
    title: 'あずきシューター',
    description:
      'ライドで5つのエリアを巡って的を撃ちまくろう。長押し連射で爽快に、ペンペンは撃たないで！',
    image: '/images/azuki-sleeping.svg',
    published: true,
  },
  {
    id: 'coming-soon-2',
    title: '準備中',
    description: 'あずきの新しいいたずらが増える予定。',
    published: false,
  },
];
