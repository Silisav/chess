import { useEffect, useLayoutEffect } from 'react';
import { setPlaying } from '../pwa';
import { type Profile, useProfiles } from '../store';
import { GameLoader } from './GameLoader';
import { HomeScreen } from './HomeScreen';
import { replaceWith, usePlace } from './navigation';
import { Opening } from './Problem';
import { ProgressScreen } from './ProgressScreen';
import { PuzzleLoader } from './PuzzleLoader';
import { PuzzleThemesScreen } from './PuzzleThemesScreen';
import { followPreferences, unfollowPreferences } from './preferences';
import { WhoScreen } from './WhoScreen';

/** Uses the player's own language, look, board and help while they are playing. */
function useFollowProfile(profile: Profile | undefined) {
  useLayoutEffect(() => {
    if (profile) followPreferences(profile);
  }, [profile]);

  const nobody = !profile;
  useLayoutEffect(() => {
    if (nobody) unfollowPreferences();
  }, [nobody]);
}

export function App() {
  const profiles = useProfiles();
  const place = usePlace();
  const profile = profiles?.find(({ id }) => id === place?.profileId);
  useFollowProfile(profile);

  useEffect(() => {
    if (!profiles) return;
    // Someone who has the device to themselves does not need to be asked who they are.
    const only = profiles.length === 1 ? profiles[0] : undefined;
    if (!place) replaceWith(only ? { profileId: only.id } : {});
  }, [profiles, place]);

  const playing = Boolean(place?.gameId || (place?.puzzles && place.puzzles !== 'themes'));
  useEffect(() => setPlaying(playing), [playing]);

  if (!profiles || !place) return <Opening />;
  if (!profile) return <WhoScreen profiles={profiles} />;
  if (place.progress) return <ProgressScreen profile={profile} />;
  if (place.puzzles === 'themes') return <PuzzleThemesScreen profile={profile} />;
  if (place.puzzles) return <PuzzleLoader set={place.puzzles} profile={profile} />;
  if (!place.gameId) return <HomeScreen profile={profile} profiles={profiles} />;
  return (
    <GameLoader
      key={place.gameId}
      id={place.gameId}
      review={place.review ?? false}
      profile={profile}
      profiles={profiles}
    />
  );
}
