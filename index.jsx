import { useState, useEffect, useCallback } from "react";

// ─── Backend simulado (espelha server.js Express + produtos.json / vendas.json) ─
let _produtos = [];
let _vendas   = [];

const API = {
  // GET /produtos
  getProdutos() { return structuredClone(_produtos); },

  // GET /vendas
  getVendas() { return structuredClone(_vendas); },

  // POST /produtos  → { id: Date.now(), ...body, vendidos: 0 }
  postProduto(body) {
    const novo = { id: Date.now(), ...body, vendidos: 0 };
    _produtos.push(novo);
    return structuredClone(novo);
  },

  // DELETE /produtos/:id
  deleteProduto(id) {
    _produtos = _produtos.filter(p => p.id != id);
  },

  // POST /vendas/:id  → decrementa estoque, grava em _vendas
  postVenda(id) {
    const produto = _produtos.find(p => p.id == id);
    if (!produto || produto.quantidade <= 0) throw new Error("Sem estoque");
    produto.quantidade--;
    produto.vendidos++;
    _vendas.push({
      id: Date.now(),
      produtoId: produto.id,
      nome: produto.nome,
      quantidade: 1,
      valor: produto.precoVenda,
      data: new Date().toLocaleString("pt-BR"),
    });
    return structuredClone(produto);
  },

  // PUT extra (edição inline)
  putProduto(id, body) {
    const p = _produtos.find(x => x.id == id);
    if (!p) throw new Error("Não encontrado");
    Object.assign(p, body);
    return structuredClone(p);
  },

  // PATCH extra (reposição)
  reporEstoque(id, qtd) {
    const p = _produtos.find(x => x.id == id);
    if (!p) throw new Error("Não encontrado");
    p.quantidade += qtd;
    return structuredClone(p);
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmt = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// ─── KPI Card (.card do CSS) ──────────────────────────────────────────────────
function KpiCard({ label, value, accent }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: "#fff", borderRadius: 10, padding: "20px 22px",
        fontWeight: 600, boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
        borderTop: `3px solid ${accent}`,
        transform: hov ? "translateY(-3px)" : "none",
        transition: "transform .2s",
        display: "flex", flexDirection: "column", gap: 8,
      }}
    >
      <span style={{
        fontSize: 12, color: accent, letterSpacing: "0.12em",
        textTransform: "uppercase", fontWeight: 800,
      }}>{label}</span>
      <span style={{
        fontSize: 28, fontWeight: 800, color: "#0f172a",
        fontFamily: "'Syne', sans-serif", letterSpacing: "-0.03em", lineHeight: 1,
      }}>{value}</span>
    </div>
  );
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function Toasts({ list }) {
  const c = { success: "#16a34a", error: "#dc2626", warn: "#f59e0b", info: "#2563eb" };
  return (
    <div style={{ position: "fixed", bottom: 24, right: 24, zIndex: 9999, display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none" }}>
      {list.map(t => (
        <div key={t.id} style={{
          background: "#fff", borderLeft: `4px solid ${c[t.type] || c.info}`,
          borderRadius: 8, padding: "12px 18px", fontSize: 13, fontWeight: 600,
          color: "#0f172a", boxShadow: "0 4px 20px rgba(0,0,0,0.12)",
          animation: "toastIn .22s ease", minWidth: 220,
          fontFamily: "'Segoe UI', Roboto, Arial, sans-serif",
        }}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}

// ─── App Principal ────────────────────────────────────────────────────────────
export default function SmartStoreERP() {
  const [produtos,  setProdutos]  = useState([]);
  const [vendas,    setVendas]    = useState([]);
  const [busca,     setBusca]     = useState("");
  const [form,      setForm]      = useState({ nome: "", quantidade: "", precoCompra: "", precoVenda: "" });
  const [editId,    setEditId]    = useState(null);
  const [editForm,  setEditForm]  = useState({});
  const [reporId,   setReporId]   = useState(null);
  const [reporQtd,  setReporQtd]  = useState("");
  const [toasts,    setToasts]    = useState([]);
  const [confirmId, setConfirmId] = useState(null);
  const [tab,       setTab]       = useState("estoque");

  // Injetar fontes + keyframes globais
  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Syne:wght@700;800&display=swap";
    document.head.appendChild(link);
    const s = document.createElement("style");
    s.textContent = `
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
      body { margin: 0; background: #f1f3f6; color: #2c3e50; font-family: 'Segoe UI', Roboto, Arial, sans-serif; }
      @keyframes toastIn  { from { opacity:0; transform:translateX(14px); } to { opacity:1; transform:none; } }
      @keyframes fadeUp   { from { opacity:0; transform:translateY(8px);  } to { opacity:1; transform:none; } }
      input::placeholder  { color: #94a3b8; }
      ::-webkit-scrollbar { width: 5px; }
      ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
    `;
    document.head.appendChild(s);
  }, []);

  // atualizarSistema — espelha a função do script.js
  const atualizarSistema = useCallback(() => {
    setProdutos(API.getProdutos());
    setVendas(API.getVendas());
  }, []);

  useEffect(() => { atualizarSistema(); }, [atualizarSistema]);

  function showToast(msg, type = "info") {
    const id = Date.now();
    setToasts(prev => [...prev, { id, msg, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3400);
  }

  // adicionarProduto — POST /produtos
  function adicionarProduto() {
    const { nome, quantidade, precoCompra, precoVenda } = form;
    const qtd    = parseInt(quantidade);
    const compra = parseFloat(precoCompra);
    const venda  = parseFloat(precoVenda);
    if (!nome.trim() || isNaN(qtd) || isNaN(compra) || isNaN(venda) || qtd < 0) {
      showToast("Preencha tudo corretamente!", "error"); return;
    }
    API.postProduto({ nome: nome.trim(), quantidade: qtd, precoCompra: compra, precoVenda: venda });
    setForm({ nome: "", quantidade: "", precoCompra: "", precoVenda: "" });
    atualizarSistema();
    showToast(`"${nome.trim()}" cadastrado!`, "success");
  }

  // venderProduto — POST /vendas/:id
  function venderProduto(id) {
    try {
      const p = API.postVenda(id);
      atualizarSistema();
      if (p.quantidade <= 2) showToast(`⚠️ Estoque baixo: ${p.nome}`, "warn");
      else showToast("Venda registrada!", "success");
    } catch { showToast("Sem estoque disponível!", "error"); }
  }

  // removerProduto — DELETE /produtos/:id
  function removerProduto(id) {
    API.deleteProduto(id);
    setConfirmId(null);
    atualizarSistema();
    showToast("Produto removido.", "info");
  }

  function salvarEdicao(id) {
    const qtd    = parseInt(editForm.quantidade);
    const compra = parseFloat(editForm.precoCompra);
    const venda  = parseFloat(editForm.precoVenda);
    if (!editForm.nome?.trim() || isNaN(qtd) || isNaN(compra) || isNaN(venda)) {
      showToast("Dados inválidos!", "error"); return;
    }
    API.putProduto(id, { nome: editForm.nome.trim(), quantidade: qtd, precoCompra: compra, precoVenda: venda });
    setEditId(null);
    atualizarSistema();
    showToast("Produto atualizado!", "success");
  }

  function reporEstoque(id) {
    const qtd = parseInt(reporQtd);
    if (isNaN(qtd) || qtd <= 0) { showToast("Quantidade inválida!", "error"); return; }
    API.reporEstoque(id, qtd);
    setReporId(null); setReporQtd("");
    atualizarSistema();
    showToast("Estoque reposto!", "success");
  }

  // atualizarDashboard — espelha a função do script.js
  const totalProdutos = produtos.length;
  const totalEstoque  = produtos.reduce((s, p) => s + p.quantidade, 0);
  const totalVendas   = produtos.reduce((s, p) => s + p.vendidos, 0);
  const lucroTotal    = produtos.reduce((s, p) => s + (p.precoVenda - p.precoCompra) * p.vendidos, 0);
  const baixoEstoque  = produtos.filter(p => p.quantidade <= 2).length;
  const receitaTotal  = vendas.reduce((s, v) => s + v.valor, 0);

  // buscarProduto — filtragem local
  const filtrados = produtos.filter(p => p.nome.toLowerCase().includes(busca.toLowerCase()));

  // atualizarLista — lógica .top / .parado do script.js
  const maisVendidoId = produtos.length
    ? produtos.reduce((a, b) => b.vendidos > a.vendidos ? b : a).id
    : null;

  // atualizarHistorico — vendas.slice().reverse()
  const historicoReverso = [...vendas].reverse();

  // ─── Estilos base (espelham style.css) ──────────────────────────────────
  const inp = {
    padding: "10px", margin: "6px", borderRadius: 6,
    border: "1px solid #dcdfe4", fontSize: 14, width: "100%",
    fontFamily: "'Segoe UI', Roboto, Arial, sans-serif", color: "#2c3e50",
    background: "#fff",
  };
  const btn = (bg = "#2563eb", extra = {}) => ({
    padding: "10px 14px", margin: "6px", borderRadius: 6, border: "none",
    background: bg, color: "#fff", fontWeight: 500, cursor: "pointer",
    fontFamily: "'Segoe UI', Roboto, Arial, sans-serif", fontSize: 13,
    transition: "background .2s", ...extra,
  });

  return (
    <div style={{ minHeight: "100vh", background: "#f1f3f6", color: "#2c3e50" }}>

      {/* ── header ── */}
      <header style={{
        background: "#0f172a", color: "#fff",
        padding: "25px", textAlign: "center",
        borderBottom: "3px solid #2563eb",
      }}>
        <h1 style={{ margin: 0, fontSize: 26, letterSpacing: 1, fontFamily: "'Syne', sans-serif", fontWeight: 800 }}>
          SmartStore ERP
        </h1>
        <p style={{ margin: "6px 0 0", fontSize: 13, color: "#94a3b8" }}>Sistema de Gestão de Estoque</p>
        {baixoEstoque > 0 && (
          <div style={{ marginTop: 10, display: "inline-block", background: "#7f1d1d", border: "1px solid #f87171", borderRadius: 8, padding: "6px 16px", fontSize: 13, color: "#fca5a5", fontWeight: 700 }}>
            {baixoEstoque} produto{baixoEstoque > 1 ? "s" : ""} com estoque baixo
          </div>
        )}
      </header>

      {/* ── section.dashboard — 4 .card ── */}
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 15, padding: 20 }}>
        <KpiCard label="Produtos"    value={totalProdutos}   accent="#2563eb" />
        <KpiCard label="Em Estoque"  value={totalEstoque}    accent="#8b5cf6" />
        <KpiCard label="Vendas"      value={totalVendas}     accent="#16a34a" />
        <KpiCard label="Lucro Total" value={fmt(lucroTotal)} accent="#f59e0b" />
      </section>

      {/* ── section.form — Cadastro ── */}
      <section style={{ background: "#fff", margin: 20, padding: 20, borderRadius: 10, boxShadow: "0 4px 12px rgba(0,0,0,0.05)" }}>
        <h2 style={{ marginBottom: 12, fontSize: 17, color: "#0f172a" }}>Cadastro de Produto</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 6 }}>
          {[
            { key: "nome",        label: "Nome do produto",      type: "text"   },
            { key: "quantidade",  label: "Quantidade",           type: "number" },
            { key: "precoCompra", label: "Preço de compra (R$)", type: "number" },
            { key: "precoVenda",  label: "Preço de venda (R$)",  type: "number" },
          ].map(({ key, label, type }) => (
            <input key={key} type={type} placeholder={label} value={form[key]}
              onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
              onKeyDown={e => e.key === "Enter" && adicionarProduto()}
              style={inp}
            />
          ))}
        </div>
        <button onClick={adicionarProduto} style={{ ...btn("#2563eb"), marginTop: 8, padding: "10px 24px", fontSize: 14 }}>
          Cadastrar
        </button>
      </section>

      {/* ── Busca ── */}
      <div style={{ padding: "0 20px 8px" }}>
        <input type="text" placeholder="🔍  Buscar produto..." value={busca}
          onChange={e => setBusca(e.target.value)}
          style={{ ...inp, maxWidth: 340, margin: 0 }}
        />
      </div>

      {/* ── Tabs ── */}
      <div style={{ padding: "8px 20px 0", display: "flex", gap: 8 }}>
        {[
          { id: "estoque",   label: "Estoque"          },
          { id: "historico", label: "Histórico de Vendas" },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            ...btn(tab === t.id ? "#2563eb" : "#e2e8f0", { color: tab === t.id ? "#fff" : "#475569", margin: 0 }),
            fontSize: 13, padding: "9px 18px",
          }}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── TAB: ul#lista — Estoque ── */}
      {tab === "estoque" && (
        <section style={{ padding: "0 20px 48px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 0 4px" }}>
            <h2 style={{ fontSize: 17, color: "#0f172a" }}>Estoque</h2>
            <button onClick={() => { if (window.confirm("Remover todos os produtos?")) { _produtos = []; atualizarSistema(); } }}
              style={{ ...btn("#dc2626", { margin: 0 }), fontSize: 12, padding: "7px 14px" }}>
              Limpar Tudo
            </button>
          </div>

          {filtrados.length === 0 && (
            <div style={{ textAlign: "center", padding: "52px 0", color: "#94a3b8", fontSize: 15 }}>
              {busca ? "Nenhum produto encontrado." : "Nenhum produto cadastrado ainda."}
            </div>
          )}

          {/* ul#lista */}
          <ul style={{ padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 0 }}>
            {filtrados.map((p, i) => {
              const lucro   = (p.precoVenda - p.precoCompra) * p.vendidos;
              const isTop   = p.id === maisVendidoId && p.vendidos > 0;
              const isParad = p.vendidos === 0;
              const isBaixo = p.quantidade <= 2;
              const isEdit  = editId === p.id;
              const isRepor = reporId === p.id;

              // border-left: .top → green, .parado → amber, baixo → red, default → #2563eb
              const borderColor = isTop ? "#16a34a" : isParad ? "#f59e0b" : isBaixo ? "#dc2626" : "#2563eb";

              return (
                <li key={p.id} style={{
                  background: "#fff", margin: "12px 0", padding: 15,
                  borderRadius: 10, listStyle: "none",
                  borderLeft: `4px solid ${borderColor}`,
                  boxShadow: "0 3px 8px rgba(0,0,0,0.05)",
                  animation: `fadeUp .28s ease ${i * 0.03}s both`,
                  transition: "transform .2s",
                }}>
                  {/* badges de status */}
                  {isTop   && <div style={{ fontSize: 10, color: "#16a34a", fontWeight: 800, letterSpacing: "0.1em", marginBottom: 6 }}>MAIS VENDIDO</div>}
                  {isParad && !isTop && <div style={{ fontSize: 10, color: "#f59e0b", fontWeight: 800, letterSpacing: "0.1em", marginBottom: 6 }}>SEM VENDAS</div>}
                  {isBaixo && !isTop && <div style={{ fontSize: 10, color: "#dc2626", fontWeight: 800, letterSpacing: "0.1em", marginBottom: 6 }}>ESTOQUE BAIXO</div>}

                  {isEdit ? (
                    /* edição inline */
                    <div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 6, marginBottom: 10 }}>
                        {[
                          { key: "nome",        label: "Nome",         type: "text"   },
                          { key: "quantidade",  label: "Quantidade",   type: "number" },
                          { key: "precoCompra", label: "Preço Compra", type: "number" },
                          { key: "precoVenda",  label: "Preço Venda",  type: "number" },
                        ].map(({ key, label, type }) => (
                          <input key={key} type={type} placeholder={label} value={editForm[key]}
                            onChange={e => setEditForm(f => ({ ...f, [key]: e.target.value }))}
                            style={{ ...inp, margin: 0 }}
                          />
                        ))}
                      </div>
                      <button onClick={() => salvarEdicao(p.id)} style={{ ...btn("#16a34a"), margin: "0 6px 0 0" }}>Salvar</button>
                      <button onClick={() => setEditId(null)} style={btn("#64748b")}>Cancelar</button>
                    </div>
                  ) : (
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                      <div style={{ flex: 1, minWidth: 200 }}>
                        {/* innerHTML espelhado do script.js */}
                        <strong style={{ fontSize: 15, color: "#0f172a" }}>{p.nome}</strong>
                        <div style={{ marginTop: 8, fontSize: 13, color: "#64748b", display: "flex", flexWrap: "wrap", gap: "4px 20px" }}>
                          <span>
                            Estoque: <strong style={{ color: isBaixo ? "#dc2626" : "#0f172a" }}>{p.quantidade}</strong>
                            {isBaixo && <span className="alerta" style={{ color: "#dc2626", fontWeight: 600, marginLeft: 4 }}>(Baixo)</span>}
                          </span>
                          <span>Vendidos: <strong style={{ color: "#2563eb" }}>{p.vendidos}</strong></span>
                          <span>Compra: <strong>{fmt(p.precoCompra)}</strong></span>
                          <span>Venda: <strong>{fmt(p.precoVenda)}</strong></span>
                          <span>Lucro: <strong style={{ color: lucro >= 0 ? "#16a34a" : "#dc2626" }}>{fmt(lucro)}</strong></span>
                        </div>

                        {/* reposição inline */}
                        {isRepor && (
                          <div style={{ display: "flex", gap: 6, marginTop: 10, alignItems: "center" }}>
                            <input type="number" placeholder="Qtd a adicionar" value={reporQtd}
                              onChange={e => setReporQtd(e.target.value)}
                              onKeyDown={e => e.key === "Enter" && reporEstoque(p.id)}
                              style={{ ...inp, width: 160, margin: 0 }} autoFocus
                            />
                            <button onClick={() => reporEstoque(p.id)} style={{ ...btn("#16a34a"), margin: 0 }}>OK</button>
                            <button onClick={() => { setReporId(null); setReporQtd(""); }} style={{ ...btn("#64748b"), margin: 0 }}>✕</button>
                          </div>
                        )}
                      </div>

                      {/* botões: Vender / Remover do script.js + Repor / Editar extras */}
                      <div style={{ display: "flex", gap: 0, flexWrap: "wrap" }}>
                        <button onClick={() => venderProduto(p.id)} style={{ ...btn("#2563eb"), fontSize: 12, padding: "8px 12px" }}>Vender</button>
                        <button onClick={() => { setReporId(isRepor ? null : p.id); setReporQtd(""); }} style={{ ...btn("#7c3aed"), fontSize: 12, padding: "8px 12px" }}>Repor</button>
                        <button onClick={() => { setEditId(p.id); setEditForm({ nome: p.nome, quantidade: p.quantidade, precoCompra: p.precoCompra, precoVenda: p.precoVenda }); }}
                          style={{ ...btn("#d97706"), fontSize: 12, padding: "8px 12px" }}>Editar</button>
                        {confirmId === p.id ? (
                          <>
                            <button onClick={() => removerProduto(p.id)} style={{ ...btn("#dc2626"), fontSize: 12, padding: "8px 12px" }}>Confirmar</button>
                            <button onClick={() => setConfirmId(null)} style={{ ...btn("#64748b"), fontSize: 12, padding: "8px 12px" }}>Cancelar</button>
                          </>
                        ) : (
                          <button onClick={() => setConfirmId(p.id)} style={{ ...btn("#991b1b"), fontSize: 12, padding: "8px 12px" }}>Remover</button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* ── TAB: ul#historico — Histórico de Vendas ── */}
      {tab === "historico" && (
        <section style={{ padding: "0 20px 48px" }}>
          <h2 style={{ fontSize: 17, color: "#0f172a", padding: "14px 0 4px" }}>Histórico de Vendas</h2>

          {/* resumo */}
          {vendas.length > 0 && (
            <div style={{ display: "flex", gap: 12, marginBottom: 12, flexWrap: "wrap" }}>
              {[
                { label: "Transações", value: vendas.length,    accent: "#2563eb" },
                { label: "Receita",    value: fmt(receitaTotal), accent: "#16a34a" },
              ].map(({ label, value, accent }) => (
                <div key={label} style={{ background: "#fff", borderRadius: 10, padding: "14px 20px", borderTop: `3px solid ${accent}`, boxShadow: "0 3px 8px rgba(0,0,0,0.05)", minWidth: 150 }}>
                  <div style={{ fontSize: 10, color: "#64748b", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase" }}>{label}</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: accent, fontFamily: "'Syne', sans-serif" }}>{value}</div>
                </div>
              ))}
            </div>
          )}

          {historicoReverso.length === 0 && (
            <div style={{ textAlign: "center", padding: "52px 0", color: "#94a3b8", fontSize: 15 }}>
              Nenhuma venda registrada. Registre vendas na aba Estoque!
            </div>
          )}

          {/* ul#historico — vendas.slice().reverse() do script.js */}
          <ul style={{ padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 0 }}>
            {historicoReverso.map((v, i) => (
              <li key={v.id} style={{
                background: "#fff", margin: "12px 0", padding: 15,
                borderRadius: 10, listStyle: "none",
                borderLeft: "4px solid #64748b",   // #historico li do CSS
                boxShadow: "0 3px 8px rgba(0,0,0,0.05)", fontSize: 14,
                animation: `fadeUp .28s ease ${i * 0.03}s both`,
                display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10,
              }}>
                <div>
                  {/* innerHTML do atualizarHistorico do script.js */}
                  <strong style={{ color: "#0f172a" }}>{v.nome}</strong>
                  <span style={{ color: "#64748b", marginLeft: 8 }}>— {v.quantidade} unidade{v.quantidade !== 1 ? "s" : ""}</span>
                  <br />
                  <small style={{ color: "#94a3b8" }}>{v.data}</small>
                </div>
                <div style={{
                  background: "#f0fdf4", border: "1px solid #bbf7d0",
                  borderRadius: 8, padding: "6px 14px",
                  fontSize: 14, fontWeight: 800, color: "#16a34a",
                }}>
                  {fmt(v.valor)}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Toasts list={toasts} />
    </div>
  );
}
