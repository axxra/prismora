/** Preload for a child process: moves "now" forward by LATER_DAYS, then the entry prints a hash of every template. */
const Real = Date;
const shift = Number(process.env.LATER_DAYS ?? 0) * 86_400_000;
class Later extends Real {
  constructor(...args: unknown[]) {
    if (args.length) super(...(args as [number]));
    else super(Real.now() + shift);
  }
  static override now() { return Real.now() + shift; }
}
globalThis.Date = Later as DateConstructor;
