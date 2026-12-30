import { useMemo, useState } from "react";
import { aujourdhui, fcfa, type Props } from "../store";
import { IconAlert, IconTrending } from "../components/Icons";
import { EmptyState, PageHeader } from "../components/UI";

export default function Conseils({ data }: Props) {
  const [achat, setAchat] = useState(0);
  const [frais, setFrais] = useState(0);
  const [marge, setMarge] = useState(25);
  const [filtre, setFiltre] = useState<"tous" | "rentables" | "dormants">("tous");

  const coutRevient = Math.max(0, achat + frais);
  const prixConseille = coutRevient * (1 + Math.max(0, marge) / 100);
  const beneficeUnitaire = prixConseille - coutRevient;
  const tauxMarge = prixConseille > 0 ? Math.round((beneficeUnitaire / prixConseille) * 100) : 0;

  const bilan = useMemo(() => {
    const limite = new Date(Date.now() - 30 * 864e5).toLocaleDateString("sv-SE");
    return data.produits
      .map(p => {
        let gain = 0;
        let ca = 0;
        let qteVendue = 0;
        let recent = false;
        data.ventes.forEach(v =>
          v.lignes
            .filter(l => l.produitId === p.id)
            .forEach(l => {
              gain += l.qte * (l.prix - l.cout);
              ca += l.qte * l.prix;
              qteVendue += l.qte;
              if (v.date >= limite && v.date <= aujourdhui()) recent = true;
            })
        );
        const dormant = !recent && p.stock > 0;
        return { p, gain, ca, qteVendue, dormant };
      })
      .sort((a, b) => b.gain - a.gain);
  }, [data]);

  const maxGain = Math.max(1, ...bilan.map(b => Math.max(b.gain, 0)));
  const affiches = bilan.filter(b => {
    if (filtre === "dormants") return b.dormant;
    if (filtre === "rentables") return b.gain > 0;
    return true;
  });

  const nbDormants = bilan.filter(b => b.dormant).length;

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Prix &amp; rentabilité"
        subtitle="Calculez vos prix de vente idéaux et identifiez vos articles les plus rentables"
      />

      {/* Price Simulator */}
      <div className="carte space-y-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <IconTrending size={17} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Simulateur de prix de vente</h3>
            <p className="text-xs text-slate-500">Incluez le transport et les frais annexes pour ne pas vendre à perte</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label>
            Prix d’achat unitaire (FCFA)
            <input type="number" min="0" placeholder="0" value={achat || ""} onChange={e => setAchat(Number(e.target.value))} />
          </label>
          <label>
            Transport et frais par unité (FCFA)
            <input type="number" min="0" placeholder="0" value={frais || ""} onChange={e => setFrais(Number(e.target.value))} />
          </label>
          <label>
            Gain souhaité sur le coût (%)
            <input type="number" min="0" value={marge} onChange={e => setMarge(Number(e.target.value))} />
          </label>
        </div>

        <div className="grid gap-3 rounded-2xl bg-navy-950 p-4 text-white sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase">Coût de revient</p>
            <p className="tabular-nums mt-1 text-lg font-bold">{fcfa(coutRevient)}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-amber-300 uppercase">Prix de vente conseillé</p>
            <p className="tabular-nums mt-1 text-2xl font-black text-amber-400">{fcfa(prixConseille)}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-emerald-300 uppercase">Bénéfice net / unité</p>
            <p className="tabular-nums mt-1 text-lg font-bold text-emerald-400">
              {fcfa(beneficeUnitaire)} <span className="text-xs font-normal text-slate-300">({tauxMarge}% du PV)</span>
            </p>
          </div>
        </div>
      </div>

      {/* Profitability Ranking */}
      <div className="carte space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Gain brut par article</h3>
            <p className="text-xs text-slate-500">Classement cumulé basé sur vos ventes enregistrées</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setFiltre("tous")} className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${filtre === "tous" ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-600"}`}>
              Tous ({bilan.length})
            </button>
            <button onClick={() => setFiltre("rentables")} className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${filtre === "rentables" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>
              Rentables
            </button>
            <button onClick={() => setFiltre("dormants")} className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${filtre === "dormants" ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-600"}`}>
              Dormants ({nbDormants})
            </button>
          </div>
        </div>

        {affiches.length === 0 ? (
          <EmptyState icon={<IconTrending size={22} />} title="Aucune donnée pour ce filtre" text="Enregistrez des ventes pour visualiser le classement de rentabilité de vos articles." />
        ) : (
          <div className="space-y-3">
            {affiches.map(({ p, gain, ca, qteVendue, dormant }) => (
              <div key={p.id} className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900">{p.nom}</p>
                      {dormant && (
                        <span className="badge badge-warning">
                          <IconAlert size={11} /> Aucune vente depuis 30 jours
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {qteVendue} {p.unite}(s) vendu(s) · CA : {fcfa(ca)} · Stock actuel : {p.stock}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`tabular-nums text-base font-extrabold ${gain > 0 ? "text-emerald-700" : gain < 0 ? "text-rose-700" : "text-slate-500"}`}>
                      {fcfa(gain)}
                    </p>
                    <p className="text-[11px] text-slate-400">Gain brut</p>
                  </div>
                </div>
                {gain > 0 && (
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(3, Math.round((gain / maxGain) * 100))}%` }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
