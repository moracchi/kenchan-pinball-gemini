// Ranking & High-Score Persistence for けんちゃんピンボール (Gemini Edition)

const STORAGE_KEY = 'kenchan_pinball_ranking_v1';
const LAST_NAME_KEY = 'kenchan_pinball_last_name_v1';

const DEFAULT_ENTRIES = [
  { id: 'seed-1', name: 'ダイヤマスター', score: 180000, maxCombo: 28, jackpots: 3, date: '2026/12/01', isSeed: true },
  { id: 'seed-2', name: '総武線とっきゅう', score: 120000, maxCombo: 22, jackpots: 2, date: '2026/12/02', isSeed: true },
  { id: 'seed-3', name: 'コーンスープ王', score: 85000, maxCombo: 18, jackpots: 1, date: '2026/12/03', isSeed: true },
  { id: 'seed-4', name: 'ナンバーテン', score: 50000, maxCombo: 14, jackpots: 1, date: '2026/12/04', isSeed: true },
  { id: 'seed-5', name: 'にじいろえんぴつ', score: 25000, maxCombo: 10, jackpots: 0, date: '2026/12/05', isSeed: true },
];

export const PRESET_NAMES = ['けんちゃん', 'パパ', 'ママ', 'おにいちゃん', 'ゲスト'];

export function getTitleForScore(score) {
  if (score >= 300000) return { rank: 'SSS', label: '伝説のけんちゃん神' };
  if (score >= 200000) return { rank: 'SS', label: '銀河総武線マスター' };
  if (score >= 120000) return { rank: 'S', label: 'ダイヤ＆ETC名人' };
  if (score >= 70000) return { rank: 'A', label: 'ポタージュの達人' };
  if (score >= 35000) return { rank: 'B', label: 'にじいろチャレンジャー' };
  return { rank: 'C', label: 'ピンボールルーキー' };
}

export function loadRanking() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [...DEFAULT_ENTRIES];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...DEFAULT_ENTRIES];
    }
    return parsed
      .filter((e) => e && typeof e.score === 'number' && typeof e.name === 'string')
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  } catch {
    return [...DEFAULT_ENTRIES];
  }
}

export function saveRanking(entries) {
  try {
    const trimmed = entries
      .slice()
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    return trimmed;
  } catch {
    return entries;
  }
}

export function addRankingEntry({ name, score, maxCombo = 0, jackpots = 0 }) {
  const cleanName = (name || 'けんちゃん').trim().slice(0, 12) || 'けんちゃん';
  const now = new Date();
  const date = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`;
  const id = `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const entry = {
    id,
    name: cleanName,
    score: Math.floor(score),
    maxCombo: Math.floor(maxCombo),
    jackpots: Math.floor(jackpots),
    date,
    isSeed: false,
  };
  const current = loadRanking();
  const updated = saveRanking([...current, entry]);
  try {
    localStorage.setItem(LAST_NAME_KEY, cleanName);
  } catch {
    // ignore storage errors
  }
  const rankIndex = updated.findIndex((e) => e.id === id);
  return {
    entries: updated,
    entry,
    rank: rankIndex >= 0 ? rankIndex + 1 : null,
    isTopRecord: rankIndex === 0,
  };
}

export function getLastPlayerName() {
  try {
    return localStorage.getItem(LAST_NAME_KEY) || 'けんちゃん';
  } catch {
    return 'けんちゃん';
  }
}

export function resetRanking() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return [...DEFAULT_ENTRIES];
}

export function getTopScore() {
  const list = loadRanking();
  return list.length > 0 ? list[0].score : 0;
}
