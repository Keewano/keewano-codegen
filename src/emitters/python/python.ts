/**
 * The Python emitter. The generated file lives in the customer's own
 * package, never inside the SDK: a wheel installed with pip lands in
 * site-packages, which the developer does not own and every upgrade
 * overwrites. So the SDK exposes a public seam - `CustomEventSet` and
 * the id-based `KeewanoCodegen` entry points - and this file writes
 * against it, as `docs/custom-events.md` in the Python SDK specifies.
 *
 * Python has no overloading, so the bridge names one entry point per
 * payload type and each wrapper calls its own.
 *
 * One file serves both halves of the Python SDK, which ship in a single
 * package and are initialized from the same `CUSTOM_EVENT_SET`: every event
 * gets a client wrapper, `report_<name>(...)`, over `KeewanoCodegen`, and a
 * server wrapper, `server_report_<name>(entity_id, ...)`, over
 * `KeewanoServerCodegen` - the same payload routing with the id of the
 * entity it reports on first. The prefix keeps the two apart without a
 * namespace, and since every server name is a client name with it prepended,
 * two events collide on the server side exactly when they collide on the
 * client side. The map travels as base64 through `from_gzip_base64`, never as
 * a `bytes([...])` literal:
 * a literal of any real size bloats the file and is slow to parse.
 * Deterministic by construction, like every emitter here.
 */

import type { PythonPayload } from './types/python';
import type { CustomEventTypeValue } from '../../events/customEventType';
import type { ParsedEvent } from '../../events/types/event';
import type { BuiltEvents } from '../../set/types/buildCustomEventSet';
import type { Emitter } from '../types/emitter';

import { noEventsCommentFor, renderLineCommentHeader } from '../lineCommentHeader';

const PYTHON = {
  INDENT: '    ',
  MODULE: 'keewano_sdk',
  SET_TYPE: 'CustomEventSet',
  BRIDGE: 'KeewanoCodegen',
  SERVER_BRIDGE: 'KeewanoServerCodegen',
  SERVER_PREFIX: 'server_',
  /** The SDK's alias for what a server call accepts as an entity id (int, GUID str or uuid.UUID). */
  ENTITY_ID_TYPE: 'EntityId',
  COMMENT: '#',
  FORMATTER_HINT: 'black, ruff, flake8',
} as const;

/**
 * Per payload type: what the wrapper takes, and which entry point it
 * calls. `timestamp` and `price_usd_cent` go through the unsigned one
 * because that is what they are on the wire - the same routing the
 * Kotlin and Swift wrappers use - and the type the backend applies
 * comes from the registered map, not from which entry point was called.
 * `int` calls `report_custom_event_int` and `float` calls
 * `report_custom_event_float`: a signed `int32` and a `float32` are
 * different bytes from a `uint32`, so they cannot share its entry point.
 */
const PAYLOAD_BY_TYPE: Readonly<Record<CustomEventTypeValue, PythonPayload>> = {
  0: { parameters: '', argument: '', method: 'report_custom_event' },
  1: { parameters: 'value: str', argument: ', value', method: 'report_custom_event_str' },
  2: { parameters: 'value: int', argument: ', value', method: 'report_custom_event_uint' },
  3: { parameters: 'value: bool', argument: ', value', method: 'report_custom_event_bool' },
  4: { parameters: 'value: int', argument: ', value', method: 'report_custom_event_uint' },
  5: {
    parameters: 'x: int, y: int',
    argument: ', x, y',
    method: 'report_custom_event_ushort_pair',
  },
  6: { parameters: 'value: int', argument: ', value', method: 'report_custom_event_uint' },
  7: { parameters: 'value: int', argument: ', value', method: 'report_custom_event_int' },
  8: { parameters: 'value: float', argument: ', value', method: 'report_custom_event_float' },
};

class PythonEmitter implements Emitter {
  private readonly target: string;

  /** The registry hands over the key it registered this emitter under; nothing here repeats it. */
  constructor(target: string) {
    this.target = target;
  }

  /** The one spelling that is many-to-one, which is why the boundary asks at all. */
  reporterNameFor(name: string): string {
    return `report_${snakeCase(name)}`;
  }

