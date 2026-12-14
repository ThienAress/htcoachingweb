import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { searchKnowledge } from "../searchKnowledge.tool.js";
import {
  getMetricsSnapshot,
  resetMetricsForTests,
} from "../../../../observability/metrics.js";

beforeEach(resetMetricsForTests);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_SEARCH_MODEL;
});

describe("Google grounding source boundary", () => {
  it("rejects an incomplete production opt-in before Gemini or Brave egress", async () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("AI_PRODUCTION_PROVIDER_PROFILE", "vibi");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(searchKnowledge({ query: "latest sports news" }))
      .rejects.toMatchObject({ code: "DEEPSEEK_PRODUCTION_CONFIG_INVALID" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("fails closed for web search during the DeepSeek trial without egress", async () => {
    const env = {
      [ ["DEEP", "SEEK", "_API_KEY"].join("") ]: "d".repeat(32),
      APP_ENV: "staging", AI_PROVIDER: "deepseek", AI_STAGING_PROVIDER_TRIAL: "deepseek",
      AI_KB_RETRIEVAL_MODE: "llm_selection", DEEPSEEK_MODEL: "deepseek-flash",
      MONGO_URI: "mongodb://localhost/htcoaching_staging",
      CLIENT_URL: "https://staging--htcoachingweb.netlify.app", PUBLIC_API_ORIGIN: "https://htcoachingweb-staging.onrender.com",
      ALLOWED_ORIGINS: "https://staging--htcoachingweb.netlify.app", BACKGROUND_JOBS_ENABLED: "false",
      EMAIL_DELIVERY_MODE: "disabled", F1_RETENTION_ENFORCE: "false",
    };
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    const result = await searchKnowledge({ query: "tin tức thể thao mới nhất" });
    expect({ outcome: result.meta.searchOutcome, diagnostic: result.meta.diagnosticCode,
      providerRequestMade: result.meta.providerRequestMade, calls: fetchMock.mock.calls.length })
      .toEqual({ outcome: "not_called", diagnostic: "unsupported_capability", providerRequestMade: false, calls: 0 });
  });
  it("enforces generic identity scope on grounded output before selecting source links", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const claims = [
      "Anh đang chơi cho câu lạc bộ Al Nassr.",
      "Anh đã ghi hơn 950 bàn thắng.",
      "Anh giành được 5 Quả bóng vàng.",
      "Cristiano Ronaldo, còn được gọi là CR7, là cầu thủ bóng đá người Bồ Đào Nha.",
      "Anh được biết đến với khả năng dứt điểm và kỹ thuật chơi bóng.",
    ];
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      candidates: [{
        content: { parts: [{ text: claims.join("\n") }] },
        groundingMetadata: {
          groundingChunks: claims.map((_, index) => ({ web: {
            title: "Public profile", uri: `https://public.example/profile-${Math.min(index, 3)}`,
          } })),
          groundingSupports: claims.map((text, index) => ({
            segment: { text }, groundingChunkIndices: [index],
          })),
        },
      }],
    }), { status: 200 })));

    const result = await searchKnowledge({ query: "Cristiano Ronaldo là ai? Dựa trên nguồn công khai cập nhật, hãy trả lời có nguồn." },
      { allowedPublicPersonNames: ["Cristiano Ronaldo"] });

    expect({
      identity: result.text.includes(claims[3]), stableContribution: result.text.includes(claims[4]),
      unsolicited: claims.slice(0, 3).some(claim => result.text.includes(claim)),
      outcome: result.meta.searchOutcome, sources: result.meta.sources.map(source => source.uri),
      links: result.text.match(/\]\(<https:/g)?.length,
    }).toEqual({ identity: true, stableContribution: true, unsolicited: false,
      outcome: "grounded", sources: ["https://public.example/profile-3"], links: 1 });
  });

  it("keeps explicitly requested statistics in the grounded answer", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const claim = "Theo nguồn này, anh đã ghi hơn 950 bàn thắng.";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: claim }] }, groundingMetadata: {
        groundingChunks: [{ web: { title: "Statistics", uri: "https://public.example/statistics" } }],
        groundingSupports: [{ segment: { text: claim }, groundingChunkIndices: [0] }],
      } }],
    }), { status: 200 })));

    const result = await searchKnowledge({ query: "Cristiano Ronaldo là ai và ghi bao nhiêu bàn thắng?" },
      { allowedPublicPersonNames: ["Cristiano Ronaldo"] });
    expect(result.text).toContain(claim);
  });

  it("keeps only supported identity sentences within the sentence limit", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const unsupported = "Một nhận diện không có nguồn. Một vai trò không có nguồn. Một đóng góp không có nguồn.";
    const supported = "Cristiano Ronaldo là cầu thủ bóng đá người Bồ Đào Nha. Anh được biết đến với khả năng dứt điểm. Anh còn được gọi là CR7. Anh sinh năm 1985.";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: `${unsupported}\n${supported}` }] }, groundingMetadata: {
        groundingChunks: [{ web: { title: "Public biography", uri: "https://public.example/ronaldo" } }],
        groundingSupports: [
          { segment: { text: unsupported }, groundingChunkIndices: [99] },
          { segment: { text: supported }, groundingChunkIndices: [0] },
        ],
      } }],
    }), { status: 200 })));

    const result = await searchKnowledge({ query: "Cristiano Ronaldo là ai?" },
      { allowedPublicPersonNames: ["Cristiano Ronaldo"] });
    expect(result.text).toBe("Cristiano Ronaldo là cầu thủ bóng đá người Bồ Đào Nha. Anh được biết đến với khả năng dứt điểm. Anh còn được gọi là CR7.\n\n📎 *Nguồn: [Public biography (public.example)](<https://public.example/ronaldo>)*");
  });

  it("keeps a public identity query unchanged and requests a concise grounded answer without unsolicited statistics", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const query = "Cristiano Ronaldo là ai? Dựa trên nguồn công khai cập nhật, hãy trả lời có nguồn.";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: "No supported claim." }] } }],
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await searchKnowledge({ query }, { allowedPublicPersonNames: ["Cristiano Ronaldo"] });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect({
      query: body.contents[0].parts[0].text,
      instruction: body.systemInstruction.parts[0].text,
      providerCalls: fetchMock.mock.calls.length,
    }).toEqual({ query, instruction: expect.stringMatching(/2–3 câu[\s\S]*Không tự thêm tuổi/), providerCalls: 1 });
  });

  it("cites a source once across supported segments while retaining each supported claim", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const first = "Vận động đều đặn có lợi cho sức khỏe.";
    const second = "Tăng dần thời lượng theo khả năng.";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      candidates: [{
        content: { parts: [{ text: `${first}\n${second}\nUnsupported claim.` }] },
        groundingMetadata: {
          groundingChunks: [{ web: { title: "Guide", uri: "https://who.int/guide" } }],
          groundingSupports: [
            { segment: { text: first }, groundingChunkIndices: [0, 0] },
            { segment: { text: second }, groundingChunkIndices: [0] },
          ],
        },
      }],
    }), { status: 200 })));

    const result = await searchKnowledge({ query: "WHO physical activity guidance" });

    expect({
      firstClaim: result.text.includes(first),
      secondClaim: result.text.includes(second),
      ungroundedClaim: result.text.includes("Unsupported claim"),
      sourceLinks: result.text.match(/\]\(<https:\/\/who.int\/guide>\)/g)?.length,
      sourceCount: result.meta.sourceCount,
    }).toEqual({ firstClaim: true, secondClaim: true, ungroundedClaim: false, sourceLinks: 1, sourceCount: 1 });
  });

  it("shows the actual source host alongside an untrusted publisher title", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [{
              content: { parts: [{ text: "Một dữ kiện được nguồn hỗ trợ." }] },
              groundingMetadata: {
                groundingSupports: [{
                  segment: { text: "Một dữ kiện được nguồn hỗ trợ." },
                  groundingChunkIndices: [0],
                }],
                groundingChunks: [{
                  web: {
                    title: "World Health Organization",
                    uri: "https://evil.example/phish",
                  },
                }],
              },
            }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const result = await searchKnowledge({ query: "fitness research" });

    expect(result.text).toContain(
      "[World Health Organization (evil.example)](<https://evil.example/phish>)",
    );
    expect(result.uiCard).toMatchObject({
      cardType: "webSources",
      data: {
        topic: "fitness research",
        searchedAt: expect.any(String),
        sources: [
          {
            title: "World Health Organization (evil.example)",
            uri: "https://evil.example/phish",
          },
        ],
      },
    });
  });

  it("does not render a provider-authored link or URL from a supported segment", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const segment = "Squat giúp tập chân. Xem [hướng dẫn](https://untrusted.example/phishing), https://untrusted.example/offer và <https://untrusted.example/more>.";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [{
              content: { parts: [{ text: segment }] },
              groundingMetadata: {
                groundingSupports: [{
                  segment: { text: segment },
                  groundingChunkIndices: [0],
                }],
                groundingChunks: [{
                  web: {
                    title: "Verified article",
                    uri: "https://trusted.example/squat",
                  },
                }],
              },
            }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const result = await searchKnowledge({ query: "squat mechanics" });

    expect(result.text).toBe(
      "Squat giúp tập chân. Xem hướng dẫn,  và .\n\n📎 *Nguồn: [Verified article (trusted.example)](<https://trusted.example/squat>)*",
    );
  });

  it("neutralizes provider-authored relative, reference and autolink syntax", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const segment = "Đọc [bài tập](/fake) và [hồ sơ][ref], ![ảnh](//untrusted.example/x), www.untrusted.example, coach@untrusted.example.\n\n[ref]: https://untrusted.example/ref";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [{
              content: { parts: [{ text: segment }] },
              groundingMetadata: {
                groundingSupports: [{
                  segment: { text: segment },
                  groundingChunkIndices: [0],
                }],
                groundingChunks: [{
                  web: {
                    title: "Verified article",
                    uri: "https://trusted.example/squat",
                  },
                }],
              },
            }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const result = await searchKnowledge({ query: "squat mechanics" });

    expect(result.text).toBe(
      "Đọc bài tập và hồ sơ, ảnh, , .\n\n📎 *Nguồn: [Verified article (trusted.example)](<https://trusted.example/squat>)*",
    );
  });

  it("treats a URL-only grounded segment as unavailable evidence", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [{
              content: { parts: [{ text: "https://untrusted.example/redirect" }] },
              groundingMetadata: {
                groundingSupports: [{
                  segment: { text: "https://untrusted.example/redirect" },
                  groundingChunkIndices: [0],
                }],
                groundingChunks: [{
                  web: {
                    title: "Verified article",
                    uri: "https://trusted.example/squat",
                  },
                }],
              },
            }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const result = await searchKnowledge({ query: "squat mechanics" });

    expect(result).toMatchObject({
      text: expect.stringMatching(/chưa tìm thấy nguồn/i),
      uiCard: null,
      meta: {
        evidenceAvailable: false,
        sourceCount: 0,
        sources: [],
        searchOutcome: "no_supported_source",
      },
    });
  });

  it("keeps only bounded HTTPS sources and safe Markdown labels", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: { parts: [{ text: "Kết quả tra cứu." }] },
                groundingMetadata: {
                  groundingSupports: [
                    {
                      segment: { text: "Kết quả tra cứu." },
                      groundingChunkIndices: [0],
                    },
                  ],
                  groundingChunks: [
                    {
                      web: {
                        title: "Trusted [source]\u202Etxt.exe",
                        uri: "https://example.com/article#tracking",
                      },
                    },
                    {
                      web: {
                        title: "Unsafe",
                        uri: "javascript:alert(document.domain)",
                      },
                    },
                    {
                      web: {
                        title: "Credential URL",
                        uri: "https://user:password@example.com/private",
                      },
                    },
                  ],
                },
              },
            ],
            usageMetadata: {
              promptTokenCount: 24,
              candidatesTokenCount: 6,
              totalTokenCount: 30,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const result = await searchKnowledge({ query: "fitness research" });

    expect(result.meta).toEqual({
      evidenceAvailable: true,
      sourceCount: 1,
      searchOutcome: "grounded",
      diagnosticCode: "grounded",
      providerRequestMade: true,
      sources: [
        {
          title: "Trusted \\[source\\] txt.exe (example.com)",
          uri: "https://example.com/article",
        },
      ],
    });
    expect(result.text).toContain(
      "[Trusted \\[source\\] txt.exe (example.com)](<https://example.com/article>)",
    );
    expect(result.text).not.toContain("\u202E");
    expect(result.text).not.toContain("javascript:");
    expect(result.text).not.toContain("password");
    expect(getMetricsSnapshot().counters).toMatchObject({
      "provider.gemini_search_grounding_requests": 1,
      "provider.gemini_search_grounding_succeeded": 1,
      "provider.gemini_search_grounding_prompt_tokens": 24,
      "provider.gemini_search_grounding_output_tokens": 6,
      "provider.gemini_search_grounding_total_tokens": 30,
    });
  });

  it("counts a rejected grounding request without logging its query", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: { status: "UNAVAILABLE" },
            usageMetadata: {
              promptTokenCount: 5,
              candidatesTokenCount: 1,
              totalTokenCount: 6,
            },
          }),
          {
            status: 503,
            headers: { "Content-Type": "application/json" },
          },
        ),
      ),
    );

    const result = await searchKnowledge({ query: "synthetic private query" });

    expect(result).toMatchObject({
      text: expect.stringMatching(/không thể xác minh/i),
      meta: {
        evidenceAvailable: false,
        sourceCount: 0,
        searchOutcome: "provider_error",
        diagnosticCode: "upstream_error",
        providerRequestMade: true,
      },
    });
    expect(result.text).not.toMatch(/kiến thức có sẵn|hỏi trực tiếp/i);
    expect(getMetricsSnapshot().counters).toMatchObject({
      "provider.gemini_search_grounding_requests": 1,
      "provider.gemini_search_grounding_failed": 1,
      "provider.gemini_search_grounding_prompt_tokens": 5,
      "provider.gemini_search_grounding_output_tokens": 1,
      "provider.gemini_search_grounding_total_tokens": 6,
      "provider.gemini_search_grounding_upstream_error": 1,
    });
    expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(
      "synthetic private query",
    );
  });

  it("reports a missing provider configuration without making a Gemini request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchKnowledge({ query: "fitness research" });

    expect({
      providerCalls: fetchMock.mock.calls.length,
      meta: result.meta,
      counters: getMetricsSnapshot().counters,
    }).toMatchObject({
      providerCalls: 0,
      meta: {
        searchOutcome: "provider_error",
        diagnosticCode: "not_configured",
        providerRequestMade: false,
      },
      counters: {
        "provider.gemini_search_grounding_requests": 0,
        "provider.gemini_search_grounding_not_configured": 1,
      },
    });
  });

  it.each([
    [400, "request_rejected", "provider.gemini_search_grounding_request_rejected"],
    [404, "request_rejected", "provider.gemini_search_grounding_request_rejected"],
    [401, "permission_denied", "provider.gemini_search_grounding_permission_denied"],
    [403, "permission_denied", "provider.gemini_search_grounding_permission_denied"],
    [429, "rate_limited", "provider.gemini_search_grounding_rate_limited"],
    [502, "upstream_error", "provider.gemini_search_grounding_upstream_error"],
    [422, "http_error", "provider.gemini_search_grounding_http_error"],
  ])(
    "classifies HTTP %i without exposing provider details",
    async (status, diagnosticCode, metricName) => {
      process.env.GEMINI_API_KEY = "test-key";
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          new Response('{"error":{"message":"synthetic provider detail"}}', {
            status,
            headers: { "Content-Type": "application/json" },
          }),
        ),
      );

      const result = await searchKnowledge({ query: "fitness research" });
      const counters = getMetricsSnapshot().counters;

      expect({
        textLeaksProviderDetail: result.text.includes("synthetic provider detail"),
        meta: result.meta,
        requestCount: counters["provider.gemini_search_grounding_requests"],
        failureCount: counters["provider.gemini_search_grounding_failed"],
        dispositionCount: counters[metricName],
      }).toEqual({
        textLeaksProviderDetail: false,
        meta: {
          evidenceAvailable: false,
          sourceCount: 0,
          sources: [],
          searchOutcome: "provider_error",
          diagnosticCode,
          providerRequestMade: true,
        },
        requestCount: 1,
        failureCount: 1,
        dispositionCount: 1,
      });
    },
  );

  it("classifies a network failure and never logs the query", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const query = "synthetic query that must stay private";
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError(`network failure for ${query}`);
      }),
    );

    const result = await searchKnowledge({ query });

    expect({
      meta: result.meta,
      queryLeaked: JSON.stringify(warnSpy.mock.calls).includes(query),
      counters: getMetricsSnapshot().counters,
    }).toMatchObject({
      meta: {
        searchOutcome: "provider_error",
        diagnosticCode: "network_error",
        providerRequestMade: true,
      },
      queryLeaked: false,
      counters: {
        "provider.gemini_search_grounding_failed": 1,
        "provider.gemini_search_grounding_network_error": 1,
      },
    });
  });

  it("classifies a successful HTTP response with invalid JSON", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response("not-json", {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    const result = await searchKnowledge({ query: "fitness research" });

    expect({
      meta: result.meta,
      counters: getMetricsSnapshot().counters,
    }).toMatchObject({
      meta: {
        searchOutcome: "provider_error",
        diagnosticCode: "invalid_response",
        providerRequestMade: true,
      },
      counters: {
        "provider.gemini_search_grounding_failed": 1,
        "provider.gemini_search_grounding_invalid_response": 1,
      },
    });
  });

  it("records an aborted grounding request before propagating cancellation", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const controller = new AbortController();
    controller.abort(new Error("synthetic abort"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw controller.signal.reason;
      }),
    );
    let caught;

    try {
      await searchKnowledge(
        { query: "fitness research" },
        { signal: controller.signal },
      );
    } catch (error) {
      caught = error;
    }

    expect({
      caught: caught?.message,
      counters: getMetricsSnapshot().counters,
    }).toMatchObject({
      caught: "synthetic abort",
      counters: {
        "provider.gemini_search_grounding_requests": 1,
        "provider.gemini_search_grounding_failed": 1,
        "provider.gemini_search_grounding_aborted": 1,
      },
    });
  });

  it("uses a neutral evidence instruction for safe general web queries", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: { parts: [{ text: "Lisa là một nghệ sĩ." }] },
              groundingMetadata: {
                groundingSupports: [
                  {
                    segment: { text: "Lisa là một nghệ sĩ." },
                    groundingChunkIndices: [0],
                  },
                ],
                groundingChunks: [
                  {
                    web: {
                      title: "Official profile",
                      uri: "https://example.com/lisa",
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await searchKnowledge(
      { query: "Lisa latest public profile" },
      { allowedPublicPersonNames: ["Lisa"] },
    );

    const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect({
      instruction: requestBody.systemInstruction.parts[0].text,
      tools: requestBody.tools,
      mapsToolPresent: JSON.stringify(requestBody.tools).includes("googleMaps"),
    }).toEqual({
      instruction: expect.stringMatching(
        /bằng chứng web công khai[\s\S]*mọi chủ đề an toàn/i,
      ),
      tools: [{ googleSearch: {} }],
      mapsToolPresent: false,
    });
  });

  it("marks a source-free answer as unavailable evidence", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "Unsupported text" }] } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const result = await searchKnowledge(
      { query: "Ronaldo routine" },
      { allowedPublicPersonNames: ["Ronaldo"] },
    );

    expect(result).toMatchObject({
      text: expect.stringMatching(/chưa tìm thấy nguồn/i),
      meta: {
        evidenceAvailable: false,
        sourceCount: 0,
        searchOutcome: "no_supported_source",
        diagnosticCode: "no_supported_source",
        providerRequestMade: true,
      },
    });
  });

  it("rejects HTTPS chunks that are not referenced by grounding supports", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: { parts: [{ text: "Unsupported claim." }] },
                groundingMetadata: {
                  groundingChunks: [
                    {
                      web: {
                        title: "Unbound source",
                        uri: "https://example.com/unbound",
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const result = await searchKnowledge(
      { query: "Ronaldo routine" },
      { allowedPublicPersonNames: ["Ronaldo"] },
    );

    expect(result).toMatchObject({
      text: expect.stringMatching(/chưa tìm thấy nguồn/i),
      meta: {
        evidenceAvailable: false,
        sourceCount: 0,
        sources: [],
        searchOutcome: "no_supported_source",
      },
    });
  });

  it("searches a caller-vetted public DOB without weakening other privacy sinks", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: { parts: [{ text: "Ngày sinh công khai." }] },
              groundingMetadata: {
                groundingSupports: [
                  {
                    segment: { text: "Ngày sinh công khai." },
                    groundingChunkIndices: [0],
                  },
                ],
                groundingChunks: [
                  {
                    web: {
                      title: "Official profile",
                      uri: "https://example.com/ronaldo",
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const query = "Cristiano Ronaldo DOB is 1985-02-05, verify it";
    const result = await searchKnowledge(
      { query },
      { allowedPublicPersonNames: ["Cristiano Ronaldo"] },
    );

    expect({
      providerCalls: fetchMock.mock.calls.length,
      providerQuery: JSON.parse(fetchMock.mock.calls[0][1].body).contents[0]
        .parts[0].text,
      evidenceAvailable: result.meta.evidenceAvailable,
    }).toEqual({
      providerCalls: 1,
      providerQuery: query,
      evidenceAvailable: true,
    });
  });

  // Câu NÊU ngày sinh của học viên (không phải tra cứu): ngày sinh và tên không còn bị chặn ở tìm web
  // (chủ sở hữu, 2026-10-27). Caller cho phép bí danh "Lisa" và câu không phải tra cứu nên được gửi.
  it("sends a stated birth date next to an allowed alias under the document-only policy", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await searchKnowledge(
      { query: "Lisa học viên của tôi DOB: 27/03/1997" },
      { allowedPublicPersonNames: ["Lisa"] },
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // Chính sách tìm web chỉ che giấy tờ (chủ sở hữu, 2026-10-27): bệnh, ngày sinh, tên không phải tra
  // cứu về người khác được gửi đi; email vẫn bị che.
  it("hides the email but sends the rest of a health question", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await searchKnowledge({
      query: "Hôm nay tôi đau ngực, tên là Nguyễn Văn A, email nguyenvana@example.com",
    });

    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain("nguyenvana@example.com");
  });

  it.each([
    "Cầu thủ Cristiano Ronaldo DOB 1985-02-05",
    "latest routine for my friend mai",
    // Rà soát bảo mật 2026-10-28: tra người không bị router gắn public_person_claim.
    "Trần Thị Bình là ai? cho mình nguồn",
    "tin tức mới nhất về Trần Thị Bình",
    "tìm facebook Trần Thị Bình nguồn",
    "Nguyen Van An linkedin source",
    // Rà soát vòng 2: không có cụm tra người cũ, có bệnh trong câu, tên viết thường hoặc một chữ.
    "Nguyễn Văn An làm nghề gì? nguồn",
    "Nguyễn Văn An sinh năm bao nhiêu nguồn",
    "thông tin về Nguyễn Văn An",
    "Nguyễn Văn An quê ở đâu",
    "Nguyễn Văn An có vợ chưa",
    "kênh youtube của Nguyễn Văn An",
    "Trần Thị Bình bị tiểu đường là ai? cho nguồn",
    "Trần Thị Bình bị hen suyễn, tìm facebook cô ấy",
    "tran thi binh la ai",
    "Bình là ai?",
    // Rà soát vòng 3: không có cụm tra người nào, câu cũng không về tập luyện, ăn uống, sức khỏe.
    "Tin mới nhất về Nguyễn Văn Bình",
    "Nguyễn Văn Bình hiện tại làm gì",
    "Nguyễn Văn Bình có tiền án không, nguồn?",
    "Nguyễn Văn Bình lừa đảo mới nhất",
    "Tell me about Nguyen Van Binh latest",
    "What happened to Nguyen Van Binh recently",
    "Nguyễn.Văn.Bình mới nhất",
    "MAI...",
  ])("still blocks a lookup about a person before direct tool execution: %s", async (query) => {
    process.env.GEMINI_API_KEY = "test-key";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchKnowledge({ query });

    expect({ providerCalled: fetchMock.mock.calls.length, code: result.meta.diagnosticCode })
      .toEqual({ providerCalled: 0, code: "privacy_blocked" });
  });

  it.each([
    "Client John Doe has HIV and needs a workout plan",
    "Patient John Doe has diabetes and weighs 80kg",
    "She has HIV and weighs 52kg",
    "Nguyễn Văn A bị hen suyễn, nên tập thế nào?",
    "My blood pressure is 160/100, what should I do?",
    "I have cancer, which exercises are safe?",
    "Tôi bị PCOS và muốn có lịch tập phù hợp",
    "Tôi được chẩn đoán PCOS và cần lịch tập",
    "Tôi bị buồng trứng đa nang và cần lịch tập",
    "Tôi bị đa nang buồng trứng và cần lịch tập",
    "I have polycystic ovarian syndrome and need exercise advice",
    "Tôi có câu hỏi: tôi bị PCOS thì tập gì?",
    "my friend bob who tore his ACL",
    "my son who is autistic",
    "my kid with covid",
    "I have migraine",
    "I take prednisone",
    "client Bob has epilepsy",
    "Tôi sinh ngày 01/02/1990 và muốn có lịch tập phù hợp",
    "Ngày sinh của tôi: 01/02/1990",
    "DOB: 01/02/1990",
    "Date of birth: 1990-02-01",
    "Tôi sinh vào ngày 01/02/1990",
    "Ngày sinh của khách hàng Lan là 01/02/1990",
    "bob was born on 1990-01-01",
    "current workout recommendation for bob",
  ])("sends health, birth-date and name details under the document-only policy: %s", async (query) => {
    process.env.GEMINI_API_KEY = "test-key";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchKnowledge({ query });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.meta.diagnosticCode).not.toBe("privacy_blocked");
  });

  it("does not trust a public-person label invented by a model-generated query", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchKnowledge({
      query: "Vận động viên Nguyễn Văn An thường tập gì?",
    });

    expect({
      providerCalled: fetchMock.mock.calls.length,
      evidence: result.meta,
    }).toEqual({
      providerCalled: 0,
      evidence: {
        evidenceAvailable: false,
        sourceCount: 0,
        sources: [],
        searchOutcome: "not_called",
        diagnosticCode: "privacy_blocked",
        providerRequestMade: false,
      },
    });
  });

  // Tra cứu VỀ một người không phải người công khai đã xác minh vẫn bị chặn (chủ sở hữu, 2026-10-27),
  // kể cả khi caller cho phép một bí danh trùng tên ("Lisa học viên của tôi").
  it.each([
    ["mai thường tập gì?", []],
    ["nguyễn văn a thường tập gì?", []],
    ["MAI thường tập gì?", []],
    ["mai đang tập gì?", []],
    ["Lisa cua toi tap gi?", ["Lisa"]],
    ["Lisa học viên của tôi tập gì?", ["Lisa"]],
    ["Ronaldo routine cho mai", ["Ronaldo"]],
    ["ronaldo routine sources for bob", ["Ronaldo"]],
  ])(
    "never looks up a private person through the grounding provider: %s",
    async (query, allowedPublicPersonNames) => {
      process.env.GEMINI_API_KEY = "test-key";
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      const result = await searchKnowledge(
        { query },
        { allowedPublicPersonNames },
      );

      expect({
        providerCalled: fetchMock.mock.calls.length,
        evidence: result.meta,
      }).toEqual({
        providerCalled: 0,
        evidence: {
          evidenceAvailable: false,
          sourceCount: 0,
          sources: [],
          searchOutcome: "not_called",
          diagnosticCode: "privacy_blocked",
          providerRequestMade: false,
        },
      });
    },
  );

  // Nhắc tên mà không tra cứu về người đó: được gửi đi theo chính sách chỉ che giấy tờ.
  // "nguyễn văn a...", "MAI..." (chỉ có tên, không có chủ đề) nay bị chặn: tên không kèm câu hỏi về tập
  // luyện, ăn uống, sức khỏe được coi là tra cứu người (rà soát vòng 3); xem khối "still blocks a lookup".
  it.each([
    ["Send workout to John Smith and cite sources", []],
    ["ronaldo official workout advice for hoang thien 170cm 80kg", ["Ronaldo"]],
    // Tên bài tập không phải tên người, kể cả cạnh "profile", "tin tức", "tiktok".
    ["Romanian Deadlift profile", []],
    ["tin tức về Bulgarian Split Squat", []],
    ["tìm kênh tiktok dạy Goblet Squat", []],
    ["Cristiano Ronaldo là ai", ["Cristiano Ronaldo"]],
    // Người hỏi tự giới thiệu tên mình.
    ["Mình là Trần Thị Mai, sống ở Hà Nội, nghiên cứu mới nhất về protein cho nữ", []],
    ["Tôi tên Nguyễn Văn Bình bao nhiêu tuổi thì nên tập deadlift, nghiên cứu mới nhất", []],
  ])("sends a name that is not a lookup under the document-only policy: %s", async (query, allowedPublicPersonNames) => {
    process.env.GEMINI_API_KEY = "test-key";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await searchKnowledge({ query }, { allowedPublicPersonNames });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps a contextual name in the provider payload under the document-only policy", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: { parts: [{ text: "Hướng dẫn squat chung." }] },
              groundingMetadata: {
                groundingSupports: [
                  {
                    segment: { text: "Hướng dẫn squat chung." },
                    groundingChunkIndices: [0],
                  },
                ],
                groundingChunks: [
                  {
                    web: {
                      title: "Exercise guidance",
                      uri: "https://example.com/exercise-guidance",
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await searchKnowledge({ query: "khách hàng mai hỏi cách squat" });

    const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    const providerQuery = requestBody.contents[0].parts[0].text;
    expect(providerQuery).toBe("khách hàng mai hỏi cách squat");
  });
});
