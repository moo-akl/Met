import { describe, expect, it } from "vitest";
import { requestLogUrl } from "./requestLogUrl";

describe("requestLogUrl", () => {
  it("omits query parameters that may contain precise coordinates", () => {
    const loggedRequest = JSON.stringify({
      url: requestLogUrl("/api/dating/candidates?lat=13.75491&lng=100.50493"),
    });

    expect(loggedRequest).toBe('{"url":"/api/dating/candidates"}');
    expect(loggedRequest).not.toContain("13.75491");
    expect(loggedRequest).not.toContain("100.50493");
  });

  it("preserves paths without a query string", () => {
    expect(requestLogUrl("/api/dating/profile")).toBe("/api/dating/profile");
  });
});
