import type { SamplePhoto } from '../types';

export const SAMPLE_PHOTOS: SamplePhoto[] = [
  {
    id: 'sample-hardware',
    title: 'Hardware Fasteners',
    subtitle: 'Brass hex nuts, steel bolts & copper washers',
    imageUrl: '/src/assets/images/sample_hardware_fasteners_1796940853694.jpg',
    defaultPrompt: 'Count and differentiate nuts, bolts, and washers by material and type',
  },
  {
    id: 'sample-citrus',
    title: 'Citrus Assortment',
    subtitle: 'Lemons, limes & tangerines on stone counter',
    imageUrl: '/src/assets/images/sample_citrus_produce_1796940854217.jpg',
    defaultPrompt: 'Count each citrus fruit and differentiate by variety',
  },
  {
    id: 'sample-tokens',
    title: 'Game Pieces & Tokens',
    subtitle: 'Poker chips, six-sided dice & brass tokens',
    imageUrl: '/src/assets/images/sample_coins_tokens_1796940854666.jpg',
    defaultPrompt: 'Count all pieces and differentiate chips, dice, and tokens',
  },
];
