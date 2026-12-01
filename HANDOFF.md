# HANDOFF — I'm Still Mine (dépôt public)

*Mis à jour le 1er décembre 2026.*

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
- **https://imstillmine.com** : site complet + API sur **le même serveur et la même origine** (API sous `/api/v1/`, installée par l'installeur du dépôt privé). Il n'y a **pas** de sous-domaine `api.` ni de Cloudflare Pages. Cloudflare ne sert pour l'instant que de DNS (nuage **gris**) : le serveur a son propre certificat HTTPS.
- `site/config.js` du dépôt : `IMSM_API_BASE = ''` (même origine), `showMirrorNotice: false`. CSP du site principal : `connect-src 'self'` (`<meta>` de `index.html`, `site/_headers`, `docs/nginx.conf`).
- **Copies miroirs** : elles appellent `https://imstillmine.com/api/v1/...` depuis une autre origine. Cela ne marche qu'**après enregistrement** de leur origine (formulaire https://imstillmine.com/#webmaster) **et approbation** : l'API ne répond en CORS qu'aux origines de sa liste autorisée et aux miroirs approuvés. Depuis le 01/12, `install.sh` et `deploy/make-static-zip.sh` utilisent `--api-base https://imstillmine.com` par défaut et écrivent `connect-src 'self' https://imstillmine.com` dans la CSP du miroir (`<meta>`, en-têtes nginx/`.htaccess`/`_headers`). Avant cette date, le défaut pointait vers un sous-domaine `api.` qui n’existe pas : les miroirs construits avec ce défaut sont cassés et doivent être regénérés. Mode d'emploi : section « Pour les webmasters / For webmasters » du README.
- Mise à jour du site : commit + push ici, puis `sudo imsm update` sur le serveur (toujours expliquer et attendre l'accord avant d'agir sur le serveur).

## Tests réels faits
- 29/11 : vérification d'une image découpée en morceaux mélangés → réponse en ~3,7 s ; second envoi immédiat refusé (`429 wait`, écart de 30 s).
- 30/11 : limite par jour : 5 vérifications acceptées par adresse IP, la suivante refusée (`429 ip_day`, avec l'offre de déblocage par e-mail). Le compteur repart à minuit UTC.

## Prochaines étapes
1. **E-mail** : configurer le serveur SMTP (identifiants par fichier ou variables d'environnement, jamais dans le chat), puis tester : déblocage par e-mail (le lien doit permettre une 6e vérification), candidature médecin, demande de rendez-vous, réponse aux webmasters.
2. **Cloudflare** : passer l'enregistrement DNS en proxy (nuage **orange**) et mettre à jour le serveur avec `--behind-cloudflare` (installeur du dépôt privé), pour que l'API voie la vraie adresse IP des visiteurs (limites par IP) et que l'origine ne soit plus exposée directement. Vérifier ensuite que les limites par jour comptent toujours par visiteur.
3. **Premier miroir, de bout en bout** : enregistrer une origine de test sur https://imstillmine.com/#webmaster, l'approuver, construire la copie (`deploy/make-static-zip.sh` ou `install.sh --path`), puis vérifier dans le navigateur : préflight CORS accepté (`Content-Type`, `X-IMSM-Client`), une vérification d'image aboutit, la ligne « Basé sur le projet libre… » s'affiche, aucune violation CSP. Vérifier aussi qu'une origine non approuvée est bien refusée.
4. CSP : si l'API change un jour d'origine, mettre à jour en même temps les trois CSP du site principal et le défaut `--api-base` des deux scripts (et `w.how3` dans les 20 langues).
5. Les évolutions de l'analyse se font **uniquement** dans le dépôt privé (voir son HANDOFF) ; rien ne change ici.
