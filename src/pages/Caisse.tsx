import { useMemo, useState, type FormEvent } from "react";
import { aujourdhui, fcfa, formatDateFR, total, uid, type Mouvement, type Props } from "../store";
import { IconArrowDownRight, IconArrowUpRight, IconPlus, IconTrash, IconWallet } from "../components/Icons";
import { EmptyState, PageHeader, StatCard } from "../components/UI";

export default function Caisse({ data, maj, notifier, confirmer }: Props) {
  const [jour, setJour] = useState(aujourdhui());
  const [type, setType] = useState<"retrait" | "apport">("retrait");
  const [montant, setMontant] = useState("");
  const [motif, setMotif] = useState("");
  const [caisseReelle, setCaisseReelle] = useState("");

  const lignes: Mouvement[] = useMemo(
    () =>
      [
        ...data.ventes.map(v => ({
          id: v.id,
          date: v.date,
          libelle: `Vente ${v.client || "comptant"}${v.numero ? ` (${v.numero})` : ""}`,
          montant: Math.min(v.paye, total(v)),
        })),
        ...data.paiements.map(p => ({
          id: p.id,
          date: p.date,
          libelle: `Versement client : ${p.client}`,
          montant: p.montant,
        })),
        ...data.depenses.map(d => ({
          id: d.id,
          date: d.date,
          libelle: `Dépense : ${d.libelle}`,
          montant: -d.montant,
        })),
        ...data.achats.map(a => ({
          id: a.id,
          date: a.date,
          libelle: `Achat chez ${a.fournisseur}`,
          montant: -a.paye,
        })),
        ...data.reglements.map(r => ({
          id: r.id,
          date: r.date,
          libelle: `Règlement à ${r.fournisseur}`,
          montant: -r.montant,
        })),
        ...data.caisse,
      ].filter(l => l.montant !== 0),
    [data]
  );

  const solde = lignes.filter(l => l.date <= jour).reduce((s, l) => s + l.montant, 0);
  const duJour = lignes.filter(l => l.date === jour);
  const entreesJour = duJour.filter(l => l.montant > 0).reduce((s, l) => s + l.montant, 0);
  const sortiesJour = duJour.filter(l => l.montant < 0).reduce((s, l) => s + Math.abs(l.montant), 0);

  const reelleNum = caisseReelle === "" ? null : Number(caisseReelle);
  const ecart = reelleNum !== null && !isNaN(reelleNum) ? reelleNum - solde : null;

  const ajouter = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(montant);
    if (!(n > 0)) return notifier("Saisissez un montant positif.", "warning");
    const lib = motif.trim() || (type === "retrait" ? "Retrait personnel" : "Apport / fonds de caisse");
    maj({
      ...data,
      caisse: [...data.caisse, { id: uid(), date: jour, libelle: lib, montant: type === "retrait" ? -n : n }],
    });
    setMontant("");
    setMotif("");
    notifier(type === "retrait" ? "Retrait enregistré." : "Apport en caisse enregistré.");
  };

  const supprimer = (id: string, lib: string) => {
    confirmer({
      titre: "Supprimer cette opération ?",
      message: `L’opération « ${lib} » sera retirée du journal de caisse.`,
      confirmLabel: "Supprimer",
      danger: true,
      onConfirm: () => {
        maj({ ...data, caisse: data.caisse.filter(c => c.id !== id) });
        notifier("Opération supprimée.", "info");
      },
    });
  };

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Journal de caisse"
        subtitle="Suivez les entrées, sorties et comparez la caisse réelle le soir"
        actions={
          <input type="date" value={jour} onChange={e => setJour(e.target.value)} className="w-auto py-2" aria-label="Choisir la date" />
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Entrées du jour" value={`+${fcfa(entreesJour)}`} sub="Ventes, versements & apports" icon={<IconArrowUpRight size={20} />} tone="emerald" />
        <StatCard label="Sorties du jour" value={`-${fcfa(sortiesJour)}`} sub="Dépenses, achats & retraits" icon={<IconArrowDownRight size={20} />} tone="rose" />
        <StatCard label="Caisse théorique (fin de journée)" value={fcfa(solde)} sub={`Au ${formatDateFR(jour)}`} icon={<IconWallet size={20} />} tone="navy" />
      </div>

      {/* Reconciliation Tool + Operation Form */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={ajouter} className="carte space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Enregistrer un mouvement manuel</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Type d’opération
              <select value={type} onChange={e => setType(e.target.value as "retrait" | "apport")}>
                <option value="retrait">Retrait personnel</option>
                <option value="apport">Apport / fonds de départ</option>
              </select>
            </label>
            <label>
              Montant (FCFA) *
              <input required type="number" min="1" placeholder="0" value={montant} onChange={e => setMontant(e.target.value)} />
            </label>
            <label className="sm:col-span-2">
              Motif (optionnel)
              <input placeholder="Ex. Fonds de monnaie matin" value={motif} onChange={e => setMotif(e.target.value)} />
            </label>
          </div>
          <button type="submit" className="btn w-full sm:w-auto">
            <IconPlus size={16} /> Ajouter à la caisse
          </button>
        </form>

        <div className="carte flex flex-col justify-between space-y-3 bg-gradient-to-br from-white to-slate-50">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Clôture &amp; vérification du soir</h3>
            <p className="text-xs text-slate-500">Comptez l’argent physique dans le tiroir et saisissez le total ci-dessous.</p>
          </div>
          <label>
            Caisse réelle comptée (FCFA)
            <input
              type="number"
              min="0"
              placeholder="Saisir le montant compté…"
              value={caisseReelle}
              onChange={e => setCaisseReelle(e.target.value)}
            />
          </label>
          {ecart === null ? (
            <p className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs text-slate-500">
              L’écart entre la caisse réelle et la caisse théorique ({fcfa(solde)}) s’affichera ici.
            </p>
          ) : ecart === 0 ? (
            <div className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-bold text-emerald-800">
              Caisse parfaitement équilibrée ! (Écart : 0 FCFA)
            </div>
          ) : (
            <div className={`rounded-xl px-3.5 py-2.5 text-sm font-bold ${ecart > 0 ? "bg-sky-50 text-sky-800" : "bg-rose-50 text-rose-800"}`}>
              {ecart > 0 ? `Excédent de caisse : +${fcfa(ecart)}` : `Manque en caisse : ${fcfa(ecart)}`}
            </div>
          )}
        </div>
      </div>

      {/* Daily Movements */}
      <div className="carte space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Mouvements du {formatDateFR(jour)} ({duJour.length})</h3>
        {duJour.length === 0 ? (
          <EmptyState icon={<IconWallet size={22} />} title="Aucun mouvement ce jour" text="Les ventes, versements, dépenses, achats et apports de ce jour apparaîtront ici." />
        ) : (
          <div className="divide-y divide-slate-100">
            {duJour.map(l => {
              const estManuel = data.caisse.some(c => c.id === l.id);
              return (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div className="flex items-center gap-2.5">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${l.montant >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                      {l.montant >= 0 ? <IconArrowUpRight size={15} /> : <IconArrowDownRight size={15} />}
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">{l.libelle}</p>
                      {estManuel && <span className="text-[10px] font-semibold text-slate-400 uppercase">Opération manuelle</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`tabular-nums font-extrabold ${l.montant >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                      {l.montant >= 0 ? "+" : ""}{fcfa(l.montant)}
                    </span>
                    {estManuel && (
                      <button className="btn-ghost text-rose-600 hover:bg-rose-50" onClick={() => supprimer(l.id, l.libelle)} aria-label="Supprimer">
                        <IconTrash size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
