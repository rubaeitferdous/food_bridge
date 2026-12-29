import assert from "node:assert/strict";
import test from "node:test";
import { completeWithImage } from "../src/lib/ai/gateway";

test("sends an explicitly supplied image as a data URL to the configured provider", async () => {
  let requestBody: string | undefined;
  const fetcher: typeof fetch = async (_input, init) => {
    requestBody = String(init?.body ?? "");
    return Response.json({
      model: "vision-model",
      choices: [{ message: { content: "{\"title\":\"Rice bowl\",\"category\":\"Prepared meal\"}" } }],
    });
  };

  const result = await completeWithImage(
    "Only identify a neutral food title.",
    "Suggest a title.",
    { mimeType: "image/png", base64: "aW1hZ2UtZGF0YQ==" },
    {
      AI_AGENTS_ENABLED: "true",
      AI_PROVIDER: "openrouter",
      OPENROUTER_API_KEY: "test-key",
      OPENROUTER_MODEL: "test/vision",
    },
    fetcher,
  );

  const body = JSON.parse(requestBody ?? "{}") as {
    messages?: Array<{ content?: unknown }>;
  };
  const userContent = body.messages?.[1]?.content;
  assert.equal(Array.isArray(userContent), true);
  assert.equal(JSON.stringify(userContent).includes("data:image/png;base64,aW1hZ2UtZGF0YQ=="), true);
  assert.equal(result.model, "vision-model");
});
