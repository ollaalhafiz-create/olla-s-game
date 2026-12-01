import type { FriendEntry } from '../types/game';

const PROFILE_KEY = 'apex_pro_social_profile_v1';
const FRIENDS_KEY = 'apex_pro_friends_list_v1';

export interface PlayerSocialProfile {
  friendCode: string;
  displayName: string;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCode(len = 6): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export function loadSocialProfile(): PlayerSocialProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerSocialProfile>;
      if (
        typeof parsed.friendCode === 'string' &&
        parsed.friendCode.length >= 5
      ) {
        return {
          friendCode: parsed.friendCode.toUpperCase(),
          displayName:
            typeof parsed.displayName === 'string' &&
            parsed.displayName.trim().length > 0
              ? parsed.displayName.trim().slice(0, 20)
              : 'متسابق Apex',
        };
      }
    }
  } catch {
    // Ignore parse error
  }
  const fresh: PlayerSocialProfile = {
    friendCode: generateCode(6),
    displayName: 'متسابق Apex',
  };
  saveSocialProfile(fresh);
  return fresh;
}

export function saveSocialProfile(profile: PlayerSocialProfile): void {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}

export function loadFriendsList(): FriendEntry[] {
  try {
    const raw = window.localStorage.getItem(FRIENDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (f): f is FriendEntry =>
        Boolean(f) &&
        typeof f.code === 'string' &&
        typeof f.name === 'string' &&
        typeof f.addedAt === 'number'
    );
  } catch {
    return [];
  }
}

export function saveFriendsList(friends: FriendEntry[]): void {
  try {
    window.localStorage.setItem(FRIENDS_KEY, JSON.stringify(friends));
  } catch {
    // Ignore storage errors
  }
}
