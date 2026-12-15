import { afterEach, describe, expect, it, vi } from "vitest";
import {
  butterbaseConnected,
  directPlatformConfigured,
  getServiceStatuses,
  photonConnected,
} from "@/lib/config";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("integration mode detection", () => {
  it("reports every service in demo mode with an empty env", () => {
    const statuses = getServiceStatuses();
    expect(statuses.map((s) => s.name)).toEqual(["butterbase", "rocketride", "xtrace", "photon"]);
    expect(statuses.every((s) => !s.connected)).toBe(true);
    expect(statuses.find((s) => s.name === "butterbase")?.missingEnv).toEqual([
      "NEXT_PUBLIC_BUTTERBASE_URL",
      "BUTTERBASE_API_KEY",
    ]);
  });

  it("treats Butterbase as live only when both URL and key are set", () => {
    vi.stubEnv("NEXT_PUBLIC_BUTTERBASE_URL", "https://example.invalid");
    expect(butterbaseConnected()).toBe(false);
    vi.stubEnv("BUTTERBASE_API_KEY", "test-key");
    expect(butterbaseConnected()).toBe(true);
  });

  it("counts a Slack token plus channel as a direct messaging platform", () => {
    vi.stubEnv("PHOTON_SLACK_BOT_TOKEN", "xoxb-test");
    expect(directPlatformConfigured()).toBe(false);
    vi.stubEnv("PHOTON_SLACK_CHANNEL_ID", "C123");
    expect(directPlatformConfigured()).toBe(true);
    expect(photonConnected()).toBe(true);
    const photon = getServiceStatuses().find((s) => s.name === "photon");
    expect(photon?.connected).toBe(true);
    expect(photon?.missingEnv).toEqual([]);
  });
});
