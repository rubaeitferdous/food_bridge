import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runAgent, validate } from "../src/lib/ai/agent";
import { complete, ProviderError } from "../src/lib/ai/gateway";
import { getAiQuotaLimits } from "../src/lib/ai/quota";

const mockFetch = (status: number, body: unknown): typeof fetch =>
  (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })) as unknown as typeof fetch;

describe("AI gateway", () => {
  it("refuses to call provider when AI_AGENTS_ENABLED is not true", async () => {
    await assert.rejects(
      () =>
        complete(
          "system",
          "data",
          { AI_AGENTS_ENABLED: "false", AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: "test" },
          mockFetch(200, {}),
        ),
      (err: unknown) => err instanceof ProviderError && err.message === "AI unavailable",
    );
  });

  it("returns ChatResult on valid response when enabled", async () => {
    let requestBody: { max_tokens?: number } | undefined;
    const result = await complete(
      "system",
      "data",
      { AI_AGENTS_ENABLED: "true", AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: "test-key" },
      (async (_input, init) => {
        requestBody = JSON.parse(String(init?.body)) as { max_tokens?: number };
        return new Response(JSON.stringify({
          model: "openrouter/free",
          choices: [{ message: { content: "ok" } }],
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }) as typeof fetch,
    );
    assert.equal(result.text, "ok");
    assert.equal(result.provider, "openrouter");
    assert.equal(result.model, "openrouter/free");
    assert.equal(requestBody?.max_tokens, 450);
  });

  it("retries backup provider on 500 but not on 429", async () => {
    let calls = 0;
    const failoverFetch: typeof fetch = (async (url: string | URL | Request) => {
      calls += 1;
      if (String(url).includes("openrouter")) {
        return new Response("err", { status: 500 });
      }
      return new Response(
        JSON.stringify({ model: "llama-test", choices: [{ message: { content: "backup-ok" } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const result = await complete(
      "system",
      "data",
      {
        AI_AGENTS_ENABLED: "true",
        AI_PROVIDER: "openrouter",
        OPENROUTER_API_KEY: "k1",
        AI_FALLBACK_PROVIDER: "groq",
        GROQ_API_KEY: "k2",
        GROQ_MODEL: "llama-test",
      },
      failoverFetch,
    );
    assert.equal(calls, 2);
    assert.equal(result.text, "backup-ok");
    assert.equal(result.provider, "groq");

    let rateLimitCalls = 0;
    const rateLimitedFetch: typeof fetch = (async () => {
      rateLimitCalls += 1;
      return new Response("limit", { status: 429 });
    }) as unknown as typeof fetch;

    await assert.rejects(
      () =>
        complete(
          "system",
          "data",
          {
            AI_AGENTS_ENABLED: "true",
            AI_PROVIDER: "openrouter",
            OPENROUTER_API_KEY: "k1",
            AI_FALLBACK_PROVIDER: "groq",
            GROQ_API_KEY: "k2",
            GROQ_MODEL: "llama-test",
          },
          rateLimitedFetch,
        ),
      ProviderError,
    );
    assert.equal(rateLimitCalls, 1);
  });

  it("does not retry or fail over when provider output is unusable", async () => {
    let calls = 0;
    const flakyFetch: typeof fetch = (async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(
          JSON.stringify({ choices: [{ message: { content: null }, finish_reason: "length" }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({ model: "test-model", choices: [{ message: { content: "recovered" } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    await assert.rejects(() => complete(
      "system",
      "data",
      {
        AI_AGENTS_ENABLED: "true",
        AI_PROVIDER: "openrouter",
        OPENROUTER_API_KEY: "test-key",
        AI_FALLBACK_PROVIDER: "groq",
        GROQ_API_KEY: "backup-key",
        GROQ_MODEL: "backup-model",
      },
      flakyFetch,
    ), ProviderError);
    assert.equal(calls, 1);
  });

  it("never retries the primary provider on 401 or 402", async () => {
    for (const status of [401, 402]) {
      let calls = 0;
      const deniedFetch: typeof fetch = (async () => {
        calls += 1;
        return new Response("denied", { status });
      }) as unknown as typeof fetch;

      await assert.rejects(
        () =>
          complete(
            "system",
            "data",
            { AI_AGENTS_ENABLED: "true", AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: "k1" },
            deniedFetch,
          ),
        ProviderError,
      );
      assert.equal(calls, 1);
    }
  });
});

describe("AI agent runner & validation", () => {
  const facts = [
    { id: "E1", text: "Verified charity" },
    { id: "E2", text: "Capacity 30, listing 20 servings" },
  ];

  it("accepts fenced JSON with valid evidence IDs", () => {
    const output = validate(
      '```json\n{"summary":"Top match","suggestions":[{"text":"Matches capacity","evidenceIds":["E1","E2"]}]}\n```',
      facts,
    );
    assert.equal(output.summary, "Top match");
    assert.deepEqual(output.suggestions[0]?.evidenceIds, ["E1", "E2"]);
  });

  it("rejects unknown evidence IDs", () => {
    assert.throws(() =>
      validate(
        JSON.stringify({
          summary: "Bad",
          suggestions: [{ text: "Hallucinated", evidenceIds: ["E99"] }],
        }),
        facts,
      ),
    );
  });

  it("returns fallback when provider fails or output has invalid evidence", async () => {
    const failed = await runAgent({
      task: "Explain matches",
      read: async () => facts,
      complete: async () => {
        throw new ProviderError("AI unavailable");
      },
    });
    assert.equal(failed.mode, "fallback");
    assert.equal(failed.output.suggestions.length, 2);

    const badEvidence = await runAgent({
      task: "Explain matches",
      read: async () => facts,
      complete: async () => ({
        text: JSON.stringify({
          summary: "Oops",
          suggestions: [{ text: "Wrong id", evidenceIds: ["E404"] }],
        }),
        provider: "openrouter",
        model: "openrouter/free",
      }),
    });
    assert.equal(badEvidence.mode, "fallback");
  });

  it("returns live output when valid", async () => {
    const result = await runAgent({
      task: "Explain matches",
      read: async () => facts,
      complete: async () => ({
        text: JSON.stringify({
          summary: "Eligible match found",
          suggestions: [{ text: "Capacity fits 20 servings", evidenceIds: ["E2"] }],
        }),
        provider: "openrouter",
        model: "openrouter/free",
      }),
    });
    assert.equal(result.mode, "live");
    assert.equal(result.provider, "openrouter");
    assert.equal(result.output.summary, "Eligible match found");
  });

  it("uses the fallback when model output fails validation without retrying", async () => {
    let calls = 0;
    const result = await runAgent({
      task: "Explain matches",
      read: async () => facts,
      complete: async () => {
        calls += 1;
        return { text: "not json", provider: "openrouter", model: "test-model" };
      },
    });
    assert.equal(result.mode, "fallback");
    assert.equal(calls, 1);
  });

  it("does not retry inside runAgent when the gateway call already failed", async () => {
    let calls = 0;
    const result = await runAgent({
      task: "Explain matches",
      read: async () => facts,
      complete: async () => {
        calls += 1;
        throw new ProviderError("Provider request failed: 429");
      },
    });
    assert.equal(result.mode, "fallback");
    assert.equal(calls, 1);
  });
});

describe("getAiQuotaLimits", () => {
  it("defaults to 5 per user and 30 global", () => {
    assert.deepEqual(getAiQuotaLimits({}), {
      perUserDailyLimit: 5,
      globalDailyLimit: 30,
    });
    assert.deepEqual(
      getAiQuotaLimits({ AI_PER_USER_DAILY_LIMIT: "10", AI_GLOBAL_DAILY_LIMIT: "50" }),
      { perUserDailyLimit: 10, globalDailyLimit: 50 },
    );
  });
});
