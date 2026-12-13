# Art Bible v2 — Madinat A'Space

> Reprend l'Art Bible « MADINAT A'SPACE — Direction artistique & World Design » (Drive, 2026-12-10) et l'étend aux
> systèmes de la v2. Règle d'or inchangée : **une seule ville**. Toute image part de la carte maîtresse et de la
> géométrie canonique ; aucune image n'invente une nouvelle ville.

## 1. Identité

Bagdad de l'âge d'or × Apple Park × civilisation Solarpunk × économie agentique, avec la grammaire d'un monde ouvert
moderne (liberté de mouvement, véhicules, missions, téléphone). Réalisme stylisé haut de gamme, compatible navigateur.
Références de genre seulement : aucun nom, personnage, carte ni visuel d'un jeu existant (ADR-004).

## 2. Géométrie canonique (identique au code : `src/domain/layout.ts`)

| Anneau | Rayon |
| --- | --- |
| 0 — Bayt al-Hikma (dôme) | 0–36,5 m |
| 1 — Lagon émeraude + 4 ponts cardinaux | 41,6–76,4 m |
| 2 — Anneau de verre des 8 pavillons | 84,4–112,4 m (toit 10,74 m) |
| 3 — Boulevard solaire / tram | voies 128–139 m · tram 143,2 m |
| 4 — Couronne extérieure | 148,2–174,2 m |
| Périphérie — villas, vergers, enclaves | 196 m · limite 218 m |
| Porte Royale Sud / Porte Nord · Grand Souk | z = ±158 m · (138, 138) |

Orientation des pavillons : Finance N (90°), Talent NE, Sales E, Growth SE, Clients S (Porte Royale), Ops SO,
Forge O, Legal NO.

## 3. Palette

| Nom | Hex | Usage |
| --- | --- | --- |
| Calcaire | `#E8DFC8` | structures, ponts, couronne |
| Or solaire | `#C9A34E` | treillis du dôme, Gong, garde-corps, drones |
| Émeraude | `#168C7B` | végétation, états positifs |
| Eau Qanat | `#277D88` | lagon, bassins |
| Chêne | `#B88B55` | planchers, pupitres |
| Olivier | `#708759` | toitures botaniques, vergers |
| Obsidienne | `#25303B` | panneaux d'interface, voies du tram |
| Verre | `#EAF5F4` | façades courbes |

Couleurs de département (accent seulement) : Finance `#10b981`, Talent `#06b6d4`, Sales `#f59e0b`,
Growth `#ec4899`, Clients `#14b8a6`, Ops `#eab308`, Forge `#3b82f6`, Legal `#8b5cf6`.

Couleurs d'état des lampes de pupitre : travail `#22c55e`, relecture QA `#3b82f6`, café `#f59e0b`,
réunion `#a855f7`, repos `#475569`, attente humaine `#ef4444`.

## 4. ADN visuel (préfixe de toute génération)

```text
MADINAT A'SPACE — a next-generation Solarpunk open-world civilization simulator and immersive AI enterprise
operating system. A seamless fusion of the Abbasid Round City of Baghdad, Bayt al-Hikma, Apple Park, modern
open-world action-adventure gameplay, Mediterranean botanical gardens and optimistic post-carbon technology.
Neo-Abbasid futuristic architecture, ivory limestone, brushed solar gold, honey oak, emerald vegetation, turquoise
qanat waterways, panoramic curved glass, solar photovoltaic roofs, geometric Islamic patterns, windcatcher towers.
Premium AAA stylized realism, believable human proportions, physically based materials, natural sunlight, coherent
urban planning, accessible interiors. A peaceful civilization of humans and autonomous AI agents. Game-engine-ready,
suitable as a reference for Blender and Three.js GLB production. No dystopia, no decay, no excessive neon, no
plastic toy look, no medieval fantasy, no floating impossible buildings, no random skyscrapers, no weapons,
no existing game or franchise branding, no watermarks.
```

Les 21 prompts de l'Art Bible v1 (carte maîtresse, navigation, Porte Royale, Bayt al-Hikma, 8 pavillons, Agent
Office, dollhouse, boulevard, glisseur, eVTOL, parachute, Souk, Enterprise Factory, Liberty Ride, Forge, Architecte,
A0, B3, véhicules, kit modulaire, HUD, nuit) restent valides : remplacer seulement « GTA-style » par
« open-world action-adventure ».

