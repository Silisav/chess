import { localeSetting } from '../i18n';
import { aidSettings, boardViewSetting, type Setting, themeSetting } from '../settings';
import { type Preferences, type Profile, updateProfile } from '../store';

/** Every choice that belongs to a player. */
const SETTINGS: { [Name in keyof Preferences]: Setting<Preferences[Name]> } = {
  locale: localeSetting,
  theme: themeSetting,
  boardView: boardViewSetting,
  ...aidSettings,
};

const NAMES = Object.keys(SETTINGS) as (keyof Preferences)[];

/** The choices in use now, which a new player starts with. */
export const currentPreferences = () =>
  Object.fromEntries(NAMES.map((name) => [name, SETTINGS[name].get()])) as unknown as Preferences;

function follow<Name extends keyof Preferences>(name: Name, profile: Profile) {
  const setting: Setting<Preferences[Name]> = SETTINGS[name];
  const value: Preferences[Name] = profile[name];
  setting.follow(value, (changed) => void updateProfile(profile.id, { [name]: changed }));
}

/** Uses a player's own choices, and saves what they change with their profile. */
export function followPreferences(profile: Profile) {
  for (const name of NAMES) follow(name, profile);
}

export function unfollowPreferences() {
  for (const name of NAMES) SETTINGS[name].unfollow();
}
