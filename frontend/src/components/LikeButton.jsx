import { useEffect, useState } from 'react';
import { getAuth } from '../api';
import { getFavorites, saveFavorites } from '../favoriteStorage';
import './LikeButton.css';

const LikeButton = ({ animalId, label = 'kedvencekhez adása', className = '' }) => {
  const [liked, setLiked] = useState(() => getFavorites().includes(animalId));

  useEffect(() => {
    const updateLiked = () => setLiked(getFavorites().includes(animalId));
    window.addEventListener('allatborze-favorites-change', updateLiked);
    return () => window.removeEventListener('allatborze-favorites-change', updateLiked);
  }, [animalId]);

  const toggleFavorite = () => {
    if (!getAuth()?.token) {
      window.alert('A kedvencek módosításához jelentkezz be!');
      return;
    }

    const favorites = getFavorites();
    const next = favorites.includes(animalId)
      ? favorites.filter((id) => id !== animalId)
      : [...favorites, animalId];

    saveFavorites(next);
    setLiked(next.includes(animalId));
    window.dispatchEvent(new Event('allatborze-favorites-change'));
  };

  return (
    <button
      className={`like-button ${liked ? 'is-liked' : ''} ${className}`.trim()}
      type="button"
      aria-label={liked ? `${label}, eltávolítás a kedvencekből` : `${label} a kedvencekhez`}
      aria-pressed={liked}
      onClick={toggleFavorite}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78a5.5 5.5 0 0 0 1.06-8.84Z" />
      </svg>
    </button>
  );
};

export default LikeButton;