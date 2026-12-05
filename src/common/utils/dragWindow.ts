import { ipcRenderer } from 'electron';
import { onBeforeUnmount } from 'vue';

export default function useDrag() {
  let active: { id: number; surface: HTMLElement } | undefined;

  const end = (phase: 'finish' | 'cancel') => {
    const pointer = active;
    if (!pointer) return;
    active = undefined;
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onCancel);
    pointer.surface.removeEventListener('lostpointercapture', onCancel);
    window.removeEventListener('blur', onBlur);
    if (pointer.surface.hasPointerCapture(pointer.id)) pointer.surface.releasePointerCapture(pointer.id);
    ipcRenderer.send('launcher:drag', phase);
  };
  const onUp = (event: PointerEvent) => { if (active?.id === event.pointerId) end('finish'); };
  const onCancel = (event: PointerEvent) => { if (active?.id === event.pointerId) end('cancel'); };
  const onBlur = () => end('cancel');

  const onPointerDown = (event: PointerEvent) => {
    const target = event.target as Element;
    const surface = target.closest<HTMLElement>('.rubick-select');
    if (!surface || active || event.button !== 0 || !event.isPrimary ||
        target.closest('input, textarea, button, a, select, [contenteditable], [role="button"]')) return;
    try { surface.setPointerCapture(event.pointerId); } catch { return; }
    event.preventDefault();
    active = { id: event.pointerId, surface };
    surface.addEventListener('lostpointercapture', onCancel);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onBlur);
    ipcRenderer.send('launcher:drag', 'start');
  };

  onBeforeUnmount(onBlur);
  return { onPointerDown };
}
