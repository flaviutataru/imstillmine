# HANDOFF — I'm Still Mine (dépôt public)

*Mis à jour le 29 novembre 2026.*

## Ce qu'est le projet
Site gratuit, pro bono, sans publicité, pour les personnes — **femmes et hommes** — qui :
- découvrent une fausse image d'elles (deepfake) ou une image intime diffusée sans accord ;
- hésitent à se lancer dans le contenu intime (parcours de réflexion) ;
et qui peuvent accéder à un soutien psychologique gratuit (bénévoles), des lettres de retrait, les bons numéros d'aide, et un « radar » indicatif.

Ce dépôt est **public et statique** (HTML/CSS/JS vanilla, 20 langues). Il appelle une **API** hébergée à part (dépôt privé `imstillmine-private`).

## ⚠️ Règle absolue
**Aucun code de détection** (seuils, logique, modèles du détecteur) ne doit entrer ici. Le navigateur ne fait que : trouver/comparer les visages **des photos de la personne elle-même**, et appeler l'API. La détection vit dans le dépôt privé.

## État actuel : fini et testé
- Failles XSS fermées (données serveur/i18n échappées), CSP durcie, en-têtes de sécurité (`site/_headers`, `docs/nginx.conf`).
- `site/config.js` : base API, branding, mode miroir ; chemins relatifs (marche depuis un sous-dossier).
- Chargement allégé (modèles chargés seulement si un outil « visage » est utilisé), `exifr` retiré.
- Outil 1 : confirmation avant envoi, EXIF/GPS retirés, fichiers non-image refusés localement.
- Sortie rapide qui efface les traces ; accessibilité (focus, aria-live, lecteurs d'écran, RTL ar/ur).
- 20 langues, mêmes clés (483), formulations femmes/hommes, numéros 3114 et 116 006, radar sans sur-promesse.
- Section « héberger une copie » + beacon de statistiques **sans données personnelles**.
- Installeurs (`install.sh` : domaine complet ou `--path` sous-dossier) + `deploy/` (Cloudflare Pages, zip hébergement statique).

## Lancer / tester en local
C'est statique : servez le dossier `site/` et ouvrez-le.
```
cd site && python3 -m http.server 8000   # puis http://localhost:8000
```
(Il n'y a pas de build. L'API étant absente en local, les outils serveur affichent « service indisponible » — c'est géré.)

## Mettre en ligne
Voir **`deploy/cloudflare-pages.md`** (étapes navigateur, zéro build, dossier de sortie = `site/`).
- Quand l'API est en ligne : dans `site/config.js`, mettre `IMSM_API_BASE = "https://api.imstillmine.com"`, vérifier que la CSP (`connect-src`, dans le `<meta>` de `index.html` et dans `docs/nginx.conf`/`_headers`) autorise cette origine, puis commit + push.

## Prochaines étapes
1. Déployer ce site sur Cloudflare Pages (branche `main`).
2. Déployer l'API (voir le HANDOFF du dépôt privé) sur `api.imstillmine.com`.
3. Pointer `config.js` sur l'API, enregistrer l'origine du site comme miroir approuvé côté API (CORS).
4. Test de bout en bout en réel.