  emit({ events, built }: BuiltEvents): string {
    const sections = [
      renderLineCommentHeader({
        events,
        regenerateCommand: `keewano-codegen --target ${this.target} --code <directory of this file>`,
        formatterHint: PYTHON.FORMATTER_HINT,
        commentPrefix: PYTHON.COMMENT,
      }),
      renderImport(events),
      renderSetExport(built),
    ];
    /** PEP 8 spacing: two blank lines before and between top-level definitions. */
    return `${sections.join('\n\n')}\n\n\n${renderWrappers(events)}\n`;
  }
}

/**
 * Only what the file goes on to use: without wrappers there is no bridge
 * to import, and the host lints this file with its own settings - an
 * unused import it was told to commit and never edit would flag there.
 */
function renderImport(events: readonly ParsedEvent[]): string {
  const names =
    events.length === 0
      ? [PYTHON.SET_TYPE]
      : [PYTHON.SET_TYPE, PYTHON.BRIDGE, PYTHON.SERVER_BRIDGE, PYTHON.ENTITY_ID_TYPE];
  return `from ${PYTHON.MODULE} import ${names.join(', ')}`;
}

/**
 * The set the developer passes to `initialize()`. It is emitted even for
 * an empty event list: an SDK still has to be told that this project has
 * no custom events, and version 0 is how the contract spells that.
 */
function renderSetExport(built: BuiltEvents['built']): string {
  const base64 = Buffer.from(built.gzipData).toString('base64');
  return [
    `CUSTOM_EVENT_SET = ${PYTHON.SET_TYPE}.from_gzip_base64(`,
    `${PYTHON.INDENT}version=${String(built.version)},`,
    `${PYTHON.INDENT}event_count=${String(built.eventCount)},`,
    `${PYTHON.INDENT}gzip_base64="${base64}",`,
    ')',
  ].join('\n');
}

/**
 * One module-level `report_<name>` per event, then one module-level
 * `server_report_<name>` per event. Standalone functions, not attributes
 * patched onto the SDK: the contract rules out monkeypatching an installed
 * package, and a plain function is typed and greppable.
 */
function renderWrappers(events: readonly ParsedEvent[]): string {
  if (events.length === 0) return noEventsCommentFor(PYTHON.COMMENT);
  return [
    ...events.map((event) => renderWrapper(event)),
    ...events.map((event) => renderServerWrapper(event)),
  ].join('\n\n\n');
}

function renderWrapper(event: ParsedEvent): string {
  const { parameters, argument, method } = PAYLOAD_BY_TYPE[event.type];
  return [
    `def report_${snakeCase(event.name)}(${parameters}) -> None:`,
    `${PYTHON.INDENT}${PYTHON.BRIDGE}.${method}(${String(event.id)}${argument})`,
  ].join('\n');
}

/** The server twin of `renderWrapper`: same bridge method name, the entity id prepended. */
function renderServerWrapper(event: ParsedEvent): string {
  const { parameters, argument, method } = PAYLOAD_BY_TYPE[event.type];
  const entityParameter = `entity_id: ${PYTHON.ENTITY_ID_TYPE}`;
  const allParameters = parameters === '' ? entityParameter : `${entityParameter}, ${parameters}`;
  return [
    `def ${PYTHON.SERVER_PREFIX}report_${snakeCase(event.name)}(${allParameters}) -> None:`,
    `${PYTHON.INDENT}${PYTHON.SERVER_BRIDGE}.${method}(entity_id, ${String(event.id)}${argument})`,
  ].join('\n');
}

/**
 * `EnemyKilled` -> `enemy_killed`, the way the contract's own example
 * spells its wrappers. An underscore lands after a lowercase letter or
 * digit that an uppercase one follows, and before the last capital of a
 * run when lowercase follows it - so `USDPrice` reads `usd_price`, not
 * `usdprice` - and digits stay glued to their word: `Event00` ->
 * `event00`.
 */
function snakeCase(name: string): string {
  return name
    .replaceAll(/(?<=[a-z0-9])(?=[A-Z])/g, '_')
    .replaceAll(/(?<=[A-Z])(?=[A-Z][a-z])/g, '_')
    .toLowerCase();
}

export { PythonEmitter, snakeCase };
