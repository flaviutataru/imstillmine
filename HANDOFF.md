# HANDOFF — I'm Still Mine (dépôt public)

*Mis à jour le 30 novembre 2026.*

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

## En ligne (depuis le 29 novembre 2026)
- **https://imstillmine.com** : site complet + API sur **le même serveur** (Hetzner, Ubuntu 26.04, installeur du dépôt privé en mode `full`). Cloudflare ne sert que de DNS (nuage **gris**, « DNS only ») : le serveur a son propre certificat HTTPS et l'image envoyée ne passe que par notre serveur.
- `site/config.js` : `IMSM_API_BASE = ''` (même origine), `showMirrorNotice: false`. Pas de Cloudflare Pages ni de sous-domaine `api.` pour l'instant (`deploy/cloudflare-pages.md` reste valable pour les copies miroirs).
- Mise à jour du site : commit + push ici, puis `sudo imsm update` sur le serveur (toujours expliquer et attendre l'accord avant d'agir sur le serveur).

## Tests réels faits
- 29/11 : vérification d'une image découpée en morceaux mélangés → réponse en ~3,7 s ; second envoi immédiat refusé (`429 wait`, écart de 30 s).
- 30/11 : limite par jour : 5 vérifications acceptées par adresse IP, la suivante refusée (`429 ip_day`, avec l'offre de déblocage par e-mail). Le compteur repart à minuit UTC.

## Prochaines étapes
1. **E-mail** : configurer le serveur SMTP (identifiants par fichier ou variables d'environnement, jamais dans le chat), puis tester : déblocage par e-mail (le lien doit permettre une 6e vérification), candidature médecin, demande de rendez-vous.
2. CSP : `connect-src 'self'` partout depuis le 30/11 (`<meta>` de `index.html`, `site/_headers`, `docs/nginx.conf`), le site et l'API étant sur la même origine. Si l'API passe un jour sur un sous-domaine, ajouter son origine aux trois en même temps. Les copies miroirs ne sont pas concernées : `install.sh` et `deploy/make-static-zip.sh` réécrivent `connect-src` selon `--api-base`.
3. Les évolutions de l'analyse se font **uniquement** dans le dépôt privé (voir son HANDOFF) ; rien ne change ici.
