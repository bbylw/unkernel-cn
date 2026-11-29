// Nimbus checks types with a plain tsc pass, which cannot resolve `.astro`
// imports. It injects a virtual shim under this name; on Windows that lookup
// misses, so the file exists here with the same declaration. Astro's own
// check still type-checks the components themselves.
declare module "*.astro" {
  import type { AstroComponentFactory } from "astro/runtime/server/index.js";
  const Component: AstroComponentFactory;
  export default Component;
}