## 5. Nouveaux prompts — systèmes de la v2

### V2-01 — La journée d'un pavillon (moteur de Vie)
```text
[ADN] Four-panel time-lapse of the same Forge pavilion interior in MADINAT A'SPACE, identical camera:
09:00 agents arrive at honey-oak desks, green status lamps; 13:00 some agents in the coffee lounge, amber lamps,
others reviewing code on blue-lit QA stations; 17:30 a violet-lit stand-up meeting around a round table;
22:00 empty desks, grey lamps, warm night lighting, agents walking home toward the villas through the gardens.
Third-person game camera, 16:9, no text.
```

### V2-02 — Logistique des livrables (moteur de Production)
```text
[ADN] Aerial view at golden hour of small gold octahedral delivery drones arcing over the Bayt al-Hikma dome between
the eight glass pavilions, each carrying a glowing work package from one department to the next (Sales to Legal,
Legal to Forge, Forge to Operations). Thin light trails show the value chain as a circle of flows. 16:9, no labels.
```

### V2-03 — Le crépuscule sobre (moteur d'Énergie)
```text
[ADN] Dusk over the solar boulevard: photovoltaic roofs reflect the last sunlight, a translucent battery pavilion
glows amber, office windows dim one by one while street lights wake up softly. The city visibly slows down at night
instead of burning power. Calm, prosperous, 16:9.
```

### V2-04 — Le GO groupé au Gong d'Or (moteur de Commandement)
```text
[ADN] Inside Bayt al-Hikma, the A0 CEO avatar strikes the Golden Gong once while a single translucent list of
pending decisions folds into one golden seal above the S0 platform; agents in the eight pavilions resume work.
Serene, ceremonial, no crowd of costumes, 16:9.
```

### V2-05 — Du Souk à l'enclave (moteur de Construction)
```text
[ADN] Sequence of three shots, same plot in the outer periphery: a cyan wireframe blueprint pulsing on an olive
orchard plot; construction drones raising limestone walls and a solar roof; the finished enterprise enclave with
gardens and a small team arriving. The circular city stays visible behind. 16:9.
```

### V2-06 — HUD v2
```text
[ADN] Clean 16:9 gameplay screenshot with a minimal HUD: top bar (brand, Command Deck, Souk, Journal, Phone, clock,
speed x1/x10/x60/pause, a small SIMULATED badge and a green LIVE badge), circular concentric radar bottom-left,
"CEO missions" card top-right with an attention meter of six dots, energy card bottom-right (solar kW, demand kW,
battery bar). Translucent obsidian panels, solar-gold accents. No invented financial achievements.
```

## 6. Chaîne de production (image → monde)

```mermaid
flowchart TB
  L0["L0 — Carte maîtresse<br/>géométrie canonique (layout.ts)"] --> L1a["L1 — Bayt al-Hikma"] & L1b["L1 — 8 pavillons"] & L1c["L1 — Ville extérieure"] & L1d["L1 — Intérieurs"]
  L1a & L1b & L1c & L1d --> L2a["L2 — Personnages A0 / B3"] & L2b["L2 — Véhicules"] & L2c["L2 — Kit modulaire"]
  L2a & L2b & L2c --> L3["L3 — Blender Factory<br/>maillages · PBR · rig · LOD · collisions · GLB"]
  L3 --> L4["L4 — Runtime three.js<br/>src/world/* (primitives aujourd'hui, GLB demain)"]
  L4 --> L5["L5 — Business OS<br/>Civilization Engine + adaptateurs LIVE / Cubefarm / Agent Office"]
```

Lots de production (ordre de l'Art Bible) : 01 Carte maîtresse · 02 Navigation · 03 Porte Royale Sud ·
04 Bayt al-Hikma · 05 Agent Office · 06 Huit pavillons · 07 Véhicules · 08 A0 et B3 · 09 Souk et enclaves ·
10 Forge et portails · 11 Kit modulaire · 12 HUD et atmosphères · **13 Systèmes v2 (V2-01 à V2-06)**.

Contrainte permanente : ≥ 50 i/s sur portable à GPU intégré. La beauté des références guide la production ;
elle n'impose pas au runtime une complexité qu'il ne peut pas tenir.
