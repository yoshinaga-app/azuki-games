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
    id: 'azuki-tsumitsumi',
    title: 'あずきつみつみ',
    description:
      'チワワからゴールデンまで、同じ犬同士を合体させて大きく育てよう。最後はあずき！',
    image: '/images/azuki-sleeping.svg',
    published: true,
  },
  {
    id: 'azuki-rhythm',
    title: 'あずきリズム',
    description:
      '夜のジャズバーでスネアを叩くリズムゲーム。中心がドン、縁がカッ。2曲から選べるよ。',
    image: '/images/azuki-sleeping.svg',
    published: true,
  },
  {
    id: 'azuki-roguelite',
    title: 'あずきのぷにぷに大冒険',
    description:
      '敵の群れを倒してレベルアップ、強化を選んで生き残るローグライト。ヘイヘイ召喚で一気に攻めよう。',
    image: '/images/azuki-sleeping.svg',
    published: true,
  },
];
