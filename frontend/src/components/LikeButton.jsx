import { useEffect, useState } from 'react';
import { apiFetch, getAuth } from '../api';
import { getFavorites, saveFavorites, syncFavoritesFromServer } from '../favoriteStorage';
import './LikeButton.css';

const LikeButton = ({ animalId, label = 'kedvencekhez adása', className = '' }) => {
  const [liked, setLiked] = useState(() => getFavorites().includes(animalId));
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const updateLiked = () => setLiked(getFavorites().includes(animalId));
    const syncLiked = () => {
      if (!getAuth()?.token) {
        setLiked(false);
        return;
      }
      syncFavoritesFromServer()
        .then((result) => setLiked((result.favorites || []).includes(String(animalId))))
        .catch(() => {});
    };

    window.addEventListener('allatborze-favorites-change', updateLiked);
    window.addEventListener('allatborze-auth-change', syncLiked);
    syncLiked();

    return () => {
      window.removeEventListener('allatborze-favorites-change', updateLiked);
      window.removeEventListener('allatborze-auth-change', syncLiked);
    };
  }, [animalId]);

  const toggleFavorite = async () => {
    if (!getAuth()?.token) {
      window.alert('A kedvencek módosításához jelentkezz be!');
      return;
    }
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      await apiFetch(`/auth/favorites/${animalId}`, {
        method: liked ? 'DELETE' : 'PUT',
        auth: true,
      });

      const favorites = getFavorites();
      const next = liked
        ? favorites.filter((id) => id !== animalId)
        : [...favorites.filter((id) => id !== animalId), animalId];
      saveFavorites(next);
      setLiked(!liked);
      window.dispatchEvent(new Event('allatborze-favorites-change'));
    } catch (error) {
      window.alert(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <button
      className={`like-button ${liked ? 'is-liked' : ''} ${className}`.trim()}
      type="button"
      aria-label={liked ? `${label}, eltávolítás a kedvencekből` : `${label} a kedvencekhez`}
      aria-pressed={liked}
      onClick={toggleFavorite}
      disabled={isSubmitting}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78a5.5 5.5 0 0 0 1.06-8.84Z" />
      </svg>
    </button>
  );
};

export default LikeButton;