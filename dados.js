import { config } from "./config.js";

export const ligado = Boolean(config.supabaseUrl && config.supabasePublicKey);
export const euros = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });

async function pedido(caminho, { metodo = "GET", corpo, token, retorno } = {}) {
  if (!ligado) throw new Error("Configuração em falta.");
  const headers = { apikey: config.supabasePublicKey };
  if (token) headers.Authorization = "Bearer " + token;
  if (corpo !== undefined) headers["Content-Type"] = "application/json";
  if (retorno) headers.Prefer = retorno;
  const resposta = await fetch(config.supabaseUrl.replace(/\/$/, "") + caminho, {
    method: metodo,
    headers,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!resposta.ok) {
    const erro = new Error("O servidor devolveu um erro.");
    erro.status = resposta.status;
    throw erro;
  }
  return resposta.status === 204 ? undefined : resposta.json();
}

const registo = "/rest/v1/angariacao?id=eq.1&select=centimos,revisao";

export async function obterTotal() {
  const [linha] = await pedido(registo);
  if (!linha || !Number.isSafeInteger(linha.revisao)) throw new Error("Total indisponível.");
  return linha;
}

export function iniciarSessao(email, password) {
  return pedido("/auth/v1/token?grant_type=password", {
    metodo: "POST",
    corpo: { email, password },
  });
}

export function obterPermissao(token, id) {
  return pedido("/rest/v1/gestores?select=user_id&user_id=eq." + encodeURIComponent(id), { token });
}

export function terminarSessao(token) {
  return pedido("/auth/v1/logout?scope=local", { metodo: "POST", token });
}

export function publicarTotal(token, centimos, revisao) {
  return pedido(registo + "&revisao=eq." + revisao, {
    metodo: "PATCH",
    token,
    corpo: { centimos },
    retorno: "return=representation",
  });
}

export function lerCentimos(texto) {
  const partes = /^(\d{1,7})(?:[,.](\d{1,2}))?$/.exec(texto.trim());
  if (!partes) return null;
  return Number(partes[1]) * 100 + Number((partes[2] ?? "").padEnd(2, "0"));
}
