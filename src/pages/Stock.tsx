import { useMemo, useState, type FormEvent } from "react";
import { aujourdhui, exporterCSV, fcfa, uid, type Produit, type Props } from "../store";
import {
  IconAlert, IconDownload, IconEdit, IconMinus, IconPackage,
  IconPlus, IconSearch, IconTrash, IconTrending,
} from "../components/Icons";
import { EmptyState, Modal, PageHeader, StatCard } from "../components/UI";

const neuf: Produit = {
  id: "", nom: "", categorie: "", unite: "pièce", prixAchat: 0, prixVente: 0, stock: 0, seuil: 5,
};

export default function Stock({ data, maj, notifier, confirmer }: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const [f, setF] = useState<Produit>(neuf);
  const [q, setQ] = useState("");
  const [categorie, setCategorie] = useState("Toutes");
  const [statut, setStatut] = useState<"Tous" | "OK" | "Bas" | "Rupture">("Tous");

  const categories = useMemo(
    () => ["Toutes", ...new Set(data.produits.map(p => p.categorie).filter(Boolean))],
    [data.produits]
  );

  const stats = useMemo(() => {
    const bas = data.produits.filter(p => p.stock > 0 && p.stock <= p.seuil).length;
    const ruptures = data.produits.filter(p => p.stock <= 0).length;
    const valAchat = data.produits.reduce((s, p) => s + Math.max(p.stock, 0) * p.prixAchat, 0);
    const valVente = data.produits.reduce((s, p) => s + Math.max(p.stock, 0) * p.prixVente, 0);
    return { total: data.produits.length, bas, ruptures, valAchat, valVente };
  }, [data.produits]);

  const filtres = useMemo(
    () =>
      data.produits.filter(p => {
        if (categorie !== "Toutes" && p.categorie !== categorie) return false;
        if (statut === "Rupture" && p.stock > 0) return false;
        if (statut === "Bas" && !(p.stock > 0 && p.stock <= p.seuil)) return false;
        if (statut === "OK" && p.stock <= p.seuil) return false;
        return (p.nom + " " + p.categorie).toLowerCase().includes(q.toLowerCase());
      }),
    [data.produits, q, categorie, statut]
  );

  const ouvrirAjout = () => {
    setF(neuf);
    setModalOpen(true);
  };

  const ouvrirEdit = (p: Produit) => {
    setF({ ...p });
    setModalOpen(true);
  };

  const enregistrer = (e: FormEvent) => {
    e.preventDefault();
    if (!f.nom.trim()) return;
    const clean = { ...f, nom: f.nom.trim(), categorie: f.categorie.trim(), unite: f.unite.trim() || "pièce" };
    maj({
      ...data,
      produits: clean.id
        ? data.produits.map(p => (p.id === clean.id ? clean : p))
        : [{ ...clean, id: uid() }, ...data.produits],
    });
    setModalOpen(false);
    notifier(clean.id ? "Article mis à jour." : "Nouvel article ajouté au stock !");
  };

  const ajusterStock = (p: Produit, delta: number) => {
    const nouveau = Math.max(0, p.stock + delta);
    if (nouveau === p.stock) return;
    maj({
      ...data,
      produits: data.produits.map(x => (x.id === p.id ? { ...x, stock: nouveau } : x)),
    });
  };

  const supprimer = (p: Produit) => {
    confirmer({
      titre: `Supprimer « ${p.nom} » ?`,
      message: "Cet article sera retiré de votre catalogue de stock. L’historique des ventes passées restera conservé.",
      confirmLabel: "Supprimer",
      danger: true,
      onConfirm: () => {
        maj({ ...data, produits: data.produits.filter(x => x.id !== p.id) });
        notifier("Article supprimé.", "info");
      },
    });
  };

  const exporter = () => {
    if (!data.produits.length) return notifier("Aucun article à exporter.", "warning");
    exporterCSV(
      `stock-${aujourdhui()}.csv`,
      ["Désignation", "Catégorie", "Unité", "Prix achat", "Prix vente", "Marge unitaire", "Stock", "Seuil alerte"],
      data.produits.map(p => [p.nom, p.categorie, p.unite, p.prixAchat, p.prixVente, p.prixVente - p.prixAchat, p.stock, p.seuil])
    );
    notifier("Inventaire exporté en CSV.");
  };

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Stock &amp; Articles"
        subtitle="Gérez vos produits, seuils d’alerte, marges et ajustements rapides"
        actions={
          <>
            <button className="btn-secondary" onClick={exporter}>
              <IconDownload size={15} /> Exporter CSV
            </button>
            <button className="btn" onClick={ouvrirAjout}>
              <IconPlus size={16} /> Nouvel article
            </button>
          </>
        }
      />

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Références" value={String(stats.total)} sub="Articles au catalogue" icon={<IconPackage size={20} />} tone="navy" />
        <StatCard label="Stock bas / Rupture" value={`${stats.bas} / ${stats.ruptures}`} sub="À réapprovisionner" icon={<IconAlert size={20} />} tone={stats.bas + stats.ruptures > 0 ? "amber" : "emerald"} />
        <StatCard label="Valeur d’achat" value={fcfa(stats.valAchat)} sub="Coût total en stock" icon={<IconPackage size={20} />} tone="sky" />
        <StatCard label="Marge potentielle" value={fcfa(stats.valVente - stats.valAchat)} sub={`Vente estimée : ${fcfa(stats.valVente)}`} icon={<IconTrending size={20} />} tone="emerald" />
      </div>

      {/* Filters */}
      <div className="carte space-y-3 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
            <input
              placeholder="Rechercher un article ou une catégorie…"
              value={q}
              onChange={e => setQ(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["Tous", "OK", "Bas", "Rupture"] as const).map(s => (
              <button
                key={s}
                onClick={() => setStatut(s)}
                className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                  statut === s ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {s === "OK" ? "En stock" : s === "Bas" ? "Stock bas" : s}
              </button>
            ))}
          </div>
        </div>
        {categories.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setCategorie(cat)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  categorie === cat ? "bg-amber-400 text-slate-950" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* List / Table */}
      {filtres.length === 0 ? (
        <EmptyState
          icon={<IconPackage size={24} />}
          title="Aucun article à afficher"
          text="Ajoutez votre premier article pour commencer à vendre et suivre votre stock."
          action={<button className="btn" onClick={ouvrirAjout}><IconPlus size={16} /> Ajouter un article</button>}
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="carte hidden overflow-x-auto p-0 md:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  <th className="px-4 py-3">Article</th>
                  <th className="px-4 py-3 text-right">Achat</th>
                  <th className="px-4 py-3 text-right">Vente</th>
                  <th className="px-4 py-3 text-right">Marge</th>
                  <th className="px-4 py-3 text-center">Stock</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtres.map(p => {
                  const marge = p.prixVente - p.prixAchat;
                  const pct = p.prixAchat > 0 ? Math.round((marge / p.prixAchat) * 100) : 0;
                  const rupture = p.stock <= 0;
                  const bas = !rupture && p.stock <= p.seuil;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{p.nom}</p>
                        <p className="text-xs text-slate-500">{p.categorie || "Divers"} · {p.unite}</p>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right text-slate-600">{fcfa(p.prixAchat)}</td>
                      <td className="tabular-nums px-4 py-3 text-right font-bold text-navy-900">{fcfa(p.prixVente)}</td>
                      <td className="tabular-nums px-4 py-3 text-right">
                        <span className={marge >= 0 ? "font-semibold text-emerald-700" : "font-semibold text-rose-600"}>
                          {fcfa(marge)}
                        </span>
                        <p className="text-[11px] text-slate-400">{pct}%</p>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button onClick={() => ajusterStock(p, -1)} className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-100" aria-label="Retirer 1">
                            <IconMinus size={12} />
                          </button>
                          <span className={`badge min-w-[74px] justify-center ${rupture ? "badge-danger" : bas ? "badge-warning" : "badge-success"}`}>
                            {p.stock} {p.unite}
                          </span>
                          <button onClick={() => ajusterStock(p, 1)} className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-100" aria-label="Ajouter 1">
                            <IconPlus size={12} />
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button className="btn-ghost" onClick={() => ouvrirEdit(p)} aria-label="Modifier">
                            <IconEdit size={15} />
                          </button>
                          <button className="btn-ghost text-rose-600 hover:bg-rose-50" onClick={() => supprimer(p)} aria-label="Supprimer">
                            <IconTrash size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-2.5 md:hidden">
            {filtres.map(p => {
              const marge = p.prixVente - p.prixAchat;
              const rupture = p.stock <= 0;
              const bas = !rupture && p.stock <= p.seuil;
              return (
                <div key={p.id} className="carte space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{p.nom}</p>
                      <p className="text-xs text-slate-500">{p.categorie || "Divers"} · {p.unite}</p>
                    </div>
                    <span className={`badge shrink-0 ${rupture ? "badge-danger" : bas ? "badge-warning" : "badge-success"}`}>
                      {rupture ? "Rupture" : `${p.stock} ${p.unite}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
                    <div><p className="text-slate-400">Achat</p><p className="tabular-nums font-semibold text-slate-700">{fcfa(p.prixAchat)}</p></div>
                    <div><p className="text-slate-400">Vente</p><p className="tabular-nums font-bold text-navy-900">{fcfa(p.prixVente)}</p></div>
                    <div><p className="text-slate-400">Marge</p><p className="tabular-nums font-bold text-emerald-700">{fcfa(marge)}</p></div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => ajusterStock(p, -1)} className="btn-secondary px-2.5 py-1.5 text-xs"><IconMinus size={13} /></button>
                      <button onClick={() => ajusterStock(p, 1)} className="btn-secondary px-2.5 py-1.5 text-xs"><IconPlus size={13} /></button>
                    </div>
                    <div className="flex items-center gap-1">
                      <button className="btn-ghost" onClick={() => ouvrirEdit(p)}><IconEdit size={15} /> Modifier</button>
                      <button className="btn-ghost text-rose-600" onClick={() => supprimer(p)}><IconTrash size={15} /></button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit Modal */}
      <Modal open={modalOpen} title={f.id ? "Modifier l’article" : "Nouvel article en stock"} onClose={() => setModalOpen(false)} wide>
        <form onSubmit={enregistrer} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="sm:col-span-2">
              Désignation *
              <input required placeholder="Ex. Ciment 50 kg" value={f.nom} onChange={e => setF({ ...f, nom: e.target.value })} />
            </label>
            <label>
              Catégorie
              <input placeholder="Ex. Maçonnerie" list="cats-list" value={f.categorie} onChange={e => setF({ ...f, categorie: e.target.value })} />
              <datalist id="cats-list">
                {categories.filter(c => c !== "Toutes").map(c => <option key={c} value={c} />)}
              </datalist>
            </label>
            <label>
              Unité de vente
              <input placeholder="pièce, sac, mètre…" value={f.unite} onChange={e => setF({ ...f, unite: e.target.value })} />
            </label>
            <label>
              Prix d’achat unitaire (FCFA) *
              <input required type="number" min="0" step="any" value={f.prixAchat} onChange={e => setF({ ...f, prixAchat: Number(e.target.value) })} />
            </label>
            <label>
              Prix de vente unitaire (FCFA) *
              <input required type="number" min="0" step="any" value={f.prixVente} onChange={e => setF({ ...f, prixVente: Number(e.target.value) })} />
            </label>
            <label>
              Quantité en stock *
              <input required type="number" min="0" step="any" value={f.stock} onChange={e => setF({ ...f, stock: Number(e.target.value) })} />
            </label>
            <label>
              Seuil d’alerte *
              <input required type="number" min="0" step="any" value={f.seuil} onChange={e => setF({ ...f, seuil: Number(e.target.value) })} />
            </label>
          </div>
          {f.prixVente > 0 && (
            <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
              Bénéfice unitaire estimé : <span className="tabular-nums font-bold">{fcfa(f.prixVente - f.prixAchat)}</span>
              {f.prixAchat > 0 && ` (+${Math.round(((f.prixVente - f.prixAchat) / f.prixAchat) * 100)}%)`}
            </div>
          )}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn">{f.id ? "Enregistrer les modifications" : "Ajouter l’article"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
