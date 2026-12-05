// The OS only gives us a revision, not a copy time. The previous observed
// revision's sample time is a conservative bound for when the copy occurred.
const MAX_SAMPLE_GAP_MS = 2000;

export class ClipboardFreshness {
  private revision?: string;
  private sampledAt?: number;
  private changedAfter?: number;

  observe(revision: string, at: number) {
    const previous = this.sampledAt;
    if (previous === undefined || at < previous || at - previous > MAX_SAMPLE_GAP_MS) {
      this.changedAfter = undefined;
    } else if (this.revision !== revision) {
      this.changedAfter = previous;
    }
    this.revision = revision;
    this.sampledAt = at;
  }

  isRecent(seconds: number, now: number) {
    return this.sampledAt !== undefined && now >= this.sampledAt &&
      now - this.sampledAt <= MAX_SAMPLE_GAP_MS && this.changedAfter !== undefined &&
      now - this.changedAfter <= seconds * 1000;
  }
}
