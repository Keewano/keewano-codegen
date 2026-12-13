# Keewano Codegen

This is the official custom-events code generator for the Keewano SDKs. You describe your
app-specific events once, in one JSON file, and the generator turns them into typed report helpers
that look like the built-in SDK API - for Swift (iOS), Kotlin (Android), Python, React Native, Expo,
the browser and Node.js. The events are stored in KeewanoDB, which keeps the data in an AI-native
format and provides your applications and agents with an agentic database, temporal memory and
dynamic capabilities in one place.

Learn more about querying data with [MCP](https://docs.keewano.com/analytics/mcp-for-agents),
[SQL](https://docs.keewano.com/sql-query-studio/guide) and
[LUA](https://docs.keewano.com/lua-scripting/guide).

## Getting started

Run the generator with `npx`, nothing to install, or add it as a development dependency to pin its
version. Either way it needs Node 20+ and never ships inside your application:

```bash
npm install --save-dev @keewano/codegen   # optional
```

Describe your events in `keewano.events.json` - add new events at the end and never reorder them:

```json
{
  "events": [
    { "eventName": "SearchPerformed", "eventValueType": "string" },
    { "eventName": "CartItemCount", "eventValueType": "uint" },
    { "eventName": "CheckoutCompleted", "eventValueType": "none" }
  ]
}
```

Generate the module for your SDK into a directory your build compiles:

```bash
npx @keewano/codegen --target web --code src/analytics
npx @keewano/codegen --target swift --code Sources/App
npx @keewano/codegen --target kotlin --code app/src/main/kotlin/com/keewano/sdk/generated --asset app/src/main/assets
npx @keewano/codegen --target python --code myapp
```

Then call the generated helpers - `reportSearchPerformed('electronics')`,
`reportCartItemCount(3)`, `reportCheckoutCompleted()` - just like the built-in ones.

## Documentation

For comprehensive guides, the definitions file format, every target, command and option, and
further details on integrating custom events into your projects, visit our
[Documentation Site](https://docs.keewano.com/sdks/keewano-codegen).

## License

[MIT](LICENSE).
