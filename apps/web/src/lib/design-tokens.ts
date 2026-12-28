export const COLORS = {
  ink: '#131A3A',
  inkSoft: '#59617F',
  cobalt: '#2743E3',
  cobaltDark: '#1B31B5',
  cobaltTint: '#EEF1FF',
  line: '#DFE3F0',
  ground: '#F6F7FC',
  paper: '#FFFFFF',
} as const;

/** 推し色: チャンネルの並び順に割り当てる。上に置く文字は必ずinkを使う。 */
export const OSHI_COLORS = ['#FF7FA6', '#FFC83D', '#3DD1B5'] as const;

export const oshiColor = (index: number) => OSHI_COLORS[index % OSHI_COLORS.length]!;
