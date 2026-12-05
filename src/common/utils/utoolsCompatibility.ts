/** Version checks observed in these shipped plugin builds, not a global uTools version. */
const profiles = {
  rename: { version: '2.2.1', apiVersion: '7.0.0', localDb: false },
  translatehub: { version: '1.3.13', apiVersion: '7.0.0', localDb: false },
  notes: { version: '1.15.0', apiVersion: '7.2.0', localDb: true },
  calc: { version: '2.0.4', apiVersion: '7.8.0', localDb: true },
  collection: { version: '4.2.1', apiVersion: '7.8.0', localDb: true },
  quickweb: { version: '4.1.2', apiVersion: '7.8.0', localDb: true },
} as const;

type ImportedPlugin = {
  name: string;
  source?: string;
  sourcePluginName?: string;
  version?: string;
};

export function utoolsProfile(plugin?: ImportedPlugin) {
  if (plugin?.source !== 'utools') return;
  const id = plugin.sourcePluginName;
  if (!Object.prototype.hasOwnProperty.call(profiles, id)) return;
  const profile = profiles[id as keyof typeof profiles];
  if (plugin.version === profile.version) return profile;
}

export function utoolsDbKey(plugin?: ImportedPlugin) {
  // A full allDocs() must not expose Rubick settings or another plugin's notes.
  // Keep these namespaces stable if the plugin is subsequently updated.
  if (plugin?.source !== 'utools' || !/^utools-[a-f0-9]{32}$/.test(plugin.name)) return;
  if (Object.prototype.hasOwnProperty.call(profiles, plugin.sourcePluginName) &&
      profiles[plugin.sourcePluginName as keyof typeof profiles].localDb)
    return 'RUBICK_UTOOLS/' + plugin.name;
}

export function isTranslationHub(plugin?: ImportedPlugin) {
  return plugin?.sourcePluginName === 'translatehub' && !!utoolsProfile(plugin);
}

// This preload-only build has two list entry points and a legacy paste sequence.
export function isVariableNamingPlugin(plugin?: ImportedPlugin) {
  return plugin?.source === 'utools' && plugin.sourcePluginName === 'a26fe14e' && plugin.version === '1.0.2';
}

export function isRandomDataPlugin(plugin?: ImportedPlugin) {
  return plugin?.source === 'utools' && plugin.sourcePluginName === 'zrzh7c4c' && plugin.version === '3.0.2';
}
