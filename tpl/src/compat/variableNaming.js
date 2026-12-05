// The inspected a26fe14e@1.0.2 build expects a name in `to`, but
// launches `form` with an empty input and computes names on each keystroke.
const trim = (value) => (typeof value === 'string' ? value.trim() : '');
const withTitles = (setList) => (items) =>
  setList(items.filter((item) => trim(item?.title)));

export default function adaptVariableNaming(request, definitions) {
  const payload = trim(request?.payload);
  const code = request?.code === 'to' && !payload ? 'form' : request?.code;
  const definition = definitions?.[code];
  if ((code !== 'to' && code !== 'form') || definition?.mode !== 'list') {
    return { action: request, definition };
  }

  const { enter, search, ...args } = definition.args || {};
  return {
    action: {
      ...request,
      code,
      payload: payload || null,
      type: code === 'form' ? 'text' : request.type,
    },
    definition: {
      mode: 'list',
      args: {
        ...args,
        enter: enter && ((action, done) => enter(action, withTitles(done))),
        search:
          search &&
          ((action, query, done) => {
            const input = trim(query);
            if (!input && code === 'form') return done([]);
            return search(action, input, withTitles(done));
          }),
        select: (_action, item) => {
          // Keep the plugin's conversions, but don't use its blind key tap.
          if (window.utools.hideMainWindowPasteText(item.title))
            window.utools.outPlugin();
        },
      },
    },
  };
}
