export const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'] as const;
export type Rank = (typeof RANKS)[number];

export const SUITS = ['D', 'C', 'H', 'S'] as const;
export type Suit = (typeof SUITS)[number];

export const RANK_VALUES: Record<Rank, number> = {
  '3': 0,
  '4': 1,
  '5': 2,
  '6': 3,
  '7': 4,
  '8': 5,
  '9': 6,
  '10': 7,
  J: 8,
  Q: 9,
  K: 10,
  A: 11,
  '2': 12,
};

export const SUIT_VALUES: Record<Suit, number> = {
  D: 0, // Diamonds (Bata)
  C: 1, // Clubs (Keriting)
  H: 2, // Hearts (Love Merah)
  S: 3, // Spades (Love Hitam)
};

export const SUIT_SYMBOLS: Record<Suit, string> = {
  D: '♦',
  C: '♣',
  H: '♥',
  S: '♠',
};

export const SUIT_LABELS: Record<Suit, string> = {
  D: 'Diamonds',
  C: 'Clubs',
  H: 'Hearts',
  S: 'Spades',
};

export const SUIT_LOCAL_LABELS: Record<Suit, string> = {
  D: 'Bata',
  C: 'Keriting',
  H: 'Love Merah',
  S: 'Love Hitam',
};

export const TABLE_EMOTES = ['🤣 Wkwkwk', '😏 Yakin?', '🥱 Kelamaan', '🤭 Kok pass?', '😜 Kena deh!', '🔥 Mantap!'] as const;

export const MAX_PLAY_CARDS = 5;

export const COMBINATION_TYPES = [
  'single',
  'double',
  'triple',
  'fullHouse',
  'straight',
  'flush',
  'boom',
] as const;
export type CombinationType = (typeof COMBINATION_TYPES)[number];

export const COMBINATION_LABELS: Record<CombinationType, string> = {
  single: 'Single',
  double: 'Double',
  triple: 'Triple',
  fullHouse: 'Full House',
  straight: 'Straight',
  flush: 'Flush',
  boom: 'Boom',
};

export interface GameRulesConfig {
  rankOrder: readonly Rank[];
  suitOrder: readonly Suit[];
  removeRank3AfterDeal: boolean;
  startingCardId: string;
  straightMinLength: number;
  straightAllowRank2: boolean;
  straightRequireEqualLength: boolean;
  boomSize: number;
  fullHouseCompareSuits: boolean;
  minPlayers: number;
  maxPlayers: number;
  turnDurationSeconds: number;
  passEliminatesFromTrick: boolean;
  reconnectGraceSeconds: number;
}

export const DEFAULT_GAME_RULES: GameRulesConfig = {
  rankOrder: RANKS,
  suitOrder: SUITS,
  removeRank3AfterDeal: false,
  startingCardId: '3S',
  straightMinLength: 5,
  straightAllowRank2: false,
  straightRequireEqualLength: true,
  boomSize: 4,
  fullHouseCompareSuits: true,
  minPlayers: 2,
  maxPlayers: 4,
  turnDurationSeconds: 15,
  passEliminatesFromTrick: false,
  reconnectGraceSeconds: 60,
};

export const CHAT_MAX_LENGTH = 300;
export const CHAT_MAX_HISTORY = 100;
export const NICKNAME_MIN_LENGTH = 1;
export const NICKNAME_MAX_LENGTH = 18;
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const AVATAR_COLORS = [
  '#4F4668', // muted purple
  '#5C4638', // muted bronze
  '#3A526B', // muted slate blue
  '#3E6B52', // muted forest
] as const;
