import {
  getStoreDemoRoleFromSearch,
  hasStoreDemoAuthFlag,
} from "../storeDemo";

describe("store demo auth flag", () => {
  it("requires both the demo and demo-auth flags", () => {
    expect(hasStoreDemoAuthFlag("?demo=1&demoAuth=1")).toBe(true);
    expect(hasStoreDemoAuthFlag("?demo=1")).toBe(false);
    expect(hasStoreDemoAuthFlag("?demoAuth=1")).toBe(false);
    expect(hasStoreDemoAuthFlag("?demo=0&demoAuth=1")).toBe(false);
  });
});

describe("store demo role", () => {
  it("defaults to the host and can select a separate guest identity", () => {
    expect(getStoreDemoRoleFromSearch("?demo=1")).toBe("host");
    expect(getStoreDemoRoleFromSearch("?demoRole=guest")).toBe("guest");
    expect(getStoreDemoRoleFromSearch("?demoRole=unknown")).toBe("host");
  });
});
