type Feature = {
  code: string;
  cmds: unknown[];
  explain?: string;
  platform?: string[];
  dynamic?: boolean;
};

export function quickLaunchCommand(feature: Feature, platform: string) {
  if (feature?.dynamic !== true ||
      (feature.platform?.length && !feature.platform.includes(platform))) return;
  return feature.cmds?.find((cmd): cmd is string => typeof cmd === 'string' && !!cmd.trim());
}

/** Package features take precedence over registrations made by the previous copy. */
export function retainDynamicFeatures(builtIn: Feature[], previous: Feature[] = []) {
  const codes = new Set(builtIn.map(({ code }) => code));
  return [...builtIn, ...previous.filter((feature) => feature.dynamic === true && !codes.has(feature.code))];
}

/** The random-data plugin records both its command order and enabled switches in Rubick's DB. */
export function restoreRandomDataFeatures(features: Feature[], order: string[], docs: any[]) {
  const byId = new Map(docs.map((doc) => [doc._id, doc.data]));
  const commands = [...new Set(order)].flatMap((id) => {
    const data = byId.get(id);
    if (typeof id !== 'string' || !id.startsWith('cmd-') ||
        data?.code !== id || data.feature !== true || typeof data.content !== 'string' ||
        !Array.isArray(data.cmds) || !data.cmds.some((cmd) => typeof cmd === 'string' && cmd.trim())) return [];
    return [{
      code: id,
      explain: typeof data.explain === 'string' ? data.explain : '',
      cmds: data.cmds.filter((cmd) => typeof cmd === 'string' && cmd.trim()),
      dynamic: true,
    }];
  });
  return [...features.filter(({ code }) => !code.startsWith('cmd-')), ...commands];
}
