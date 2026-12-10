# Déployer Madinat (souverain)

Madinat tourne sur **ta** machine : un VPS sous Coolify, un serveur à la maison ou un portable. Un seul processus Node (la passerelle) sert la Cité construite et parle aux orchestrateurs. Aucun service tiers n'est requis.

```mermaid
flowchart LR
  subgraph Toi["Tes appareils (tailnet ou HTTPS)"]
    PC["Navigateur : Cité 3D /"]
    TEL["Téléphone : /lite"]
    VIS["Visiteurs : /offre (public)"]
  end
  subgraph Serveur["Ton serveur"]
    GW["Passerelle Madinat :4480<br/>dist/ · auth · reçus R10 · Beth & Jerry · 12WY · présence"]
    CF["Cubefarm :4317"]
    AO["Agent Office :4600"]
    DATA[("/data<br/>aspace.tape · events · état")]
  end
  PC -- "HTTPS + WS" --> GW
  TEL --> GW
  VIS -- "POST /api/interest" --> GW
  GW -- "/cf/* REST + /ws (proxy)" --> CF
  GW -- "miroir WS (session)" --> AO
  GW --- DATA
```

## Ce dont tu as besoin

| Élément | Rôle | Obligatoire |
|---|---|---|
| Node 22 (ou Docker) | fait tourner la passerelle | oui |
| `MADINAT_PASSWORD` | protège la Cité, les commandes et les terminaux | oui dès que ce n'est plus `127.0.0.1` |
| Cubefarm | l'orchestrateur principal (étages, agents, PR, QA) | non : sans lui, la Cité est en mode SIMULÉ |
| Agent Office | second orchestrateur (workers, terminaux partagés) | non |
| Tailscale **ou** un proxy HTTPS | TLS ; la voix (WebRTC) et le micro exigent HTTPS hors `localhost` | recommandé |

## Option A : Docker Compose (Coolify, VPS, serveur maison)

```bash
cp .env.example .env
```

Édite `.env` : mot de passe, fuseau horaire, `CUBEFARM_URL` (et `AGENT_OFFICE_URL` + `AGENT_OFFICE_PASSWORD` si tu en as un).

```bash
docker compose up -d --build
```

La passerelle écoute sur `127.0.0.1:4480` du serveur. Mets un proxy HTTPS devant :

- **Coolify** : crée une ressource « Docker Compose » depuis ce dépôt, mets les variables de `.env.example` dans l'onglet *Environment Variables*, indique le domaine sur le service `madinat` (port 4480). Coolify gère le certificat. Garde un volume persistant pour `/data`.
- **Caddy** : `madinat.ton-domaine.fr { reverse_proxy 127.0.0.1:4480 }`.

Les websockets (`/cf/ws`, `/ao-term`, `/presence`) passent par le même domaine : aucune règle spéciale avec Caddy ou Coolify.

## Option B : Tailscale, sans rien exposer sur Internet

Le plus souverain : la Cité n'est visible que de tes appareils.

```bash
MADINAT_PASSWORD=… CUBEFARM_URL=http://127.0.0.1:4317 npm run gateway
```

```bash
tailscale serve --bg 4480
```

Ouvre `https://<machine>.<tailnet>.ts.net` sur ton ordinateur ou ton téléphone (`/lite`). La voix de proximité fonctionne de pair à pair entre appareils du tailnet, sans serveur STUN/TURN.

Pour publier seulement la page d'offre au monde (`/offre`) : `tailscale funnel` expose tout le service, donc préfère un proxy HTTPS public qui ne route que `/offre`, `/assets/*`, `/media/*` et `POST /api/interest`.

## Brancher les orchestrateurs

| Variable | Exemple | Effet |
|---|---|---|
| `CUBEFARM_URL` | `http://127.0.0.1:4317` | La Cité lit Cubefarm (badge LIVE · Cubefarm) ; commandes via `/cf/*`, reçues sur la bande |
| `AGENT_OFFICE_URL` + `AGENT_OFFICE_PASSWORD` | `http://127.0.0.1:4600` | La passerelle se connecte à Agent Office avec son mot de passe ; sans Cubefarm, la Cité lit Agent Office |
| `MADINAT_TZ` | `Europe/Paris` | Heures calmes de Beth et soleil en heure réelle |
| `BETH_HOURS` | `0-5` | Pas de nouveau dispatch entre ces heures |
| `MADINAT_HOME` | `/data` | Bande R10, événements, état (à sauvegarder) |

Vérifie un branchement avant d'y mettre du vrai travail :

```bash
CUBEFARM_WS=ws://127.0.0.1:4317/ws npm run contract:cubefarm
```

```bash
AGENT_OFFICE_URL=http://127.0.0.1:4600 AGENT_OFFICE_PASSWORD=… npm run contract:agent-office
```

Le second recrute un worker *shell* (aucun coût d'IA), tape une commande dans son terminal, vérifie la réponse, puis le renvoie.

## Sécurité : ce que la passerelle garantit, et ce qu'elle ne garantit pas

- **Mot de passe** : au-delà de 127.0.0.1, `MADINAT_PASSWORD` est obligatoire. La passerelle refuse de démarrer avec la valeur d'exemple `change-me`, et bloque une minute après 5 essais ratés.
- **Sans mot de passe**, seuls les noms `localhost`, `127.0.0.1` et `[::1]` sont servis, contre le DNS rebinding. Ajoute tes propres noms avec `MADINAT_HOSTS`.
- **CSRF** : toute écriture et tout websocket venant d'une autre origine est refusé (en-tête `Origin` comparé à l'hôte).
- **Aperçus d'app (portails)** : l'app construite par un agent est servie sous `/preview/` sur la même origine que Madinat. Elle peut donc appeler la passerelle avec ta session. C'est un risque accepté : ces agents exécutent déjà du code sur la machine. Ne branche pas sur Madinat un dépôt dont tu ne maîtrises pas les dépendances.
- **Mode pavillon client (`?client=OMK`)** : c'est un filtre d'affichage, pas une isolation. `/api/portfolio` et le snapshot contiennent toujours toutes les entreprises. Ne donne jamais le mot de passe de la passerelle à un client en comptant sur ce mode : montre-lui la Cité toi-même, ou déploie une passerelle à part pour lui.
- **Agent Office** : il ne répond pas aux commandes. Le reçu R10 dit « envoyé » (statut 202), pas « réussi ». Seuls les messages aux agents et les embauches passent par lui ; les autres actions (merge, issues, QA) restent propres à Cubefarm et l'interface le signale.

## Sauvegarde

Tout ce que Madinat possède est dans `MADINAT_HOME` (`/data` en Docker) :

- `aspace.tape.jsonl` : les reçus R10, chaînés par sha256. Mission Control › Reçus R10 › « Vérifier la chaîne » relit le fichier sur disque.
- `events.jsonl` : les faits de la scorecard 12WY (merges, PR, QA, coûts).
- `gateway-state.json` : jauges de Jerry, tableau blanc, étages mis en pause par Beth.
- `interests.jsonl` : les demandes reçues par `/offre`.
- `portfolio.json` (optionnel) : ton portefeuille réel, à la place de `gateway/portfolio.json`.

Copie ce dossier ailleurs (restic, rsync) : la bande se vérifie à la restauration.

## Vercel

Une build Vercel ne contient que la Cité statique, sans passerelle : tout y est SIMULÉ et `/offre` ne peut pas enregistrer de demande. `vercel.json` désactive les builds des branches `claude/**` pour préserver le quota de déploiements gratuits : seule la branche principale déploie.
