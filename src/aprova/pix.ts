/**
 * Recebimento por PIX estático. O valor vai direto para a chave abaixo:
 * o APROVA não vê, não guarda e não intermedia o pagamento.
 *
 * Enquanto `key` estiver vazio, a tela de apoio existe, mas não gera código.
 */
export const PIX_SUPPORT = {
  key: "brunomartinsofc2@gmail.com",
  merchantName: "APROVA",
  /** Obrigatório no código do PIX. Não aparece na tela. */
  merchantCity: "BRASIL",
};

export const PIX_AMOUNTS: ReadonlyArray<number> = [5, 10, 20];

export interface StaticPixInput {
  key: string;
  name: string;
  city: string;
  amount: string | null;
  txid: string;
}

export function pixConfigured(): boolean {
  return PIX_SUPPORT.key.trim() !== "";
}

function emv(id: string, value: string): string {
  const size = new TextEncoder().encode(value).length;
  return `${id}${String(size).padStart(2, "0")}${value}`;
}

/** CRC-16/CCITT-FALSE, the checksum PIX requires on the EMV payload. */
export function pixCrc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = (crc << 1) ^ 0x1021;
      } else {
        crc <<= 1;
      }
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function buildStaticPix(input: StaticPixInput): string | null {
  const key = input.key.trim();
  if (key === "" || new TextEncoder().encode(key).length > 77) {
    return null;
  }
  const name = input.name.trim();
  const city = input.city.trim();
  const txid = input.txid.trim();
  if (name === "" || city === "" || txid === "") {
    return null;
  }
  const merchant = emv("00", "br.gov.bcb.pix") + emv("01", key);
  let body =
    emv("00", "01") +
    emv("26", merchant) +
    emv("52", "0000") +
    emv("53", "986");
  if (input.amount !== null) {
    body += emv("54", input.amount);
  }
  body += emv("58", "BR") + emv("59", name) + emv("60", city) + emv("62", emv("05", txid)) + "6304";
  return body + pixCrc16(body);
}

function pixLabel(value: string, max: number, fallback: string): string {
  const clean = value
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036F]/gu, "")
    .toUpperCase()
    .replaceAll(/[^A-Z0-9 ]/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .slice(0, max);
  return clean === "" ? fallback : clean;
}

export function formatPixAmount(reais: number): string | null {
  if (!Number.isFinite(reais) || reais < 1 || reais > 1000) {
    return null;
  }
  const fixed = reais.toFixed(2);
  return fixed.length > 13 ? null : fixed;
}

export function supportPayload(amountReais: number | null): string | null {
  if (!pixConfigured()) {
    return null;
  }
  const amount = amountReais === null ? null : formatPixAmount(amountReais);
  if (amountReais !== null && amount === null) {
    return null;
  }
  return buildStaticPix({
    key: PIX_SUPPORT.key.trim(),
    name: pixLabel(PIX_SUPPORT.merchantName, 25, "APROVA"),
    city: pixLabel(PIX_SUPPORT.merchantCity, 15, "BRASIL"),
    amount,
    txid: "APROVA",
  });
}

export function pixKeyLabel(key: string): string {
  const trimmed = key.trim();
  if (trimmed.includes("@")) {
    return "E-mail";
  }
  if (trimmed.startsWith("+")) {
    return "Celular";
  }
  const digits = trimmed.replaceAll(/\D/gu, "");
  if (digits.length === 11 && digits === trimmed) {
    return "CPF";
  }
  if (digits.length === 14 && digits === trimmed) {
    return "CNPJ";
  }
  return "Chave aleatória";
}

export function formatBrl(reais: number): string {
  return reais.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
