/**
 * The recorded vectors are generated files, so each one imports the SDK
 * it was generated for. This repository depends on no SDK, by design -
 * the generator must not be able to reach into one - so those imports
 * resolve to nothing and an editor marks every vector as broken code.
 *
 * These declarations are the surface the README states a host SDK must
 * offer: a `CustomEventSet` and a `reportCustomEvent` the wrappers
 * forward to. Nothing here describes a real SDK's implementation; it
 * describes what a generated file is allowed to use, so a vector that
 * called something else would stop compiling here.
 *
 * Mirrors the TypeScript SDK: packages/core/src/reports/types/customEvents.ts
 * (CustomEventValue), packages/core/src/events/customEventType.ts
 * (CustomEventTypeValue), packages/core/src/network/types/customEventSet.ts,
 * and for the Node bridge packages/node-sdk/src/types/report.ts. Checked
 * 2026-08-20, the Node bridge's shape 2026-10-08, the int and float type ids
 * 2026-11-09. The Node names (EntityId, EntityReporter, entityId) are the
 * node-sdk entity names; the user names they replace (UserId/UserReporter/
 * userId) stay there as deprecated aliases. Checked 2026-11-25
 * against packages/node-sdk/src/types/report.ts on that rename's branch, which
 * is not yet on that repository's main, so re-check them once it lands. The
 * re-check is by hand: `npm run check:surfaces` reads only the set and entry
 * fields from packages/core and never opens packages/node-sdk, so a Node name
 * spelled differently upstream still compiles here.
 */

/**
 * The payload union the bridge accepts, as the SDK declares it. Widening
 * it to `unknown` costs the check its teeth: a wrapper handing the bridge
 * an object literal the SDK cannot encode would compile clean.
 */
type KeewanoCustomEventValue = string | number | boolean | Date | { x: number; y: number };

/** The payload type ids, closed the way the SDK's own union is closed. */
type KeewanoCustomEventTypeValue = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** The set the generated module exports for the SDK's init call. */
interface KeewanoCustomEventSet {
  version: number;
  eventCount: number;
  gzipData: Uint8Array;
  events: readonly { id?: number; name: string; type: KeewanoCustomEventTypeValue }[];
}

/** The bridge every generated wrapper forwards to. */
interface KeewanoCustomEventReporter {
  reportCustomEvent(event: { name: string; value?: KeewanoCustomEventValue }): void;
}

/** What the Node SDK accepts as an entity's id: a UUID string or a numeric id as a bigint. */
type KeewanoEntityId = string | bigint;

/** The Node SDK's bridge: the same event, named for the entity it belongs to. */
interface KeewanoPerEntityCustomEventReporter {
  reportCustomEvent(event: {
    entityId: KeewanoEntityId;
    name: string;
    value?: KeewanoCustomEventValue;
  }): void;
}

declare module '@keewano/react-native-sdk' {
  export type CustomEventSet = KeewanoCustomEventSet;
  export const Keewano: KeewanoCustomEventReporter;
}

declare module '@keewano/react-native-expo-sdk' {
  export type CustomEventSet = KeewanoCustomEventSet;
  export const Keewano: KeewanoCustomEventReporter;
}

declare module '@keewano/web-sdk' {
  export type CustomEventSet = KeewanoCustomEventSet;
  export const Keewano: KeewanoCustomEventReporter;
}

declare module '@keewano/node-sdk' {
  export type CustomEventSet = KeewanoCustomEventSet;
  export type EntityId = KeewanoEntityId;
  export type EntityReporter = KeewanoCustomEventReporter;
  export const Keewano: KeewanoPerEntityCustomEventReporter;
}
