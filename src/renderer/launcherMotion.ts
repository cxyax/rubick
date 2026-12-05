type Command = 'prepare' | 'enter' | 'exit' | 'reset';

export function createLauncherMotion(root: HTMLElement) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current: Animation | undefined;
  const shown = { opacity: '1', transform: 'none' };
  const hidden = () => ({ opacity: '0', transform: reducedMotion.matches ? 'none' : 'scale(0.965)' });
  const apply = ({ opacity, transform }) => {
    root.style.opacity = opacity;
    root.style.transform = transform;
  };

  return (command: Command) => {
    if (command === 'reset' || command === 'prepare') {
      current?.cancel();
      current = undefined;
      apply(command === 'reset' ? shown : hidden());
      return;
    }
    const entering = command === 'enter';
    const style = getComputedStyle(root);
    // Reversals start from the current rendered pose rather than jumping to an endpoint.
    const start = { opacity: style.opacity, transform: reducedMotion.matches ? 'none' : style.transform };
    const end = entering ? shown : hidden();
    current?.cancel();
    const animation = root.animate([start, end], {
      duration: reducedMotion.matches ? 85 : entering ? 180 : 120,
      easing: entering ? 'cubic-bezier(0.2, 0.8, 0.2, 1)' : 'cubic-bezier(0.4, 0, 1, 1)',
      fill: 'both',
    });
    current = animation;
    return animation.finished.then(() => {
      if (current !== animation) return;
      apply(end);
      animation.cancel();
      current = undefined;
    }, () => undefined);
  };
}
