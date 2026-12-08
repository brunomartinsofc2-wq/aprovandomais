import { describe, expect, it } from "vitest";

import { PIX_AMOUNTS, buildStaticPix, formatPixAmount, pixCrc16, supportPayload } from "@/aprova/pix";

describe("static PIX support", () => {
  it("offers the supplied R$5, R$10 and R$20 amounts", () => {
    expect(PIX_AMOUNTS).toEqual([5, 10, 20]);
    for (const amount of PIX_AMOUNTS) {
      expect(supportPayload(amount)).toContain(`54${String(amount.toFixed(2).length).padStart(2, "0")}${amount.toFixed(2)}`);
    }
  });

  it("uses the supplied PIX recipient and a valid CRC", () => {
    const payload = supportPayload(10);
    expect(payload).toContain("0128brunomartinsofc2@gmail.com");
    expect(pixCrc16("123456789")).toBe("29B1");
    if (payload === null) {
      throw new Error("Missing PIX payload");
    }
    expect(payload.slice(-4)).toBe(pixCrc16(payload.slice(0, -4)));
  });

  it("leaves the amount open for another value", () => {
    const payload = supportPayload(null);
    expect(payload).not.toBeNull();
    expect(payload).not.toContain("540510.00");
  });

  it("accepts R$1 through R$1000 and rejects unsupported amounts", () => {
    expect(formatPixAmount(1)).toBe("1.00");
    expect(formatPixAmount(1000)).toBe("1000.00");
    expect(supportPayload(0)).toBeNull();
    expect(supportPayload(1001)).toBeNull();
    expect(supportPayload(Number.NaN)).toBeNull();
  });

  it("does not generate a code without a recipient", () => {
    expect(buildStaticPix({ key: "", name: "APROVA", city: "BRASIL", amount: null, txid: "APROVA" })).toBeNull();
  });
});