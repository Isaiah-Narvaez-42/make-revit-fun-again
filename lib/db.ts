import { init } from "@instantdb/react";
import schema from "@/instant.schema";

// A fork must not silently publish edits to the original booth's world.
const appId = process.env.NEXT_PUBLIC_INSTANT_APP_ID;
export const db = appId ? init({ appId, schema }) : null;
export type WorldDatabase = NonNullable<typeof db>;
