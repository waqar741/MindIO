// Plain Node can't import the TypeScript source, so read the defaults with tsx.
import { register } from "tsx/esm/api";
const stop = register();
export const { defaults } = await import("../src/shared/types.ts");
await stop();
