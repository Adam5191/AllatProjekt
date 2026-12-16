import { apiFetch } from './api';

const STORAGE_KEY = 'allatborze-favorites';

export const getFavorites = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
};

export const saveFavorites = (favorites) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites));
};

export const clearFavorites = () => {
  localStorage.removeItem(STORAGE_KEY);
};

export const syncFavoritesFromServer = async () => {
  const result = await apiFetch('/auth/favorites', { auth: true });
  const ids = (result.favorites || []).map((id) => String(id));
  saveFavorites(ids);
  return result;
};

export const migrateLegacyFavorites = async () => {
  const legacyIds = getFavorites();
  if (!legacyIds.length) return syncFavoritesFromServer();

  for (const id of legacyIds) {
    await apiFetch(`/auth/favorites/${id}`, { method: 'PUT', auth: true });
  }

  clearFavorites();
  return syncFavoritesFromServer();
};
