import { useEffect, useLayoutEffect } from 'react';
import { localeSetting } from '../i18n';
import { boardViewSetting, themeSetting } from '../settings';
import { type Profile, updateProfile, useProfiles } from '../store';
import { GameLoader } from './GameLoader';
import { HomeScreen } from './HomeScreen';
import { replaceWith, usePlace } from './navigation';
import { PuzzleLoader } from './PuzzleLoader';
import { PuzzleThemesScreen } from './PuzzleThemesScreen';
import { WhoScreen } from './WhoScreen';

/** Uses the player's own language, look and board while they are playing. */
function useFollowProfile(profile: Profile | undefined) {
  useLayoutEffect(() => {
    if (!profile) return;
    const { id } = profile;
    localeSetting.follow(profile.locale, (locale) => void updateProfile(id, { locale }));
    themeSetting.follow(profile.theme, (theme) => void updateProfile(id, { theme }));
    boardViewSetting.follow(
      profile.boardView,
      (boardView) => void updateProfile(id, { boardView }),
    );
  }, [profile]);

  const nobody = !profile;
  useLayoutEffect(() => {
    if (!nobody) return;
    localeSetting.unfollow();
    themeSetting.unfollow();
    boardViewSetting.unfollow();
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

  if (!profiles || !place) return null;
  if (!profile) return <WhoScreen profiles={profiles} />;
  if (place.puzzles === 'themes') return <PuzzleThemesScreen profile={profile} />;
  if (place.puzzles) return <PuzzleLoader set={place.puzzles} profile={profile} />;
  if (!place.gameId) return <HomeScreen profile={profile} profiles={profiles} />;
  return <GameLoader key={place.gameId} id={place.gameId} profile={profile} profiles={profiles} />;
}
