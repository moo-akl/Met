// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getVenueApplicationSource } from "../lib/analytics";
import MetLandingHome from "./MetTrustFirstHome";

afterEach(() => {
  cleanup();
  delete window.ttq;
  delete window.umami;
});

describe("Met homepage calls to action", () => {
  it("keeps the trust-first message, legal pages, and venue links accessible", () => {
    render(<MetLandingHome />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Dating with trust." }),
    ).toBeTruthy();
    expect(screen.getByText(/reviews from real encounters/i)).toBeTruthy();
    expect(
      screen.getByText(/do not prove identity or guarantee safety/i),
    ).toBeTruthy();

    const applicationHref = new URL(
      screen.getByTestId("link-footer-venue-apply").getAttribute("href")!,
      window.location.origin,
    );
    expect(applicationHref.pathname).toBe("/apply");
    expect(applicationHref.searchParams.get("source")).toBe("footer");
    expect(getVenueApplicationSource(applicationHref.search)).toBe("footer");
    expect(
      screen.getByTestId("link-footer-venue-details").getAttribute("href"),
    ).toBe("/venues");
    expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe(
      "/privacy",
    );
    expect(screen.getByTestId("link-footer-terms").getAttribute("href")).toBe(
      "/terms",
    );

    const menuButton = screen.getByTestId("button-mobile-menu");
    fireEvent.click(menuButton);
    expect(menuButton.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "Close menu" })).toBeTruthy();
  });

  it("keeps store destinations and TikTok download event metadata", () => {
    const track = vi.fn();
    window.ttq = { track, page: vi.fn() };

    render(<MetLandingHome />);

    const appStoreLink = screen.getAllByTestId("link-download-app-store").at(-1)!;
    const googlePlayLink = screen.getAllByTestId("link-download-google-play").at(-1)!;

    expect(appStoreLink.getAttribute("href")).toBe(
      "https://apps.apple.com/us/app/met-plans-hangouts-events/id6764364926",
    );
    expect(googlePlayLink.getAttribute("href")).toBe(
      "https://play.google.com/store/apps/details?id=app.met.founders",
    );

    // Prevent jsdom from attempting external navigation while exercising the real click handlers.
    appStoreLink.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    });
    googlePlayLink.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    });
    fireEvent.click(appStoreLink);
    fireEvent.click(googlePlayLink);

    expect(track).toHaveBeenNthCalledWith(1, "ClickButton", {
      content_id: "app_download_ios",
      content_name: "Download Met — App Store",
      content_category: "app_download",
      description: "guest_section",
    });
    expect(track).toHaveBeenNthCalledWith(2, "ClickButton", {
      content_id: "app_download_android",
      content_name: "Download Met — Google Play",
      content_category: "app_download",
      description: "guest_section",
    });
  });
});
