import type { Config } from "@netlify/functions"
import { getStore } from "@netlify/blobs"
import { listDemandes, listVendeurs } from "../lib/store.mts"

// GET /api/notifs-247?key=… — tâches du jour de l'admin, lues par le lanceur « 247 ».
// Clé secrète NOTIFS_247_KEY. Lecture seule.
function sameText(a: string, b: string) {
  if (!a || a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } })

export default async (req: Request) => {
  const secret = Netlify.env.get("NOTIFS_247_KEY") || ""
  if (!secret) return json({ error: "NOTIFS_247_KEY absente" }, 503)
  const key = new URL(req.url).searchParams.get("key") || ""
  if (!sameText(key, secret)) return json({ error: "Clé incorrecte" }, 401)

  const items: string[] = []

  // 1. Demandes de crédits des vendeurs, en attente de réponse.
  for (const d of await listDemandes()) {
    const what = [d.annonces ? `${d.annonces} annonce(s)` : "", d.photos ? `${d.photos} photo(s) IA` : ""].filter(Boolean).join(" + ")
    items.push(`Répondre à ${d.nom} : demande ${what || "de crédits"}`)
  }

  // 2. Brouillons à mettre en ligne sur Vinted (compte admin et vendeurs illimités = les tiens).
  const owners = ["admin", ...(await listVendeurs()).filter((v) => v.illimite).map((v) => v.id)]
  const store = getStore({ name: "studio-fripe", consistency: "strong" })
  let brouillons = 0
  for (const o of owners) {
    const { blobs } = await store.list({ prefix: `annonces/${o}/` })
    for (const b of blobs) {
      const a: any = await store.get(b.key, { type: "json" })
      if (a?.statut === "brouillon") brouillons++
    }
  }
  if (brouillons) items.push(`Mettre en ligne ${brouillons} brouillon(s) d'annonce Vinted`)

  return json({ app: "fripe", date: new Date().toISOString().slice(0, 10), n: items.length, items })
}

export const config: Config = { path: "/api/notifs-247", method: "GET" }
